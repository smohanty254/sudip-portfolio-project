export function apiUrl(path: string): string {
  const env = (import.meta as ImportMeta & { env?: { VITE_API_BASE_URL?: string } }).env
  const baseUrl = env?.VITE_API_BASE_URL?.trim()
  if (!baseUrl) return path.startsWith('/') ? path : `/${path}`

  try {
    const parsed = new URL(baseUrl)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('Unsafe API protocol')
    return `${parsed.origin}${path.startsWith('/') ? path : `/${path}`}`
  } catch {
    return path.startsWith('/') ? path : `/${path}`
  }
}

export async function secureFetch(url: string, timeoutMs: number, signal?: AbortSignal, init?: RequestInit): Promise<Response> {
  const timeout = AbortSignal.timeout(timeoutMs)
  const headerValues = new Headers(init?.headers)
  headerValues.set('Accept', 'application/json')
  headerValues.set('X-Requested-With', 'XMLHttpRequest')
  const headers: Record<string, string> = {}
  headerValues.forEach((value, key) => { headers[key] = value })

  const combinedSignal = typeof (AbortSignal as unknown as { any?: (signals: AbortSignal[]) => AbortSignal }).any === 'function'
    ? (AbortSignal as unknown as { any: (signals: AbortSignal[]) => AbortSignal }).any([...(signal ? [signal] : []), timeout])
    : timeout

  const response = await fetch(apiUrl(url), {
    ...init,
    headers,
    credentials: 'omit',
    cache: 'no-store',
    referrerPolicy: 'strict-origin-when-cross-origin',
    signal: combinedSignal,
  })
  if (!response.ok) throw new Error(`Request failed (${response.status})`)
  return response
}
