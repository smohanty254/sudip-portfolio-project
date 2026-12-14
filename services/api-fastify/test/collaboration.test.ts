import { createServer } from 'node:http'
import { once } from 'node:events'
import { expect, jest, test } from '@jest/globals'
import { UnauthorizedException } from '@nestjs/common'
import pg from 'pg'
import { io as connect } from 'socket.io-client'
import { createCollaborationServer } from '../src/collaboration.js'

test('rejects unauthorized clients and saves valid forms using revision checks', async () => {
  const pool = new pg.Pool()
  const field = { id: 'name', label: 'Name', type: 'text', required: true }
  const result = (rows: object[]) => ({ rows, rowCount: rows.length, command: 'SELECT', oid: 0, fields: [] })
  const query = jest.spyOn(pool, 'query')
    .mockResolvedValueOnce(result([]))
    .mockResolvedValueOnce(result([]))
    .mockResolvedValueOnce(result([{ revision: 0, fields: [field] }]))
    .mockResolvedValueOnce(result([{ revision: 1, fields: [field] }]))
    .mockResolvedValueOnce(result([]))
    .mockRejectedValueOnce(new Error('database unavailable'))
  const server = createServer()
  const io = await createCollaborationServer(server, pool, ['http://localhost:5173'], async (header) => {
    if (header !== 'Bearer valid') throw new UnauthorizedException('Rejected')
    return Date.now() + 60000
  })
  const clients: ReturnType<typeof connect>[] = []
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Expected TCP listener')
    const client = (token?: string) => {
      const instance = connect(`http://127.0.0.1:${address.port}`, {
        transports: ['websocket'], auth: { token }, extraHeaders: { Origin: 'http://localhost:5173' }, reconnection: false,
      })
      clients.push(instance)
      return instance
    }
    const denied = client()
    const deniedError = await new Promise<Error>((resolve) => denied.once('connect_error', resolve))
    expect(deniedError.message).toBe('Authentication failed')
    const first = client('valid')
    const second = client('valid')
    await Promise.all([
      new Promise<void>((resolve) => first.once('connect', resolve)),
      new Promise<void>((resolve) => second.once('connect', resolve)),
    ])
    const loaded = await first.timeout(2000).emitWithAck('form:load')
    expect(loaded.document.revision).toBe(0)
    const updated = new Promise<unknown>((resolve) => second.once('form:updated', resolve))
    const saved = await first.timeout(2000).emitWithAck('form:save', { revision: 0, fields: [field] })
    expect(saved.document.revision).toBe(1)
    expect(await updated).toEqual(saved.document)
    const stale = await second.timeout(2000).emitWithAck('form:save', { revision: 0, fields: [field] })
    expect(stale.conflict).toBe(true)
    const invalid = await second.timeout(2000).emitWithAck('form:save', { revision: 1, fields: [field, field] })
    expect(invalid.error).toBe('Invalid form document')
    const cycle = await second.timeout(2000).emitWithAck('form:save', {
      revision: 1, fields: [{ ...field, visibleWhen: { fieldId: 'name', equals: 'yes' } }],
    })
    expect(cycle.error).toBe('Invalid form document')
    const limits = await second.timeout(2000).emitWithAck('form:save', {
      revision: 1, fields: [{ ...field, min: 5, max: 2 }],
    })
    expect(limits.error).toBe('Invalid form document')
    const negativeLength = await second.timeout(2000).emitWithAck('form:save', {
      revision: 1, fields: [{ ...field, min: -1 }],
    })
    expect(negativeLength.error).toBe('Invalid form document')
    const missingDependency = await second.timeout(2000).emitWithAck('form:save', {
      revision: 1, fields: [{ ...field, visibleWhen: { fieldId: 'missing', equals: 'yes' } }],
    })
    expect(missingDependency.error).toBe('Invalid form document')
    const log = jest.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const failure = await first.timeout(2000).emitWithAck('form:load')
      expect(failure.error).toBe('Unable to load shared form')
      expect(log).toHaveBeenCalled()
    } finally {
      log.mockRestore()
    }
    expect(query).toHaveBeenCalledTimes(6)
  } finally {
    for (const client of clients) client.disconnect()
    await new Promise<void>((resolve) => io.close(() => resolve()))
    await pool.end()
  }
}, 15000)
