import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { run } from '../src/run.js'
import { readConfig } from '../src/config.js'
import { CONTEXT, ENV, TRENDING, json, mockFetch } from './helpers.js'

const newEnv = extra => ({ ...ENV, STATE_DIR: mkdtempSync(join(tmpdir(), 'bot-')), ...extra })
const routes = (telegram = json({ ok: true })) => [['/search/trending', json(TRENDING)], ['/coins/markets', json(CONTEXT)], ['api.telegram.org', telegram]]
const quiet = () => {}
const sentTexts = fetchImpl => fetchImpl.calls.filter(c => c.url.includes('telegram')).map(c => JSON.parse(c.init.body).text)

test('alerts only for trending tokens strictly under $30M, in the requested format', async () => {
  const env = newEnv(), fetchImpl = mockFetch(routes())
  const result = await run({ env, fetchImpl, log: quiet })
  assert.equal(result.sent, 1)
  assert.deepEqual(sentTexts(fetchImpl), ['🔥 New trending tokens\n\n🟢 LONG signal (strong)\nName: Tiny Coin (TINY)\nVolume: $1.23M\nMarket cap: $5.00M\n24h change: +45.68%\nVolume / market cap: 25%\n1h: +1.20% · 7d: +35.00% · BTC 24h: -0.80%'])
})
test('does not repeat the same token on the next 5-minute run', async () => {
  const env = newEnv(), now = Date.parse('2026-06-01T00:00:00Z')
  const first = mockFetch(routes()); await run({ env, fetchImpl: first, log: quiet, now })
  const second = mockFetch(routes()); const result = await run({ env, fetchImpl: second, log: quiet, now: now + 5 * 60_000 })
  assert.equal(result.sent, 0)
  assert.equal(sentTexts(second).length, 0)
})
test('re-alerts after the cool-down expires', async () => {
  const env = newEnv({ REALERT_HOURS: '1' }), now = Date.parse('2026-06-01T00:00:00Z')
  await run({ env, fetchImpl: mockFetch(routes()), log: quiet, now })
  const later = mockFetch(routes()); await run({ env, fetchImpl: later, log: quiet, now: now + 2 * 3_600_000 })
  assert.equal(sentTexts(later).length, 1)
})
test('a failed Telegram send leaves state untouched so the token is retried next run', async () => {
  const env = newEnv()
  await assert.rejects(run({ env, fetchImpl: mockFetch(routes(json({ ok: false }, { status: 400 }))), log: quiet, sleep: async () => {} }), /Telegram rejected/)
  const retry = mockFetch(routes()); const result = await run({ env, fetchImpl: retry, log: quiet })
  assert.equal(result.sent, 1)
})
test('sends nothing and does not call Telegram when no token qualifies', async () => {
  const env = newEnv({ MAX_MARKET_CAP: '1000' }), fetchImpl = mockFetch(routes())
  assert.equal((await run({ env, fetchImpl, log: quiet })).sent, 0)
  assert.equal(sentTexts(fetchImpl).length, 0)
})
test('DRY_RUN prints but never sends or records', async () => {
  const env = newEnv({ DRY_RUN: 'true' }), fetchImpl = mockFetch(routes()), logs = []
  const result = await run({ env, fetchImpl, log: line => logs.push(line) })
  assert.equal(result.dryRun, true)
  assert.equal(sentTexts(fetchImpl).length, 0)
  assert.ok(logs.join('\n').includes('Name: Tiny Coin'))
  assert.equal(existsSync(join(env.STATE_DIR, 'seen.json')), false)
})
test('state file records the alert time', async () => {
  const env = newEnv(); await run({ env, fetchImpl: mockFetch(routes()), log: quiet, now: Date.parse('2026-06-01T00:00:00Z') })
  assert.deepEqual(JSON.parse(readFileSync(join(env.STATE_DIR, 'seen.json'), 'utf8')), { 'tiny-coin:LONG': '2026-06-01T00:00:00.000Z' })
})
test('secrets never appear in logs', async () => {
  const env = newEnv(), logs = []
  await run({ env, fetchImpl: mockFetch(routes()), log: line => logs.push(line) })
  const out = logs.join('\n')
  for (const secret of ['SECRET-TELEGRAM-TOKEN', 'CG-SECRET-KEY', '987654321']) assert.ok(!out.includes(secret))
})
test('config reports missing settings by name without echoing values', () => {
  assert.throws(() => readConfig({ TELEGRAM_BOT_TOKEN: 'x' }), /TELEGRAM_CHAT_ID, COINGECKO_API_KEY/)
  assert.throws(() => readConfig({ ...ENV, COINGECKO_PLAN: 'free' }), /demo" or "pro/)
  assert.throws(() => readConfig({ ...ENV, MAX_MARKET_CAP: '-5' }), /positive/)
  assert.equal(readConfig(ENV).maxMarketCap, 30_000_000)
})

