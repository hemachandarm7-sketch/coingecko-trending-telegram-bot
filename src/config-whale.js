/**
 * Whale Scanner Configuration
 * Environment variables for whale detection system
 */

export default {
  // Telegram (reuses existing bot token)
  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN || '',
    chatId: process.env.TELEGRAM_CHAT_ID || '',
    logChannelId: process.env.TELEGRAM_LOG_CHANNEL_ID || '' // Private channel for signal logging
  },

  // Exchange API Keys (optional - public endpoints work without keys)
  exchanges: {
    binance: {
      apiKey: process.env.BINANCE_API_KEY || '',
      apiSecret: process.env.BINANCE_API_SECRET || '',
      enabled: true
    },
    bybit: {
      apiKey: process.env.BYBIT_API_KEY || '',
      apiSecret: process.env.BYBIT_API_SECRET || '',
      enabled: true
    },
    okx: {
      apiKey: process.env.OKX_API_KEY || '',
      apiSecret: process.env.OKX_API_SECRET || '',
      passphrase: process.env.OKX_PASSPHRASE || '',
      enabled: true
    },
    gateio: {
      apiKey: process.env.GATEIO_API_KEY || '',
      apiSecret: process.env.GATEIO_API_SECRET || '',
      enabled: true
    },
    kucoin: {
      apiKey: process.env.KUCOIN_API_KEY || '',
      apiSecret: process.env.KUCOIN_API_SECRET || '',
      passphrase: process.env.KUCOIN_PASSPHRASE || '',
      enabled: true
    }
  },

  // Detection thresholds
  thresholds: {
    // Volume metrics
    volumeSpikeMultiplier: 2.0,        // 2x average = spike (LOWERED FOR TESTING)
    volumeAccelerationMinutes: 15,     // Check 15min acceleration
    minVolumeUSD: 50000,               // $50K minimum volume (LOWERED FOR TESTING)
    
    // Buy/Sell pressure
    buyPressureRatio: 0.60,            // >60% buys = strong buying (LOWERED FOR TESTING)
    sellPressureRatio: 0.60,           // >60% sells = strong selling (LOWERED FOR TESTING)
    
    // Order book
    orderBookImbalance: 0.60,          // >60% one side = imbalance
    largeOrderThresholdUSD: 50000,     // $50K+ = large order
    
    // Large transactions
    whaleTradeMinUSD: 100000,          // $100K+ = whale trade
    whaleTradeWindow: 60,              // Track 60min window
    
    // Futures / Open Interest
    oiChangePercent: 20,               // >20% OI change significant
    fundingRateExtreme: 0.001,         // >0.1% funding = extreme
    
    // Market cap filter (optional)
    maxMarketCapUSD: 100000000,        // $100M max cap (or null for all)
    minMarketCapUSD: 1000000,          // $1M min cap
    
    // Scoring
    minAlertScore: 50,                 // Minimum 50/100 to alert (LOWERED FOR TESTING)
    criticalScore: 80                  // 80+ = CRITICAL alert
  },

  // Scanner settings
  scanner: {
    intervalSeconds: 60,               // Scan every 60 seconds
    tokensPerScan: 50,                 // Check top 50 tokens per exchange
    exchangeTimeout: 10000,            // 10s timeout per exchange
    maxConcurrent: 5,                  // Max 5 exchanges concurrently
    cooldownMinutes: 60,               // Don't re-alert same token for 60min
    historicalWindowHours: 24          // Keep 24h signal history
  },

  // State persistence
  state: {
    directory: '.whale-state',
    seenSignalsFile: 'seen-signals.json',
    metricsHistoryFile: 'metrics-history.json'
  },

  // CoinGecko fallback (for market cap data)
  coingecko: {
    apiUrl: 'https://api.coingecko.com/api/v3',
    rateLimit: 50,                     // Calls per minute
    timeout: 10000
  },

  // Feature flags
  features: {
    enableVolumeDetection: true,
    enablePressureDetection: true,
    enableOrderBookDetection: true,
    enableLargeTradeDetection: true,
    enableFuturesDetection: true,
    enableSignalLogging: true,         // Log signals to Telegram channel
    enableOutcomeTracking: true,       // Track prediction outcomes
    sendTestAlerts: process.env.DRY_RUN === 'true'
  },

  // Outcome tracking
  tracking: {
    checkIntervals: [15, 60, 240, 1440], // Check after 15min, 1h, 4h, 24h
    successThreshold: 5.0,              // >5% price move = successful prediction
    trackDuration: 1440                 // Track for 24 hours
  }
};
