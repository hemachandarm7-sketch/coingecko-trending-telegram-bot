/**
 * Order Book Analyzer
 * Detects order book imbalance and large orders (walls)
 * Maximum score: 20 points
 */

export class OrderBookAnalyzer {
  constructor(config) {
    this.config = config;
  }

  /**
   * Analyze order book for imbalance and large orders
   * @returns {Object} {detected, score, imbalance, largeOrders}
   */
  async analyze(exchange, symbol) {
    try {
      const orderBook = await exchange.getOrderBook(symbol, 100);
      const currentPrice = await exchange.getCurrentPrice(symbol);

      if (!orderBook || !orderBook.bids || !orderBook.asks || currentPrice === 0) {
        return {
          detected: false,
          score: 0,
          error: 'No order book data'
        };
      }

      // Calculate total bid/ask volume
      const bidVolume = this.calculateVolume(orderBook.bids, currentPrice);
      const askVolume = this.calculateVolume(orderBook.asks, currentPrice);
      const totalVolume = bidVolume + askVolume;

      if (totalVolume === 0) {
        return { detected: false, score: 0 };
      }

      // Calculate imbalance
      const bidRatio = bidVolume / totalVolume;
      const askRatio = askVolume / totalVolume;
      const imbalance = Math.abs(bidRatio - askRatio);
      const side = bidRatio > askRatio ? 'BUY' : 'SELL';

      // Find large orders (walls)
      const minSizeUSD = this.config.thresholds.largeOrderThresholdUSD;
      const largeBids = this.findLargeOrders(orderBook.bids, currentPrice, minSizeUSD);
      const largeAsks = this.findLargeOrders(orderBook.asks, currentPrice, minSizeUSD);
      const totalLargeOrders = largeBids.length + largeAsks.length;

      // Check thresholds
      const imbalanceThreshold = this.config.thresholds.orderBookImbalance;
      const hasImbalance = Math.max(bidRatio, askRatio) >= imbalanceThreshold;
      const hasLargeOrders = totalLargeOrders > 0;

      const detected = hasImbalance || hasLargeOrders;

      // Calculate score
      let score = 0;

      // Score from imbalance (0-12 points)
      if (imbalance >= 0.5) {
        score += 12;
      } else if (imbalance >= 0.4) {
        score += 10;
      } else if (imbalance >= 0.3) {
        score += 8;
      } else if (imbalance >= 0.2) {
        score += 5;
      }

      // Score from large orders (0-8 points)
      if (totalLargeOrders >= 5) {
        score += 8;
      } else if (totalLargeOrders >= 3) {
        score += 6;
      } else if (totalLargeOrders >= 1) {
        score += 4;
      }

      score = Math.min(20, score); // Cap at 20

      return {
        detected,
        score,
        imbalance,
        side,
        bidRatio,
        askRatio,
        bidVolume,
        askVolume,
        largeBids,
        largeAsks,
        totalLargeOrders,
        summary: this.generateSummary(imbalance, side, totalLargeOrders)
      };
    } catch (error) {
      console.error('Order book analysis error:', error.message);
      return {
        detected: false,
        score: 0,
        error: error.message
      };
    }
  }

  /**
   * Calculate total volume from order book side
   */
  calculateVolume(orders, currentPrice) {
    return orders.reduce((sum, [price, quantity]) => {
      const p = parseFloat(price);
      const q = parseFloat(quantity);
      return sum + (p * q);
    }, 0);
  }

  /**
   * Find large orders (walls) in order book
   */
  findLargeOrders(orders, currentPrice, minSizeUSD) {
    const largeOrders = [];

    for (const [price, quantity] of orders) {
      const p = parseFloat(price);
      const q = parseFloat(quantity);
      const valueUSD = p * q;

      if (valueUSD >= minSizeUSD) {
        // Calculate distance from current price
        const distancePercent = ((p - currentPrice) / currentPrice) * 100;

        largeOrders.push({
          price: p,
          quantity: q,
          valueUSD,
          distancePercent
        });
      }
    }

    // Sort by value (largest first)
    return largeOrders.sort((a, b) => b.valueUSD - a.valueUSD);
  }

  /**
   * Generate human-readable summary
   */
  generateSummary(imbalance, side, largeOrders) {
    const parts = [];

    if (imbalance >= 0.3) {
      const pct = (imbalance * 100).toFixed(0);
      parts.push(`${pct}% ${side} imbalance`);
    }

    if (largeOrders > 0) {
      parts.push(`${largeOrders} large order${largeOrders > 1 ? 's' : ''}`);
    }

    return parts.length > 0 ? parts.join(', ') : 'Balanced order book';
  }
}
