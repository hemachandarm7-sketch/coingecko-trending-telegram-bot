# CoinGecko trending → Telegram alerts

Every 5 minutes this checks CoinGecko's **trending tokens** and sends a Telegram message when one with a
**market cap under $30 million** shows a **long or short signal** (information only — not trading advice):

```
🔥 New trending tokens

🟢 LONG signal (strong)
Name: Tiny Coin (TINY)
Volume: $1.23M
Market cap: $5.00M
24h change: +45.68%
Volume / market cap: 25%
1h: +1.20% · 7d: +35.00% · BTC 24h: -0.80%
⚠️ (only when relevant) e.g. 1h is against the 24h move, already +120% in 7 days, or Bitcoin is falling
```

## The signal rules
| | Rule (default) | Setting |
|---|---|---|
| 🟢 **LONG** | 24h change ≥ **+5%** (**strong** at ≥ +10%) | `MIN_MOVE_PCT`, `STRONG_MOVE_PCT` |
| 🔴 **SHORT** | 24h change ≤ **−5%** (**strong** at ≤ −10%) | same |
| Real volume | 24h volume ≥ **$500,000** | `MIN_VOLUME_USD` |
| Real turnover | 24h volume ≥ **10%** of market cap | `MIN_VOLUME_MCAP_RATIO` (0.1) |
| Directions | `both` | `SIGNAL_DIRECTIONS` = `both` / `long` / `short` |
| Extra context | 1h, 7d, Bitcoin 24h + warnings | `ENRICH` (`true`/`false`) |

The context and warnings are **advisory** — they never block an alert; they tell you what to double-check
(1h moving against the 24h move, a token already up a lot over 7 days, or Bitcoin moving against the trade).
A token can alert LONG and later SHORT; each direction has its own cool-down.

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
3. **Actions → Trending token alerts → Run workflow**. Tick *send_test* to receive one test message in Telegram (confirms
   the token and chat id). Tick *dry run* to see what an alert would look like in the log without sending.

After that it runs by itself every 5 minutes.

## Reliable 5-minute timing (recommended)
GitHub's own scheduler (`schedule:`) is best-effort: on newer repos it can start hours late or skip runs, so a 5-minute
cadence is not guaranteed. Manual runs and API-triggered runs are not affected. For dependable timing, let a free external
timer tap the workflow's "Run" button every 5 minutes:

1. Create a **fine-grained GitHub token**: GitHub → Settings → Developer settings → Personal access tokens →
   Fine-grained tokens → *Generate new token*. **Repository access: only this repo. Permissions: Actions → Read and write.**
   Nothing else. Choose the longest expiry and note the date so you can renew it.
2. At a free scheduler such as [cron-job.org](https://cron-job.org), create a job that runs **every 5 minutes**:
   - **URL:** `https://api.github.com/repos/hemachandarm7-sketch/coingecko-trending-telegram-bot/actions/workflows/trending-alerts.yml/dispatches`
   - **Method:** `POST`
   - **Headers:** `Accept: application/vnd.github+json` and `Authorization: Bearer <your token>`
   - **Body:** `{"ref":"main"}`
   - A successful call returns **HTTP 204**.
3. Keep the built-in `schedule:` as a backup — duplicate triggers are harmless (runs are serialised and tokens are de-duplicated).

Starting runs through the API also avoids the 60-day auto-pause, which only applies to `schedule:`-triggered workflows.

## Optional settings
Add under **Settings → Secrets and variables → Actions → Variables** (not secrets):

| Variable | Default | Meaning |
|---|---|---|
| `COINGECKO_PLAN` | `demo` | Set to `pro` if your key is a paid (Pro) key — it uses a different host/header |
| `MAX_MARKET_CAP` | `30000000` | Alert only for tokens strictly **below** this USD market cap |
| `REALERT_HOURS` | `24` | Don't repeat the same token within this many hours. `0` = alert every run |
| `HEARTBEAT_DAYS` | `7` | Send a short "bot is running" note this often, since the bot is silent when nothing qualifies. `0` = off |

Tokens with missing volume or 24h change never produce a signal (nothing is guessed). Tokens that CoinGecko lists with no market cap are skipped (can't confirm they're under the limit). Set the
environment variable `INCLUDE_UNKNOWN_MCAP=true` in the workflow to include them.

## Good to know
- **De-duplication:** a token is alerted once, then not again for 24 h, so you don't get the same message every 5 minutes.
  History is kept in the GitHub Actions cache; if GitHub clears it, you may get one repeat.
- **Timing:** GitHub's built-in scheduler is best-effort and, on new repos, can be hours late (see *Reliable 5-minute timing*).
- **Public repo:** scheduled runs on public repos are free and unlimited. On a *private* repo a 5-minute schedule
  would use up the free monthly minutes within about a week.
- **Runs until you stop it:** GitHub pauses scheduled workflows in public repos after 60 days with no repository
  activity. `keepalive.yml` checks weekly and adds a tiny automated commit if the repo has been quiet for 30 days.
  As a safety net the bot also sends a weekly "✅ running" message — if those stop arriving, open the Actions tab and
  tap **Enable workflow**. To stop the bot on purpose: Actions → *Trending token alerts* → ⋯ → **Disable workflow**.
- **CoinGecko call budget:** each check makes exactly **one** API call (trending already includes market cap, volume and
  24h change); a second call is made only on runs that actually send an alert (for the 1h / 7d / Bitcoin context). At every 5 minutes that is ~8,640 calls/month, inside the free Demo plan's 10,000. Many manual runs, or
  a shorter interval, can exceed it — a paid key (`COINGECKO_PLAN=pro`) removes the limit.
- **Failures:** if a run fails (bad token, wrong chat id, API key problem) the run turns red and GitHub emails you; the log
  says what to check. Secrets are never printed.
- CoinGecko's trending list shows its top ~15 coins by search popularity (24 h); that's the pool being filtered.

## Develop locally
```bash
cp .env.example .env   # fill in values; never commit
npm test               # 59 tests, no network needed
DRY_RUN=true COINGECKO_API_KEY=... node src/index.js
```
