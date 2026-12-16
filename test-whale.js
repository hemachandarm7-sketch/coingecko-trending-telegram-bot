/**
 * Quick test script for whale detection system
 * Tests Binance connection and basic functionality
 */

import { BinanceExchange } from './src/whale/exchanges/binance.js';
import config from './src/config-whale.js';

console.log('🧪 Testing Whale Detection System\n');

async function testBinanceConnection() {
  console.log('1️⃣ Testing Binance connection...');
  
  const binance = new BinanceExchange(config.exchanges.binance);
  
  try {
    // Test getting top pairs
    console.log('   Fetching top 5 pairs...');
    const pairs = await binance.getTopPairs(5);
    
    if (pairs.length > 0) {
      console.log(`   ✅ Success! Got ${pairs.length} pairs`);
      console.log('\n   Top pairs:');
      pairs.forEach((p, i) => {
        console.log(`   ${i + 1}. ${p.symbol}: $${(p.volumeUSD / 1e6).toFixed(2)}M volume`);
      });
      
      // Test analyzing first pair
      const testSymbol = pairs[0].symbol;
      console.log(`\n2️⃣ Testing metrics on ${testSymbol}...`);
      
      // Test volume data
      console.log('   📊 Fetching volume intervals...');
      const volumes = await binance.getVolumeIntervals(testSymbol, [5, 15, 60]);
      if (volumes) {
        console.log('   ✅ Volume data:');
        console.log(`      5m:  $${(volumes['5m'] / 1e3).toFixed(1)}K`);
        console.log(`      15m: $${(volumes['15m'] / 1e3).toFixed(1)}K`);
        console.log(`      60m: $${(volumes['60m'] / 1e6).toFixed(2)}M`);
      }
      
      // Test trades
      console.log('\n   📈 Fetching recent trades...');
      const trades = await binance.getRecentTrades(testSymbol, 100);
      if (trades.length > 0) {
        console.log(`   ✅ Got ${trades.length} recent trades`);
        
        const buyTrades = trades.filter(t => !t.isBuyerMaker).length;
        const sellTrades = trades.length - buyTrades;
        const buyPressure = ((buyTrades / trades.length) * 100).toFixed(1);
        
        console.log(`      Buy pressure: ${buyPressure}% (${buyTrades} buys, ${sellTrades} sells)`);
      }
      
      // Test order book
      console.log('\n   📖 Fetching order book...');
      const orderBook = await binance.getOrderBook(testSymbol, 20);
      if (orderBook.bids && orderBook.asks) {
        console.log(`   ✅ Order book:`);
        console.log(`      ${orderBook.bids.length} bids, ${orderBook.asks.length} asks`);
        
        const topBid = parseFloat(orderBook.bids[0][0]);
        const topAsk = parseFloat(orderBook.asks[0][0]);
        const spread = ((topAsk - topBid) / topBid * 100).toFixed(3);
        
        console.log(`      Spread: ${spread}%`);
      }
      
      // Test futures (may not be available)
      console.log('\n   🔮 Checking futures data...');
      const futures = await binance.getFuturesMetrics(testSymbol);
      if (futures) {
        console.log('   ✅ Futures available:');
        console.log(`      Open Interest: ${futures.openInterest.toFixed(2)}`);
        console.log(`      Funding Rate: ${(futures.fundingRate * 100).toFixed(4)}%`);
      } else {
        console.log('   ℹ️  No futures market for this pair');
      }
      
      console.log('\n✅ All tests passed!');
      console.log('\n📝 System is ready. Next steps:');
      console.log('   1. Set environment variables:');
      console.log('      - TELEGRAM_BOT_TOKEN');
      console.log('      - TELEGRAM_CHAT_ID');
      console.log('   2. Run: node src/run-whale.js');
      console.log('   3. For dry run: DRY_RUN=true node src/run-whale.js\n');
      
    } else {
      console.log('   ❌ No pairs returned');
    }
    
  } catch (error) {
    console.error('   ❌ Error:', error.message);
    console.error('\n   Stack:', error.stack);
  }
}

testBinanceConnection();
