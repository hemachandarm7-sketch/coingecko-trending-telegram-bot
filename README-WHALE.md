# Crypto Whale Detection Telegram Bot

## Overview

A sophisticated whale detection system that monitors cryptocurrency exchanges in real-time to predict price movements **before** they happen. Unlike reactive bots that alert after a 5-10% move, this system detects whale accumulation and distribution patterns as they occur.

## 🎯 What It Does

**Predictive vs Reactive:**
- **Your Old Bot:** Alerts AFTER 5-10% price change (reactive)
- **This System:** Detects whale activity BEFORE the price moves (predictive)

**Example Timeline:**
```
09:00 - Token at $0.10
09:15 - 🐋 WHALE ALERT: Score 75/100
        - Volume spike 4.2x
        - 68% buy pressure
        - 2 large buy walls
        → You can enter at $0.10

10:00 - Price at $0.115 (+15%)
        → You caught the move BEFORE it happened!
```

## 🔍 Detection Signals

The system uses 5 metrics (100-point scoring):

### 1. Volume Analysis (25 points)
- **Volume Spike:** Detects 3x+ volume increases
- **Acceleration:** Tracks increasing volume over time
- **Threshold:** Minimum $100K volume to avoid noise

### 2. Buy/Sell Pressure (20 points)
- Analyzes last 1000 trades
- Identifies directional bias (>65% one side = signal)
- Detects market maker vs taker flow

### 3. Order Book Analysis (20 points)
- **Imbalance:** Detects bid/ask imbalance (>60%)
- **Walls:** Identifies large orders ($50K+)
- **Support/Resistance:** Whale positioning

### 4. Large Trades (20 points)
- Tracks individual $100K+ transactions
- Counts whale entries in 60-minute window
- Identifies institutional activity

### 5. Futures Metrics (15 points)
- **Open Interest:** Detects 20%+ changes
- **Funding Rate:** Extreme rates (>0.1%)
- **Smart Money:** Leveraged position tracking

## 📦 Project Structure

```
src/
├── config-whale.js              # Configuration & thresholds
├── run-whale.js                 # Main orchestrator
└── whale/
    ├── exchanges/
    │   ├── base.js             # Exchange interface
    │   └── binance.js          # Binance implementation
    ├── metrics/
    │   ├── volume.js           # Volume spike & acceleration
    │   ├── pressure.js         # Buy/sell pressure
    │   ├── orderbook.js        # Order book analysis
    │   ├── trades.js           # Large trade detection
    │   └── futures.js          # Futures monitoring
    ├── detector.js             # Main detection engine
    ├── scoring.js              # 100-point scoring system
    └── formatter.js            # Telegram message formatter
```

## 🚀 Setup

### 1. Prerequisites
- Node.js 20+
- Telegram Bot Token
- Telegram Chat ID

### 2. Environment Variables

Create `.env` file or set these:

```bash
# Required
TELEGRAM_BOT_TOKEN=your_bot_token_here
TELEGRAM_CHAT_ID=your_chat_id_here

# Optional (for higher rate limits)
BINANCE_API_KEY=your_binance_key
BINANCE_API_SECRET=your_binance_secret

# Testing
DRY_RUN=true  # Set to true for testing without sending alerts
```

### 3. Installation

```bash
cd telegram-whale-bot
npm install  # (no external dependencies needed - uses Node.js built-ins)
```

### 4. Test the System

```bash
# Test Binance connection and metrics
node test-whale.js

# Run dry run (no alerts sent)
DRY_RUN=true node src/run-whale.js

# Run live
node src/run-whale.js
```

## 📊 Configuration

Edit `src/config-whale.js` to tune detection thresholds:

```javascript
thresholds: {
  volumeSpikeMultiplier: 3.0,    // 3x average = spike
  buyPressureRatio: 0.65,        // >65% buys = strong
  whaleTradeMinUSD: 100000,      // $100K+ = whale trade
  minAlertScore: 60,             // Minimum 60/100 to alert
  criticalScore: 80              // 80+ = CRITICAL
}
```

**Tuning Guide:**
- **Too many alerts?** Raise `minAlertScore` to 70
- **Missing signals?** Lower `volumeSpikeMultiplier` to 2.5
- **Different market cap?** Adjust `maxMarketCapUSD`

## 📱 Alert Format

```
🐋 WHALE ALERT [A] 🐋

Token: PEPE/USDT
Exchange: Binance
Score: 85/100 (HIGH confidence)

🎯 Signals Detected:
Volume: 25/25 ██████████
  └─ 4.3x spike, 3.2x acceleration
Pressure: 15/20 ████████
  └─ BUY 72.4%
Order Book: 20/20 ██████████
  └─ 40% imbalance, 3 walls
Whale Trades: 20/20 ██████████
  └─ 2 trades ($1.45M)
Futures: 5/15 ███
  └─ OI +28.5%, FR 0.12%

📊 Market Data:
Price: $0.000012
24h Change: +18.42%
24h Volume: $145.23M

⚡ Key Highlights:
• Volume spike: 4.3x average
• Strong BUY pressure: 72.4%
• 3 large buy walls detected
• 2 whale trades ($1.45M total)
• Open interest surged 29%

Detected: Dec 16, 02:15:30 PM
```

