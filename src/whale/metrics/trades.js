/**
 * Large Trade Detector
 * Identifies individual whale transactions
 * Maximum score: 20 points
 */

export class LargeTradeDetector {
  constructor(config) {
    this.config = config;
  }

  /**
   * Detect large individual trades (whale transactions)
   * @returns {Object} {detected, score, whaleTrades, details}
   */
  async analyze(exchange, symbol) {
    try {
      // Use aggregated trades for better large trade detection
      const trades = await exchange.getAggTrades?.(symbol, 1000) 
        || await exchange.getRecentTrades(symbol, 1000);

      if (!trades || trades.length === 0) {
        return {
          detected: false,
          score: 0,
          error: 'No trade data'
        };
      }

      const currentPrice = trades[trades.length - 1].price;
      const minWhaleUSD = this.config.thresholds.whaleTradeMinUSD;
      const timeWindow = this.config.thresholds.whaleTradeWindow * 60 * 1000; // Convert minutes to ms

      // Filter trades within time window
      const now = Date.now();
      const recentTrades = trades.filter(t => now - t.timestamp <= timeWindow);

      // Find whale trades
      const whaleTrades = [];
      let totalWhaleVolume = 0;
      let buyWhaleCount = 0;
      let sellWhaleCount = 0;

      for (const trade of recentTrades) {
        const valueUSD = trade.price * trade.quantity;

        if (valueUSD >= minWhaleUSD) {
          const side = trade.isBuyerMaker ? 'SELL' : 'BUY';
          
          whaleTrades.push({
            price: trade.price,
            quantity: trade.quantity,
            valueUSD,
            side,
            timestamp: trade.timestamp,
            minutesAgo: Math.floor((now - trade.timestamp) / 60000)
          });

          totalWhaleVolume += valueUSD;

          if (side === 'BUY') {
            buyWhaleCount++;
          } else {
            sellWhaleCount++;
          }
        }
      }

      const whaleTradeCount = whaleTrades.length;
      const detected = whaleTradeCount > 0;

      // Calculate direction bias
      let direction = 'NEUTRAL';
      if (buyWhaleCount > sellWhaleCount * 1.5) {
        direction = 'BUY';
      } else if (sellWhaleCount > buyWhaleCount * 1.5) {
        direction = 'SELL';
      }

      // Calculate score based on number and size of whale trades
      let score = 0;

      if (whaleTradeCount >= 5) {
        score = 20;
      } else if (whaleTradeCount >= 3) {
        score = 16;
      } else if (whaleTradeCount >= 2) {
        score = 12;
      } else if (whaleTradeCount === 1) {
        score = 8;
      }

      // Bonus for very large trades (5x+ the minimum)
      const veryLargeTrades = whaleTrades.filter(t => t.valueUSD >= minWhaleUSD * 5);
      if (veryLargeTrades.length > 0 && score > 0) {
        score = Math.min(20, score + 3);
      }

      // Sort by value (largest first)
      whaleTrades.sort((a, b) => b.valueUSD - a.valueUSD);

      return {
        detected,
        score,
        whaleTradeCount,
        whaleTrades: whaleTrades.slice(0, 10), // Return top 10
        totalWhaleVolume,
        buyWhaleCount,
        sellWhaleCount,
        direction,
        timeWindowMinutes: this.config.thresholds.whaleTradeWindow,
        summary: this.generateSummary(whaleTradeCount, direction, totalWhaleVolume)
      };
    } catch (error) {
      console.error('Large trade detection error:', error.message);
      return {
        detected: false,
        score: 0,
        error: error.message
      };
    }
  }

  /**
   * Generate human-readable summary
   */
  generateSummary(count, direction, totalVolume) {
    if (count === 0) {
      return 'No whale trades detected';
    }

    const volumeM = (totalVolume / 1e6).toFixed(2);
    return `${count} whale trade${count > 1 ? 's' : ''} (${direction}, $${volumeM}M total)`;
  }
}
