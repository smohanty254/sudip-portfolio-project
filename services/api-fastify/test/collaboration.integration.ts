import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { io as connect } from 'socket.io-client'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { CollaborationLifecycle, createApp } from '../dist/app.js'
import { createAdminAuthorizer } from '../dist/admin-auth.js'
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
    const { publicKey, privateKey } = await generateKeyPair('RS256')
    const keys = createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), kid: 'test' }] })
    const authorize = createAdminAuthorizer({ tenantId: 'tenant', apiClientId: 'api', spaClientId: 'spa' }, keys)
    const token = (roles, expires) => new SignJWT({ tid: 'tenant', oid: 'user', azp: 'spa', scp: 'access_as_user', roles })
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .setIssuer('https://login.microsoftonline.com/tenant/v2.0').setAudience('api')
      .setIssuedAt().setExpirationTime(expires).sign(privateKey)
    const valid = await token(['Settings.Admin'], '5m')
    await app.init()
    app.get(CollaborationLifecycle).server = await createCollaborationServer(app.getHttpServer(), pool, ['http://localhost:5173'], authorize)
    await app.listen(0, '127.0.0.1')
    const url = await app.getUrl()
    const client = (accessToken) => {
      const socket = connect(url, { transports: ['websocket'], auth: { token: accessToken }, extraHeaders: { Origin: 'http://localhost:5173' }, reconnection: false })
      clients.push(socket)
      return socket
    }
    for (const accessToken of [undefined, await token([], '5m'), await token(['Settings.Admin'], '-1m')]) {
      const denied = client(accessToken)
      const [error] = await once(denied, 'connect_error')
      assert.equal(error.message, 'Authentication failed')
    }
    const open = async (accessToken = valid) => {
      const socket = client(accessToken)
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
    const expiring = await open(await token(['Settings.Admin'], '3s'))
    await once(expiring, 'disconnect')
    const disconnected = once(reconnected, 'disconnect')
    await app.close()
    await disconnected
  } finally {
    for (const client of clients) client.disconnect()
  }
})
