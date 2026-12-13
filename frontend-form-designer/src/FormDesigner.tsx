import { useState } from 'react'
import { Button } from '@mui/material'
import { useForm } from 'react-hook-form'

type FieldType = 'text' | 'email' | 'number'
type FieldDefinition = { id: string; label: string; type: FieldType; required: boolean }
type FieldSettings = { label: string; type: FieldType; required: boolean }

export default function FormDesigner() {
  const [fields, setFields] = useState<FieldDefinition[]>([
    { id: 'name', label: 'Full name', type: 'text', required: true },
    { id: 'email', label: 'Work email', type: 'email', required: true },
  ])
  const [submitted, setSubmitted] = useState<Record<string, string> | null>(null)
  const { register, handleSubmit, reset, formState: { errors } } = useForm<FieldSettings>({
    defaultValues: { label: '', type: 'text', required: false },
  })
  const { register: registerPreview, handleSubmit: submitPreview, unregister } = useForm<Record<string, string>>()

  function addField(values: FieldSettings) {
    setFields((current) => [...current, {
      id: crypto.randomUUID(),
      label: values.label.trim(),
      type: values.type,
      required: values.required,
    }])
    reset()
    setSubmitted(null)
  }

  function removeField(id: string) {
    unregister(id)
    setFields((current) => current.filter((field) => field.id !== id))
    setSubmitted(null)
  }

  return (
    <div className="inner-page">
      <header className="page-intro"><div className="section-kicker">INTERACTIVE LAB / 01</div><h1>Forms, built from<br /><em>configuration.</em></h1><p>A separately built form designer using React Hook Form, typed field definitions, and a live preview.</p></header>
      <div className="form-lab-grid">
        <section className="lab-panel">
          <div className="panel-heading"><div><span className="section-kicker">FIELD CONFIGURATION</span><h2>Design your form</h2></div><span className="panel-count">{fields.length} FIELDS</span></div>
          <form className="designer-form" onSubmit={(event) => { void handleSubmit(addField)(event) }}>
            <label>Field label<input {...register('label', { validate: (value) => value.trim().length >= 2 || 'Enter at least two characters.' })} aria-invalid={Boolean(errors.label)} aria-describedby={errors.label ? 'field-label-error' : undefined} placeholder="e.g. Department" />{errors.label && <span id="field-label-error" role="alert">{errors.label.message}</span>}</label>
            <label>Input type<select {...register('type')}><option value="text">Short text</option><option value="email">Email</option><option value="number">Number</option></select></label>
            <label className="check-label"><input type="checkbox" {...register('required')} /> Required field</label>
            <Button type="submit" variant="contained" disableElevation className="mui-button">Add field <span>＋</span></Button>
          </form>
          <div className="field-list">{fields.map((field, index) => <div className="field-row" key={field.id}><span className="field-index">{String(index + 1).padStart(2, '0')}</span><div><strong>{field.label}</strong><small>{field.type} {field.required && '· required'}</small></div><button type="button" aria-label={`Remove ${field.label}`} onClick={() => removeField(field.id)}>×</button></div>)}</div>
        </section>
        <section className="lab-panel preview-panel">
          <div className="panel-heading"><div><span className="section-kicker">LIVE PREVIEW</span><h2>Try it out</h2></div><span className="live-badge"><i /> LIVE</span></div>
          {fields.length === 0 ? <div className="empty-state">Add a field to start building your form.</div> : <form className="preview-form" onSubmit={(event) => { void submitPreview((values) => setSubmitted(values))(event) }}>
            {fields.map((field) => <label key={field.id}>{field.label}{field.required && <span className="required-star"> *</span>}<input type={field.type} required={field.required} {...registerPreview(field.id)} placeholder={`Enter ${field.label.toLowerCase()}`} /></label>)}
            <Button type="submit" variant="contained" disableElevation className="mui-button">Submit preview <span>↗</span></Button>
          </form>}
          {submitted && <div className="submission-result" role="status"><span>FORM SUBMITTED</span><pre>{JSON.stringify(submitted, null, 2)}</pre></div>}
        </section>
      </div>
      <div className="lab-note"><span>BUILD NOTE</span><p>The form designer is loaded from a separately built remote. Its mount contract keeps its React root independent from the TanStack Router shell.</p></div>
    </div>
  )
}
