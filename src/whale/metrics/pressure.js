/**
 * Buy/Sell Pressure Analyzer
 * Analyzes trade flow to determine buying/selling pressure
 * Maximum score: 20 points
 */

export class PressureAnalyzer {
  constructor(config) {
    this.config = config;
  }

  /**
   * Analyze buy/sell pressure from recent trades
   * @returns {Object} {detected, score, buyPressure, sellPressure, direction}
   */
  async analyze(exchange, symbol) {
    try {
      const trades = await exchange.getRecentTrades(symbol, 1000);
      
      if (!trades || trades.length === 0) {
        return {
          detected: false,
          score: 0,
          error: 'No trade data available'
        };
      }

      // Calculate volumes by side
      let buyVolume = 0;
      let sellVolume = 0;
      let largeBuys = 0;
      let largeSells = 0;

      const currentPrice = trades[trades.length - 1].price;
      const largeTradeThreshold = currentPrice * 1000; // Arbitrary: 1000 units

      for (const trade of trades) {
        const volume = trade.quoteQuantity || (trade.price * trade.quantity);
        
        if (trade.isBuyerMaker) {
          // Buyer is maker = sell order was filled = selling pressure
          sellVolume += volume;
          if (volume > largeTradeThreshold) largeSells++;
        } else {
          // Buyer is taker = buy order was filled = buying pressure
          buyVolume += volume;
          if (volume > largeTradeThreshold) largeBuys++;
        }
      }

      const totalVolume = buyVolume + sellVolume;
      
      if (totalVolume === 0) {
        return { detected: false, score: 0 };
      }

      const buyPressure = buyVolume / totalVolume;
      const sellPressure = sellVolume / totalVolume;
      
      // Determine direction and strength
      const direction = buyPressure > sellPressure ? 'BUY' : 'SELL';
      const strength = Math.abs(buyPressure - sellPressure);
      const dominantPressure = Math.max(buyPressure, sellPressure);

      // Check thresholds
      const buyThreshold = this.config.thresholds.buyPressureRatio;
      const sellThreshold = this.config.thresholds.sellPressureRatio;
      
      const detected = buyPressure >= buyThreshold || sellPressure >= sellThreshold;

      // Score based on pressure strength
      let score = 0;
      
      if (buyPressure >= 0.80) {
        score = 20; // Extreme buying
      } else if (buyPressure >= 0.75) {
        score = 18;
      } else if (buyPressure >= 0.70) {
        score = 15;
      } else if (buyPressure >= buyThreshold) {
        score = 12;
      } else if (sellPressure >= 0.80) {
        score = 20; // Extreme selling
      } else if (sellPressure >= 0.75) {
        score = 18;
      } else if (sellPressure >= 0.70) {
        score = 15;
      } else if (sellPressure >= sellThreshold) {
        score = 12;
      }

      // Bonus for large trade concentration
      const totalLargeTrades = largeBuys + largeSells;
      if (totalLargeTrades >= 10 && score > 0) {
        score = Math.min(20, score + 2);
      }

      return {
        detected,
        score,
        buyPressure,
        sellPressure,
        direction,
        strength,
        dominantPressure,
        largeBuys,
        largeSells,
        totalTrades: trades.length,
        volumeUSD: totalVolume,
        summary: this.generateSummary(direction, dominantPressure, strength)
      };
    } catch (error) {
      console.error('Pressure analysis error:', error.message);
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
  generateSummary(direction, pressure, strength) {
    const pct = (pressure * 100).toFixed(1);
    const strengthLabel = strength > 0.4 ? 'Strong' : strength > 0.25 ? 'Moderate' : 'Weak';
    
    return `${strengthLabel} ${direction} pressure (${pct}%)`;
  }
}
