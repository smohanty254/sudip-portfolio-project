import 'reflect-metadata'
import { ForbiddenException } from '@nestjs/common'
import { expect, jest, test } from '@jest/globals'
import pg from 'pg'
import { ApiController } from '../src/api-controller.js'
import { InventoryService } from '../src/inventory-service.js'

test('requires authorization before updating application settings', async () => {
  const pool = new pg.Pool()
  const query = jest.spyOn(pool, 'query').mockResolvedValue({ rows: [], rowCount: 1, command: 'INSERT', oid: 0, fields: [] })
  const inventory = new InventoryService(pool, false, null)
  const authorize = jest.fn<(header?: string) => Promise<number>>()
    .mockRejectedValueOnce(new ForbiddenException('not authorized')).mockResolvedValueOnce(Date.now() + 60000)
  const controller = new ApiController(inventory, authorize)
  try {
    await expect(controller.updateSettings('Bearer invalid', { queryTimeoutMs: 2000 })).rejects.toMatchObject({ status: 403 })
    expect(query).not.toHaveBeenCalled()
    await expect(controller.updateSettings('Bearer valid', { queryTimeoutMs: 2000 })).resolves.toEqual({ queryTimeoutMs: 2000 })
    expect(query).toHaveBeenCalledTimes(1)
  } finally {
    await pool.end()
  }
})
