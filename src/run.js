import { createCoingeckoClient, getTrendingTokens } from './coingecko.js'
import { readConfig } from './config.js'
import { buildMessages } from './format.js'
import { notYetAlerted, pruneSeen, underMarketCap } from './select.js'
import { loadSeen, saveSeen } from './state.js'
import { sendTelegramMessage } from './telegram.js'

/** One polling cycle. Dependencies are injectable so the whole flow is testable without network access. */
export async function run({ env = process.env, fetchImpl = fetch, now = Date.now(), log = console.log, sleep } = {}) {
  const config = readConfig(env)
  const client = createCoingeckoClient({ apiKey: config.coingeckoKey || 'dry-run', plan: config.plan, fetchImpl, sleep })

  const trending = await getTrendingTokens(client)
  const eligible = underMarketCap(trending, config.maxMarketCap, config.includeUnknownMarketCap)
  const seen = pruneSeen(loadSeen(config.stateDir), now)
  const fresh = notYetAlerted(eligible, seen, now, config.realertHours)
  log(`Trending: ${trending.length} · under ${config.maxMarketCap.toLocaleString('en-US')} market cap: ${eligible.length} · new since last alert: ${fresh.length}`)

  if (!fresh.length) return { sent: 0, trending: trending.length, eligible: eligible.length }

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
  return { sent, trending: trending.length, eligible: eligible.length }
}
