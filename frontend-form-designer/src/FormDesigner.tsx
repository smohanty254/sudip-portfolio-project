import { useState } from 'react'
import { Button } from '@mui/material'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useForm } from 'react-hook-form'
import { validateFieldLabel } from './field-validation'
import { hasCircularVisibility, isFieldVisible, parseBounds } from './form-rules'
import type { FieldDefinition, FieldType } from './form-rules'
import { useCollaboration } from './use-collaboration'
import { saveFormToCatalog, setActiveInventoryForm } from '../../shared/form-catalog'

type FieldSettings = {
  label: string
  type: FieldType
  required: boolean
  min: string
  max: string
  dependency: string
  equals: string
}

const emptySettings: FieldSettings = { label: '', type: 'text', required: false, min: '', max: '', dependency: '', equals: '' }

function SortableField({ field, index, count, onEdit, onRemove, onMove }: {
  field: FieldDefinition
  index: number
  count: number
  onEdit: () => void
  onRemove: () => void
  onMove: (direction: -1 | 1) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: field.id })
  return <div ref={setNodeRef} className="field-row" style={{ transform: CSS.Transform.toString(transform), transition }}>
    <button className="drag-handle" type="button" {...attributes} {...listeners} aria-label={`Drag ${field.label} to reorder`}>↕</button>
    <span className="field-index">{String(index + 1).padStart(2, '0')}</span>
    <div><strong>{field.label}</strong><small>{field.type} {field.required && '· required'} {field.visibleWhen && '· conditional'}</small></div>
    <button type="button" aria-label={`Move ${field.label} up`} disabled={index === 0} onClick={() => onMove(-1)}>↑</button>
    <button type="button" aria-label={`Move ${field.label} down`} disabled={index === count - 1} onClick={() => onMove(1)}>↓</button>
    <button type="button" aria-label={`Edit ${field.label}`} onClick={onEdit}>Edit</button>
    <button type="button" aria-label={`Remove ${field.label}`} onClick={onRemove}>×</button>
  </div>
}