## 🤖 GitHub Actions Setup

### Option 1: Workflow Dispatch (Manual Trigger)

```yaml
name: Whale Scanner

on:
  workflow_dispatch:  # Manual trigger from Actions tab

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - name: Run whale scanner
        env:
          TELEGRAM_BOT_TOKEN: ${{ secrets.TELEGRAM_BOT_TOKEN }}
          TELEGRAM_CHAT_ID: ${{ secrets.TELEGRAM_CHAT_ID }}
        run: node src/run-whale.js
```

### Option 2: Cron-Job.org Webhook (Every 1 Minute)

1. Create webhook workflow:

```yaml
name: Whale Scanner

on:
  repository_dispatch:
    types: [whale-scan]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - name: Run whale scanner
        env:
          TELEGRAM_BOT_TOKEN: ${{ secrets.TELEGRAM_BOT_TOKEN }}
          TELEGRAM_CHAT_ID: ${{ secrets.TELEGRAM_CHAT_ID }}
        run: node src/run-whale.js
```

2. Get GitHub Personal Access Token with `repo` scope

3. Create cron-job.org job:
   - **URL:** `https://api.github.com/repos/YOUR_USERNAME/YOUR_REPO/dispatches`
   - **Method:** POST
   - **Headers:**
     - `Authorization: token YOUR_GITHUB_TOKEN`
     - `Content-Type: application/json`
   - **Body:** `{"event_type":"whale-scan"}`
   - **Schedule:** Every 1 minute

## 🎛️ Feature Flags

Disable specific metrics if needed:

```javascript
features: {
  enableVolumeDetection: true,      // Volume spike & acceleration
  enablePressureDetection: true,    // Buy/sell pressure
  enableOrderBookDetection: true,   // Order book walls
  enableLargeTradeDetection: true,  // Whale trades
  enableFuturesDetection: true,     // Open interest & funding
  sendTestAlerts: false             // DRY_RUN mode
}
```

## 📈 Scoring System

**How signals are scored:**

| Metric | Max Points | Grade Threshold |
|--------|-----------|-----------------|
| Volume | 25 | 15 for 5x+ spike |
| Pressure | 20 | 20 for 80%+ |
| Order Book | 20 | 12 for 50%+ imbalance |
| Large Trades | 20 | 20 for 5+ trades |
| Futures | 15 | 10 for 50%+ OI change |
| **Total** | **100** | **60 to alert** |

**Grades:**
- **S:** 90-100 (Extreme whale activity)
- **A:** 80-89 (Critical - very strong)
- **B:** 70-79 (Strong signal)
- **C:** 60-69 (Moderate signal)
- **D/F:** <60 (No alert sent)

**Confidence Levels:**
- **HIGH:** 4+ metrics triggered
- **MEDIUM:** 2-3 metrics triggered
- **LOW:** 1-2 metrics triggered

## 🔧 Troubleshooting

### No signals detected
- **Check configuration:** Thresholds might be too strict
- **Verify exchanges:** Run `node test-whale.js`
- **Market conditions:** Low volatility = fewer signals

### Too many alerts
- **Raise threshold:** Increase `minAlertScore` to 70-75
- **Stricter metrics:** Increase `volumeSpikeMultiplier` to 4.0
- **Enable cooldown:** Already set to 60 minutes

### API rate limits
- **Add API keys:** Set exchange API credentials for higher limits
- **Reduce scan size:** Lower `tokensPerScan` from 50 to 30
- **Increase interval:** Scan every 2-3 minutes instead of 1

## 🌟 Future Enhancements

Ready to add (see `WHALE_DETECTION_IMPLEMENTATION.md`):

- [ ] Bybit exchange adapter
- [ ] OKX exchange adapter
- [ ] Gate.io exchange adapter
- [ ] KuCoin exchange adapter
- [ ] State persistence (avoid re-alerts after deploys)
- [ ] CoinGecko market cap filtering
- [ ] Historical signal tracking
- [ ] Multi-exchange confirmation bonus

## 📝 Development Status

✅ **Complete:**
- Configuration system
- Binance exchange adapter
- All 5 metric analyzers
- 100-point scoring system
- Whale detection engine
- Telegram formatter
- Test script

⏳ **Remaining:**
- Additional exchange adapters (optional)
- State persistence between runs (optional)
- Market cap filtering via CoinGecko (optional)

**Current Status:** Fully functional with Binance (covers ~40% of crypto volume)

## 📄 License

MIT

## 🤝 Contributing

This is a private bot. See `WHALE_DETECTION_IMPLEMENTATION.md` for architecture details.

---

**⚠️ Disclaimer:** This bot detects whale activity patterns but does NOT provide financial advice. Always do your own research. Cryptocurrency trading carries significant risk.
