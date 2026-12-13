export function validateFieldLabel(value: string): true | string {
  return value.trim().length >= 2 || 'Enter at least two characters.'
}
