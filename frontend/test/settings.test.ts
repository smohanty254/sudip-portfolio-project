import assert from 'node:assert/strict'
import { test } from '@jest/globals'
import { fetchWithTimeout, parseAppSettings } from '../src/settings'

test('rejects invalid public settings', () => {
  assert.deepEqual(parseAppSettings({ queryTimeoutMs: 5000 }), { queryTimeoutMs: 5000 })
  for (const value of [null, {}, { queryTimeoutMs: 999 }, { queryTimeoutMs: 60001 }, { queryTimeoutMs: '5000' }]) {
    assert.throws(() => parseAppSettings(value))
  }
})

test('timeouts and query cancellations abort requests', async () => {
  const original = globalThis.fetch
  globalThis.fetch = (_url, init) => new Promise((_resolve, reject) => {
    const signal = init?.signal
    if (!signal) throw new Error('Missing request signal')
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
  try {
    await assert.rejects(fetchWithTimeout('/test', 20), { name: 'TimeoutError' })
    const controller = new AbortController()
    const request = fetchWithTimeout('/test', 10000, controller.signal)
    controller.abort()
    await assert.rejects(request, { name: 'AbortError' })
  } finally {
    globalThis.fetch = original
  }
})
