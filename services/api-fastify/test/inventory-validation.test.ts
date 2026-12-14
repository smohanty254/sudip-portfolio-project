import assert from 'node:assert/strict'
import { test } from '@jest/globals'
import { parseInventory } from '../src/inventory-validation.js'

test('trims valid fields and allows zero stock', () => {
  assert.deepEqual(parseInventory({ name: ' Pen ', category: ' Office ', stock: 0 }), {
    name: 'Pen', category: 'Office', stock: 0,
  })
})

test('rejects invalid input and unexpected properties', () => {
  const valid = { name: 'Pen', category: 'Office', stock: 1 }
  for (const input of [
    null, [], {}, { ...valid, name: '  ' }, { ...valid, category: 'x'.repeat(81) },
    { ...valid, stock: -1 }, { ...valid, stock: 1.5 }, { ...valid, stock: 2147483648 },
    { ...valid, stock: '1' }, { ...valid, unexpected: true },
  ]) {
    assert.equal(parseInventory(input), null)
  }
})
