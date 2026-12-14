import assert from 'node:assert/strict'
import { test } from '@jest/globals'
import { validateFieldLabel } from '../src/field-validation'

test('requires at least two non-padding characters', () => {
  assert.equal(validateFieldLabel('  '), 'Enter at least two characters.')
  assert.equal(validateFieldLabel(' a '), 'Enter at least two characters.')
  assert.equal(validateFieldLabel(' ab '), true)
})
