import 'reflect-metadata'
import { ForbiddenException } from '@nestjs/common'
import { expect, jest, test } from '@jest/globals'
import pg from 'pg'
import { ApiController } from '../src/api-controller.js'
import { InventoryService } from '../src/inventory-service.js'
import { FormService } from '../src/form-service.js'

test('requires authorization before updating application settings', async () => {
  const pool = new pg.Pool()
  const query = jest.spyOn(pool, 'query').mockResolvedValue({ rows: [], rowCount: 1, command: 'INSERT', oid: 0, fields: [] })
  const inventory = new InventoryService(pool, false, null)
  const authorize = jest.fn<(header?: string) => Promise<number>>()
    .mockRejectedValueOnce(new ForbiddenException('not authorized')).mockResolvedValueOnce(Date.now() + 60000)
  const forms = new FormService(pool)
  const controller = new ApiController(inventory, authorize, forms)
  try {
    await expect(controller.updateSettings('Bearer invalid', { queryTimeoutMs: 2000 })).rejects.toMatchObject({ status: 403 })
    expect(query).not.toHaveBeenCalled()
    await expect(controller.updateSettings('Bearer valid', { queryTimeoutMs: 2000 })).resolves.toEqual({ queryTimeoutMs: 2000 })
    expect(query).toHaveBeenCalledTimes(1)
  } finally {
    await pool.end()
  }
})

test('delegates form catalog and submission operations', async () => {
  const pool = new pg.Pool()
  const inventory = new InventoryService(pool, false, null)
  const authorize = jest.fn<(header?: string) => Promise<number>>().mockResolvedValue(Date.now() + 60000)
  const forms = {
    listForms: jest.fn(async () => []),
    getActiveForm: jest.fn(async () => null),
    saveForm: jest.fn(async () => ({ formId: 'order_intake_v1' })),
    submitForm: jest.fn(async () => ({ id: 1 })),
  } as unknown as FormService
  const controller = new ApiController(inventory, authorize, forms)
  await expect(controller.getForms()).resolves.toEqual([])
  await expect(controller.getActiveForm()).resolves.toBeNull()
  await expect(controller.saveForm('Bearer valid', { formId: 'order_intake_v1', title: 'Order intake', version: 3, fields: [] })).resolves.toMatchObject({ formId: 'order_intake_v1' })
  await expect(controller.submitForm('Bearer valid', { formId: 'order_intake_v1', values: {} })).resolves.toMatchObject({ id: 1 })
  await pool.end()
})
