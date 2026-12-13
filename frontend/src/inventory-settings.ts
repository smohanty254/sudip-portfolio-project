export function parseInventorySettings(value: unknown): { writesEnabled: boolean } {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('writesEnabled' in value) ||
    typeof value.writesEnabled !== 'boolean'
  ) {
    throw new Error('Invalid inventory settings response')
  }
  return { writesEnabled: value.writesEnabled }
}
