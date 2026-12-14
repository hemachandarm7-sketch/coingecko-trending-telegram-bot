# CoinGecko trending → Telegram alerts

Every 5 minutes this checks CoinGecko's **trending tokens** and sends a Telegram message for any with a
**market cap under $30 million**:

```
🔥 New trending tokens

Name: Tiny Coin (TINY)
Volume: $1.23M
Market cap: $5.00M
24h change: +45.68%
```

It uses CoinGecko's official API (not page scraping, which breaks easily). Runs free on GitHub Actions — no server.

## Set it up (about 3 minutes, works from a phone)

1. In this repo open **Settings → Secrets and variables → Actions → New repository secret** and add these three
   (names must match exactly):

   | Secret | What it is |
   |---|---|
   | `TELEGRAM_BOT_TOKEN` | Your bot's token from @BotFather |
   | `TELEGRAM_CHAT_ID` | Your chat / group / channel id |
   | `COINGECKO_API_KEY` | Your CoinGecko API key |

   Do not put these in code, issues or chat. If one was ever shared publicly, regenerate it.
2. Message your bot once (or add it to the group/channel) so Telegram lets it write to that chat.
3. **Actions → Trending token alerts → Run workflow**. Tick *dry run* first to see the message in the log
   without sending, then run it again unticked to send a real one.

After that it runs by itself every 5 minutes.

## Optional settings
Add under **Settings → Secrets and variables → Actions → Variables** (not secrets):

| Variable | Default | Meaning |
|---|---|---|
| `COINGECKO_PLAN` | `demo` | Set to `pro` if your key is a paid (Pro) key — it uses a different host/header |
| `MAX_MARKET_CAP` | `30000000` | Alert only for tokens strictly **below** this USD market cap |
| `REALERT_HOURS` | `24` | Don't repeat the same token within this many hours. `0` = alert every run |

Tokens that CoinGecko lists with no market cap are skipped (can't confirm they're under the limit). Set the
environment variable `INCLUDE_UNKNOWN_MCAP=true` in the workflow to include them.

## Good to know
- **De-duplication:** a token is alerted once, then not again for 24 h, so you don't get the same message every 5 minutes.
  History is kept in the GitHub Actions cache; if GitHub clears it, you may get one repeat.
- **Timing:** GitHub's scheduler is best-effort; runs can be delayed a few minutes, and are skipped when GitHub is busy.
- **Public repo:** scheduled runs on public repos are free and unlimited. On a *private* repo a 5-minute schedule
  would use up the free monthly minutes within about a week.
- **Inactivity:** GitHub pauses scheduled workflows on repos with no activity for 60 days. Re-enable under the Actions tab
  (or make any commit).
- **Failures:** if a run fails (bad token, wrong chat id, API key problem) the run turns red and GitHub emails you; the log
  says what to check. Secrets are never printed.
- CoinGecko's trending list shows its top ~15 coins by search popularity (24 h); that's the pool being filtered.

## Develop locally
```bash
cp .env.example .env   # fill in values; never commit
npm test               # 33 tests, no network needed
DRY_RUN=true COINGECKO_API_KEY=... node src/index.js
```
