import { afterEach, expect, jest, test } from '@jest/globals'
import pg from 'pg'

const inventory = { list: jest.fn<() => Promise<unknown[]>>().mockResolvedValue([{ id: 1 }]) }
const register = jest.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined)
const app = {
  get: jest.fn(() => inventory),
  getHttpAdapter: () => ({ getInstance: () => ({ register }) }),
  enableShutdownHooks: jest.fn(),
}
const create = jest.fn<(...args: unknown[]) => Promise<typeof app>>().mockResolvedValue(app)
const cache = { get: jest.fn(), set: jest.fn(), close: jest.fn() }
const connectCache = jest.fn<(...args: unknown[]) => Promise<typeof cache>>().mockResolvedValue(cache)
jest.unstable_mockModule('@nestjs/core', () => ({ NestFactory: { create } }))
jest.unstable_mockModule('@nestjs/platform-fastify', () => ({ FastifyAdapter: class FastifyAdapter {} }))
jest.unstable_mockModule('mercurius', () => ({ default: jest.fn() }))
jest.unstable_mockModule('../src/inventory-cache.js', () => ({ connectInventoryCache: connectCache }))

const env = { ...process.env }
afterEach(() => {
  process.env = { ...env }
  jest.clearAllMocks()
})

test('rejects unsafe or incomplete application configuration before startup', async () => {
  const { createApp } = await import('../src/app.js')
  const pool = new pg.Pool()
  try {
    await expect(createApp(pool, { inventoryWritesEnabled: true, redisUrl: 'redis://localhost' }))
      .rejects.toThrow('Redis inventory caching requires inventory writes to be disabled')
    process.env.ENTRA_TENANT_ID = 'tenant'
    delete process.env.ENTRA_API_CLIENT_ID
    delete process.env.ENTRA_SPA_CLIENT_ID
    await expect(createApp(pool, { inventoryWritesEnabled: false })).rejects.toThrow('All ENTRA_TENANT_ID')
    expect(create).not.toHaveBeenCalled()
  } finally {
    await pool.end()
  }
})

test('configures cache and GraphQL on startup', async () => {
  const { createApp } = await import('../src/app.js')
  const pool = new pg.Pool()
  delete process.env.ENTRA_TENANT_ID
  delete process.env.ENTRA_API_CLIENT_ID
  delete process.env.ENTRA_SPA_CLIENT_ID
  try {
    await expect(createApp(pool, { inventoryWritesEnabled: false, redisUrl: 'redis://localhost' })).resolves.toBe(app)
    expect(connectCache).toHaveBeenCalledWith('redis://localhost')
    expect(create).toHaveBeenCalledTimes(1)
    expect(register).toHaveBeenCalledTimes(1)
    const options = register.mock.calls[0][1] as { resolvers: { Query: { inventory: () => Promise<unknown[]>; skills: () => unknown[] } } }
    await expect(options.resolvers.Query.inventory()).resolves.toEqual([{ id: 1 }])
    expect(options.resolvers.Query.skills()).not.toHaveLength(0)
    expect(app.enableShutdownHooks).toHaveBeenCalled()
  } finally {
    await pool.end()
  }
})

test('starts with complete Entra configuration and no cache', async () => {
  const { createApp } = await import('../src/app.js')
  const pool = new pg.Pool()
  process.env.ENTRA_TENANT_ID = 'tenant'
  process.env.ENTRA_API_CLIENT_ID = 'api'
  process.env.ENTRA_SPA_CLIENT_ID = 'spa'
  delete process.env.REDIS_URL
  delete process.env.INVENTORY_WRITES_ENABLED
  try {
    await expect(createApp(pool)).resolves.toBe(app)
    expect(connectCache).not.toHaveBeenCalled()
    expect(register).toHaveBeenCalledTimes(1)
  } finally {
    await pool.end()
  }
})
