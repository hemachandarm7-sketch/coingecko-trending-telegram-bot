import test from 'node:test'
import assert from 'node:assert/strict'
import { CoingeckoError, createCoingeckoClient, getTrendingTokens, parseUsd } from '../src/coingecko.js'
import { MARKETS, TRENDING, json, mockFetch } from './helpers.js'

test('parseUsd handles formatted strings and rejects junk', () => {
  assert.equal(parseUsd('$521,967,819'), 521967819)
  assert.equal(parseUsd('$1,234.5'), 1234.5)
  assert.equal(parseUsd(42), 42)
  for (const bad of [null, undefined, '', 'N/A', '$1.2M', {}]) assert.equal(parseUsd(bad), null)
})
test('demo plan uses the demo host and header; pro uses the pro host and header', async () => {
  for (const [plan, host, header] of [['demo', 'https://api.coingecko.com/api/v3/', 'x-cg-demo-api-key'], ['pro', 'https://pro-api.coingecko.com/api/v3/', 'x-cg-pro-api-key']]) {
    const fetchImpl = mockFetch([['', json({ coins: [] })]])
    await createCoingeckoClient({ apiKey: 'K', plan, fetchImpl }).get('/search/trending')
    assert.ok(fetchImpl.calls[0].url.startsWith(host))
    assert.equal(fetchImpl.calls[0].init.headers[header], 'K')
    assert.ok(!fetchImpl.calls[0].url.includes('K'.repeat(1) + '&'))
  }
})
test('the API key is never placed in the URL', async () => {
  const fetchImpl = mockFetch([['', json([])]])
  await createCoingeckoClient({ apiKey: 'CG-SECRET-KEY', fetchImpl }).get('/coins/markets', { ids: 'a' })
  assert.ok(!fetchImpl.calls[0].url.includes('CG-SECRET-KEY'))
})
test('merges numeric market data over trending strings', async () => {
  const fetchImpl = mockFetch([['/search/trending', json(TRENDING)], ['/coins/markets', json(MARKETS)]])
  const tokens = await getTrendingTokens(createCoingeckoClient({ apiKey: 'K', fetchImpl }))
  const tiny = tokens.find(x => x.id === 'tiny-coin')
  assert.deepEqual([tiny.marketCap, tiny.volume, tiny.change24h, tiny.symbol], [5_000_000, 1_234_567, 45.678, 'TINY'])
  const markets = fetchImpl.calls.find(c => c.url.includes('/coins/markets')).url
  assert.match(markets, /ids=tiny-coin%2Cbig-coin/)
})
test('falls back to the trending payload if the markets call fails', async () => {
  const fetchImpl = mockFetch([['/search/trending', json(TRENDING)], ['/coins/markets', json({}, { status: 500 })]])
  const tokens = await getTrendingTokens(createCoingeckoClient({ apiKey: 'K', fetchImpl, sleep: async () => {}, maxRetries: 0 }))
  assert.deepEqual([tokens[0].marketCap, tokens[0].volume, tokens[0].change24h], [5_000_000, 900_000, 10])
})
test('retries 429 then succeeds, honouring retry-after', async () => {
  let n = 0; const waits = []
  const fetchImpl = mockFetch([['', () => (++n === 1 ? new Response('{}', { status: 429, headers: { 'retry-after': '3' } }) : json({ coins: [] }))]])
  await createCoingeckoClient({ apiKey: 'K', fetchImpl, sleep: async ms => { waits.push(ms) } }).get('/search/trending')
  assert.deepEqual(waits, [3000])
  assert.equal(n, 2)
})
test('auth failures give a helpful, secret-free message', async () => {
  const fetchImpl = mockFetch([['', json({ error: 'nope' }, { status: 401 })]])
  await assert.rejects(createCoingeckoClient({ apiKey: 'CG-SECRET-KEY', fetchImpl }).get('/x'), error => {
    assert.ok(error instanceof CoingeckoError)
    assert.match(error.message, /COINGECKO_PLAN/)
    assert.ok(!error.message.includes('CG-SECRET-KEY'))
    return true
  })
})
test('network failures are reported without leaking details', async () => {
  const client = createCoingeckoClient({ apiKey: 'K', fetchImpl: async () => { throw new Error('ECONNRESET https://secret') }, sleep: async () => {}, maxRetries: 1 })
  await assert.rejects(client.get('/x'), /Could not reach CoinGecko/)
})
