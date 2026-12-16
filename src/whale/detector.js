/**
 * Whale Detector
 * Main orchestration engine that coordinates all exchanges and metrics
 */

import { VolumeAnalyzer } from './metrics/volume.js';
import { PressureAnalyzer } from './metrics/pressure.js';
import { OrderBookAnalyzer } from './metrics/orderbook.js';
import { LargeTradeDetector } from './metrics/trades.js';
import { FuturesAnalyzer } from './metrics/futures.js';
import { WhaleScorer } from './scoring.js';
import { SignalTracker } from './tracker.js';

export class WhaleDetector {
  constructor(config, exchanges) {
    this.config = config;
    this.exchanges = exchanges.filter(ex => ex.isEnabled());
    
    // Initialize analyzers
    this.volumeAnalyzer = new VolumeAnalyzer(config);
    this.pressureAnalyzer = new PressureAnalyzer(config);
    this.orderbookAnalyzer = new OrderBookAnalyzer(config);
    this.tradeDetector = new LargeTradeDetector(config);
    this.futuresAnalyzer = new FuturesAnalyzer(config);
    this.scorer = new WhaleScorer(config);
    this.tracker = new SignalTracker(config);
    
    // Track seen signals (simple in-memory cooldown)
    this.seenSignals = new Map();
  }

  /**
   * Run full whale detection scan across all exchanges
   * @returns {Promise<Array>} Array of whale signals
   */
  async scan() {
    console.log(`\n🐋 Starting whale scan across ${this.exchanges.length} exchanges...`);
    
    const allSignals = [];

    for (const exchange of this.exchanges) {
      try {
        console.log(`\n📊 Scanning ${exchange.name}...`);
        const signals = await this.scanExchange(exchange);
        allSignals.push(...signals);
        console.log(`   Found ${signals.length} signals`);
      } catch (error) {
        console.error(`Error scanning ${exchange.name}:`, error.message);
      }
    }

    // Sort by score (highest first)
    allSignals.sort((a, b) => b.score.total - a.score.total);

    console.log(`\n✅ Scan complete: ${allSignals.length} whale signals detected\n`);

    return allSignals;
  }

  /**
   * Scan one exchange for whale activity
   */
  async scanExchange(exchange) {
    const signals = [];
    
    // Get top trading pairs by volume
    const topPairs = await exchange.getTopPairs(this.config.scanner.tokensPerScan);
    
    if (topPairs.length === 0) {
      console.log(`   No pairs returned from ${exchange.name}`);
      return signals;
    }

    console.log(`   Analyzing ${topPairs.length} pairs...`);

    // Analyze each pair
    for (const pair of topPairs) {
      try {
        const signal = await this.analyzePair(exchange, pair);
        
        if (signal && signal.score.shouldAlert) {
          // Check cooldown
          const key = `${exchange.name}:${pair.symbol}`;
          if (this.isInCooldown(key)) {
            console.log(`   ⏭️  ${pair.symbol} in cooldown, skipping`);
            continue;
          }

          signals.push(signal);
          this.markSeen(key);
          
          // Log signal to tracking channel
          await this.tracker.logSignal(signal);
          
          console.log(`   ✅ ${pair.symbol}: Score ${signal.score.total}/100 [${signal.score.grade}]`);
        }
      } catch (error) {
        // Don't let one pair failure stop the scan
        console.error(`   Error analyzing ${pair.symbol}:`, error.message);
      }
    }

    return signals;
  }

  /**
   * Analyze one trading pair for whale activity
   */
  async analyzePair(exchange, pair) {
    const { symbol } = pair;

    // Run all metric analyses in parallel (with feature flags)
    const metricsPromises = [];

    if (this.config.features.enableVolumeDetection) {
      metricsPromises.push(
        this.volumeAnalyzer.analyze(exchange, symbol)
          .catch(err => ({ detected: false, score: 0, error: err.message }))
      );
    }

    if (this.config.features.enablePressureDetection) {
      metricsPromises.push(
        this.pressureAnalyzer.analyze(exchange, symbol)
          .catch(err => ({ detected: false, score: 0, error: err.message }))
      );
    }

    if (this.config.features.enableOrderBookDetection) {
      metricsPromises.push(
        this.orderbookAnalyzer.analyze(exchange, symbol)
          .catch(err => ({ detected: false, score: 0, error: err.message }))
      );
    }

    if (this.config.features.enableLargeTradeDetection) {
      metricsPromises.push(
        this.tradeDetector.analyze(exchange, symbol)
          .catch(err => ({ detected: false, score: 0, error: err.message }))
      );
    }

    if (this.config.features.enableFuturesDetection) {
      metricsPromises.push(
        this.futuresAnalyzer.analyze(exchange, symbol)
          .catch(err => ({ detected: false, score: 0, error: err.message }))
      );
    }

    const [volume, pressure, orderbook, trades, futures] = await Promise.all(metricsPromises);

    const metrics = { volume, pressure, orderbook, trades, futures };

    // Calculate composite score
    const score = this.scorer.calculateScore(metrics);

    // Return null if below threshold
    if (!score.shouldAlert) {
      return null;
    }

    // Build signal object
    return {
      exchange: exchange.name,
      symbol,
      token: {
        baseAsset: pair.baseAsset,
        quoteAsset: pair.quoteAsset,
        price: pair.lastPrice,
        priceChange24h: pair.priceChange24h,
        volume24h: pair.volume24h,
        volumeUSD: pair.volumeUSD
      },
      metrics,
      score,
      timestamp: Date.now(),
      detectedAt: new Date().toISOString()
    };
  }

  /**
   * Check if a signal is in cooldown period
   */
  isInCooldown(key) {
    const lastSeen = this.seenSignals.get(key);
    if (!lastSeen) return false;

    const cooldownMs = this.config.scanner.cooldownMinutes * 60 * 1000;
    return (Date.now() - lastSeen) < cooldownMs;
  }

  /**
   * Mark a signal as seen
   */
  markSeen(key) {
    this.seenSignals.set(key, Date.now());

    // Clean up old entries (older than 2x cooldown)
    const maxAge = this.config.scanner.cooldownMinutes * 2 * 60 * 1000;
    const cutoff = Date.now() - maxAge;

    for (const [k, timestamp] of this.seenSignals.entries()) {
      if (timestamp < cutoff) {
        this.seenSignals.delete(k);
      }
    }
  }

  /**
   * Get the signal tracker for outcome monitoring
   */
  getTracker() {
    return this.tracker;
  }
}
