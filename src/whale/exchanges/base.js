/**
 * Base Exchange Adapter
 * Abstract interface that all exchange implementations must follow
 */

export class BaseExchange {
  constructor(config) {
    this.name = 'base';
    this.config = config;
    this.rateLimiter = this.createRateLimiter();
  }

  /**
   * Create a simple rate limiter
   * @returns {Object} Rate limiter with check() method
   */
  createRateLimiter() {
    const calls = [];
    const maxCalls = 50;
    const windowMs = 60000; // 1 minute

    return {
      async check() {
        const now = Date.now();
        // Remove calls outside window
        while (calls.length > 0 && calls[0] < now - windowMs) {
          calls.shift();
        }
        // Check limit
        if (calls.length >= maxCalls) {
          const waitMs = calls[0] + windowMs - now;
          await new Promise(resolve => setTimeout(resolve, waitMs));
        }
        calls.push(now);
      }
    };
  }

  /**
   * Get top trading pairs by volume
   * @param {number} limit - Number of pairs to return
   * @returns {Promise<Array>} Array of {symbol, baseAsset, quoteAsset, volumeUSD}
   */
  async getTopPairs(limit = 50) {
    throw new Error('getTopPairs() must be implemented by subclass');
  }

  /**
   * Get current 24h volume metrics
   * @param {string} symbol - Trading pair symbol
   * @returns {Promise<Object>} {volume24h, volumeUSD, priceChange24h}
   */
  async get24hVolume(symbol) {
    throw new Error('get24hVolume() must be implemented by subclass');
  }

  /**
   * Get recent volume in time windows (for acceleration detection)
   * @param {string} symbol - Trading pair symbol
   * @param {number[]} intervals - Array of minute intervals [5, 15, 60]
   * @returns {Promise<Object>} {5m: volumeUSD, 15m: volumeUSD, 60m: volumeUSD}
   */
  async getVolumeIntervals(symbol, intervals = [5, 15, 60]) {
    throw new Error('getVolumeIntervals() must be implemented by subclass');
  }

  /**
   * Get recent trades to calculate buy/sell pressure
   * @param {string} symbol - Trading pair symbol
   * @param {number} limit - Number of recent trades
   * @returns {Promise<Array>} Array of {price, quantity, isBuyerMaker, timestamp}
   */
  async getRecentTrades(symbol, limit = 1000) {
    throw new Error('getRecentTrades() must be implemented by subclass');
  }

  /**
   * Get order book depth
   * @param {string} symbol - Trading pair symbol
   * @param {number} depth - Number of levels
   * @returns {Promise<Object>} {bids: [[price, quantity]], asks: [[price, quantity]]}
   */
  async getOrderBook(symbol, depth = 100) {
    throw new Error('getOrderBook() must be implemented by subclass');
  }

  /**
   * Get large orders from order book
   * @param {string} symbol - Trading pair symbol
   * @param {number} minSizeUSD - Minimum order size in USD
   * @returns {Promise<Object>} {largeBids: Array, largeAsks: Array}
   */
  async getLargeOrders(symbol, minSizeUSD = 50000) {
    const orderBook = await this.getOrderBook(symbol, 100);
    const currentPrice = await this.getCurrentPrice(symbol);
    
    const largeAsks = orderBook.asks
      .filter(([price, qty]) => parseFloat(price) * parseFloat(qty) >= minSizeUSD)
      .map(([price, qty]) => ({
        price: parseFloat(price),
        quantity: parseFloat(qty),
        valueUSD: parseFloat(price) * parseFloat(qty)
      }));

    const largeBids = orderBook.bids
      .filter(([price, qty]) => parseFloat(price) * parseFloat(qty) >= minSizeUSD)
      .map(([price, qty]) => ({
        price: parseFloat(price),
        quantity: parseFloat(qty),
        valueUSD: parseFloat(price) * parseFloat(qty)
      }));

    return { largeAsks, largeBids };
  }

  /**
   * Get futures open interest (if supported)
   * @param {string} symbol - Trading pair symbol
   * @returns {Promise<Object>} {openInterest, fundingRate, markPrice}
   */
  async getFuturesMetrics(symbol) {
    // Default: not supported
    return null;
  }

  /**
   * Get current market price
   * @param {string} symbol - Trading pair symbol
   * @returns {Promise<number>} Current price
   */
  async getCurrentPrice(symbol) {
    const ticker = await this.get24hVolume(symbol);
    return ticker.lastPrice || 0;
  }

  /**
   * Normalize symbol format (e.g., BTC/USDT -> BTCUSDT)
   * @param {string} symbol - Symbol in any format
   * @returns {string} Normalized symbol for this exchange
   */
  normalizeSymbol(symbol) {
    return symbol.replace(/[\/\-_]/g, '').toUpperCase();
  }

  /**
   * Check if exchange is enabled
   * @returns {boolean}
   */
  isEnabled() {
    return this.config?.enabled === true;
  }

  /**
   * Make HTTP request with rate limiting
   * @param {string} url - Full URL
   * @param {Object} options - Fetch options
   * @returns {Promise<Object>} JSON response
   */
  async request(url, options = {}) {
    await this.rateLimiter.check();
    
    const response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      }
    });

    if (!response.ok) {
      throw new Error(`${this.name} API error: ${response.status} ${response.statusText}`);
    }

    return await response.json();
  }
}
