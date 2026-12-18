import { useQuery } from '@tanstack/react-query'
import { apiUrl, secureFetch } from '../../shared/secure-fetch'

export type AppSettings = { queryTimeoutMs: number }

export function parseAppSettings(input: unknown): AppSettings {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid application settings')
  const timeout = (input as Record<string, unknown>).queryTimeoutMs
  if (typeof timeout !== 'number' || !Number.isInteger(timeout) || timeout < 1000 || timeout > 60000) {
    throw new Error('Invalid query timeout')
  }
  return { queryTimeoutMs: timeout }
}

export { apiUrl }

export async function fetchWithTimeout(url: string, timeoutMs: number, signal?: AbortSignal, init?: RequestInit) {
  return secureFetch(url, timeoutMs, signal, init)
}

export function useAppSettings() {
  return useQuery({
    queryKey: ['app-settings'],
    queryFn: async ({ signal }) => parseAppSettings(await (await fetchWithTimeout('/api/settings', 10000, signal)).json()),
    staleTime: 30000,
    retry: false,
  })
}
