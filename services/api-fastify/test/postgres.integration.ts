import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { once } from 'node:events'
import pg from 'pg'
import { io as connect } from 'socket.io-client'
import { CollaborationLifecycle, createApp } from '../dist/app.js'
import { createCollaborationServer } from '../dist/collaboration.js'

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
    const settings = await http.inject({ method: 'GET', url: '/api/settings' })
    assert.equal(settings.statusCode, 200)
    assert.equal(typeof settings.json().queryTimeoutMs, 'number')
    const unauthorized = await http.inject({ method: 'PUT', url: '/api/settings', payload: { queryTimeoutMs: 2000 } })
    assert.equal(unauthorized.statusCode, 503)
  } finally {
    if (createdId) await pool.query('DELETE FROM inventory WHERE id = $1', [createdId])
    await app.close()
  }
})

test('collaboration uses PostgreSQL revision checks', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL })
  const app = await createApp(pool, { inventoryWritesEnabled: false })
  let socket
  try {
    await app.init()
    app.get(CollaborationLifecycle).server = await createCollaborationServer(app.getHttpServer(), pool, ['http://localhost:5173'], async () => Date.now() + 60000)
    await pool.query('DELETE FROM shared_form WHERE id = TRUE')
    await pool.query('INSERT INTO shared_form (id, fields) VALUES (TRUE, $1::jsonb)', [JSON.stringify([])])
    await app.listen(0, '127.0.0.1')
    socket = connect(await app.getUrl(), { transports: ['websocket'], extraHeaders: { Origin: 'http://localhost:5173' }, reconnection: false })
    await once(socket, 'connect')
    const fields = [{ id: 'name', label: 'Name', type: 'text', required: true }]
    const saved = await socket.timeout(2000).emitWithAck('form:save', { revision: 0, fields })
    assert.deepEqual(saved.document, { revision: 1, fields })
    const stale = await socket.timeout(2000).emitWithAck('form:save', { revision: 0, fields: [] })
    assert.equal(stale.conflict, true)
    const loaded = await socket.timeout(2000).emitWithAck('form:load')
    assert.deepEqual(loaded.document, saved.document)
  } finally {
    socket?.disconnect()
    await app.close()
  }
})
