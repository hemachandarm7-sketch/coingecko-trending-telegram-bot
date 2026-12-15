/** Reads and validates configuration from environment variables. Secrets are never logged. */
export function readConfig(env = process.env) {
  const required = ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'COINGECKO_API_KEY']
  const dryRun = String(env.DRY_RUN ?? 'false').toLowerCase() === 'true'
  const missing = required.filter(name => !(env[name] ?? '').trim() && !(dryRun && name !== 'COINGECKO_API_KEY'))
  if (missing.length) throw new Error(`Missing required setting(s): ${missing.join(', ')}. Add them as GitHub Actions secrets (see README).`)

  const plan = String(env.COINGECKO_PLAN ?? 'demo').trim().toLowerCase()
  if (!['demo', 'pro'].includes(plan)) throw new Error('COINGECKO_PLAN must be "demo" or "pro".')

  const maxMarketCap = Number(env.MAX_MARKET_CAP ?? 30_000_000)
  if (!Number.isFinite(maxMarketCap) || maxMarketCap <= 0) throw new Error('MAX_MARKET_CAP must be a positive number.')

  const realertHours = Number(env.REALERT_HOURS ?? 24)
  if (!Number.isFinite(realertHours) || realertHours < 0) throw new Error('REALERT_HOURS must be 0 or more.')

  const heartbeatDays = Number(env.HEARTBEAT_DAYS ?? 7)
  if (!Number.isFinite(heartbeatDays) || heartbeatDays < 0) throw new Error('HEARTBEAT_DAYS must be 0 (off) or more.')

  return {
    heartbeatDays,
    telegramToken: (env.TELEGRAM_BOT_TOKEN ?? '').trim(),
    chatId: (env.TELEGRAM_CHAT_ID ?? '').trim(),
    coingeckoKey: (env.COINGECKO_API_KEY ?? '').trim(),
    plan, maxMarketCap, realertHours, dryRun,
    includeUnknownMarketCap: String(env.INCLUDE_UNKNOWN_MCAP ?? 'false').toLowerCase() === 'true',
    stateDir: env.STATE_DIR || '.state',
  }
}
