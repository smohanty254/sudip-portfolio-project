import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { FormTemplate, FormQuestion } from './form-template'
import { buildStepSchema, evaluateRule, getQuestionsForSection } from './form-template'

function questionIsHidden(question: FormQuestion, values: Record<string, unknown>): boolean {
  return Boolean(question.conditionalLogic?.some((rule) =>
    evaluateRule(rule, values) && rule.action === 'HIDE_FIELD'
  ))
}

export const WizardRunner = memo(function WizardRunner({ template }: { template: FormTemplate }) {
  const [stepIndex, setStepIndex] = useState(0)
  const [submitted, setSubmitted] = useState<Record<string, unknown> | null>(null)
  const section = [...template.sections].sort((left, right) => left.orderIndex - right.orderIndex)[stepIndex]

  const emptyValues = useMemo(() => {
    const values: Record<string, unknown> = {}
    for (const step of template.sections) {
      for (const question of getQuestionsForSection(step)) {
        values[question.id] = question.defaultValue ?? (question.type === 'checkbox' ? false : '')
      }
    }
    return values
  }, [template])

  const schema = useMemo(() => section ? buildStepSchema(section, emptyValues) : null, [section, emptyValues])
  const form = useForm<Record<string, unknown>>({
    defaultValues: emptyValues,
    ...(schema ? { resolver: zodResolver(schema) } : {}),
  })
  const values = useWatch({ control: form.control }) as Record<string, unknown>

  useEffect(() => {
    if (!section) return
    for (const question of getQuestionsForSection(section)) {
      for (const rule of question.conditionalLogic ?? []) {
        if (!evaluateRule(rule, values)) continue
        if (rule.action === 'AUTO_UPDATE_VALUE' && rule.targetFieldId) {
          form.setValue(rule.targetFieldId, rule.value)
        }
      }
    }
  }, [section, values, form])

  if (!section) return <div className="empty-state">No wizard steps configured.</div>

  const visibleQuestions = getQuestionsForSection(section).filter((question) => !questionIsHidden(question, values))
  const progress = ((stepIndex + 1) / template.sections.length) * 100

  const calculateNextStep = useCallback((): number => {
    for (const question of getQuestionsForSection(section)) {
      for (const rule of question.conditionalLogic ?? []) {
        if (rule.action === 'SKIP_TO_STEP' && evaluateRule(rule, values) && rule.targetStepId) {
          const targetIndex = template.sections.findIndex((item) => item.id === rule.targetStepId)
          if (targetIndex > stepIndex) return targetIndex
        }
      }
    }
    return Math.min(stepIndex + 1, template.sections.length - 1)
  }, [section, stepIndex, template.sections, values])

  const next = useCallback(async () => {
    const valid = await form.trigger()
    if (!valid) return
    setStepIndex(calculateNextStep())
  }, [calculateNextStep, form])

  const submit = useCallback(async () => {
    const valid = await form.trigger()
    if (valid) setSubmitted(values)
  }, [form, values])

  return <section className="wizard-runner">
    <header className="wizard-header">
      <div><span className="section-kicker">MULTI-STEP FORM</span><h2>{template.title}</h2><p>{template.description}</p></div>
      <span className="panel-count">STEP {stepIndex + 1} / {template.sections.length}</span>
    </header>
    <div className="wizard-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></div>
    <ol className="wizard-steps">{template.sections.map((item, index) => <li key={item.id} className={index === stepIndex ? 'active' : index < stepIndex ? 'complete' : ''}>{index + 1}. {item.title}</li>)}</ol>

    {submitted ? <div className="success-banner" role="status"><strong>Form submitted</strong><pre>{JSON.stringify(submitted, null, 2)}</pre></div> : <form noValidate>
      <fieldset>
        <legend>{section.title}</legend>
        {visibleQuestions.map((question) => {
          const error = form.formState.errors[question.id]?.message as string | undefined
          return <label key={question.id} htmlFor={`wizard-${question.id}`}>
            {question.label}{question.validation.required && <span aria-hidden="true"> *</span>}
            {question.type === 'checkbox' ? <input id={`wizard-${question.id}`} type="checkbox" {...form.register(question.id)} /> :
              question.type === 'select' ? <select id={`wizard-${question.id}`} {...form.register(question.id)}><option value="">Select...</option>{question.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select> :
              question.type === 'file' ? <input id={`wizard-${question.id}`} type="file" onChange={(event) => form.setValue(question.id, event.target.files?.[0]?.name ?? '')} /> :
              <input id={`wizard-${question.id}`} type={question.type === 'text' ? 'text' : question.type} placeholder={question.placeholder} {...form.register(question.id)} />}
            {error && <span className="field-error" role="alert">{error}</span>}
          </label>
        })}
      </fieldset>
      <div className="wizard-actions">
        <button type="button" disabled={stepIndex === 0} onClick={() => setStepIndex((current) => Math.max(0, current - 1))}>Previous</button>
        {stepIndex === template.sections.length - 1 ? <button type="button" className="button-primary" onClick={() => void submit()}>Submit</button> : <button type="button" className="button-primary" onClick={() => void next()}>Next</button>}
      </div>
    </form>}
  </section>
})
