export type FieldType = 'text' | 'email' | 'number'
export type FieldDefinition = {
  id: string
  label: string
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
