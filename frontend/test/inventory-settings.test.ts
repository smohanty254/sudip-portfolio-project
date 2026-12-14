import assert from 'node:assert/strict'
import { test } from '@jest/globals'
import { parseInventorySettings } from '../src/inventory-settings'

test('reads the inventory write setting', () => {
  assert.deepEqual(parseInventorySettings({ writesEnabled: true }), { writesEnabled: true })
  assert.deepEqual(parseInventorySettings({ writesEnabled: false }), { writesEnabled: false })
})

test('rejects missing and malformed write settings', () => {
  for (const value of [null, {}, { writesEnabled: 'true' }, { writesEnabled: 1 }]) {
    assert.throws(() => parseInventorySettings(value), /Invalid inventory settings response/)
  }
})
