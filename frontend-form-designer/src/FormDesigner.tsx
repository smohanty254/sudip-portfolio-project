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
  const [editing, setEditing] = useState<string | null>(null)
  const [configurationError, setConfigurationError] = useState('')
  const collaboration = useCollaboration(setFields)
  const { register, handleSubmit, reset, watch, formState: { errors, isDirty: fieldDraftDirty } } = useForm<FieldSettings>({ defaultValues: emptySettings })
  const { register: registerPreview, handleSubmit: submitPreview, unregister, watch: watchPreview } = useForm<Record<string, string>>()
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
    unregister(id)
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

  return (
    <div className="inner-page">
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
          <form className="designer-form" onChange={() => { if (collaboration.status !== 'local') collaboration.changed() }} onSubmit={(event) => { void handleSubmit(saveField)(event) }}>
            <label>Field label<input {...register('label', { validate: validateFieldLabel })} aria-invalid={Boolean(errors.label)} aria-describedby={errors.label ? 'field-label-error' : undefined} placeholder="e.g. Department" />{errors.label && <span id="field-label-error" role="alert">{errors.label.message}</span>}</label>
            <label>Input type<select {...register('type')}><option value="text">Short text</option><option value="email">Email</option><option value="number">Number</option></select></label>
            <label className="check-label"><input type="checkbox" {...register('required')} /> Required field</label>
            <label>{fieldType === 'number' ? 'Minimum value' : 'Minimum length'}<input type="number" step={fieldType === 'number' ? 'any' : '1'} {...register('min')} /></label>
            <label>{fieldType === 'number' ? 'Maximum value' : 'Maximum length'}<input type="number" step={fieldType === 'number' ? 'any' : '1'} {...register('max')} /></label>
            <label>Show when field<select {...register('dependency')}><option value="">Always visible</option>{fields.filter((field) => field.id !== editing).map((field) => <option value={field.id} key={field.id}>{field.label}</option>)}</select></label>
            {dependency && <label>Equals value<input {...register('equals')} /></label>}
            {configurationError && <span role="alert">{configurationError}</span>}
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
          {fields.length === 0 ? <div className="empty-state">Add a field to start building your form.</div> : <form className="preview-form" onSubmit={(event) => { void submitPreview((values) => setSubmitted(Object.fromEntries(visibleFields.map((field) => [field.id, values[field.id] ?? '']))))(event) }}>
            {visibleFields.map((field) => <label key={field.id}>{field.label}{field.required && <span className="required-star"> *</span>}<input type={field.type} required={field.required} min={field.type === 'number' ? field.min : undefined} max={field.type === 'number' ? field.max : undefined} step={field.type === 'number' ? 'any' : undefined} minLength={field.type !== 'number' ? field.min : undefined} maxLength={field.type !== 'number' ? field.max : undefined} {...registerPreview(field.id)} placeholder={`Enter ${field.label.toLowerCase()}`} /></label>)}
            <Button type="submit" variant="contained" disableElevation className="mui-button">Submit preview <span>↗</span></Button>
          </form>}
          {submitted && <div className="submission-result" role="status"><span>FORM SUBMITTED</span><pre>{JSON.stringify(submitted, null, 2)}</pre></div>}
        </section>
      </div>
      <div className="lab-note"><span>BUILD NOTE</span><p>The form designer is loaded from a separately built remote. Its mount contract keeps its React root independent from the TanStack Router shell.</p></div>
    </div>
  )
}
