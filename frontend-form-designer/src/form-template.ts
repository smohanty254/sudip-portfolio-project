import { z } from 'zod'

export type QuestionType = 'text' | 'number' | 'select' | 'checkbox' | 'file' | 'date'

export type ValidationRules = {
  required: boolean
  minLength?: number
  maxLength?: number
  min?: number
  max?: number
  pattern?: string
  customErrorMessage?: string
}

export type ConditionOperator = 'equals' | 'not_equals' | 'contains' | 'greater_than'
export type ConditionalAction = 'SHOW_FIELD' | 'HIDE_FIELD' | 'SKIP_TO_STEP' | 'AUTO_UPDATE_VALUE'

export type ConditionalRule = {
  id: string
  combinator: 'AND' | 'OR'
  conditions: Array<{ fieldId: string; operator: ConditionOperator; value: string | number | boolean }>
  action: ConditionalAction
  targetFieldId?: string
  targetStepId?: string
  value?: string | number | boolean
}

export type FormQuestion = {
  id: string
  sectionId: string
  parentQuestionId?: string
  type: QuestionType
  label: string
  placeholder?: string
  defaultValue?: string | number | boolean
  orderIndex: number
  options?: Array<{ label: string; value: string }>
  validation: ValidationRules
  conditionalLogic?: ConditionalRule[]
  childQuestions?: FormQuestion[]
}

export type FormSection = {
  id: string
  title: string
  orderIndex: number
  questions: FormQuestion[]
  skipLogic?: ConditionalRule[]
}

export type FormTemplate = {
  id: string
  title: string
  description: string
  sections: FormSection[]
  tenantId?: string
}

export function evaluateRule(rule: ConditionalRule, values: Record<string, unknown>): boolean {
  const results = rule.conditions.map((condition) => {
    const actual = values[condition.fieldId]
    switch (condition.operator) {
      case 'equals': return actual === condition.value
      case 'not_equals': return actual !== condition.value
      case 'contains': return String(actual ?? '').toLowerCase().includes(String(condition.value).toLowerCase())
      case 'greater_than': return Number(actual) > Number(condition.value)
      default: return false
    }
  })
  return rule.combinator === 'AND' ? results.every(Boolean) : results.some(Boolean)
}

export function getQuestionsForSection(section: FormSection): FormQuestion[] {
  return [...section.questions].sort((left, right) => left.orderIndex - right.orderIndex)
}

export function rebuildQuestionOrder(questions: FormQuestion[], sectionId: string): FormQuestion[] {
  return [...questions].map((question, index) => ({ ...question, sectionId, orderIndex: index }))
}

export function rebuildSectionOrder(sections: FormSection[]): FormSection[] {
  return [...sections].map((section, index) => ({
    ...section,
    orderIndex: index,
    questions: rebuildQuestionOrder(section.questions, section.id),
  }))
}

export function buildStepSchema(section: FormSection, values: Record<string, unknown>): z.ZodObject<Record<string, z.ZodTypeAny>> {
  const shape: Record<string, z.ZodTypeAny> = {}

  for (const question of getQuestionsForSection(section)) {
    const hidden = question.conditionalLogic?.some((rule) =>
      evaluateRule(rule, values) && rule.action === 'HIDE_FIELD'
    )
    if (hidden) continue

    let schema: z.ZodTypeAny
    switch (question.type) {
      case 'number': {
        let numberSchema = z.coerce.number({ message: question.validation.customErrorMessage ?? 'Enter a valid number.' })
        if (question.validation.min !== undefined) numberSchema = numberSchema.min(question.validation.min, question.validation.customErrorMessage)
        if (question.validation.max !== undefined) numberSchema = numberSchema.max(question.validation.max, question.validation.customErrorMessage)
        schema = numberSchema
        break
      }
      case 'checkbox':
        schema = z.boolean()
        break
      case 'date':
      case 'file':
      case 'select':
      case 'text':
      default: {
        let textSchema = z.string()
        if (question.validation.minLength !== undefined) textSchema = textSchema.min(question.validation.minLength, question.validation.customErrorMessage)
        if (question.validation.maxLength !== undefined) textSchema = textSchema.max(question.validation.maxLength, question.validation.customErrorMessage)
        if (question.validation.pattern) textSchema = textSchema.regex(new RegExp(question.validation.pattern), question.validation.customErrorMessage)
        schema = textSchema
        break
      }
    }

    if (!question.validation.required) {
      schema = schema.optional()
    } else if (question.type === 'checkbox') {
      schema = z.literal(true, { error: question.validation.customErrorMessage ?? 'This field is required.' })
    }

    shape[question.id] = schema
  }

  return z.object(shape)
}

export function serializeTemplate(template: FormTemplate): string {
  return JSON.stringify(template, null, 2)
}

export function deserializeTemplate(json: string): FormTemplate {
  const parsed = JSON.parse(json) as FormTemplate
  if (!parsed.id || !parsed.title || !Array.isArray(parsed.sections)) throw new Error('Invalid form template JSON.')
  return parsed
}
