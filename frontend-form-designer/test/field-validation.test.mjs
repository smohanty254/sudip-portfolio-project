import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validateFieldLabel } from '../src/field-validation.ts'

test('requires at least two non-padding characters', () => {
  assert.equal(validateFieldLabel('  '), 'Enter at least two characters.')
  assert.equal(validateFieldLabel(' a '), 'Enter at least two characters.')
  assert.equal(validateFieldLabel(' ab '), true)
})
