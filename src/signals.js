/**
 * Long / short entry signals. These are information alerts, not trading advice.
 *
 * A token must already be under the market-cap ceiling (see select.js). Then:
 *   - 24h change >= +MIN_MOVE_PCT  → LONG;   <= -MIN_MOVE_PCT → SHORT   (|change| >= STRONG_MOVE_PCT → "strong")
 *   - 24h volume >= MIN_VOLUME_USD                    (skip illiquid / fake-volume tokens)
 *   - 24h volume / market cap >= MIN_VOLUME_MCAP_RATIO (a real move needs real turnover)
 * Missing data is never guessed: a token with no volume or no 24h change simply has no signal.
 */
export const OVEREXTENDED_LONG_7D = 100   // already up this much over 7 days → late-entry warning
export const OVEREXTENDED_SHORT_7D = -50  // already down this much over 7 days → late-entry warning
export const BTC_WARN_PCT = 3             // Bitcoin moving this much against the trade → warning

const finite = value => typeof value === 'number' && Number.isFinite(value)

/** Returns the token plus { direction, strength, volumeRatio, key }, or null when there is no signal. */
export function classifyToken(token, rules) {
  const { marketCap, volume, change24h } = token
  if (!finite(change24h) || !finite(volume) || volume < rules.minVolumeUsd) return null
  let volumeRatio = null
  if (finite(marketCap) && marketCap > 0) {
    volumeRatio = volume / marketCap
    if (volumeRatio < rules.minVolumeMarketCapRatio) return null
  }
  let direction = null
  if (change24h >= rules.minMovePct) direction = 'LONG'
  else if (change24h <= -rules.minMovePct) direction = 'SHORT'
  if (!direction) return null
  if (rules.directions !== 'both' && rules.directions !== direction.toLowerCase()) return null
  return { ...token, direction, strength: Math.abs(change24h) >= rules.strongMovePct ? 'strong' : 'watch', volumeRatio, key: `${token.id}:${direction}` }
}

export function findSignals(tokens, rules) {
  return tokens.map(token => classifyToken(token, rules)).filter(Boolean)
}

const pct = value => `${value > 0 ? '+' : ''}${value.toFixed(2)}%`

/** Advisory context only — it never blocks an alert, it tells you what to double-check. */
export function describeContext(signal, context) {
  const lines = [], warnings = []
  if (!context) return { lines, warnings }
  const { h1, d7, btc24h } = context
  const parts = []
  if (finite(h1)) parts.push(`1h: ${pct(h1)}`)
  if (finite(d7)) parts.push(`7d: ${pct(d7)}`)
  if (finite(btc24h)) parts.push(`BTC 24h: ${pct(btc24h)}`)
  if (parts.length) lines.push(parts.join(' · '))
  const long = signal.direction === 'LONG'
  if (finite(h1) && (long ? h1 < 0 : h1 > 0)) warnings.push(`⚠️ 1h is ${pct(h1)} — against the 24h move, momentum may be fading`)
  if (finite(d7) && (long ? d7 >= OVEREXTENDED_LONG_7D : d7 <= OVEREXTENDED_SHORT_7D)) warnings.push(`⚠️ already ${pct(d7)} over 7 days — late-entry risk`)
  if (finite(btc24h) && (long ? btc24h <= -BTC_WARN_PCT : btc24h >= BTC_WARN_PCT)) warnings.push(`⚠️ Bitcoin is ${pct(btc24h)} today — the wider market is against this ${signal.direction.toLowerCase()}`)
  return { lines, warnings }
}
