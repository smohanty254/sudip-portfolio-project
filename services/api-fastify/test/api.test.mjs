import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createApp } from '../dist/app.js'

const items = []
const pool = {
  async query(sql, values) {
    if (sql.includes('CREATE TABLE')) return { rows: [] }
    if (sql.includes('INSERT INTO')) {
      const [name, category, stock] = values
      const item = { id: String(items.length + 1), name, category, stock, status: stock < 10 ? 'Low stock' : 'Healthy' }
      items.push(item)
      return { rows: [item] }
    }
    if (sql.includes('SELECT id')) return { rows: items }
    throw new Error(`Unexpected SQL: ${sql}`)
  },
  async end() {},
}

let app
let http
before(async () => {
  app = await createApp(pool)
  await app.init()
  http = app.getHttpAdapter().getInstance()
  await http.ready()
})
after(async () => { await app?.close() })

test('REST validates and creates inventory, which GraphQL also returns', async () => {
  const invalid = await http.inject({ method: 'POST', url: '/api/inventory', payload: { name: ' ', category: 'Tools', stock: 1 } })
  assert.equal(invalid.statusCode, 400)
  const created = await http.inject({ method: 'POST', url: '/api/inventory', payload: { name: ' Keyboard ', category: 'Devices', stock: 3 } })
  assert.equal(created.statusCode, 201)
  assert.deepEqual(created.json(), { id: '1', name: 'Keyboard', category: 'Devices', stock: 3, status: 'Low stock' })
  const listed = await http.inject({ method: 'GET', url: '/api/inventory' })
  assert.deepEqual(listed.json(), [created.json()])
  const query = await http.inject({ method: 'POST', url: '/graphql', payload: { query: '{ inventory { id name status } }' } })
  assert.equal(query.statusCode, 200)
  assert.deepEqual(query.json().data.inventory, [{ id: '1', name: 'Keyboard', status: 'Low stock' }])
})
