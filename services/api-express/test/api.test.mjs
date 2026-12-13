import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { app } from '../dist/app.js'

test('serves the health and legacy summary endpoints', async () => {
  const server = app.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const base = `http://127.0.0.1:${server.address().port}`
    const health = await fetch(`${base}/health`)
    assert.equal(health.status, 200)
    assert.deepEqual(await health.json(), { status: 'ok', service: 'express-compatibility-api' })
    const summary = await fetch(`${base}/api/legacy/summary`)
    assert.equal(summary.status, 200)
    assert.match((await summary.json()).purpose, /legacy integrations/)
    assert.equal((await fetch(`${base}/missing`)).status, 404)
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  }
})
