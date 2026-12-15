import test from 'node:test'
import assert from 'node:assert/strict'
import { BTC_WARN_PCT, classifyToken, describeContext, findSignals } from '../src/signals.js'
import { formatToken } from '../src/format.js'

const rules = { minMovePct: 5, strongMovePct: 10, minVolumeUsd: 500_000, minVolumeMarketCapRatio: 0.1, directions: 'both' }
const token = (over = {}) => ({ id: 'c', name: 'Coin', symbol: 'C', marketCap: 10_000_000, volume: 2_000_000, change24h: 6, ...over })

test('a 24h rise of at least 5% is a LONG watch; at least 10% is strong', () => {
  assert.deepEqual([classifyToken(token({ change24h: 5 }), rules)?.direction, classifyToken(token({ change24h: 5 }), rules)?.strength], ['LONG', 'watch'])
  assert.equal(classifyToken(token({ change24h: 9.99 }), rules).strength, 'watch')
  assert.equal(classifyToken(token({ change24h: 10 }), rules).strength, 'strong')
})
test('a 24h fall of at least 5% is a SHORT watch; at least 10% is strong', () => {
  const s = classifyToken(token({ change24h: -5 }), rules)
  assert.deepEqual([s.direction, s.strength], ['SHORT', 'watch'])
  assert.equal(classifyToken(token({ change24h: -10 }), rules).strength, 'strong')
})
test('moves under 5% produce no signal', () => {
  for (const change24h of [4.99, 0, -4.99]) assert.equal(classifyToken(token({ change24h }), rules), null)
})
test('volume must be real: absolute floor and turnover vs market cap', () => {
  assert.equal(classifyToken(token({ volume: 499_999 }), rules), null)
  assert.equal(classifyToken(token({ marketCap: 40_000_000, volume: 3_000_000 }), rules), null) // 7.5% turnover < 10%
  assert.ok(classifyToken(token({ marketCap: 20_000_000, volume: 2_000_000 }), rules)) // exactly 10%
})
test('missing data is never guessed', () => {
  for (const over of [{ change24h: null }, { volume: null }, { change24h: Number.NaN }]) assert.equal(classifyToken(token(over), rules), null)
})
test('unknown market cap skips only the turnover test', () => {
  const s = classifyToken(token({ marketCap: null }), rules)
  assert.equal(s.direction, 'LONG'); assert.equal(s.volumeRatio, null)
})
test('direction filter: long-only and short-only', () => {
  assert.equal(classifyToken(token({ change24h: -9 }), { ...rules, directions: 'long' }), null)
  assert.equal(classifyToken(token({ change24h: 9 }), { ...rules, directions: 'short' }), null)
  assert.ok(classifyToken(token({ change24h: 9 }), { ...rules, directions: 'long' }))
})
test('signals carry a per-direction key and the turnover ratio', () => {
  const s = classifyToken(token({ id: 'abc', change24h: 7 }), rules)
  assert.equal(s.key, 'abc:LONG'); assert.equal(s.volumeRatio, 0.2)
  assert.equal(findSignals([token({ id: 'a' }), token({ id: 'b', change24h: 1 })], rules).length, 1)
})

const long = { direction: 'LONG' }, short = { direction: 'SHORT' }
test('context lines show 1h, 7d and Bitcoin', () => {
  assert.deepEqual(describeContext(long, { h1: 1.2, d7: 35, btc24h: -0.8 }).lines, ['1h: +1.20% · 7d: +35.00% · BTC 24h: -0.80%'])
  assert.deepEqual(describeContext(long, null), { lines: [], warnings: [] })
  assert.deepEqual(describeContext(long, { h1: null, d7: null, btc24h: null }).lines, [])
})
test('LONG warnings: fading 1h, overextended 7d, Bitcoin dumping', () => {
  assert.equal(describeContext(long, { h1: -0.5, d7: 10, btc24h: 0 }).warnings.length, 1)
  assert.match(describeContext(long, { h1: 1, d7: 100, btc24h: 0 }).warnings[0], /late-entry/)
  assert.match(describeContext(long, { h1: 1, d7: 10, btc24h: -BTC_WARN_PCT }).warnings[0], /Bitcoin/)
  assert.equal(describeContext(long, { h1: 1, d7: 99, btc24h: -2.99 }).warnings.length, 0)
})
test('SHORT warnings mirror the long ones', () => {
  assert.equal(describeContext(short, { h1: 0.5, d7: 0, btc24h: 0 }).warnings.length, 1)
  assert.match(describeContext(short, { h1: -1, d7: -50, btc24h: 0 }).warnings[0], /late-entry/)
  assert.match(describeContext(short, { h1: -1, d7: 0, btc24h: BTC_WARN_PCT }).warnings[0], /Bitcoin/)
  assert.equal(describeContext(short, { h1: -1, d7: -10, btc24h: 1 }).warnings.length, 0)
})
test('formatted alert shows the signal, turnover, context and warnings; plain tokens are unchanged', () => {
  const s = classifyToken(token({ change24h: -12 }), rules)
  const text = formatToken({ ...s, contextLines: ['1h: +1.00% · 7d: -5.00% · BTC 24h: +4.00%'], warnings: ['⚠️ example'] })
  assert.equal(text.split('\n')[0], '🔴 SHORT signal (strong)')
  assert.ok(text.includes('Volume / market cap: 20%') && text.includes('BTC 24h: +4.00%') && text.endsWith('⚠️ example'))
  assert.equal(formatToken({ name: 'X', symbol: '', volume: 1, marketCap: 1, change24h: 1 }).split('\n').length, 4)
})
