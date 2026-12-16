# Quick Commands Reference

## 🚀 Setup (One Time)

```bash
# 1. Navigate to project
cd telegram-whale-bot

# 2. Set environment variables (choose one method)

# Method A: Create .env file
cat > .env << EOF
TELEGRAM_BOT_TOKEN=your_bot_token_here
TELEGRAM_CHAT_ID=your_chat_id_here
EOF

# Method B: Export in terminal
export TELEGRAM_BOT_TOKEN="your_bot_token_here"
export TELEGRAM_CHAT_ID="your_chat_id_here"

# Method C: Windows PowerShell
$env:TELEGRAM_BOT_TOKEN="your_bot_token_here"
$env:TELEGRAM_CHAT_ID="your_chat_id_here"
```

## 🧪 Testing

```bash
# Test Binance connection and APIs
node test-whale.js

# Dry run (no alerts sent, prints to console)
DRY_RUN=true node src/run-whale.js

# Windows PowerShell
$env:DRY_RUN="true"; node src/run-whale.js
```

## ▶️ Run Live

```bash
# Single scan
node src/run-whale.js

# With logging
node src/run-whale.js 2>&1 | tee logs/whale-$(date +%Y%m%d-%H%M%S).log
```

## ⏰ Automated Running

### Linux/Mac Cron

```bash
# Edit crontab
crontab -e

# Add this line (runs every 1 minute)
* * * * * cd /path/to/telegram-whale-bot && node src/run-whale.js >> logs/whale.log 2>&1
```

### Windows Task Scheduler

```powershell
# Create scheduled task (PowerShell as admin)
$action = New-ScheduledTaskAction -Execute "node" -Argument "src/run-whale.js" -WorkingDirectory "C:\path\to\telegram-whale-bot"
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 1) -RepetitionDuration ([TimeSpan]::MaxValue)
Register-ScheduledTask -Action $action -Trigger $trigger -TaskName "WhaleDetector" -Description "Crypto whale detection scanner"
```

## ⚙️ Configuration

```bash
# Edit thresholds
nano src/config-whale.js

# Key settings to adjust:
# - minAlertScore: 60 (raise to 70 if too noisy)
# - volumeSpikeMultiplier: 3.0 (raise to 4.0 for fewer alerts)
# - cooldownMinutes: 60 (increase to reduce frequency)
```

## 📊 Check Results

```bash
# View recent logs
tail -f logs/whale.log

# Count alerts sent today
grep "Sent alert" logs/whale.log | wc -l

# Show highest scoring signals
grep "Score:" logs/whale.log | sort -t: -k3 -nr | head -10
```

## 🛠️ Troubleshooting

```bash
# Check Node.js version (needs 20+)
node --version

# Test Telegram bot token
curl "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getMe"

# Test API connection
node -e "import('./src/whale/exchanges/binance.js').then(m => new m.BinanceExchange({enabled:true}).getTopPairs(5).then(console.log))"

# View full error stack
node src/run-whale.js 2>&1 | grep -A 10 "ERROR"
```

## 🔧 Quick Fixes

### "No signals detected"
```bash
# Lower threshold temporarily
sed -i 's/minAlertScore: 60/minAlertScore: 50/' src/config-whale.js
node src/run-whale.js
```

### "Too many alerts"
```bash
# Raise threshold
sed -i 's/minAlertScore: 60/minAlertScore: 70/' src/config-whale.js
```

### "Telegram API error"
```bash
# Verify credentials
echo "Bot Token: $TELEGRAM_BOT_TOKEN"
echo "Chat ID: $TELEGRAM_CHAT_ID"

# Test send
curl -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
  -H "Content-Type: application/json" \
  -d "{\"chat_id\":\"${TELEGRAM_CHAT_ID}\",\"text\":\"Test from whale bot\"}"
```

### "Rate limit error"
```bash
# Add Binance API keys to .env
echo "BINANCE_API_KEY=your_key" >> .env
echo "BINANCE_API_SECRET=your_secret" >> .env
```

## 📱 Telegram Setup

### Get Bot Token
1. Message [@BotFather](https://t.me/BotFather) on Telegram
2. Send `/newbot`
3. Follow prompts
4. Copy the token

### Get Chat ID
```bash
# Method 1: Send message to bot, then check:
curl "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getUpdates"

# Method 2: Use @userinfobot on Telegram
# Start chat with @userinfobot and it will show your ID
```

## 🎯 Common Workflows

### First Time Setup
```bash
cd telegram-whale-bot
export TELEGRAM_BOT_TOKEN="..."
export TELEGRAM_CHAT_ID="..."
node test-whale.js                    # Verify connection
DRY_RUN=true node src/run-whale.js   # Test scan
node src/run-whale.js                 # Run live
```

### Daily Monitoring
```bash
# Check if running
ps aux | grep "run-whale.js"

# View recent activity
tail -20 logs/whale.log

# Count signals today
grep "$(date +%Y-%m-%d)" logs/whale.log | grep "Sent alert" | wc -l
```

### Performance Tuning
```bash
# 1. Run dry run, observe signal count
DRY_RUN=true node src/run-whale.js

# 2. If too many signals (>10):
#    - Edit config, raise minAlertScore to 70
#    - Edit config, raise volumeSpikeMultiplier to 4.0

# 3. If too few signals (<2):
#    - Edit config, lower minAlertScore to 55
#    - Edit config, lower volumeSpikeMultiplier to 2.5

# 4. Test again
DRY_RUN=true node src/run-whale.js
```

## 📂 File Locations

```
telegram-whale-bot/
├── src/run-whale.js         ← Main entry point
├── src/config-whale.js      ← All settings here
├── test-whale.js            ← Connection test
├── README.md                ← Full documentation
├── QUICK_COMMANDS.md        ← This file
└── logs/                    ← Create for logging
    └── whale.log
```

## 🎓 Examples

### Single Manual Scan
```bash
node src/run-whale.js
```

### Scan with Full Logging
```bash
mkdir -p logs
node src/run-whale.js 2>&1 | tee logs/whale-$(date +%Y%m%d-%H%M%S).log
```

### Test Without Alerts
```bash
DRY_RUN=true node src/run-whale.js | grep "Score:"
```

### Monitor Live
```bash
# Terminal 1: Run scanner
while true; do node src/run-whale.js; sleep 60; done

# Terminal 2: Watch logs
tail -f logs/whale.log
```

---

## 🆘 Emergency Stop

```bash
# Kill all running instances
pkill -f "run-whale.js"

# Stop cron job
crontab -e  # Comment out the whale scanner line

# Windows: Disable scheduled task
Disable-ScheduledTask -TaskName "WhaleDetector"
```

---

**📌 Bookmark this file for quick reference!**
