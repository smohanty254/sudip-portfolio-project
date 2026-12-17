import { describe, expect, jest, test } from '@jest/globals'
import type pg from 'pg'
import { FormService } from '../src/form-service.js'

function poolWith(rows: Record<string, unknown>[] = []) {
  return { query: jest.fn(async () => ({ rows })) } as unknown as pg.Pool
}

describe('FormService', () => {
  test('creates form tables and saves an active form', async () => {
    const pool = poolWith([{ form_id: 'order_intake_v1', title: 'Order intake', version: 3, schema_json: { fields: [{ id: 'name', label: 'Name', type: 'text', required: true }] }, active_for_inventory: true, updated_at: new Date() }])
    const service = new FormService(pool)
    await service.onModuleInit()
    await expect(service.saveForm({ formId: 'order_intake_v1', title: 'Order intake', version: 3, fields: [{ id: 'name', label: 'Name', type: 'text', required: true }] })).resolves.toMatchObject({ formId: 'order_intake_v1', title: 'Order intake' })
  })

  test('returns active form for inventory', async () => {
    const pool = poolWith([{ form_id: 'order_intake_v1', title: 'Order intake', version: 3, schema_json: { fields: [] }, active_for_inventory: true, updated_at: new Date() }])
    const service = new FormService(pool)
    await service.onModuleInit()
    await expect(service.getActiveForm()).resolves.toMatchObject({ formId: 'order_intake_v1', fields: [] })
  })

  test('stores form submissions', async () => {
    const pool = poolWith([{ id: 1, form_id: 'order_intake_v1', values_json: { customer_name: 'Acme' } }])
    const service = new FormService(pool)
    await service.onModuleInit()
    await expect(service.submitForm({ formId: 'order_intake_v1', values: { customer_name: 'Acme' } })).resolves.toMatchObject({ form_id: 'order_intake_v1' })
  })
})
