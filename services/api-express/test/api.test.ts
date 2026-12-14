import assert from 'node:assert/strict'
import { once } from 'node:events'
import { expect, test } from '@jest/globals'
import { app } from '../src/app.js'

test('serves the health and legacy summary endpoints', async () => {
  const server = app.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Expected TCP listener')
    const base = `http://127.0.0.1:${address.port}`
    const health = await fetch(`${base}/health`)
    assert.equal(health.status, 200)
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(health.headers.get('x-frame-options'), 'SAMEORIGIN')
    assert.equal(health.headers.get('x-powered-by'), null)
    expect(await health.json()).toEqual({ status: 'ok', service: 'express-compatibility-api' })
    const summary = await fetch(`${base}/api/legacy/summary`)
    assert.equal(summary.status, 200)
    assert.match((await summary.json()).purpose, /legacy integrations/)
    assert.equal((await fetch(`${base}/missing`)).status, 404)
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  }
})
