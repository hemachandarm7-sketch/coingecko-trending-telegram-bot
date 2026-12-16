const HOSTS = { demo: 'https://api.coingecko.com/api/v3', pro: 'https://pro-api.coingecko.com/api/v3' }
const KEY_HEADERS = { demo: 'x-cg-demo-api-key', pro: 'x-cg-pro-api-key' }

/** Error text never contains the API key (it is only ever sent as a header). */
export class CoingeckoError extends Error {
  constructor(message, status = null) { super(message); this.name = 'CoingeckoError'; this.status = status }
}

export function createCoingeckoClient({ apiKey, plan = 'demo', fetchImpl = fetch, sleep = ms => new Promise(r => setTimeout(r, ms)), maxRetries = 2 }) {
  if (!apiKey) throw new CoingeckoError('CoinGecko API key is missing.')
  const base = HOSTS[plan], header = KEY_HEADERS[plan]
  return {
    async get(path, params = {}) {
      const url = new URL(`${base}${path}`)
      for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v))
      for (let attempt = 0; ; attempt += 1) {
        let response
        try { response = await fetchImpl(url, { headers: { accept: 'application/json', [header]: apiKey }, signal: AbortSignal.timeout(15_000) }) }
        catch { if (attempt < maxRetries) { await sleep(1000 * 2 ** attempt); continue } throw new CoingeckoError('Could not reach CoinGecko (network error or timeout).') }
        if (response.ok) { try { return await response.json() } catch { throw new CoingeckoError('CoinGecko returned invalid JSON.', response.status) } }
        if ((response.status === 429 || response.status >= 500) && attempt < maxRetries) {
          const wait = Number(response.headers.get('retry-after'))
          await sleep(Number.isFinite(wait) && wait > 0 ? Math.min(wait, 60) * 1000 : 1000 * 2 ** attempt); continue
        }
        const hint = response.status === 401 || response.status === 403 ? ' Check COINGECKO_API_KEY and that COINGECKO_PLAN (demo/pro) matches the key type.' : response.status === 429 ? ' Rate limit reached.' : ''
        throw new CoingeckoError(`CoinGecko request failed (HTTP ${response.status}).${hint}`, response.status)
      }
    },
  }
}

const num = value => (typeof value === 'number' && Number.isFinite(value) ? value : null)

/** "$521,967,819" â†’ 521967819. Returns null when absent or not a plain dollar amount. */
export function parseUsd(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  const cleaned = value.replace(/[$,\s]/g, '')
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null
  return Number(cleaned)
}

/** Trending coins (last 24h, as ranked by CoinGecko), with market data parsed from the response. */
export async function fetchTrending(client) {
  const data = await client.get('/search/trending')
  return (Array.isArray(data?.coins) ? data.coins : []).map(entry => entry?.item).filter(item => item?.id).map(item => ({
    id: String(item.id), name: String(item.name ?? item.id), symbol: String(item.symbol ?? '').toUpperCase(),
    fallback: { marketCap: parseUsd(item.data?.market_cap), volume: parseUsd(item.data?.total_volume), change24h: typeof item.data?.price_change_percentage_24h?.usd === 'number' ? item.data.price_change_percentage_24h.usd : null },
  }))
}

/**
 * NEW: Get top tokens by 24h volume instead of just trending list
 * Scans top 250 tokens by volume to catch movement-based opportunities
 */
export async function getTopTokensByVolume(client, limit = 250) {
  const rows = await client.get('/coins/markets', { 
    vs_currency: 'usd', 
    order: 'volume_desc',  // Sort by 24h volume descending
    per_page: Math.min(limit, 250),  // CoinGecko max is 250 per page
    page: 1,
    price_change_percentage: '24h'
  })
  
  return (Array.isArray(rows) ? rows : []).map(row => ({
    id: String(row.id),
    name: String(row.name ?? row.id),
    symbol: String(row.symbol ?? '').toUpperCase(),
    marketCap: num(row.market_cap),
    volume: num(row.total_volume),
    change24h: num(row.price_change_percentage_24h)
  }))
}

/**
 * UPDATED: Now uses volume-based scan instead of trending-only
 * Falls back to trending if volume scan fails
 */
export async function getTrendingTokens(client) {
  try {
    // Try volume-based scan first (catches more tokens, including $BASED-like moves)
    return await getTopTokensByVolume(client, 250)
  } catch (error) {
    console.warn('Volume scan failed, falling back to trending list:', error.message)
    // Fallback to trending list
    const trending = await fetchTrending(client)
    return trending.map(t => ({ 
      id: t.id, 
      name: t.name, 
      symbol: t.symbol, 
      marketCap: t.fallback.marketCap, 
      volume: t.fallback.volume, 
      change24h: t.fallback.change24h 
    }))
  }
}

/**
 * Advisory context for the tokens about to be alerted: 1h and 7d change, plus Bitcoin's 24h move, in ONE call.
 * Only made when an alert is actually being sent, so it costs nothing on quiet runs.
 */
export async function fetchSignalContext(client, ids) {
  const rows = await client.get('/coins/markets', { vs_currency: 'usd', ids: [...new Set([...ids, 'bitcoin'])].join(','), per_page: 250, page: 1, price_change_percentage: '1h,24h,7d' })
  const byId = new Map((Array.isArray(rows) ? rows : []).map(row => [row.id, row]))
  const btc = byId.get('bitcoin')
  const btc24h = num(btc?.price_change_percentage_24h_in_currency) ?? num(btc?.price_change_percentage_24h)
  const context = new Map()
  for (const id of ids) {
    const row = byId.get(id)
    context.set(id, { h1: num(row?.price_change_percentage_1h_in_currency), d7: num(row?.price_change_percentage_7d_in_currency), btc24h })
  }
  return context
}
