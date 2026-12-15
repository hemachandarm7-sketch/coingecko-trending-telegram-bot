import test from 'node:test'
import assert from 'node:assert/strict'
import { CoingeckoError, createCoingeckoClient, getTrendingTokens, parseUsd } from '../src/coingecko.js'
import { TRENDING, json, mockFetch } from './helpers.js'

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
test('reads market cap, volume and 24h change from the trending response', async () => {
  const fetchImpl = mockFetch([['/search/trending', json(TRENDING)]])
  const tokens = await getTrendingTokens(createCoingeckoClient({ apiKey: 'K', fetchImpl }))
  const tiny = tokens.find(x => x.id === 'tiny-coin')
  assert.deepEqual([tiny.marketCap, tiny.volume, tiny.change24h, tiny.symbol], [5_000_000, 1_234_567, 45.678, 'TINY'])
  assert.deepEqual(tokens.find(x => x.id === 'unknown-coin'), { id: 'unknown-coin', name: 'Unknown Coin', symbol: 'UNK', marketCap: null, volume: null, change24h: null })
})
test('makes exactly ONE API call per check (a 5-minute schedule = ~8,640/month, inside the free 10,000)', async () => {
  const fetchImpl = mockFetch([['/search/trending', json(TRENDING)]])
  await getTrendingTokens(createCoingeckoClient({ apiKey: 'K', fetchImpl }))
  assert.equal(fetchImpl.calls.length, 1)
  assert.ok(fetchImpl.calls[0].url.includes('/search/trending'))
  assert.ok((24 * 12 * 31) < 10_000)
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

import { fetchSignalContext } from '../src/coingecko.js'
test('signal context: one call for all ids + bitcoin, reading the *_in_currency fields', async () => {
  const rows = [{ id: 'a', price_change_percentage_1h_in_currency: 1.5, price_change_percentage_7d_in_currency: -20 }, { id: 'bitcoin', price_change_percentage_24h_in_currency: -3.2 }]
  const fetchImpl = mockFetch([['/coins/markets', json(rows)]])
  const context = await fetchSignalContext(createCoingeckoClient({ apiKey: 'K', fetchImpl }), ['a', 'b'])
  assert.equal(fetchImpl.calls.length, 1)
  const url = new URL(fetchImpl.calls[0].url)
  assert.equal(url.searchParams.get('ids'), 'a,b,bitcoin')
  assert.equal(url.searchParams.get('price_change_percentage'), '1h,24h,7d')
  assert.deepEqual(context.get('a'), { h1: 1.5, d7: -20, btc24h: -3.2 })
  assert.deepEqual(context.get('b'), { h1: null, d7: null, btc24h: -3.2 })
})
