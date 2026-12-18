import { memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Button } from '@mui/material'
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useForm } from 'react-hook-form'
import { validateFieldLabel } from './field-validation'
import { hasCircularVisibility, isFieldVisible, parseBounds } from './form-rules'
import type { FieldDefinition, FieldType } from './form-rules'
import { useCollaboration } from './use-collaboration'
import { saveFormToCatalog, setActiveInventoryForm } from '../../shared/form-catalog'
import { secureFetch as fetchWithTimeout } from '../../shared/secure-fetch'
import { FormDesignerStoreProvider, useFormDesignerStore } from './form-designer-store'
import { WizardRunner } from './WizardRunner'
import type { FormTemplate, FormQuestion } from './form-template'
import { useEntraSession } from './entra-session'

type FieldSettings = {
  label: string
  type: FieldType
  required: boolean
  min: string
  max: string
  dependency: string
  equals: string
  parentQuestionId: string
}

const emptySettings: FieldSettings = { label: '', type: 'text', required: false, min: '', max: '', dependency: '', equals: '', parentQuestionId: '' }

const SortableField = memo(function SortableField({ field, index, count, readOnly, onEdit, onRemove, onMove }: {
  field: FieldDefinition
  index: number
  count: number
  readOnly: boolean
  onEdit: () => void
  onRemove: () => void
  onMove: (direction: -1 | 1) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: field.id })
  return <div ref={setNodeRef} className={`field-row${isDragging ? ' is-dragging' : ''}`} style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}>
    <button className="drag-handle" type="button" disabled={readOnly} {...attributes} {...listeners} aria-label={`Drag ${field.label} to reorder`}>↕</button>
    <span className="field-index">{String(index + 1).padStart(2, '0')}</span>
    <div><strong>{field.label}</strong><small>{field.type} {field.required && '· required'} {field.visibleWhen && '· conditional'}</small></div>
    <button type="button" aria-label={`Move ${field.label} up`} disabled={readOnly || index === 0} onClick={() => onMove(-1)}>↑</button>
    <button type="button" aria-label={`Move ${field.label} down`} disabled={readOnly || index === count - 1} onClick={() => onMove(1)}>↓</button>
    <button type="button" aria-label={`Edit ${field.label}`} disabled={readOnly} onClick={onEdit}>Edit</button>
    <button type="button" aria-label={`Remove ${field.label}`} disabled={readOnly} onClick={onRemove}>×</button>
  </div>
})

