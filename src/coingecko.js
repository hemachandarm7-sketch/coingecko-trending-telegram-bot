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

/** "$521,967,819" → 521967819. Returns null when absent or not a plain dollar amount. */
export function parseUsd(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  const cleaned = value.replace(/[$,\s]/g, '')
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null
  return Number(cleaned)
}

/** Trending coins (last 24h, as ranked by CoinGecko). Formatted-string data is kept only as a fallback. */
export async function fetchTrending(client) {
  const data = await client.get('/search/trending')
  return (Array.isArray(data?.coins) ? data.coins : []).map(entry => entry?.item).filter(item => item?.id).map(item => ({
    id: String(item.id), name: String(item.name ?? item.id), symbol: String(item.symbol ?? '').toUpperCase(),
    fallback: { marketCap: parseUsd(item.data?.market_cap), volume: parseUsd(item.data?.total_volume), change24h: typeof item.data?.price_change_percentage_24h?.usd === 'number' ? item.data.price_change_percentage_24h.usd : null },
  }))
}

/** Exact numeric market data for the given coin ids. */
export async function fetchMarkets(client, ids) {
  if (!ids.length) return new Map()
  const rows = await client.get('/coins/markets', { vs_currency: 'usd', ids: ids.join(','), per_page: 250, page: 1, price_change_percentage: '24h' })
  return new Map((Array.isArray(rows) ? rows : []).map(row => [row.id, row]))
}

const num = value => (typeof value === 'number' && Number.isFinite(value) ? value : null)

/** Trending coins with numeric market cap / volume / 24h change (markets endpoint first, trending data as fallback). */
export async function getTrendingTokens(client) {
  const trending = await fetchTrending(client)
  let markets = new Map()
  try { markets = await fetchMarkets(client, trending.map(t => t.id)) } catch { /* fall back to the trending payload below */ }
  return trending.map(t => {
    const m = markets.get(t.id)
    return {
      id: t.id, name: t.name, symbol: t.symbol,
      marketCap: num(m?.market_cap) ?? t.fallback.marketCap,
      volume: num(m?.total_volume) ?? t.fallback.volume,
      change24h: num(m?.price_change_percentage_24h) ?? t.fallback.change24h,
    }
  })
}
