import assert from 'node:assert/strict'
import { test } from '@jest/globals'
import { hasCircularVisibility, isFieldVisible, parseBounds } from '../src/form-rules'
import type { FieldDefinition } from '../src/form-rules'

test('validates numeric and text length bounds', () => {
  assert.deepEqual(parseBounds('text', '2', '8'), { min: 2, max: 8 })
  assert.deepEqual(parseBounds('number', '-1.5', ''), { min: -1.5, max: undefined })
  assert.throws(() => parseBounds('text', '-1', ''), /non-negative/)
  assert.throws(() => parseBounds('number', '5', '2'), /Minimum/)
  assert.throws(() => parseBounds('number', 'invalid', ''), /valid numbers/)
})

test('evaluates conditional visibility through dependencies and rejects cycles', () => {
  const fields: FieldDefinition[] = [
    { id: 'a', label: 'A', type: 'text', required: false },
    { id: 'b', label: 'B', type: 'text', required: false, visibleWhen: { fieldId: 'a', equals: 'yes' } },
    { id: 'c', label: 'C', type: 'text', required: false, visibleWhen: { fieldId: 'b', equals: 'ok' } },
  ]
  assert.equal(isFieldVisible(fields[2], fields, { a: 'yes', b: 'ok' }), true)
  assert.equal(isFieldVisible(fields[2], fields, { a: 'no', b: 'ok' }), false)
  assert.equal(isFieldVisible(fields[2], fields.slice(1), { a: 'yes', b: 'ok' }), false)
  fields[0].visibleWhen = { fieldId: 'c', equals: 'value' }
  assert.equal(hasCircularVisibility(fields), true)
  assert.equal(isFieldVisible(fields[2], fields, { a: 'yes', b: 'ok', c: 'value' }), false)
})