export default function FormDesigner() {
  const [fields, setFields] = useState<FieldDefinition[]>([
    { id: 'name', label: 'Full name', type: 'text', required: true },
    { id: 'email', label: 'Work email', type: 'email', required: true },
  ])
  const [submitted, setSubmitted] = useState<Record<string, string> | null>(null)
  const [catalogMessage, setCatalogMessage] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [configurationError, setConfigurationError] = useState('')
  const collaboration = useCollaboration(setFields)
  const { register, handleSubmit, reset, watch, formState: { errors, isDirty: fieldDraftDirty } } = useForm<FieldSettings>({
    defaultValues: emptySettings,
    mode: 'onBlur',
    reValidateMode: 'onChange',
  })
  const { register: registerPreview, handleSubmit: submitPreview, unregister: unregisterPreview, watch: watchPreview, trigger: triggerPreview, reset: resetPreview, setValue: setPreviewValue, getValues: getPreviewValues, formState: previewFormState } = useForm<Record<string, string>>({
    defaultValues: {},
    mode: 'onBlur',
    reValidateMode: 'onChange',
    shouldUnregister: true,
  })
  const previewValues = watchPreview()
  const fieldType = watch('type')
  const dependency = watch('dependency')
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function saveField(values: FieldSettings) {
    let bounds: { min?: number; max?: number }
    try {
      bounds = parseBounds(values.type, values.min, values.max)
    } catch (error) {
      if (!(error instanceof Error)) throw error
      setConfigurationError(error.message)
      return
    }
    if (values.dependency && !fields.some((field) => field.id === values.dependency && field.id !== editing)) {
      setConfigurationError('Choose a valid field for the visibility rule.')
      return
    }
    if (values.dependency && values.equals.trim() === '') {
      setConfigurationError('Enter a value for the visibility rule.')
      return
    }
    const field: FieldDefinition = {
      id: editing ?? crypto.randomUUID(),
      label: values.label.trim(),
      type: values.type,
      required: values.required,
      ...bounds,
      ...(values.dependency ? { visibleWhen: { fieldId: values.dependency, equals: values.equals } } : {}),
    }
    const next = editing ? fields.map((item) => item.id === editing ? field : item) : [...fields, field]
    if (hasCircularVisibility(next)) {
      setConfigurationError('Visibility rules cannot depend on each other in a cycle.')
      return
    }
    setFields(next)
    collaboration.changed()
    reset(emptySettings)
    setEditing(null)
    setConfigurationError('')
    setSubmitted(null)
  }

  function editField(field: FieldDefinition) {
    reset({
      label: field.label, type: field.type, required: field.required,
      min: field.min?.toString() ?? '', max: field.max?.toString() ?? '',
      dependency: field.visibleWhen?.fieldId ?? '', equals: field.visibleWhen?.equals ?? '',
    })
    setEditing(field.id)
    setConfigurationError('')
  }

  function removeField(id: string) {
    if (fields.some((field) => field.visibleWhen?.fieldId === id)) {
      setConfigurationError('Remove or change dependent visibility rules before deleting this field.')
      return
    }
    unregisterPreview(id)
    setFields((current) => current.filter((field) => field.id !== id))
    collaboration.changed()
    if (editing === id) { setEditing(null); reset(emptySettings) }
    setConfigurationError('')
    setSubmitted(null)
  }

  function moveField(from: number, to: number) {
    if (from < 0 || to < 0 || from >= fields.length || to >= fields.length || from === to) return
    setFields((current) => arrayMove(current, from, to))
    collaboration.changed()
    setSubmitted(null)
  }

  function dragEnd(event: DragEndEvent) {
    if (!event.over) return
    moveField(fields.findIndex((field) => field.id === event.active.id), fields.findIndex((field) => field.id === event.over?.id))
  }

  const visibleFields = fields.filter((field) => isFieldVisible(field, fields, previewValues))

  async function publishToInventory() {
    const now = new Date().toISOString()
    const form = {
      formId: 'order_intake_v1',
      title: 'Order & Customer Intake',
      version: 3,
      updatedAt: now,
      fields: fields.map((field) => ({
        id: field.id,
        label: field.label,
        type: field.type,
        required: field.required,
        bind: field.id,
      })),
    }
    saveFormToCatalog(form)
    setActiveInventoryForm(form.formId)
    try {
      const env = (import.meta as ImportMeta & { env?: { VITE_API_BASE_URL?: string } }).env
      const apiBase = env?.VITE_API_BASE_URL?.replace(/\/$/, '') ?? ''
      const response = await fetch(`${apiBase}/api/forms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (!response.ok) throw new Error(`Form save failed (${response.status})`)
      setCatalogMessage('Saved. This form is now available in the Inventory application.')
    } catch (error) {
      setCatalogMessage(error instanceof Error ? `${error.message} Saved locally for this browser.` : 'Saved locally for this browser.')
    }
  }

  function exportSchema() {
    const schema = {
      formId: 'order_intake_v1',
      version: 3,
      settings: { submitEndpoint: '/api/orders', draftStorage: 'local+server' },
      fields,
    }
    const blob = new Blob([JSON.stringify(schema, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'order-intake-form.json'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main id="form-designer-main" className="inner-page">
      <a className="skip-link" href="#form-designer-controls">Skip to form designer controls</a>
      <header className="page-intro"><div className="section-kicker">INTERACTIVE LAB / 01</div><h1>Forms, built from<br /><em>configuration.</em></h1><p>A separately built form designer using React Hook Form, typed field definitions, and a live preview.</p></header>
      {collaboration.status !== 'local' && <div className="lab-note">
        <span>SHARED FORM · {collaboration.status.toUpperCase()}</span>
        <p>{collaboration.conflict ? 'The shared form changed. Your local edits are preserved; reload to discard them before saving.' : collaboration.dirty ? 'You have unsaved local edits.' : collaboration.status === 'ready' ? 'Your form matches the latest shared revision.' : 'The shared form is not synchronized.'}</p>
        {collaboration.status === 'offline' && <button type="button" disabled={!collaboration.authReady} onClick={() => { void collaboration.connect() }}>Sign in to collaborate</button>}
        {fieldDraftDirty && <p>Save or cancel the field configuration before saving the shared form.</p>}
        <button type="button" disabled={!collaboration.dirty || fieldDraftDirty || collaboration.saving || collaboration.conflict || collaboration.status !== 'ready'} onClick={() => collaboration.save(fields)}>Save shared form</button>
        <button type="button" disabled={collaboration.saving || collaboration.status === 'offline'} onClick={() => {
          if (collaboration.status === 'ready') { setEditing(null); reset(emptySettings); setConfigurationError('') }
          collaboration.reload()
        }}>{collaboration.status === 'ready' ? 'Discard local edits and reload' : 'Retry shared form connection'}</button>
        {collaboration.error && <p role="alert">{collaboration.error}</p>}
      </div>}
      <div className="form-lab-grid">
        <section className="lab-panel">
          <div className="panel-heading"><div><span className="section-kicker">FIELD CONFIGURATION</span><h2>Design your form</h2></div><span className="panel-count">{fields.length} FIELDS</span></div>
          <form id="form-designer-controls" className="designer-form" noValidate onChange={() => { if (collaboration.status !== 'local') collaboration.changed() }} onSubmit={(event) => { void handleSubmit(saveField)(event) }}>
            <fieldset>
              <legend className="sr-only">Field settings</legend>
            <label>Field label<input {...register('label', { validate: validateFieldLabel })} aria-invalid={Boolean(errors.label)} aria-describedby={errors.label ? 'field-label-error' : undefined} placeholder="e.g. Department" />{errors.label && <span id="field-label-error" role="alert">{errors.label.message}</span>}</label>
            <label>Input type<select {...register('type')}><option value="text">Short text</option><option value="email">Email</option><option value="number">Number</option></select></label>
            <label className="check-label"><input type="checkbox" {...register('required')} /> Required field</label>
            <label>{fieldType === 'number' ? 'Minimum value' : 'Minimum length'}<input type="number" step={fieldType === 'number' ? 'any' : '1'} {...register('min')} /></label>
            <label>{fieldType === 'number' ? 'Maximum value' : 'Maximum length'}<input type="number" step={fieldType === 'number' ? 'any' : '1'} {...register('max')} /></label>
            <label>Show when field<select {...register('dependency')}><option value="">Always visible</option>{fields.filter((field) => field.id !== editing).map((field) => <option value={field.id} key={field.id}>{field.label}</option>)}</select></label>
            {dependency && <label>Equals value<input {...register('equals')} /></label>}
            {configurationError && <span role="alert">{configurationError}</span>}
            </fieldset>
            <Button type="submit" variant="contained" disableElevation className="mui-button">{editing ? 'Save field' : 'Add field'} <span>＋</span></Button>
            {(editing || fieldDraftDirty) && <button type="button" onClick={() => { setEditing(null); reset(emptySettings); setConfigurationError('') }}>Cancel editing</button>}
          </form>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}>
            <SortableContext items={fields.map((field) => field.id)} strategy={verticalListSortingStrategy}>
              <div className="field-list">{fields.map((field, index) => <SortableField key={field.id} field={field} index={index} count={fields.length} onEdit={() => editField(field)} onRemove={() => removeField(field.id)} onMove={(direction) => moveField(index, index + direction)} />)}</div>
            </SortableContext>
          </DndContext>
        </section>
        <section className="lab-panel preview-panel">
          <div className="panel-heading"><div><span className="section-kicker">LIVE PREVIEW</span><h2>Try it out</h2></div><span className="live-badge"><i /> LIVE</span></div>
          {fields.length === 0 ? <div className="empty-state" role="status">Add a field to start building your form.</div> : <form className="preview-form" noValidate onSubmit={(event) => { void submitPreview((values) => {
            setSubmitted(Object.fromEntries(visibleFields.map((field) => [field.id, values[field.id] ?? ''])))
          })(event) }}>
            <fieldset>
              <legend className="sr-only">Preview fields</legend>
              {visibleFields.map((field) => {
                const errorId = `preview-${field.id}-error`
                const previewError = previewFormState.errors[field.id]?.message
                return <label key={field.id} htmlFor={`preview-${field.id}`}>
                  {field.label}{field.required && <span className="required-star" aria-hidden="true"> *</span>}
                  <span className="sr-only">{field.required ? ' required' : ''}</span>
                  <input
                    id={`preview-${field.id}`}
                    type={field.type}
                    required={field.required}
                    min={field.type === 'number' ? field.min : undefined}
                    max={field.type === 'number' ? field.max : undefined}
                    step={field.type === 'number' ? 'any' : undefined}
                    minLength={field.type !== 'number' ? field.min : undefined}
                    maxLength={field.type !== 'number' ? field.max : undefined}
                    aria-invalid={Boolean(previewError)}
                    aria-describedby={previewError ? errorId : undefined}
                    {...registerPreview(field.id, {
                      required: field.required ? `${field.label} is required.` : false,
                      minLength: field.type !== 'number' && field.min !== undefined ? { value: field.min, message: `Use at least ${field.min} characters.` } : undefined,
                      maxLength: field.type !== 'number' && field.max !== undefined ? { value: field.max, message: `Use no more than ${field.max} characters.` } : undefined,
                      min: field.type === 'number' && field.min !== undefined ? { value: field.min, message: `Enter ${field.min} or more.` } : undefined,
                      max: field.type === 'number' && field.max !== undefined ? { value: field.max, message: `Enter ${field.max} or less.` } : undefined,
                      pattern: field.type === 'email' ? { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email address.' } : undefined,
                    })}
                    onInput={(event) => setPreviewValue(field.id, event.currentTarget.value, { shouldValidate: previewFormState.isSubmitted, shouldDirty: true, shouldTouch: true })}
                    placeholder={`Enter ${field.label.toLowerCase()}`}
                  />
                  {previewError && <span id={errorId} className="field-error" role="alert">{String(previewError)}</span>}
                </label>
              })}
            </fieldset>
            <div className="preview-actions">
              <Button type="submit" variant="contained" disableElevation className="mui-button" disabled={previewFormState.isSubmitting}>Submit preview <span>↗</span></Button>
              <Button type="button" variant="outlined" disableElevation className="mui-button" disabled={!previewFormState.isDirty} onClick={() => resetPreview()}>Reset</Button>
              <Button type="button" variant="text" disableElevation className="mui-button" onClick={() => { void triggerPreview(); void getPreviewValues() }}>Validate</Button>
            </div>
          </form>}
          {submitted && <div className="submission-result" role="status" aria-live="polite" aria-atomic="true"><span>FORM SUBMITTED</span><pre>{JSON.stringify(submitted, null, 2)}</pre></div>}
          <div className="preview-actions catalog-actions">
            <Button type="button" variant="outlined" disableElevation className="mui-button" onClick={publishToInventory}>Use in Inventory</Button>
            <Button type="button" variant="text" disableElevation className="mui-button" onClick={exportSchema}>Export JSON</Button>
          </div>
          {catalogMessage && <p className="catalog-message" role="status">{catalogMessage}</p>}
        </section>
      </div>
      <div className="lab-note"><span>BUILD NOTE</span><p>The form designer is loaded from a separately built remote. Its mount contract keeps its React root independent from the TanStack Router shell.</p></div>
    </main>
  )
}
