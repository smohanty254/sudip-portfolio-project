export function parseInventory(body: unknown): { name: string; category: string; stock: number } | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null
  const input = body as Record<string, unknown>
  const { name, category, stock } = input
  if (
    Object.keys(input).some((key) => !['name', 'category', 'stock'].includes(key)) ||
    typeof name !== 'string' || name.trim().length === 0 || name.trim().length > 120 ||
    typeof category !== 'string' || category.trim().length === 0 || category.trim().length > 80 ||
    typeof stock !== 'number' || !Number.isInteger(stock) || stock < 0 || stock > 2147483647
  ) return null
  return { name: name.trim(), category: category.trim(), stock }
}
