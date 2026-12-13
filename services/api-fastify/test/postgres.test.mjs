import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import pg from 'pg'
import { createApp } from '../dist/app.js'

test('REST and GraphQL use PostgreSQL', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL })
  const app = await createApp(pool, { inventoryWritesEnabled: true })
  let createdId
  try {
    await app.init()
    const http = app.getHttpAdapter().getInstance()
    await http.ready()
    const name = `test-${randomUUID()}`
    const response = await http.inject({
      method: 'POST', url: '/api/inventory',
      payload: { name, category: 'Tests', stock: 3 },
    })
    assert.equal(response.statusCode, 201)
    createdId = response.json().id
    const query = await http.inject({
      method: 'POST', url: '/graphql', payload: { query: '{ inventory { id name status } }' },
    })
    assert.equal(query.statusCode, 200)
    assert.ok(query.json().data.inventory.some((item) => item.id === createdId && item.name === name && item.status === 'Low stock'))
  } finally {
    if (createdId) await pool.query('DELETE FROM inventory WHERE id = $1', [createdId])
    await app.close()
  }
})
