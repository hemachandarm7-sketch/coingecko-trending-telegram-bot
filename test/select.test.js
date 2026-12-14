import test from 'node:test'
import assert from 'node:assert/strict'
import { notYetAlerted, pruneSeen, underMarketCap } from '../src/select.js'

const t = (id, marketCap) => ({ id, marketCap })
test('keeps only tokens strictly under the ceiling', () => {
  const out = underMarketCap([t('a', 29_999_999), t('b', 30_000_000), t('c', 30_000_001), t('d', 1)], 30_000_000)
  assert.deepEqual(out.map(x => x.id), ['a', 'd'])
})
test('unknown market caps (null / 0 / NaN) are skipped by default and kept only on request', () => {
  const list = [t('a', null), t('b', 0), t('c', Number.NaN), t('d', 5)]
  assert.deepEqual(underMarketCap(list, 30_000_000).map(x => x.id), ['d'])
  assert.deepEqual(underMarketCap(list, 30_000_000, true).map(x => x.id), ['a', 'b', 'c', 'd'])
})
test('cool-down suppresses repeats and releases them afterwards', () => {
  const now = Date.parse('2026-01-02T00:00:00Z')
  const seen = { recent: '2026-01-01T12:00:00Z', old: '2025-12-30T00:00:00Z' }
  const out = notYetAlerted([{ id: 'recent' }, { id: 'old' }, { id: 'never' }], seen, now, 24)
  assert.deepEqual(out.map(x => x.id), ['old', 'never'])
})
test('REALERT_HOURS=0 alerts on every run', () => {
  const now = Date.now()
  assert.equal(notYetAlerted([{ id: 'a' }], { a: new Date(now).toISOString() }, now, 0).length, 1)
})
test('corrupt timestamps do not suppress alerts', () => {
  assert.equal(notYetAlerted([{ id: 'a' }], { a: 'garbage' }, Date.now(), 24).length, 1)
})
test('pruneSeen drops entries older than 30 days', () => {
  const now = Date.parse('2026-03-01T00:00:00Z')
  assert.deepEqual(Object.keys(pruneSeen({ old: '2026-01-01T00:00:00Z', fresh: '2026-02-20T00:00:00Z' }, now)), ['fresh'])
})
