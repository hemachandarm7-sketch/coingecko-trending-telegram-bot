import test from 'node:test'
import assert from 'node:assert/strict'
import { HEADER, buildMessages, formatChange, formatToken, formatUsd } from '../src/format.js'

test('formatUsd uses compact units', () => {
  assert.equal(formatUsd(12_345_678), '$12.35M')
  assert.equal(formatUsd(1_234_567_890), '$1.23B')
  assert.equal(formatUsd(456_700), '$456.70K')
  assert.equal(formatUsd(12.5), '$12.50')
  assert.equal(formatUsd(null), 'N/A')
  assert.equal(formatUsd(Number.NaN), 'N/A')
})
test('formatChange is signed with two decimals', () => {
  assert.equal(formatChange(45.678), '+45.68%')
  assert.equal(formatChange(-5), '-5.00%')
  assert.equal(formatChange(0), '0.00%')
  assert.equal(formatChange(null), 'N/A')
})
test('message matches the requested layout exactly', () => {
  const [message] = buildMessages([{ id: 'a', name: 'Tiny Coin', symbol: 'TINY', volume: 1_234_567, marketCap: 5_000_000, change24h: 45.678 }])
  assert.equal(message.text, '🔥 New trending tokens\n\nName: Tiny Coin (TINY)\nVolume: $1.23M\nMarket cap: $5.00M\n24h change: +45.68%')
  assert.deepEqual(message.ids, ['a'])
})
test('multiple tokens are separated by a blank line under one header', () => {
  const t = id => ({ id, name: id, symbol: '', volume: 1, marketCap: 2, change24h: 3 })
  const [m] = buildMessages([t('a'), t('b')])
  assert.equal(m.text.split('\n\n').length, 3)
  assert.equal(m.text.split(HEADER).length - 1, 1)
})
test('long lists are split without cutting a token and stay within the limit', () => {
  const tokens = Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, name: `Token ${i}`, symbol: 'X', volume: 1, marketCap: 1, change24h: 1 }))
  const messages = buildMessages(tokens, 300)
  assert.ok(messages.length > 1)
  assert.ok(messages.every(m => m.text.length <= 300))
  assert.deepEqual(messages.flatMap(m => m.ids), tokens.map(t => t.id))
  assert.ok(messages.slice(1).every(m => m.text.startsWith(`${HEADER} (continued)`)))
})
test('hostile or messy names cannot break the layout', () => {
  const text = formatToken({ name: 'Evil\nName: injected\u0007', symbol: 'A'.repeat(100), volume: 1, marketCap: 1, change24h: 1 })
  assert.equal(text.split('\n').length, 4)
  assert.ok(text.split('\n')[0].length < 140)
})
