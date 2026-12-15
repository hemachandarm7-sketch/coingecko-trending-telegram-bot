export const HEADER = '🔥 New trending tokens'
export const TELEGRAM_LIMIT = 4096

/** 12345678 → "$12.35M". null → "N/A". */
export function formatUsd(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'N/A'
  const abs = Math.abs(value), sign = value < 0 ? '-' : ''
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(2)}K`
  return `${sign}$${abs.toFixed(2)}`
}

/** 12.345 → "+12.35%", -5 → "-5.00%". null → "N/A". */
export function formatChange(pct) {
  if (typeof pct !== 'number' || !Number.isFinite(pct)) return 'N/A'
  return `${pct > 0 ? '+' : ''}${pct.toFixed(2)}%`
}

/** Token names are user-submitted on CoinGecko: drop control characters and cap the length. */
const clean = text => String(text).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)

export function formatToken(token) {
  const name = token.symbol ? `${clean(token.name)} (${clean(token.symbol)})` : clean(token.name)
  const lines = []
  if (token.direction) lines.push(`${token.direction === 'LONG' ? '🟢 LONG' : '🔴 SHORT'} signal${token.strength === 'strong' ? ' (strong)' : ''}`)
  lines.push(`Name: ${name}`, `Volume: ${formatUsd(token.volume)}`, `Market cap: ${formatUsd(token.marketCap)}`, `24h change: ${formatChange(token.change24h)}`)
  if (typeof token.volumeRatio === 'number') lines.push(`Volume / market cap: ${Math.round(token.volumeRatio * 100)}%`)
  for (const line of token.contextLines ?? []) lines.push(line)
  for (const line of token.warnings ?? []) lines.push(line)
  return lines.join('\n')
}

/** Splits tokens into Telegram-sized messages (never cutting a token in half). Returns [{ text, ids }]. */
export function buildMessages(tokens, limit = TELEGRAM_LIMIT) {
  const messages = []
  let current = { text: HEADER, ids: [] }
  for (const token of tokens) {
    const block = formatToken(token)
    if (current.ids.length && current.text.length + 2 + block.length > limit) { messages.push(current); current = { text: `${HEADER} (continued)`, ids: [] } }
    current.text += `\n\n${block}`
    current.ids.push(token.key ?? token.id)
  }
  if (current.ids.length) messages.push(current)
  return messages
}
