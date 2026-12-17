export type CatalogField = {
  id: string
  label: string
  type: 'text' | 'email' | 'number' | 'select' | 'checkbox' | 'file' | 'date' | 'repeater' | 'computed'
  required: boolean
  bind?: string
  options?: Array<{ label: string; value: string }>
}

export type CatalogForm = {
  formId: string
  title: string
  version: number
  updatedAt: string
  fields: CatalogField[]
}

export const FORM_CATALOG_KEY = 'sudip-form-catalog-v1'
export const ACTIVE_INVENTORY_FORM_KEY = 'sudip-inventory-form-id'

export function readFormCatalog(storage: Storage = window.localStorage): CatalogForm[] {
  try {
    const value = JSON.parse(storage.getItem(FORM_CATALOG_KEY) ?? '[]')
    return Array.isArray(value) ? value.filter(isCatalogForm) : []
  } catch {
    return []
  }
}

export function saveFormToCatalog(form: CatalogForm, storage: Storage = window.localStorage): CatalogForm[] {
  const catalog = readFormCatalog(storage).filter((item) => item.formId !== form.formId)
  const next = [form, ...catalog]
  storage.setItem(FORM_CATALOG_KEY, JSON.stringify(next))
  return next
}

export function setActiveInventoryForm(formId: string, storage: Storage = window.localStorage): void {
  storage.setItem(ACTIVE_INVENTORY_FORM_KEY, formId)
}

export function getActiveInventoryForm(storage: Storage = window.localStorage): CatalogForm | null {
  const formId = storage.getItem(ACTIVE_INVENTORY_FORM_KEY)
  if (!formId) return null
  return readFormCatalog(storage).find((form) => form.formId === formId) ?? null
}

function isCatalogForm(value: unknown): value is CatalogForm {
  if (!value || typeof value !== 'object') return false
  const form = value as Partial<CatalogForm>
  return typeof form.formId === 'string' && typeof form.title === 'string' &&
    Number.isInteger(form.version) && Array.isArray(form.fields)
}
