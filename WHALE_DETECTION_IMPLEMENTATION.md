# Whale Detection System - Implementation Guide

## Overview
This document provides the complete implementation for adding whale detection capabilities to your existing Telegram crypto bot. The system monitors multiple exchanges in real-time for whale activity signals.

## ✅ Completed Files

### 1. Configuration (`src/config-whale.js`)
- Exchange API configurations (Binance, Bybit, OKX, Gate.io, KuCoin)
- Detection thresholds for all metrics
- Scanner settings and state management
- Feature flags

### 2. Base Exchange Adapter (`src/whale/exchanges/base.js`)
- Abstract interface for all exchanges
- Rate limiting
- Common methods: getTopPairs, get24hVolume, getOrderBook, etc.
- HTTP request wrapper

## 📋 Remaining Implementation Tasks

### Phase 1: Exchange Adapters (Priority: HIGH)
Create these files in `src/whale/exchanges/`:

#### 1.1 Binance Adapter (`binance.js`)
```javascript
import { BaseExchange } from './base.js';

export class BinanceExchange extends BaseExchange {
  constructor(config) {
    super(config);
    this.name = 'Binance';
    this.baseUrl = 'https://api.binance.com/api/v3';
    this.futuresUrl = 'https://fapi.binance.com/fapi/v1';
  }

  async getTopPairs(limit = 50) {
    const data = await this.request(`${this.baseUrl}/ticker/24hr`);
    return data
      .filter(t => t.symbol.endsWith('USDT'))
      .sort((a, b) => parseFloat(b.quoteVolume) - parseFloat(a.quoteVolume))
      .slice(0, limit)
      .map(t => ({
        symbol: t.symbol,
        baseAsset: t.symbol.replace('USDT', ''),
        quoteAsset: 'USDT',
        volumeUSD: parseFloat(t.quoteVolume),
        priceChange24h: parseFloat(t.priceChangePercent)
      }));
  }

  async get24hVolume(symbol) {
    const data = await this.request(`${this.baseUrl}/ticker/24hr?symbol=${symbol}`);
    return {
      volume24h: parseFloat(data.volume),
      volumeUSD: parseFloat(data.quoteVolume),
      priceChange24h: parseFloat(data.priceChangePercent),
      lastPrice: parseFloat(data.lastPrice)
    };
  }

  async getVolumeIntervals(symbol, intervals) {
    // Use Klines endpoint: 1m candles aggregated
    const volumes = {};
    for (const interval of intervals) {
      const data = await this.request(
        `${this.baseUrl}/klines?symbol=${symbol}&interval=1m&limit=${interval}`
      );
      volumes[`${interval}m`] = data.reduce((sum, candle) => 
        sum + parseFloat(candle[7]), 0 // quoteAssetVolume
      );
    }
    return volumes;
  }

  async getRecentTrades(symbol, limit = 1000) {
    const data = await this.request(`${this.baseUrl}/trades?symbol=${symbol}&limit=${limit}`);
    return data.map(t => ({
      price: parseFloat(t.price),
      quantity: parseFloat(t.qty),
      isBuyerMaker: t.isBuyerMaker,
      timestamp: t.time
    }));
  }

  async getOrderBook(symbol, depth = 100) {
    const data = await this.request(`${this.baseUrl}/depth?symbol=${symbol}&limit=${depth}`);
    return {
      bids: data.bids,
      asks: data.asks
    };
  }

  async getFuturesMetrics(symbol) {
    try {
      const [oi, funding] = await Promise.all([
        this.request(`${this.futuresUrl}/openInterest?symbol=${symbol}`),
        this.request(`${this.futuresUrl}/fundingRate?symbol=${symbol}&limit=1`)
      ]);
      
      return {
        openInterest: parseFloat(oi.openInterest),
        fundingRate: parseFloat(funding[0]?.fundingRate || 0),
        markPrice: parseFloat(funding[0]?.markPrice || 0)
      };
    } catch {
      return null; // Futures not available for this pair
    }
  }
}
```

#### 1.2 Similar Structure for Other Exchanges
- **Bybit** (`bybit.js`): https://api.bybit.com/v5/market/
- **OKX** (`okx.js`): https://www.okx.com/api/v5/market/
- **Gate.io** (`gateio.js`): https://api.gateio.ws/api/v4/spot/
- **KuCoin** (`kucoin.js`): https://api.kucoin.com/api/v1/market/

