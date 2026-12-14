/** Errors never include the request URL, because the bot token is part of it. */
export class TelegramError extends Error {
  constructor(message, status = null) { super(message); this.name = 'TelegramError'; this.status = status }
}

export async function sendTelegramMessage({ token, chatId, text, fetchImpl = fetch, sleep = ms => new Promise(r => setTimeout(r, ms)), maxRetries = 2 }) {
  for (let attempt = 0; ; attempt += 1) {
    let response
    try {
      response = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
        signal: AbortSignal.timeout(15_000),
      })
    } catch { if (attempt < maxRetries) { await sleep(1000 * 2 ** attempt); continue } throw new TelegramError('Could not reach Telegram (network error or timeout).') }

    if (response.ok) return true
    let body = {}
    try { body = await response.json() } catch { /* ignore */ }
    if (response.status === 429 && attempt < maxRetries) { await sleep(Math.min(Number(body?.parameters?.retry_after) || 2, 60) * 1000); continue }
    const description = typeof body?.description === 'string' ? body.description.slice(0, 160) : ''
    const hint = response.status === 401 ? ' The bot token is invalid or revoked.' : response.status === 400 || response.status === 403 ? ' Check TELEGRAM_CHAT_ID, and that you have started a chat with the bot (or added it to the group/channel).' : ''
    throw new TelegramError(`Telegram rejected the message (HTTP ${response.status}).${hint}${description ? ` Telegram said: "${description}".` : ''}`, response.status)
  }
}
