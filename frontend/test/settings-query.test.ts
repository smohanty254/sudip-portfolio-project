/**
 * @jest-environment jsdom
 */
import React from 'react'
import { afterEach, expect, jest, test } from '@jest/globals'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAppSettings } from '../src/settings'

afterEach(() => {
  cleanup()
  jest.restoreAllMocks()
})

test('loads public settings through the query provider', async () => {
  const originalFetch = globalThis.fetch
  const timeout = Object.getOwnPropertyDescriptor(AbortSignal, 'timeout')
  const any = Object.getOwnPropertyDescriptor(AbortSignal, 'any')
  Object.defineProperty(AbortSignal, 'timeout', { configurable: true, value: () => new AbortController().signal })
  Object.defineProperty(AbortSignal, 'any', { configurable: true, value: (signals: AbortSignal[]) => signals[0] })
  globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValue({
    ok: true, json: async () => ({ queryTimeoutMs: 3000 }),
  } as Response)
  try {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: React.ReactNode }) => React.createElement(QueryClientProvider, { client }, children)
    const { result } = renderHook(() => useAppSettings(), { wrapper })
    await waitFor(() => {
      if (result.current.error) throw result.current.error
      expect(result.current.data).toEqual({ queryTimeoutMs: 3000 })
    })
  } finally {
    globalThis.fetch = originalFetch
    if (timeout) Object.defineProperty(AbortSignal, 'timeout', timeout)
    else Reflect.deleteProperty(AbortSignal, 'timeout')
    if (any) Object.defineProperty(AbortSignal, 'any', any)
    else Reflect.deleteProperty(AbortSignal, 'any')
  }
})
