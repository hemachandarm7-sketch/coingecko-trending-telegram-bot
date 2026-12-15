import { createCoingeckoClient, fetchSignalContext, getTrendingTokens } from './coingecko.js'
import { readConfig } from './config.js'
import { buildMessages } from './format.js'
import { describeContext, findSignals } from './signals.js'
import { notYetAlerted, pruneSeen, underMarketCap } from './select.js'
import { loadMeta, loadSeen, saveMeta, saveSeen } from './state.js'
import { sendTelegramMessage } from './telegram.js'

/**
 * A weekly "still running" note. The bot is normally silent (no news = no message), so without this a stopped
 * schedule would be indistinguishable from a quiet week. The first run only starts the clock; it sends nothing.
 */
async function maybeHeartbeat({ config, now, fetchImpl, sleep, log }) {
  if (config.dryRun || config.heartbeatDays <= 0) return
  const meta = loadMeta(config.stateDir)
  const last = Date.parse(meta.lastHeartbeat ?? '')
  if (!Number.isFinite(last)) { saveMeta(config.stateDir, { ...meta, lastHeartbeat: new Date(now).toISOString() }); return }
  if (now - last < config.heartbeatDays * 86_400_000) return
  try {
    await sendTelegramMessage({ token: config.telegramToken, chatId: config.chatId, fetchImpl, sleep,
      text: `✅ Trending-token bot is running.\nIt only messages you when a trending token under ${config.maxMarketCap.toLocaleString('en-US')} USD market cap shows a long/short signal, so quiet is normal.\nIf you stop getting these weekly check-ins, the schedule has stopped: open the repo's Actions tab.` })
    saveMeta(config.stateDir, { ...meta, lastHeartbeat: new Date(now).toISOString() })
    log('Sent weekly heartbeat.')
  } catch (error) { log(`Heartbeat not sent: ${error instanceof Error ? error.message : 'unexpected error'}`) }
}

/** One polling cycle. Dependencies are injectable so the whole flow is testable without network access. */
export async function run({ env = process.env, fetchImpl = fetch, now = Date.now(), log = console.log, sleep } = {}) {
  const config = readConfig(env)
  if (String(env.SEND_TEST ?? 'false').toLowerCase() === 'true') {
    // One-tap connectivity check: proves the bot token and chat id work, independent of CoinGecko.
    await sendTelegramMessage({ token: config.telegramToken, chatId: config.chatId, fetchImpl, sleep, text: '✅ Test message: your trending-token bot can reach this chat.' })
    log('Sent test message to Telegram.')
    return { sent: 0, test: true }
  }
  const client = createCoingeckoClient({ apiKey: config.coingeckoKey || 'dry-run', plan: config.plan, fetchImpl, sleep })

  const trending = await getTrendingTokens(client)
  const eligible = underMarketCap(trending, config.maxMarketCap, config.includeUnknownMarketCap)
  const seen = pruneSeen(loadSeen(config.stateDir), now)
  const signals = findSignals(eligible, config)
  let fresh = notYetAlerted(signals, seen, now, config.realertHours)
  log(`Trending: ${trending.length} · under ${config.maxMarketCap.toLocaleString('en-US')} market cap: ${eligible.length} · long/short signals: ${signals.length} · new since last alert: ${fresh.length}`)

  if (!fresh.length) { await maybeHeartbeat({ config, now, fetchImpl, sleep, log }); return { sent: 0, trending: trending.length, eligible: eligible.length } }

  if (config.enrich) {
    // One extra call, only when there is something to send. Failure never blocks the alert.
    try {
      const context = await fetchSignalContext(client, fresh.map(t => t.id))
      fresh = fresh.map(token => { const { lines, warnings } = describeContext(token, context.get(token.id)); return { ...token, contextLines: lines, warnings } })
    } catch { log('Extra market context unavailable; sending the alert without it.') }
  }
  const messages = buildMessages(fresh)
  if (config.dryRun) { for (const m of messages) log(`\n--- DRY RUN (not sent) ---\n${m.text}\n`); return { sent: 0, dryRun: true, trending: trending.length, eligible: eligible.length } }

  let sent = 0
  try {
    for (const message of messages) {
      await sendTelegramMessage({ token: config.telegramToken, chatId: config.chatId, text: message.text, fetchImpl, sleep })
      for (const id of message.ids) seen[id] = new Date(now).toISOString()
      sent += message.ids.length
    }
  } finally {
    // Record whatever was delivered even if a later message failed, so a retry does not repeat it.
    saveSeen(config.stateDir, seen)
  }
  log(`Sent ${sent} token alert(s) to Telegram.`)
  await maybeHeartbeat({ config, now, fetchImpl, sleep, log })
  return { sent, trending: trending.length, eligible: eligible.length }
}
