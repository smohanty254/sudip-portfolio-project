import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createClient } from 'redis'
import { createApp } from '../dist/app.js'

test('rejects caching while inventory writes are enabled', async () => {
  await assert.rejects(
    createApp(undefined, { inventoryWritesEnabled: true, redisUrl: 'redis://127.0.0.1:6379' }),
    /requires inventory writes to be disabled/,
  )
})

test('caches read-only inventory in Redis with a bounded lifetime', { skip: !process.env.TEST_REDIS_URL }, async () => {
  const redis = createClient({ url: process.env.TEST_REDIS_URL })
  redis.on('error', (error) => console.error('Test Redis error:', error.message))
  await redis.connect()
  const key = 'showcase:inventory:v1'
  let queries = 0
  const pool = {
    async query(sql) {
      if (sql.includes('CREATE TABLE')) return { rows: [] }
      if (sql.includes('SELECT id')) {
        queries++
        return { rows: [{ id: '1', name: 'Keyboard', category: 'Devices', stock: 3, status: 'Low stock' }] }
      }
      throw new Error(`Unexpected SQL: ${sql}`)
    },
    async end() {},
  }
  let app
  try {
    await redis.del(key)
    app = await createApp(pool, { inventoryWritesEnabled: false, redisUrl: process.env.TEST_REDIS_URL })
    await app.init()
    const http = app.getHttpAdapter().getInstance()
    await http.ready()
    const first = await http.inject({ method: 'GET', url: '/api/inventory' })
    const second = await http.inject({ method: 'GET', url: '/api/inventory' })
    assert.equal(first.statusCode, 200)
    assert.deepEqual(second.json(), first.json())
    assert.equal(queries, 1)
    const ttl = await redis.ttl(key)
    assert.ok(ttl > 0 && ttl <= 15)
    await redis.set(key, '"invalid"')
    const invalid = await http.inject({ method: 'GET', url: '/api/inventory' })
    assert.equal(invalid.statusCode, 500)
    assert.equal(queries, 1)
  } finally {
    await app?.close()
    await redis.del(key)
    await redis.close()
  }
})
