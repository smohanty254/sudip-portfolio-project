import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { io as connect } from 'socket.io-client'
import { CollaborationLifecycle, createApp } from '../dist/app.js'
import { createCollaborationServer } from '../dist/collaboration.js'

test('collaboration validates, broadcasts and rejects stale revisions across reconnects', async () => {
  let document = { revision: 0, fields: [{ id: 'name', label: 'Full name', type: 'text', required: true }] }
  const pool = {
    async query(sql, params) {
      if (sql.startsWith('SELECT revision')) return { rows: [document] }
      if (sql.startsWith('UPDATE shared_form')) {
        if (params[1] !== document.revision) return { rows: [] }
        document = { revision: document.revision + 1, fields: JSON.parse(params[0]) }
        return { rows: [document] }
      }
      return { rows: [] }
    },
    async end() {},
  }
  const app = await createApp(pool, { inventoryWritesEnabled: false })
  const clients = []
  try {
    await app.init()
    app.get(CollaborationLifecycle).server = await createCollaborationServer(app.getHttpServer(), pool, ['http://localhost:5173'])
    await app.listen(0, '127.0.0.1')
    const url = await app.getUrl()
    const open = async () => {
      const socket = connect(url, { transports: ['websocket'], extraHeaders: { Origin: 'http://localhost:5173' }, reconnection: false })
      clients.push(socket)
      await once(socket, 'connect')
      return socket
    }
    const first = await open()
    const second = await open()
    const initial = await first.timeout(2000).emitWithAck('form:load')
    assert.equal(initial.document.revision, 0)
    const updated = once(second, 'form:updated')
    const fields = [{ id: 'email', label: 'Email', type: 'email', required: true }]
    const saved = await first.timeout(2000).emitWithAck('form:save', { revision: 0, fields })
    assert.equal(saved.document.revision, 1)
    assert.deepEqual((await updated)[0], saved.document)
    const stale = await second.timeout(2000).emitWithAck('form:save', { revision: 0, fields })
    assert.equal(stale.conflict, true)
    const invalid = await second.timeout(2000).emitWithAck('form:save', { revision: 1, fields: [fields[0], fields[0]] })
    assert.equal(invalid.ok, false)
    second.disconnect()
    const reconnected = await open()
    const loaded = await reconnected.timeout(2000).emitWithAck('form:load')
    assert.deepEqual(loaded.document, saved.document)
    const disconnected = once(reconnected, 'disconnect')
    await app.close()
    await disconnected
  } finally {
    for (const client of clients) client.disconnect()
  }
})