const DAY = 86_400_000
const quietEnv = extra => newEnv({ MAX_MARKET_CAP: '1000', ...extra }) // nothing qualifies, so only heartbeats can be sent
test('heartbeat: the first run only starts the clock and sends nothing', async () => {
  const env = quietEnv(), fetchImpl = mockFetch(routes())
  await run({ env, fetchImpl, log: quiet, now: Date.parse('2026-06-01T00:00:00Z') })
  assert.equal(sentTexts(fetchImpl).length, 0)
  assert.ok(existsSync(join(env.STATE_DIR, 'meta.json')))
})
test('heartbeat: nothing before 7 days, one "still running" message after', async () => {
  const env = quietEnv(), t0 = Date.parse('2026-06-01T00:00:00Z')
  await run({ env, fetchImpl: mockFetch(routes()), log: quiet, now: t0 })
  const early = mockFetch(routes()); await run({ env, fetchImpl: early, log: quiet, now: t0 + 6 * DAY })
  assert.equal(sentTexts(early).length, 0)
  const due = mockFetch(routes()); await run({ env, fetchImpl: due, log: quiet, now: t0 + 8 * DAY })
  assert.equal(sentTexts(due).length, 1)
  assert.match(sentTexts(due)[0], /Trending-token bot is running/)
  const again = mockFetch(routes()); await run({ env, fetchImpl: again, log: quiet, now: t0 + 9 * DAY })
  assert.equal(sentTexts(again).length, 0)
})
test('heartbeat: HEARTBEAT_DAYS=0 turns it off, and dry runs never send one', async () => {
  const t0 = Date.parse('2026-06-01T00:00:00Z')
  for (const extra of [{ HEARTBEAT_DAYS: '0' }, { DRY_RUN: 'true' }]) {
    const env = quietEnv(extra)
    await run({ env, fetchImpl: mockFetch(routes()), log: quiet, now: t0 })
    const later = mockFetch(routes()); await run({ env, fetchImpl: later, log: quiet, now: t0 + 30 * DAY })
    assert.equal(sentTexts(later).length, 0)
  }
})
test('heartbeat: a failed heartbeat is logged but does not fail the run', async () => {
  const env = quietEnv(), t0 = Date.parse('2026-06-01T00:00:00Z'), logs = []
  await run({ env, fetchImpl: mockFetch(routes()), log: quiet, now: t0 })
  const result = await run({ env, fetchImpl: mockFetch(routes(json({ ok: false }, { status: 400 }))), log: l => logs.push(l), now: t0 + 8 * DAY, sleep: async () => {} })
  assert.equal(result.sent, 0)
  assert.ok(logs.some(l => /Heartbeat not sent/.test(l)))
})
test('quiet checks cost ONE CoinGecko call; the extra context call happens only when an alert is sent', async () => {
  const env = newEnv(), t0 = Date.parse('2026-06-01T00:00:00Z')
  const first = mockFetch(routes()); await run({ env, fetchImpl: first, log: quiet, now: t0 })
  assert.equal(first.calls.filter(c => c.url.includes('coingecko')).length, 2)
  const quietRun = mockFetch(routes()); await run({ env, fetchImpl: quietRun, log: quiet, now: t0 + 5 * 60_000 })
  assert.equal(quietRun.calls.filter(c => c.url.includes('coingecko')).length, 1)
})
test('config validates HEARTBEAT_DAYS', () => {
  assert.throws(() => readConfig({ ...ENV, HEARTBEAT_DAYS: '-1' }), /HEARTBEAT_DAYS/)
  assert.equal(readConfig(ENV).heartbeatDays, 7)
})

