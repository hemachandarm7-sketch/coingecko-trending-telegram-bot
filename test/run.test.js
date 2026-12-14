import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { run } from '../src/run.js'
import { readConfig } from '../src/config.js'
import { ENV, MARKETS, TRENDING, json, mockFetch } from './helpers.js'

const newEnv = extra => ({ ...ENV, STATE_DIR: mkdtempSync(join(tmpdir(), 'bot-')), ...extra })
const routes = (telegram = json({ ok: true })) => [['/search/trending', json(TRENDING)], ['/coins/markets', json(MARKETS)], ['api.telegram.org', telegram]]
const quiet = () => {}
const sentTexts = fetchImpl => fetchImpl.calls.filter(c => c.url.includes('telegram')).map(c => JSON.parse(c.init.body).text)

test('alerts only for trending tokens strictly under $30M, in the requested format', async () => {
  const env = newEnv(), fetchImpl = mockFetch(routes())
  const result = await run({ env, fetchImpl, log: quiet })
  assert.equal(result.sent, 1)
  assert.deepEqual(sentTexts(fetchImpl), ['🔥 New trending tokens\n\nName: Tiny Coin (TINY)\nVolume: $1.23M\nMarket cap: $5.00M\n24h change: +45.68%'])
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
  assert.deepEqual(JSON.parse(readFileSync(join(env.STATE_DIR, 'seen.json'), 'utf8')), { 'tiny-coin': '2026-06-01T00:00:00.000Z' })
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
