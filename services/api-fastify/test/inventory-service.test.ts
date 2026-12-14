import { describe, expect, jest, test } from '@jest/globals'
import pg from 'pg'
import { InventoryService } from '../src/inventory-service.js'

describe('InventoryService database operations', () => {
  test('returns inventory from the database', async () => {
    const pool = new pg.Pool()
    const rows = [{ id: '1', name: 'Widget', category: 'Tests', stock: 3, status: 'Low stock' }]
    const query = jest.spyOn(pool, 'query').mockResolvedValueOnce({ rows, rowCount: 1, command: 'SELECT', oid: 0, fields: [] })
    const service = new InventoryService(pool, false, null)

    await expect(service.list()).resolves.toEqual(rows)
    expect(query).toHaveBeenCalledWith(expect.stringContaining('FROM inventory'), ['Low stock', 'Healthy'])
    await pool.end()
  })

  test('rejects invalid and disabled writes without querying the database', async () => {
    const pool = new pg.Pool()
    const query = jest.spyOn(pool, 'query')
    await expect(new InventoryService(pool, false, null).create({ name: 'Widget', category: 'Tests', stock: 1 })).rejects.toMatchObject({ status: 403 })
    await expect(new InventoryService(pool, true, null).create({ name: '', category: 'Tests', stock: -1 })).rejects.toMatchObject({ status: 400 })
    expect(query).not.toHaveBeenCalled()
    await pool.end()
  })

  test('persists validated settings using a parameterized query', async () => {
    const pool = new pg.Pool()
    const query = jest.spyOn(pool, 'query').mockResolvedValueOnce({ rows: [], rowCount: 1, command: 'INSERT', oid: 0, fields: [] })
    const service = new InventoryService(pool, false, null)
    await expect(service.saveSettings({ queryTimeoutMs: 2000 })).resolves.toEqual({ queryTimeoutMs: 2000 })
    expect(query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO app_settings'), [2000])
    await expect(service.saveSettings({ queryTimeoutMs: 1 })).rejects.toMatchObject({ status: 400 })
    expect(query).toHaveBeenCalledTimes(1)
    await pool.end()
  })

  test('propagates database failures', async () => {
    const pool = new pg.Pool()
    jest.spyOn(pool, 'query').mockRejectedValueOnce(new Error('database unavailable'))
    await expect(new InventoryService(pool, false, null).list()).rejects.toThrow('database unavailable')
    await pool.end()
  })

  test('initializes storage and reads default and saved settings', async () => {
    const pool = new pg.Pool()
    const empty = { rows: [], rowCount: 0, command: 'SELECT', oid: 0, fields: [] }
    const query = jest.spyOn(pool, 'query')
      .mockResolvedValueOnce(empty)
      .mockResolvedValueOnce(empty)
      .mockResolvedValueOnce(empty)
      .mockResolvedValueOnce({ ...empty, rows: [{ query_timeout_ms: 4500 }], rowCount: 1 })
    const service = new InventoryService(pool, false, null)
    try {
      await service.onModuleInit()
      expect(query).toHaveBeenNthCalledWith(1, expect.stringContaining('CREATE TABLE IF NOT EXISTS inventory'))
      expect(query).toHaveBeenNthCalledWith(2, expect.stringContaining('CREATE TABLE IF NOT EXISTS app_settings'))
      const { defaultSettings } = await import('../src/app-settings.js')
      await expect(service.getSettings()).resolves.toEqual(defaultSettings)
      await expect(service.getSettings()).resolves.toEqual({ queryTimeoutMs: 4500 })
    } finally {
      await service.onApplicationShutdown()
    }
  })

  test('creates a validated inventory item when writes are enabled', async () => {
    const pool = new pg.Pool()
    const item = { id: '1', name: 'Widget', category: 'Tests', stock: 3, status: 'Low stock' }
    const query = jest.spyOn(pool, 'query').mockResolvedValueOnce({ rows: [item], rowCount: 1, command: 'INSERT', oid: 0, fields: [] })
    try {
      await expect(new InventoryService(pool, true, null).create({ name: ' Widget ', category: 'Tests', stock: 3 })).resolves.toEqual(item)
      expect(query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO inventory'), ['Widget', 'Tests', 3])
    } finally {
      await pool.end()
    }
  })

  test('uses the cache on hits and stores database results on misses', async () => {
    const pool = new pg.Pool()
    const rows = [{ id: '1', name: 'Widget', category: 'Tests', stock: 3, status: 'Low stock' }]
    const query = jest.spyOn(pool, 'query').mockResolvedValue({ rows, rowCount: 1, command: 'SELECT', oid: 0, fields: [] })
    const cache = {
      get: jest.fn<() => Promise<unknown[] | null>>().mockResolvedValueOnce(rows).mockResolvedValueOnce(null),
      set: jest.fn<(items: unknown[]) => Promise<void>>().mockResolvedValue(undefined),
      close: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
    }
    const service = new InventoryService(pool, false, cache)
    await expect(service.list()).resolves.toEqual(rows)
    expect(query).not.toHaveBeenCalled()
    await expect(service.list()).resolves.toEqual(rows)
    expect(query).toHaveBeenCalledTimes(1)
    expect(cache.set).toHaveBeenCalledWith(rows)
    await service.onApplicationShutdown()
    expect(cache.close).toHaveBeenCalledTimes(1)
  })
})
