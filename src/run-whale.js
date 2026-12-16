/**
 * Whale Scanner Runner
 * Main entry point for whale detection system
 */

import config from './config-whale.js';
import { BinanceExchange } from './whale/exchanges/binance.js';
import { BybitExchange } from './whale/exchanges/bybit.js';
import { WhaleDetector } from './whale/detector.js';
import { formatWhaleAlert } from './whale/formatter.js';

/**
 * Send Telegram message
 * Reuses the existing bot's Telegram function
 */
async function sendTelegramMessage(chatId, message) {
  const url = `https://api.telegram.org/bot${config.telegram.botToken}/sendMessage`;
  
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: message,
      parse_mode: 'Markdown',
      disable_web_page_preview: true
    })
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Telegram API error: ${error}`);
  }

  return await response.json();
}

/**
 * Main whale scanner function
 */
export async function runWhaleScanner() {
  console.log('═══════════════════════════════════════════════');
  console.log('🐋 WHALE DETECTION SYSTEM');
  console.log('═══════════════════════════════════════════════');
  console.log(`Started: ${new Date().toISOString()}`);
  console.log(`Mode: ${config.features.sendTestAlerts ? 'DRY RUN' : 'LIVE'}`);
  console.log('');

  try {
    // Validate configuration
    if (!config.telegram.botToken || !config.telegram.chatId) {
      throw new Error('Missing Telegram configuration (TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID)');
    }

    // Initialize exchanges
    const exchanges = [];
    
    if (config.exchanges.binance.enabled) {
      exchanges.push(new BinanceExchange(config.exchanges.binance));
      console.log('✅ Binance exchange enabled');
    }

    // Add other exchanges here when implemented
    if (config.exchanges.bybit.enabled) {
      exchanges.push(new BybitExchange(config.exchanges.bybit));
      console.log('✅ Bybit exchange enabled');
    }

    if (exchanges.length === 0) {
      throw new Error('No exchanges enabled');
    }

    console.log(`\nMonitoring ${exchanges.length} exchange(s)\n`);

    // Create detector
    const detector = new WhaleDetector(config, exchanges);

    // Run scan
    const signals = await detector.scan();

    // Send alerts
    if (signals.length === 0) {
      console.log('ℹ️  No whale signals detected this scan\n');
    } else {
      console.log(`\n📨 Sending ${signals.length} alert(s)...\n`);

      for (const signal of signals) {
        const message = formatWhaleAlert(signal);

        if (config.features.sendTestAlerts) {
          console.log('─'.repeat(50));
          console.log('DRY RUN - Would send this message:');
          console.log('─'.repeat(50));
          console.log(message);
          console.log('─'.repeat(50));
          console.log('');
        } else {
          try {
            await sendTelegramMessage(config.telegram.chatId, message);
            console.log(`✅ Sent alert: ${signal.exchange} ${signal.symbol} [Score: ${signal.score.total}]`);
          } catch (error) {
            console.error(`❌ Failed to send alert for ${signal.symbol}:`, error.message);
          }
        }
      }
    }

    // Summary
    console.log('═══════════════════════════════════════════════');
    console.log('✅ Scan Complete');
    console.log(`Signals Found: ${signals.length}`);
    console.log(`Completed: ${new Date().toISOString()}`);
    console.log('═══════════════════════════════════════════════\n');

    return {
      success: true,
      signalsFound: signals.length,
      signals: signals.map(s => ({
        exchange: s.exchange,
        symbol: s.symbol,
        score: s.score.total,
        grade: s.score.grade
      }))
    };

  } catch (error) {
    console.error('\n❌ ERROR:', error.message);
    console.error(error.stack);
    console.log('');
    
    return {
      success: false,
      error: error.message
    };
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runWhaleScanner()
    .then(result => {
      process.exit(result.success ? 0 : 1);
    })
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}