function FormDesignerInner() {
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
  const deferredPreviewValues = useDeferredValue(previewValues)
  const fieldType = watch('type')
  const dependency = watch('dependency')
  const designerStore = useFormDesignerStore()
  const entra = useEntraSession()
  const readOnly = !entra.isAdmin
  useEffect(() => {
    designerStore.setTemplate((current) => {
      const questions: FormQuestion[] = fields.map((field, index) => ({
        id: field.id,
        sectionId: current.sections[0]?.id ?? 'step_customer',
        parentQuestionId: field.parentQuestionId,
        type: field.type === 'email' ? 'text' : field.type === 'repeater' || field.type === 'computed' ? 'text' : field.type,
        label: field.label,
        placeholder: `Enter ${field.label.toLowerCase()}`,
        orderIndex: index,
        validation: { required: field.required, min: field.min, max: field.max },
      }))
      const sections = current.sections.length
        ? current.sections.map((section, index) => index === 0 ? { ...section, questions } : section)
        : [{ id: 'step_customer', title: 'Customer details', orderIndex: 0, questions }]
      return { ...current, sections }
    })
  }, [fields, designerStore.setTemplate])
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function saveField(values: FieldSettings) {
    if (readOnly) { setConfigurationError('Administrator sign-in is required to edit fields.') ; return }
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
      ...(values.parentQuestionId ? { parentQuestionId: values.parentQuestionId } : {}),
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
    if (readOnly) return
    reset({
      label: field.label, type: field.type, required: field.required,
      min: field.min?.toString() ?? '', max: field.max?.toString() ?? '',
      parentQuestionId: field.parentQuestionId ?? '',
      dependency: field.visibleWhen?.fieldId ?? '', equals: field.visibleWhen?.equals ?? '',
    })
    setEditing(field.id)
    setConfigurationError('')
  }

  function removeField(id: string) {
    if (readOnly) return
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

  const moveField = useCallback((from: number, to: number) => {
    if (readOnly) return
    if (from < 0 || to < 0 || from >= fields.length || to >= fields.length || from === to) return
    setFields((current) => arrayMove(current, from, to))
    collaboration.changed()
    setSubmitted(null)
  }, [fields.length, collaboration, readOnly])

  const dragEnd = useCallback((event: DragEndEvent) => {
    if (!event.over) return
    moveField(fields.findIndex((field) => field.id === event.active.id), fields.findIndex((field) => field.id === event.over?.id))
  }, [fields, moveField])

  const visibleFields = useMemo(() => fields.filter((field) => isFieldVisible(field, fields, deferredPreviewValues)), [fields, deferredPreviewValues])

  async function publishToInventory() {
    if (readOnly) { setCatalogMessage('Administrator sign-in is required to publish a form.') ; return }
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
      const accessToken = await entra.getAccessToken()
      if (!accessToken) throw new Error('Administrator sign-in is required')
      const response = await fetchWithTimeout('/api/forms', 10000, undefined, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify(form),
      })
      if (!response.ok) throw new Error(`Form save failed (${response.status})`)
      setCatalogMessage('Saved. This form is now available in the Inventory application.')
    } catch (error) {
      setCatalogMessage(error instanceof Error ? `${error.message} Saved locally for this browser.` : 'Saved locally for this browser.')
    }
  }

  function exportSchema() {
    const template: FormTemplate = {
      ...designerStore.template,
      sections: [{
        id: 'step_customer',
        title: 'Customer details',
        orderIndex: 0,
        questions: fields.map((field, index): FormQuestion => ({
          id: field.id,
          sectionId: 'step_customer',
          type: field.type === 'email' ? 'text' : field.type === 'repeater' || field.type === 'computed' ? 'text' : field.type,
          label: field.label,
          orderIndex: index,
          parentQuestionId: field.parentQuestionId,
          validation: { required: field.required, min: field.min, max: field.max },
        })),
      }],
    }
    const schema = JSON.stringify(template, null, 2)
    const blob = new Blob([schema], { type: 'application/json' })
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
        <button type="button" disabled={readOnly || !collaboration.dirty || fieldDraftDirty || collaboration.saving || collaboration.conflict || collaboration.status !== 'ready'} onClick={() => collaboration.save(fields)}>Save shared form</button>
        <button type="button" disabled={collaboration.saving || collaboration.status === 'offline'} onClick={() => {
          if (collaboration.status === 'ready') { setEditing(null); reset(emptySettings); setConfigurationError('') }
          collaboration.reload()
        }}>{collaboration.status === 'ready' ? 'Discard local edits and reload' : 'Retry shared form connection'}</button>
        {collaboration.error && <p role="alert">{collaboration.error}</p>}
      </div>}
      <div className="designer-toolbar">
        <div className="admin-session" role="status">
          {entra.ready && (!entra.isAdmin ? <button type="button" disabled={entra.busy} onClick={() => { void entra.signIn() }}>{entra.busy ? 'Signing in…' : 'Admin sign in'}</button> : <span>Administrator signed in</span>)}
          {entra.error && <span role="alert">{entra.error}</span>}
        </div>
        <div className="mode-switch" role="group" aria-label="Designer mode">
          <button type="button" className={designerStore.mode === 'builder' ? 'active' : ''} onClick={() => designerStore.setMode('builder')}>Builder</button>
          <button type="button" className={designerStore.mode === 'preview' ? 'active' : ''} onClick={() => designerStore.setMode('preview')}>Preview</button>
        </div>
        <button type="button" disabled={readOnly} onClick={designerStore.addSection}>Add step</button>
      </div>
      <div className="step-tabs" role="tablist" aria-label="Form steps">
        {designerStore.template.sections.map((section, index) => <button type="button" role="tab" aria-selected={designerStore.selectedSectionId === section.id} className={designerStore.selectedSectionId === section.id ? 'active' : ''} key={section.id} onClick={() => designerStore.setSelectedSectionId(section.id)}>
          {index + 1}. {section.title}
        </button>)}
      </div>
      <div className="step-controls">
        {designerStore.template.sections.map((section, index) => <div key={section.id} className={designerStore.selectedSectionId === section.id ? 'active' : ''}>
          {designerStore.selectedSectionId === section.id && <>
            <input aria-label="Step title" disabled={readOnly} value={section.title} onChange={(event) => designerStore.setTemplate((current) => ({ ...current, sections: current.sections.map((item) => item.id === section.id ? { ...item, title: event.target.value } : item) }))} />
            <button type="button" disabled={readOnly || index === 0} onClick={() => designerStore.reorderSections(index, index - 1)}>←</button>
            <button type="button" disabled={readOnly || index === designerStore.template.sections.length - 1} onClick={() => designerStore.reorderSections(index, index + 1)}>→</button>
            <button type="button" disabled={readOnly || designerStore.template.sections.length === 1} onClick={() => designerStore.deleteSection(section.id)}>Delete step</button>
          </>}
        </div>)}
      </div>
      {designerStore.mode === 'preview' ? <WizardRunner template={designerStore.template} /> : <div className="form-lab-grid">
        <aside className="field-palette">
          <div className="panel-heading"><div><span className="section-kicker">FIELD PALETTE</span><h2>Add fields</h2></div></div>
          {(['text', 'number', 'select', 'checkbox', 'file', 'date'] as const).map((type) => <button type="button" key={type} disabled={readOnly} draggable={!readOnly} onDragStart={(event) => event.dataTransfer.setData('form-field-type', type)} onClick={() => {
            const labels = { text: 'Text field', number: 'Number field', select: 'Dropdown', checkbox: 'Checkbox', file: 'File upload', date: 'Date' }
            const next: FieldDefinition = { id: crypto.randomUUID(), label: labels[type], type: type as FieldDefinition['type'], required: false }
            setFields((current) => [...current, next])
            collaboration.changed()
          }}>{type === 'select' ? 'Dropdown' : type === 'file' ? 'File upload' : type[0].toUpperCase() + type.slice(1)}</button>)}
        </aside>
        <section className="lab-panel">
          <div className="panel-heading"><div><span className="section-kicker">FIELD CONFIGURATION</span><h2>Design your form</h2></div><span className="panel-count">{fields.length} FIELDS</span></div>
          <form id="form-designer-controls" className="designer-form" noValidate onChange={() => { if (collaboration.status !== 'local') collaboration.changed() }} onSubmit={(event) => { void handleSubmit(saveField)(event) }}>
            <fieldset disabled={readOnly}>
              <legend className="sr-only">Field settings</legend>
            <label>Field label<input {...register('label', { validate: validateFieldLabel })} aria-invalid={Boolean(errors.label)} aria-describedby={errors.label ? 'field-label-error' : undefined} placeholder="e.g. Department" />{errors.label && <span id="field-label-error" role="alert">{errors.label.message}</span>}</label>
            <label>Input type<select {...register('type')}><option value="text">Short text</option><option value="email">Email</option><option value="number">Number</option></select></label>
            <label className="check-label"><input type="checkbox" {...register('required')} /> Required field</label>
            <label>{fieldType === 'number' ? 'Minimum value' : 'Minimum length'}<input type="number" step={fieldType === 'number' ? 'any' : '1'} {...register('min')} /></label>
            <label>{fieldType === 'number' ? 'Maximum value' : 'Maximum length'}<input type="number" step={fieldType === 'number' ? 'any' : '1'} {...register('max')} /></label>
            <label>Parent question<select {...register('parentQuestionId')}><option value="">No parent</option>{fields.filter((field) => field.id !== editing).map((field) => <option value={field.id} key={field.id}>{field.label}</option>)}</select></label>
            <label>Show when field<select {...register('dependency')}><option value="">Always visible</option>{fields.filter((field) => field.id !== editing).map((field) => <option value={field.id} key={field.id}>{field.label}</option>)}</select></label>
            {dependency && <label>Equals value<input {...register('equals')} /></label>}
            {configurationError && <span role="alert">{configurationError}</span>}
            </fieldset>
            <Button type="submit" variant="contained" disableElevation className="mui-button" disabled={readOnly}>{editing ? 'Save field' : 'Add field'} <span>＋</span></Button>
            {(editing || fieldDraftDirty) && <button type="button" onClick={() => { setEditing(null); reset(emptySettings); setConfigurationError('') }}>Cancel editing</button>}
          </form>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}>
            <SortableContext items={fields.map((field) => field.id)} strategy={verticalListSortingStrategy}>
              <div className="field-list" onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
                event.preventDefault()
                const type = event.dataTransfer.getData('form-field-type') as FieldDefinition['type']
                if (!['text', 'number', 'select', 'checkbox', 'file', 'date'].includes(type)) return
                const labels: Record<string, string> = { text: 'Text field', number: 'Number field', select: 'Dropdown', checkbox: 'Checkbox', file: 'File upload', date: 'Date' }
                setFields((current) => [...current, { id: crypto.randomUUID(), label: labels[type] ?? 'Field', type, required: false }])
                collaboration.changed()
              }}>{fields.map((field, index) => <SortableField key={field.id} field={field} index={index} count={fields.length} readOnly={readOnly} onEdit={() => editField(field)} onRemove={() => removeField(field.id)} onMove={(direction) => moveField(index, index + direction)} />)}</div>
            </SortableContext>
          </DndContext>
        </section>
        <aside className="logic-inspector">
          <div className="panel-heading"><div><span className="section-kicker">PROPERTIES & LOGIC</span><h2>Inspector</h2></div></div>
          <p>{editing ? 'Edit the selected field in the field settings.' : 'Select a field to edit its label and validation.'}</p>
          <label>Selected field<select value={editing ?? ''} onChange={(event) => { const field = fields.find((item) => item.id === event.target.value); if (field) editField(field) }}><option value="">None</option>{fields.map((field) => <option key={field.id} value={field.id}>{field.label}</option>)}</select></label>
          <label>Visual rules<select disabled><option>Configure in field settings</option></select></label>
        </aside>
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
            <Button type="button" variant="outlined" disableElevation className="mui-button" disabled={readOnly} onClick={publishToInventory}>Use in Inventory</Button>
            <Button type="button" variant="text" disableElevation className="mui-button" onClick={exportSchema}>Export JSON</Button>
          </div>
          {catalogMessage && <p className="catalog-message" role="status">{catalogMessage}</p>}
        </section>
      </div>}
      <div className="lab-note"><span>BUILD NOTE</span><p>The form designer is loaded from a separately built remote. Its mount contract keeps its React root independent from the TanStack Router shell.</p></div>
    </main>
  )
}

export default function FormDesigner() {
  return <FormDesignerStoreProvider><FormDesignerInner /></FormDesignerStoreProvider>
}
