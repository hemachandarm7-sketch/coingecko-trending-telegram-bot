export const json = (body, init = {}) => new Response(JSON.stringify(body), { status: 200, ...init })

/** Routes a mocked fetch by URL. Records every call for assertions. */
export function mockFetch(routes) {
  const calls = []
  const fn = async (input, init = {}) => {
    const url = String(input)
    calls.push({ url, init })
    for (const [match, handler] of routes) if (url.includes(match)) return typeof handler === 'function' ? handler(url, init, calls) : handler
    throw new Error(`unrouted ${url}`)
  }
  fn.calls = calls
  return fn
}

export const TRENDING = { coins: [
  { item: { id: 'tiny-coin', name: 'Tiny Coin', symbol: 'tiny', data: { market_cap: '$5,000,000', total_volume: '$1,234,567', price_change_percentage_24h: { usd: 45.678 } } } },
  { item: { id: 'big-coin', name: 'Big Coin', symbol: 'big', data: { market_cap: '$900,000,000', total_volume: '$50,000,000', price_change_percentage_24h: { usd: 1.2 } } } },
  { item: { id: 'edge-coin', name: 'Edge Coin', symbol: 'edge', data: { market_cap: '$30,000,000', total_volume: '$100', price_change_percentage_24h: { usd: -3 } } } },
  { item: { id: 'unknown-coin', name: 'Unknown Coin', symbol: 'unk', data: {} } },
] }

export const CONTEXT = [
  { id: 'tiny-coin', price_change_percentage_1h_in_currency: 1.2, price_change_percentage_24h_in_currency: 45.678, price_change_percentage_7d_in_currency: 35 },
  { id: 'bitcoin', price_change_percentage_24h_in_currency: -0.8 },
]

export const ENV = { TELEGRAM_BOT_TOKEN: '123456:SECRET-TELEGRAM-TOKEN', TELEGRAM_CHAT_ID: '987654321', COINGECKO_API_KEY: 'CG-SECRET-KEY' }