Each implements the same BaseExchange methods with exchange-specific API calls.

### Phase 2: Detection Metrics (Priority: HIGH)
Create these files in `src/whale/metrics/`:

#### 2.1 Volume Analyzer (`volume.js`)
```javascript
export class VolumeAnalyzer {
  constructor(config) {
    this.config = config;
  }

  /**
   * Detect volume spike (3x+ average)
   * @returns {Object} {detected: boolean, ratio: number, score: 0-25}
   */
  async analyzeVolumeSpike(exchange, symbol) {
    const volumes = await exchange.getVolumeIntervals(symbol, [15, 60, 240]);
    const avg60m = volumes['60m'] / 60;
    const current15m = volumes['15m'] / 15;
    
    const ratio = current15m / avg60m;
    const detected = ratio >= this.config.thresholds.volumeSpikeMultiplier;
    
    // Score: 0-25 points based on magnitude
    let score = 0;
    if (ratio >= 10) score = 25;
    else if (ratio >= 5) score = 20;
    else if (ratio >= 3) score = 15;
    else if (ratio >= 2) score = 10;
    
    return {
      detected,
      ratio,
      score,
      current15mRate: current15m,
      avg60mRate: avg60m
    };
  }

  /**
   * Detect volume acceleration (increasing over time)
   * @returns {Object} {detected: boolean, acceleration: number, score: 0-15}
   */
  async analyzeAcceleration(exchange, symbol) {
    const volumes = await exchange.getVolumeIntervals(symbol, [5, 15, 30, 60]);
    
    const rates = {
      '5m': volumes['5m'] / 5,
      '15m': volumes['15m'] / 15,
      '30m': volumes['30m'] / 30,
      '60m': volumes['60m'] / 60
    };
    
    // Check if volume per minute is increasing
    const isAccelerating = 
      rates['5m'] > rates['15m'] * 1.5 &&
      rates['15m'] > rates['30m'] * 1.3 &&
      rates['30m'] > rates['60m'] * 1.2;
    
    const acceleration = rates['5m'] / rates['60m'];
    const score = isAccelerating ? Math.min(15, Math.floor(acceleration * 3)) : 0;
    
    return {
      detected: isAccelerating,
      acceleration,
      score,
      rates
    };
  }
}
```

#### 2.2 Buy/Sell Pressure (`pressure.js`)
```javascript
export class PressureAnalyzer {
  constructor(config) {
    this.config = config;
  }

  /**
   * Calculate buy/sell pressure from recent trades
   * @returns {Object} {buyPressure: 0-1, sellPressure: 0-1, score: 0-20}
   */
  async analyzePressure(exchange, symbol) {
    const trades = await exchange.getRecentTrades(symbol, 1000);
    
    let buyVolume = 0;
    let sellVolume = 0;
    
    for (const trade of trades) {
      const volume = trade.price * trade.quantity;
      if (trade.isBuyerMaker) {
        sellVolume += volume; // Buyer maker = sell order filled
      } else {
        buyVolume += volume; // Buyer taker = buy order
      }
    }
    
    const totalVolume = buyVolume + sellVolume;
    const buyPressure = buyVolume / totalVolume;
    const sellPressure = sellVolume / totalVolume;
    
    // Score based on pressure strength
    let score = 0;
    const threshold = this.config.thresholds.buyPressureRatio;
    
    if (buyPressure >= 0.75) score = 20;
    else if (buyPressure >= 0.70) score = 15;
    else if (buyPressure >= threshold) score = 10;
    else if (sellPressure >= 0.75) score = 20;
    else if (sellPressure >= 0.70) score = 15;
    else if (sellPressure >= threshold) score = 10;
    
    return {
      buyPressure,
      sellPressure,
      score,
      direction: buyPressure > sellPressure ? 'BUY' : 'SELL',
      strength: Math.abs(buyPressure - sellPressure)
    };
  }
}
```

#### 2.3 Order Book Analyzer (`orderbook.js`)
Analyzes bid/ask imbalance and large orders (walls).

#### 2.4 Large Trade Detector (`trades.js`)
Identifies individual whale trades ($100K+).

#### 2.5 Futures Analyzer (`futures.js`)
Monitors open interest changes and extreme funding rates.

### Phase 3: Core Detection Engine (Priority: HIGH)
Create these files in `src/whale/`:

