import test from 'node:test'
import assert from 'node:assert/strict'
import { TelegramError, sendTelegramMessage } from '../src/telegram.js'
import { json, mockFetch } from './helpers.js'

const base = { token: '123:SECRET-TELEGRAM-TOKEN', chatId: '42', text: 'hello' }
test('posts chat_id and text without link previews', async () => {
  const fetchImpl = mockFetch([['api.telegram.org', json({ ok: true })]])
  await sendTelegramMessage({ ...base, fetchImpl })
  const call = fetchImpl.calls[0]
  assert.equal(call.url, 'https://api.telegram.org/bot123:SECRET-TELEGRAM-TOKEN/sendMessage')
  assert.deepEqual(JSON.parse(call.init.body), { chat_id: '42', text: 'hello', disable_web_page_preview: true })
})
test('waits retry_after on 429 then succeeds', async () => {
  let n = 0; const waits = []
  const fetchImpl = mockFetch([['', () => (++n === 1 ? json({ ok: false, parameters: { retry_after: 4 } }, { status: 429 }) : json({ ok: true }))]])
  await sendTelegramMessage({ ...base, fetchImpl, sleep: async ms => { waits.push(ms) } })
  assert.deepEqual(waits, [4000])
})
test('errors never contain the bot token and explain likely causes', async () => {
  for (const [status, pattern] of [[401, /token is invalid/], [400, /TELEGRAM_CHAT_ID/], [403, /started a chat/]]) {
    const fetchImpl = mockFetch([['', json({ ok: false, description: 'Bad Request: chat not found' }, { status })]])
    await assert.rejects(sendTelegramMessage({ ...base, fetchImpl }), error => {
      assert.ok(error instanceof TelegramError); assert.match(error.message, pattern)
      assert.ok(!error.message.includes('SECRET-TELEGRAM-TOKEN') && !String(error.stack).includes('SECRET-TELEGRAM-TOKEN'))
      return true
    })
  }
})
test('network errors do not leak the URL (which contains the token)', async () => {
  const fetchImpl = async () => { throw new Error('request to https://api.telegram.org/bot123:SECRET-TELEGRAM-TOKEN/sendMessage failed') }
  await assert.rejects(sendTelegramMessage({ ...base, fetchImpl, sleep: async () => {}, maxRetries: 0 }), error => { assert.ok(!error.message.includes('SECRET')); return true })
})
