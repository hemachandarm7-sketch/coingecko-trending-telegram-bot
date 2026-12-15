/** Strictly below the ceiling. A missing / zero market cap is "unknown" and is skipped unless includeUnknown is set. */
export function underMarketCap(tokens, maxMarketCap, includeUnknown = false) {
  return tokens.filter(token => {
    const cap = token.marketCap
    if (typeof cap !== 'number' || !Number.isFinite(cap) || cap <= 0) return includeUnknown
    return cap < maxMarketCap
  })
}

/** Keeps tokens not alerted within the cool-down. `seen` maps key (coin id, or coin id:DIRECTION for signals) → ISO time of the last alert. */
export function notYetAlerted(tokens, seen, now, realertHours) {
  if (realertHours <= 0) return tokens
  const cutoff = now - realertHours * 3_600_000
  return tokens.filter(token => {
    const last = Date.parse(seen[token.key ?? token.id] ?? '')
    return !(Number.isFinite(last) && last > cutoff)
  })
}

/** Drops state entries older than `days` so the file never grows without bound. */
export function pruneSeen(seen, now, days = 30) {
  const cutoff = now - days * 86_400_000
  return Object.fromEntries(Object.entries(seen).filter(([, iso]) => Date.parse(iso) > cutoff))
}