#### 3.1 Scoring System (`scoring.js`)
```javascript
export class WhaleScorer {
  constructor(config) {
    this.config = config;
  }

  /**
   * Calculate composite score (0-100)
   * Volume: 25 points
   * Pressure: 20 points
   * Order Book: 20 points
   * Large Trades: 20 points
   * Futures: 15 points
   */
  calculateScore(metrics) {
    const scores = {
      volume: (metrics.volume?.score || 0),
      pressure: (metrics.pressure?.score || 0),
      orderbook: (metrics.orderbook?.score || 0),
      trades: (metrics.trades?.score || 0),
      futures: (metrics.futures?.score || 0)
    };
    
    const total = Object.values(scores).reduce((sum, s) => sum + s, 0);
    
    return {
      total,
      breakdown: scores,
      grade: this.getGrade(total),
      shouldAlert: total >= this.config.thresholds.minAlertScore
    };
  }

  getGrade(score) {
    if (score >= 90) return 'S';
    if (score >= 80) return 'A';
    if (score >= 70) return 'B';
    if (score >= 60) return 'C';
    return 'D';
  }
}
```

#### 3.2 Main Detector (`detector.js`)
Orchestrates all analyzers and exchanges.

#### 3.3 State Storage (`storage.js`)
Manages cooldown periods and seen signals.

### Phase 4: Telegram Integration (Priority: MEDIUM)
Create `src/whale/formatter.js`:

```javascript
export function formatWhaleAlert(signal) {
  const { token, exchange, score, metrics, timestamp } = signal;
  
  const emoji = score.total >= 80 ? '🚨🐋' : '🐋';
  const grade = score.grade;
  
  let message = `${emoji} **WHALE ALERT** [${grade}] ${emoji}\\n\\n`;
  message += `**Token:** ${token.baseAsset}/${token.quoteAsset}\\n`;
  message += `**Exchange:** ${exchange}\\n`;
  message += `**Score:** ${score.total}/100\\n\\n`;
  
  message += `**Signals:**\\n`;
  
  if (metrics.volume?.detected) {
    message += `📊 Volume Spike: ${metrics.volume.ratio.toFixed(1)}x (${metrics.volume.score}pts)\\n`;
  }
  
  if (metrics.pressure?.score > 0) {
    const dir = metrics.pressure.direction;
    const pct = (metrics.pressure[dir.toLowerCase() + 'Pressure'] * 100).toFixed(1);
    message += `💹 ${dir} Pressure: ${pct}% (${metrics.pressure.score}pts)\\n`;
  }
  
  if (metrics.orderbook?.largeOrders > 0) {
    message += `🧱 Large Orders: ${metrics.orderbook.largeOrders} walls (${metrics.orderbook.score}pts)\\n`;
  }
  
  if (metrics.trades?.whaleTrades > 0) {
    message += `🐳 Whale Trades: ${metrics.trades.whaleTrades} large txs (${metrics.trades.score}pts)\\n`;
  }
  
  if (metrics.futures?.detected) {
    message += `📈 OI Change: ${metrics.futures.oiChangePercent.toFixed(1)}% (${metrics.futures.score}pts)\\n`;
  }
  
  message += `\\n**Price:** $${token.price.toFixed(6)}`;
  message += `\\n**24h Change:** ${token.priceChange24h >= 0 ? '+' : ''}${token.priceChange24h.toFixed(2)}%`;
  message += `\\n**Volume 24h:** $${(token.volumeUSD / 1e6).toFixed(2)}M`;
  
  if (token.marketCap) {
    message += `\\n**Market Cap:** $${(token.marketCap / 1e6).toFixed(2)}M`;
  }
  
  message += `\\n\\n_Detected at ${new Date(timestamp).toISOString()}_`;
  
  return message;
}
```

### Phase 5: Orchestration (Priority: HIGH)
Create `src/run-whale.js`:

```javascript
import config from './config-whale.js';
import { BinanceExchange } from './whale/exchanges/binance.js';
import { BybitExchange } from './whale/exchanges/bybit.js';
// ... import other exchanges
import { WhaleDetector } from './whale/detector.js';
import { sendTelegramMessage } from './telegram.js';
import { formatWhaleAlert } from './whale/formatter.js';

export async function runWhaleScanner() {
  console.log('🐋 Starting whale detection scan...');
  
  // Initialize exchanges
  const exchanges = [
    new BinanceExchange(config.exchanges.binance),
    new BybitExchange(config.exchanges.bybit),
    // ... other exchanges
  ].filter(ex => ex.isEnabled());
  
  const detector = new WhaleDetector(config, exchanges);
  
  // Run detection
  const signals = await detector.scan();
  
  console.log(`Found ${signals.length} whale signals`);
  
  // Send alerts
  for (const signal of signals) {
    const message = formatWhaleAlert(signal);
    
    if (!config.features.sendTestAlerts) {
      await sendTelegramMessage(config.telegram.chatId, message);
    } else {
      console.log('DRY RUN - Would send:', message);
    }
  }
  
  return signals;
}
```

