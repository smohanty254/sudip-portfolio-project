import { useQuery } from '@tanstack/react-query'

export type AppSettings = { queryTimeoutMs: number }

export function parseAppSettings(input: unknown): AppSettings {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid application settings')
  const timeout = (input as Record<string, unknown>).queryTimeoutMs
  if (typeof timeout !== 'number' || !Number.isInteger(timeout) || timeout < 1000 || timeout > 60000) {
    throw new Error('Invalid query timeout')
  }
  return { queryTimeoutMs: timeout }
}

export function apiUrl(path: string): string {
  const env = (import.meta as ImportMeta & { env?: { VITE_API_BASE_URL?: string } }).env
  const baseUrl = env?.VITE_API_BASE_URL?.trim()
  return baseUrl ? `${baseUrl.replace(/\/$/, '')}${path}` : path
}

export async function fetchWithTimeout(url: string, timeoutMs: number, signal?: AbortSignal, init?: RequestInit) {
  const timeout = AbortSignal.timeout(timeoutMs)
  const response = await fetch(apiUrl(url), { ...init, signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
  if (!response.ok) throw new Error(`Request failed (${response.status})`)
  return response
}

export function useAppSettings() {
  return useQuery({
    queryKey: ['app-settings'],
    queryFn: async ({ signal }) => parseAppSettings(await (await fetchWithTimeout('/api/settings', 10000, signal)).json()),
    staleTime: 30000,
    retry: false,
  })
}
