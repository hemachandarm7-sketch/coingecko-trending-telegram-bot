/**
 * Binance Exchange Adapter - CCXT Version
 * Uses ccxt library to bypass geo-blocking issues
 */

import ccxt from 'ccxt';
import { BaseExchange } from './base.js';

export class BinanceExchange extends BaseExchange {
  constructor(config) {
    super(config);
    this.name = 'Binance';
    
    // Use ccxt instead of direct API calls
    this.exchange = new ccxt.binance({
      enableRateLimit: true,
      options: {
        defaultType: 'spot'
      }
    });
  }

  /**
   * Get top trading pairs by 24h volume
   */
  async getTopPairs(limit = 50) {
    try {
      // Load markets first
      await this.exchange.loadMarkets();
      
      // Get all tickers
      const tickers = await this.exchange.fetchTickers();
      
      // Filter USDT pairs and sort by volume
      const usdtPairs = Object.entries(tickers)
        .filter(([symbol, ticker]) => 
          symbol.endsWith('/USDT') && 
          ticker.quoteVolume > 0
        )
        .sort((a, b) => b[1].quoteVolume - a[1].quoteVolume)
        .slice(0, limit)
        .map(([symbol, ticker]) => ({
          symbol: symbol.replace('/', ''),
          baseAsset: ticker.base,
          quoteAsset: ticker.quote,
          volumeUSD: ticker.quoteVolume,
          priceChange24h: ticker.percentage || 0,
          lastPrice: ticker.last,
          volume24h: ticker.baseVolume
        }));
      
      return usdtPairs;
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
      // Convert BTCUSDT to BTC/USDT format
      const ccxtSymbol = symbol.includes('/') ? symbol : 
        symbol.replace('USDT', '/USDT');
      
      const ticker = await this.exchange.fetchTicker(ccxtSymbol);
      
      return {
        volume24h: ticker.baseVolume,
        volumeUSD: ticker.quoteVolume,
        priceChange24h: ticker.percentage || 0,
        lastPrice: ticker.last,
        highPrice: ticker.high,
        lowPrice: ticker.low,
        trades: 0 // ccxt doesn't provide trade count in ticker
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
      const ccxtSymbol = symbol.includes('/') ? symbol : 
        symbol.replace('USDT', '/USDT');
      
      for (const minutes of intervals) {
        const ohlcv = await this.exchange.fetchOHLCV(
          ccxtSymbol, 
          '1m', 
          undefined, 
          minutes
        );
        
        // Sum quote volume (index 5 in ccxt ohlcv)
        const totalVolume = ohlcv.reduce((sum, candle) => {
          // candle = [timestamp, open, high, low, close, volume]
          // Calculate quote volume as close * volume
          return sum + (candle[4] * candle[5]);
        }, 0);
        
        volumes[`${minutes}m`] = totalVolume;
      }
      
      return volumes;
    } catch (error) {
      console.error(`${this.name} getVolumeIntervals error for ${symbol}:`, error.message);
      return {};
    }
  }

  /**
   * Get recent trades
   */
  async getRecentTrades(symbol, limit = 1000) {
    try {
      const ccxtSymbol = symbol.includes('/') ? symbol : 
        symbol.replace('USDT', '/USDT');
      
      const trades = await this.exchange.fetchTrades(ccxtSymbol, undefined, limit);
      
      return trades.map(trade => ({
        price: trade.price,
        quantity: trade.amount,
        isBuyerMaker: trade.side === 'sell', // If seller is maker, buyer is taker
        timestamp: trade.timestamp
      }));
    } catch (error) {
      console.error(`${this.name} getRecentTrades error for ${symbol}:`, error.message);
      return [];
    }
  }

  /**
   * Get order book
   */
  async getOrderBook(symbol, depth = 100) {
    try {
      const ccxtSymbol = symbol.includes('/') ? symbol : 
        symbol.replace('USDT', '/USDT');
      
      const orderBook = await this.exchange.fetchOrderBook(ccxtSymbol, depth);
      
      return {
        bids: orderBook.bids.map(bid => [bid[0].toString(), bid[1].toString()]),
        asks: orderBook.asks.map(ask => [ask[0].toString(), ask[1].toString()])
      };
    } catch (error) {
      console.error(`${this.name} getOrderBook error for ${symbol}:`, error.message);
      return { bids: [], asks: [] };
    }
  }

  /**
   * Get futures metrics
   */
  async getFuturesMetrics(symbol) {
    try {
      const ccxtSymbol = symbol.includes('/') ? symbol : 
        symbol.replace('USDT', '/USDT');
      
      // Switch to futures
      this.exchange.options.defaultType = 'future';
      
      const fundingRate = await this.exchange.fetchFundingRate(ccxtSymbol);
      
      // Reset to spot
      this.exchange.options.defaultType = 'spot';
      
      return {
        fundingRate: fundingRate.fundingRate,
        markPrice: fundingRate.markPrice,
        openInterest: 0 // Would need separate call
      };
    } catch (error) {
      this.exchange.options.defaultType = 'spot'; // Reset on error
      return null;
    }
  }
}
