export type FieldType = 'text' | 'email' | 'number' | 'select' | 'checkbox' | 'file' | 'date' | 'repeater' | 'computed'
export type ConditionOperator = 'eq' | 'neq' | 'gte' | 'lte' | 'gt' | 'lt'

export type FieldCondition = {
  field: string
  op: ConditionOperator
  value: string | number
}

export type BlueprintField = {
  id: string
  type: FieldType
  label: string
  bind?: string
  options?: Array<{ label: string; value: string }>
  validation?: { required?: boolean; pattern?: string; min?: number; max?: number }
  conditions?: { visibleWhen?: FieldCondition; requiredWhen?: FieldCondition }
  minRows?: number
  maxRows?: number
  fields?: BlueprintField[]
  formula?: string
}

export type FormStep = {
  id: string
  title: string
  skipWhen?: FieldCondition
  sections: Array<{ id: string; title: string; layout?: { columns: number }; fields: BlueprintField[] }>
}

export type FormBlueprint = {
  formId: string
  version: number
  settings: { submitEndpoint: string; draftStorage: 'local' | 'server' | 'local+server' }
  steps: FormStep[]
  rules: Array<{ id: string; when: FieldCondition; then: { setField: { field: string; value: string | number } } }>
}

export type FieldDefinition = {
  id: string
  label: string
  parentQuestionId?: string
  type: FieldType
  required: boolean
  min?: number
  max?: number
  visibleWhen?: { fieldId: string; equals: string }
}

export function parseBounds(type: FieldType, min: string, max: string): { min?: number; max?: number } {
  const parse = (value: string) => value.trim() === '' ? undefined : Number(value)
  const lower = parse(min)
  const upper = parse(max)
  for (const bound of [lower, upper]) {
    if (bound !== undefined && (!Number.isFinite(bound) || (type !== 'number' && (!Number.isInteger(bound) || bound < 0)))) {
      throw new Error(type === 'number' ? 'Limits must be valid numbers.' : 'Length limits must be non-negative whole numbers.')
    }
  }
  if (lower !== undefined && upper !== undefined && lower > upper) {
    throw new Error('Minimum must not exceed maximum.')
  }
  return { min: lower, max: upper }
}

export function hasCircularVisibility(fields: FieldDefinition[]): boolean {
  const byId = new Map(fields.map((field) => [field.id, field]))
  return fields.some((field) => {
    const visited = new Set<string>()
    let current: FieldDefinition | undefined = field
    while (current?.visibleWhen) {
      if (visited.has(current.id)) return true
      visited.add(current.id)
      current = byId.get(current.visibleWhen.fieldId)
    }
    return false
  })
}

export function evaluateCondition(condition: FieldCondition | undefined, values: Record<string, string | number>): boolean {
  if (!condition) return true
  const actual = values[condition.field]
  switch (condition.op) {
    case 'eq': return actual === condition.value
    case 'neq': return actual !== condition.value
    case 'gte': return Number(actual) >= Number(condition.value)
    case 'lte': return Number(actual) <= Number(condition.value)
    case 'gt': return Number(actual) > Number(condition.value)
    case 'lt': return Number(actual) < Number(condition.value)
    default: return false
  }
}

export function calculateRepeaterTotals(values: Record<string, string | number>, rows: Array<Record<string, string | number>>): number {
  void values
  return rows.reduce((total, row) => total + (Number(row.qty ?? 0) * Number(row.unit_price ?? 0)), 0)
}

export function isFieldVisible(field: FieldDefinition, fields: FieldDefinition[], values: Record<string, string>): boolean {
  const byId = new Map(fields.map((item) => [item.id, item]))
  const visited = new Set<string>()
  let current: FieldDefinition | undefined = field
  while (current?.visibleWhen) {
    if (visited.has(current.id)) return false
    visited.add(current.id)
    const dependency = byId.get(current.visibleWhen.fieldId)
    if (!dependency || values[dependency.id] !== current.visibleWhen.equals) return false
    current = dependency
  }
  return true
}
