/**
 * @jest-environment jsdom
 */
import { describe, expect, test } from '@jest/globals'
import { buildStepSchema, deserializeTemplate, evaluateRule, rebuildSectionOrder, serializeTemplate } from '../src/form-template'

describe('modular form template', () => {
  test('evaluates AND and OR conditional rules', () => {
    expect(evaluateRule({
      id: 'rule-1', combinator: 'AND',
      conditions: [{ fieldId: 'country', operator: 'equals', value: 'India' }, { fieldId: 'age', operator: 'greater_than', value: 18 }],
      action: 'SHOW_FIELD',
    }, { country: 'India', age: 24 })).toBe(true)

    expect(evaluateRule({
      id: 'rule-2', combinator: 'OR',
      conditions: [{ fieldId: 'status', operator: 'equals', value: 'new' }, { fieldId: 'status', operator: 'equals', value: 'open' }],
      action: 'HIDE_FIELD',
    }, { status: 'open' })).toBe(true)
  })

  test('builds step validation and round-trips JSON', () => {
    const section = {
      id: 'customer', title: 'Customer', orderIndex: 0,
      questions: [{
        id: 'email', sectionId: 'customer', type: 'text' as const, label: 'Email', orderIndex: 0,
        validation: { required: true, pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$', customErrorMessage: 'Invalid email' },
      }],
    }
    const schema = buildStepSchema(section, {})
    expect(schema.safeParse({ email: 'bad' }).success).toBe(false)
    expect(schema.safeParse({ email: 'valid@example.com' }).success).toBe(true)

    const template = { id: 'template-1', title: 'Intake', description: 'Test form', sections: rebuildSectionOrder([section]) }
    expect(deserializeTemplate(serializeTemplate(template)).id).toBe('template-1')
  })
})
