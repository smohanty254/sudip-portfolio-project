/**
 * @jest-environment jsdom
 */
import React from 'react'
import { expect, jest, test } from '@jest/globals'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const auth = {
  initialize: async () => {},
  getAllAccounts: () => [{ username: 'admin' }],
  acquireTokenSilent: async () => ({ accessToken: 'test-token' }),
}
jest.unstable_mockModule('../src/auth-config', () => ({ msal: auth, scope: 'api://test/access_as_user' }))

test('saves settings using an access token and displays authorization failures', async () => {
  const { default: SettingsPage } = await import('../src/SettingsPage')
  const originalFetch = globalThis.fetch
  const timeout = Object.getOwnPropertyDescriptor(AbortSignal, 'timeout')
  const any = Object.getOwnPropertyDescriptor(AbortSignal, 'any')
  Object.defineProperty(AbortSignal, 'timeout', { configurable: true, value: () => new AbortController().signal })
  Object.defineProperty(AbortSignal, 'any', { configurable: true, value: (signals: AbortSignal[]) => signals[0] })
  let deny = false
  const fetchMock = jest.fn<typeof fetch>().mockImplementation(async (_input, init) => {
    if (init?.method === 'PUT') {
      if (deny) return { ok: false, status: 403 } as Response
      return { ok: true, json: async () => ({ queryTimeoutMs: 2200 }) } as Response
    }
    return { ok: true, json: async () => ({ queryTimeoutMs: 3000 }) } as Response
  })
  globalThis.fetch = fetchMock
  try {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(React.createElement(QueryClientProvider, { client }, React.createElement(SettingsPage)))
    const input = await screen.findByLabelText('API query timeout (ms)')
    fireEvent.change(input, { target: { value: '2200' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in and save' }))
    expect(await screen.findByText('Settings saved.')).toBeTruthy()
    const request = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')
    expect(request?.[1]?.headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer test-token' })
    deny = true
    fireEvent.change(input, { target: { value: '4000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in and save' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Request failed (403)')
  } finally {
    cleanup()
    globalThis.fetch = originalFetch
    if (timeout) Object.defineProperty(AbortSignal, 'timeout', timeout)
    else Reflect.deleteProperty(AbortSignal, 'timeout')
    if (any) Object.defineProperty(AbortSignal, 'any', any)
    else Reflect.deleteProperty(AbortSignal, 'any')
  }
}, 15000)