test('SEND_TEST sends exactly one test message and never touches CoinGecko', async () => {
  const fetchImpl = mockFetch(routes()); const result = await run({ env: newEnv({ SEND_TEST: 'true' }), fetchImpl, log: quiet })
  assert.equal(result.test, true)
  assert.equal(sentTexts(fetchImpl).length, 1)
  assert.match(sentTexts(fetchImpl)[0], /Test message/)
  assert.equal(fetchImpl.calls.filter(c => c.url.includes('coingecko')).length, 0)
})
test('SEND_TEST reports a wrong chat id clearly', async () => {
  await assert.rejects(run({ env: newEnv({ SEND_TEST: 'true' }), fetchImpl: mockFetch(routes(json({ ok: false, description: 'chat not found' }, { status: 400 }))), log: quiet }), /TELEGRAM_CHAT_ID/)
})

test('the alert is still sent when the extra context call fails', async () => {
  const env = newEnv(), fetchImpl = mockFetch([['/search/trending', json(TRENDING)], ['/coins/markets', json({}, { status: 400 })], ['api.telegram.org', json({ ok: true })]])
  const result = await run({ env, fetchImpl, log: quiet, sleep: async () => {} })
  assert.equal(result.sent, 1)
  const text = sentTexts(fetchImpl)[0]
  assert.match(text, /LONG signal/)
  assert.ok(!text.includes('BTC 24h'))
})
test('ENRICH=false never makes the extra call', async () => {
  const fetchImpl = mockFetch(routes()); await run({ env: newEnv({ ENRICH: 'false' }), fetchImpl, log: quiet })
  assert.equal(fetchImpl.calls.filter(c => c.url.includes('/coins/markets')).length, 0)
})
test('signal thresholds are configurable: a 50% minimum move produces no alert for a +45.7% token', async () => {
  const fetchImpl = mockFetch(routes()); const result = await run({ env: newEnv({ MIN_MOVE_PCT: '50', STRONG_MOVE_PCT: '80' }), fetchImpl, log: quiet })
  assert.equal(result.sent, 0)
})
test('long and short on the same coin are separate alerts (cool-down is per direction)', async () => {
  const env = newEnv(), t0 = Date.parse('2026-06-01T00:00:00Z')
  const up = { coins: [{ item: { id: 'flip', name: 'Flip', symbol: 'flip', data: { market_cap: '$8,000,000', total_volume: '$4,000,000', price_change_percentage_24h: { usd: 12 } } } }] }
  const down = { coins: [{ item: { id: 'flip', name: 'Flip', symbol: 'flip', data: { market_cap: '$8,000,000', total_volume: '$4,000,000', price_change_percentage_24h: { usd: -12 } } } }] }
  const r = trending => mockFetch([['/search/trending', json(trending)], ['/coins/markets', json([])], ['api.telegram.org', json({ ok: true })]])
  const a = r(up); await run({ env, fetchImpl: a, log: quiet, now: t0 })
  const b = r(down); await run({ env, fetchImpl: b, log: quiet, now: t0 + 60 * 60_000 })
  const c = r(down); await run({ env, fetchImpl: c, log: quiet, now: t0 + 2 * 60 * 60_000 })
  assert.match(sentTexts(a)[0], /🟢 LONG/)
  assert.match(sentTexts(b)[0], /🔴 SHORT/)
  assert.equal(sentTexts(c).length, 0)
})
test('config validates the signal settings', () => {
  assert.throws(() => readConfig({ ...ENV, MIN_MOVE_PCT: '-1' }), /MIN_MOVE_PCT/)
  assert.throws(() => readConfig({ ...ENV, MIN_MOVE_PCT: '8', STRONG_MOVE_PCT: '5' }), /STRONG_MOVE_PCT/)
  assert.throws(() => readConfig({ ...ENV, SIGNAL_DIRECTIONS: 'sideways' }), /SIGNAL_DIRECTIONS/)
  const c = readConfig(ENV)
  assert.deepEqual([c.minMovePct, c.strongMovePct, c.minVolumeUsd, c.minVolumeMarketCapRatio, c.directions, c.enrich], [5, 10, 500000, 0.1, 'both', true])
})
