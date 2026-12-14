import type { Server as HttpServer } from 'node:http'
import type pg from 'pg'
import { Server } from 'socket.io'
import { z } from 'zod'
import type { createAdminAuthorizer } from './admin-auth.js'

const fieldSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9-]{1,64}$/),
  label: z.string().trim().min(2).max(120),
  type: z.enum(['text', 'email', 'number']),
  required: z.boolean(),
  min: z.number().finite().optional(),
  max: z.number().finite().optional(),
  visibleWhen: z.object({ fieldId: z.string().max(64), equals: z.string().min(1).max(120) }).strict().optional(),
}).strict()

const documentSchema = z.object({
  revision: z.number().int().min(0).max(2147483646),
  fields: z.array(fieldSchema).max(50),
}).strict().superRefine(({ fields }, ctx) => {
  const byId = new Map(fields.map((field) => [field.id, field]))
  if (byId.size !== fields.length) ctx.addIssue({ code: 'custom', message: 'Duplicate field IDs' })
  for (const field of fields) {
    if ((field.min !== undefined && field.max !== undefined && field.min > field.max) ||
        (field.type !== 'number' && [field.min, field.max].some((value) => value !== undefined && (!Number.isInteger(value) || value < 0)))) {
      ctx.addIssue({ code: 'custom', message: 'Invalid field limits' })
    }
    const visited = new Set<string>()
    let current: typeof field | undefined = field
    while (current?.visibleWhen) {
      if (visited.has(current.id) || !byId.has(current.visibleWhen.fieldId)) {
        ctx.addIssue({ code: 'custom', message: 'Invalid visibility dependency' })
        break
      }
      visited.add(current.id)
      current = byId.get(current.visibleWhen.fieldId)
    }
  }
})

const initialFields = [
  { id: 'name', label: 'Full name', type: 'text', required: true },
  { id: 'email', label: 'Work email', type: 'email', required: true },
]

export async function createCollaborationServer(
  server: HttpServer,
  pool: pg.Pool,
  origins: string[],
  authorize: ReturnType<typeof createAdminAuthorizer>,
) {
  if (!origins.length) throw new Error('Collaboration requires an explicit origin allowlist')
  await pool.query(`CREATE TABLE IF NOT EXISTS shared_form (
    id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    revision INTEGER NOT NULL DEFAULT 0,
    fields JSONB NOT NULL
  )`)
  await pool.query('INSERT INTO shared_form (id, fields) VALUES (TRUE, $1::jsonb) ON CONFLICT (id) DO NOTHING', [JSON.stringify(initialFields)])
  const io = new Server(server, {
    transports: ['websocket'],
    maxHttpBufferSize: 16384,
    allowRequest: (request, callback) => callback(null, Boolean(request.headers.origin && origins.includes(request.headers.origin))),
  })
  const clients = new Map<string, number>()
  const rates = new Map<string, { started: number; count: number }>()

  io.use((socket, next) => {
    const token: unknown = socket.handshake.auth.token
    authorize(typeof token === 'string' ? `Bearer ${token}` : undefined)
      .then((expiresAt) => {
        if (typeof expiresAt !== 'number' || expiresAt <= Date.now()) {
          next(new Error('Authentication failed'))
          return
        }
        socket.data.expiresAt = expiresAt
        next()
      })
      .catch((error: unknown) => {
        if (!(error instanceof Error && 'getStatus' in error)) console.error('Collaboration authorization failed:', error)
        next(new Error('Authentication failed'))
      })
  })

  function allowEvent(ip: string) {
    const now = Date.now()
    const current = rates.get(ip)
    if (!current || now - current.started >= 10000) {
      if (rates.size >= 1000) {
        for (const [address, rate] of rates) if (now - rate.started >= 10000) rates.delete(address)
        if (rates.size >= 1000 && !current) return false
      }
      rates.set(ip, { started: now, count: 1 })
      return true
    }
    return ++current.count <= 30
  }

  io.on('connection', (socket) => {
    const ip = socket.handshake.address
    const count = clients.get(ip) ?? 0
    if (count >= 10 || io.engine.clientsCount > 100) {
      socket.disconnect(true)
      return
    }
    clients.set(ip, count + 1)
    const expiresAt: number = socket.data.expiresAt
    let expiryTimer: ReturnType<typeof setTimeout>
    function disconnectWhenExpired() {
      const remaining = expiresAt - Date.now()
      if (remaining <= 0) socket.disconnect(true)
      else expiryTimer = setTimeout(disconnectWhenExpired, Math.min(remaining, 2147483647))
    }
    socket.on('disconnect', () => {
      clearTimeout(expiryTimer)
      const remaining = (clients.get(ip) ?? 1) - 1
      if (remaining) clients.set(ip, remaining)
      else clients.delete(ip)
    })
    disconnectWhenExpired()
    socket.on('form:load', async (ack: unknown) => {
      if (typeof ack !== 'function') return
      if (!allowEvent(ip)) { ack({ ok: false, error: 'Too many requests' }); return }
      try {
        const { rows } = await pool.query('SELECT revision, fields FROM shared_form WHERE id = TRUE')
        ack({ ok: true, document: rows[0] })
      } catch (error) {
        console.error('Unable to load shared form:', error)
        ack({ ok: false, error: 'Unable to load shared form' })
      }
    })
    socket.on('form:save', async (payload: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return
      if (!allowEvent(ip)) { ack({ ok: false, error: 'Too many requests' }); return }
      const parsed = documentSchema.safeParse(payload)
      if (!parsed.success) { ack({ ok: false, error: 'Invalid form document' }); return }
      try {
        const { rows } = await pool.query(
          'UPDATE shared_form SET fields = $1::jsonb, revision = revision + 1 WHERE id = TRUE AND revision = $2 RETURNING revision, fields',
          [JSON.stringify(parsed.data.fields), parsed.data.revision],
        )
        if (!rows.length) { ack({ ok: false, conflict: true, error: 'The form changed; reload before saving.' }); return }
        socket.broadcast.emit('form:updated', rows[0])
        ack({ ok: true, document: rows[0] })
      } catch (error) {
        console.error('Unable to save shared form:', error)
        ack({ ok: false, error: 'Unable to save shared form' })
      }
    })
  })
  return io
}
