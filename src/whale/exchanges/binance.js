/**
 * Binance Exchange Adapter
 * Implements spot and futures data collection from Binance
 */

import { BaseExchange } from './base.js';

export class BinanceExchange extends BaseExchange {
  constructor(config) {
    super(config);
    this.name = 'Binance';
    this.baseUrl = 'https://api.binance.com/api/v3';
    this.futuresUrl = 'https://fapi.binance.com/fapi/v1';
  }

  /**
   * Get top trading pairs by 24h volume
   */
  async getTopPairs(limit = 50) {
    try {
      const data = await this.request(`${this.baseUrl}/ticker/24hr`);
      
      return data
        .filter(t => t.symbol.endsWith('USDT') && parseFloat(t.quoteVolume) > 0)
        .sort((a, b) => parseFloat(b.quoteVolume) - parseFloat(a.quoteVolume))
        .slice(0, limit)
        .map(t => ({
          symbol: t.symbol,
          baseAsset: t.symbol.replace('USDT', ''),
          quoteAsset: 'USDT',
          volumeUSD: parseFloat(t.quoteVolume),
          priceChange24h: parseFloat(t.priceChangePercent),
          lastPrice: parseFloat(t.lastPrice),
          volume24h: parseFloat(t.volume)
        }));
    } catch (error) {
      console.error(`${this.name} getTopPairs error:`, error.message);
      return [];
    }
  }

  /**
   * Get 24h volume metrics for a symbol
   */
  async get24hVolume(symbol) {
    try {
      const data = await this.request(`${this.baseUrl}/ticker/24hr?symbol=${symbol}`);
      
      return {
        volume24h: parseFloat(data.volume),
        volumeUSD: parseFloat(data.quoteVolume),
        priceChange24h: parseFloat(data.priceChangePercent),
        lastPrice: parseFloat(data.lastPrice),
        highPrice: parseFloat(data.highPrice),
        lowPrice: parseFloat(data.lowPrice),
        trades: parseInt(data.count)
      };
    } catch (error) {
      console.error(`${this.name} get24hVolume error for ${symbol}:`, error.message);
      return null;
    }
  }

  /**
   * Get volume in specific time intervals using klines
   */
  async getVolumeIntervals(symbol, intervals = [5, 15, 60]) {
    const volumes = {};
    
    try {
      // Binance klines: [openTime, open, high, low, close, volume, closeTime, quoteVolume, trades, ...]
      for (const minutes of intervals) {
        const data = await this.request(
          `${this.baseUrl}/klines?symbol=${symbol}&interval=1m&limit=${minutes}`
        );
        
        // Sum quote asset volume (index 7)
        const totalVolume = data.reduce((sum, candle) => sum + parseFloat(candle[7]), 0);
        volumes[`${minutes}m`] = totalVolume;
      }
      
      return volumes;
    } catch (error) {
      console.error(`${this.name} getVolumeIntervals error for ${symbol}:`, error.message);
      return null;
    }
  }

  /**
   * Get recent trades to calculate buy/sell pressure
   */
  async getRecentTrades(symbol, limit = 1000) {
    try {
      const data = await this.request(`${this.baseUrl}/trades?symbol=${symbol}&limit=${limit}`);
      
      return data.map(t => ({
        price: parseFloat(t.price),
        quantity: parseFloat(t.qty),
        quoteQuantity: parseFloat(t.quoteQty),
        isBuyerMaker: t.isBuyerMaker, // true = sell order filled, false = buy order filled
        timestamp: t.time
      }));
    } catch (error) {
      console.error(`${this.name} getRecentTrades error for ${symbol}:`, error.message);
      return [];
    }
  }

  /**
   * Get order book depth
   */
  async getOrderBook(symbol, depth = 100) {
    try {
      const data = await this.request(`${this.baseUrl}/depth?symbol=${symbol}&limit=${depth}`);
      
      return {
        bids: data.bids, // [[price, quantity], ...]
        asks: data.asks,
        lastUpdateId: data.lastUpdateId
      };
    } catch (error) {
      console.error(`${this.name} getOrderBook error for ${symbol}:`, error.message);
      return { bids: [], asks: [] };
    }
  }

  /**
   * Get futures open interest and funding rate
   */
  async getFuturesMetrics(symbol) {
    try {
      // Some symbols might not have futures
      const [openInterest, premiumIndex] = await Promise.all([
        this.request(`${this.futuresUrl}/openInterest?symbol=${symbol}`).catch(() => null),
        this.request(`${this.futuresUrl}/premiumIndex?symbol=${symbol}`).catch(() => null)
      ]);

      if (!openInterest || !premiumIndex) {
        return null;
      }

      return {
        openInterest: parseFloat(openInterest.openInterest),
        openInterestValue: parseFloat(openInterest.openInterest) * parseFloat(premiumIndex.markPrice),
        fundingRate: parseFloat(premiumIndex.lastFundingRate),
        nextFundingTime: premiumIndex.nextFundingTime,
        markPrice: parseFloat(premiumIndex.markPrice),
        indexPrice: parseFloat(premiumIndex.indexPrice)
      };
    } catch (error) {
      // Futures not available for this symbol
      return null;
    }
  }

  /**
   * Get historical open interest to detect changes
   */
  async getOpenInterestHistory(symbol, limit = 30) {
    try {
      const data = await this.request(
        `${this.futuresUrl}/openInterest/hist?symbol=${symbol}&period=5m&limit=${limit}`
      );

      return data.map(d => ({
        timestamp: d.timestamp,
        openInterest: parseFloat(d.sumOpenInterest),
        openInterestValue: parseFloat(d.sumOpenInterestValue)
      }));
    } catch (error) {
      return null;
    }
  }

  /**
   * Get current market price
   */
  async getCurrentPrice(symbol) {
    try {
      const data = await this.request(`${this.baseUrl}/ticker/price?symbol=${symbol}`);
      return parseFloat(data.price);
    } catch (error) {
      console.error(`${this.name} getCurrentPrice error for ${symbol}:`, error.message);
      return 0;
    }
  }

  /**
   * Get aggregated trades (for detecting large single trades)
   */
  async getAggTrades(symbol, limit = 1000) {
    try {
      const data = await this.request(`${this.baseUrl}/aggTrades?symbol=${symbol}&limit=${limit}`);
      
      return data.map(t => ({
        price: parseFloat(t.p),
        quantity: parseFloat(t.q),
        timestamp: t.T,
        isBuyerMaker: t.m,
        tradeId: t.a
      }));
    } catch (error) {
      console.error(`${this.name} getAggTrades error for ${symbol}:`, error.message);
      return [];
    }
  }
}
