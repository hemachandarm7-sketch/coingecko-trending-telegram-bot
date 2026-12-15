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

  const number = (name, fallback, min = 0) => {
    const value = Number(env[name] ?? fallback)
    if (!Number.isFinite(value) || value < min) throw new Error(`${name} must be a number of ${min} or more.`)
    return value
  }
  const minMovePct = number('MIN_MOVE_PCT', 5)
  const strongMovePct = number('STRONG_MOVE_PCT', 10)
  if (strongMovePct < minMovePct) throw new Error('STRONG_MOVE_PCT cannot be below MIN_MOVE_PCT.')
  const directions = String(env.SIGNAL_DIRECTIONS ?? 'both').trim().toLowerCase()
  if (!['both', 'long', 'short'].includes(directions)) throw new Error('SIGNAL_DIRECTIONS must be "both", "long" or "short".')

  return {
    minMovePct, strongMovePct, directions,
    minVolumeUsd: number('MIN_VOLUME_USD', 500_000),
    minVolumeMarketCapRatio: number('MIN_VOLUME_MCAP_RATIO', 0.1),
    enrich: String(env.ENRICH ?? 'true').toLowerCase() === 'true',
    heartbeatDays,
    telegramToken: (env.TELEGRAM_BOT_TOKEN ?? '').trim(),
    chatId: (env.TELEGRAM_CHAT_ID ?? '').trim(),
    coingeckoKey: (env.COINGECKO_API_KEY ?? '').trim(),
    plan, maxMarketCap, realertHours, dryRun,
    includeUnknownMarketCap: String(env.INCLUDE_UNKNOWN_MCAP ?? 'false').toLowerCase() === 'true',
    stateDir: env.STATE_DIR || '.state',
  }
}