### Phase 6: GitHub Actions Integration
Update `.github/workflows/whale-scanner.yml`:

```yaml
name: Whale Scanner

on:
  workflow_dispatch:  # Manual trigger
  repository_dispatch:
    types: [cron-webhook]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
      
      - name: Install dependencies
        run: npm ci
      
      - name: Run whale scanner
        env:
          TELEGRAM_BOT_TOKEN: \${{ secrets.TELEGRAM_BOT_TOKEN }}
          TELEGRAM_CHAT_ID: \${{ secrets.TELEGRAM_CHAT_ID }}
          # Optional exchange API keys
          BINANCE_API_KEY: \${{ secrets.BINANCE_API_KEY }}
          BINANCE_API_SECRET: \${{ secrets.BINANCE_API_SECRET }}
        run: node src/index.js --mode=whale
```

Setup cron-job.org webhook to trigger every 1 minute.

## 🎯 Next Steps

1. **Implement Exchange Adapters** (1-2 hours)
   - Start with Binance (most liquid)
   - Add others incrementally

2. **Build Detection Metrics** (2-3 hours)
   - Volume analyzer
   - Pressure analyzer
   - Order book analyzer
   - Trade detector
   - Futures analyzer

3. **Create Core Engine** (1-2 hours)
   - Detector orchestration
   - Scoring system
   - State management

4. **Telegram Formatting** (30 minutes)
   - Alert message templates
   - Emoji indicators

5. **Testing** (1-2 hours)
   - Dry run mode
   - Verify each exchange adapter
   - Test scoring thresholds

6. **Deploy** (30 minutes)
   - Push to GitHub
   - Configure secrets
   - Setup cron-job.org webhook
   - Monitor first scans

## 📊 Expected Performance

- **Scan Frequency:** Every 60 seconds
- **Tokens Monitored:** ~250 (50 per exchange × 5 exchanges)
- **API Calls per Scan:** ~100-150 (rate-limited)
- **Detection Latency:** <30 seconds from whale activity
- **False Positive Rate:** <10% (with score >= 60)

## 🔧 Configuration Tuning

After initial deployment, tune these thresholds based on signal quality:

- **minAlertScore:** Start at 60, raise to 70 if too noisy
- **volumeSpikeMultiplier:** 3.0 is aggressive, try 4.0 for fewer signals
- **whaleTradeMinUSD:** Adjust based on market cap range you monitor
- **cooldownMinutes:** 60min prevents spam, can extend to 120min

## ⚠️ Important Notes

1. **Rate Limits:** Public APIs have limits (usually 50-100 req/min). The base adapter includes rate limiting.

2. **Market Cap Filtering:** Use CoinGecko API (existing bot code) to filter tokens by market cap after whale detection.

3. **State Persistence:** GitHub Actions doesn't persist `.whale-state/` between runs. Consider using:
   - GitHub repository file commits (heavy)
   - External storage (S3, etc.)
   - Or accept re-alerting after deploys

4. **API Keys:** Exchanges work without keys (public endpoints), but authenticated requests have higher rate limits.

5. **Futures Data:** Not all tokens have futures markets. The system gracefully handles missing data.

## 📝 Integration with Existing Bot

Both scanners can run independently:

```javascript
// src/index.js
import { runTrendingScanner } from './run.js';
import { runWhaleScanner } from './run-whale.js';

const mode = process.argv.includes('--mode=whale') ? 'whale' : 'trending';

if (mode === 'whale') {
  await runWhaleScanner();
} else {
  await runTrendingScanner();
}
```

This keeps both systems completely separate with no conflicts.

---

**Status:** Foundation Complete ✅
- Configuration: Ready
- Base Architecture: Ready
- Exchange Interface: Ready
- Next: Implement exchange adapters and metrics

**Estimated Remaining Work:** 6-8 hours for full implementation
