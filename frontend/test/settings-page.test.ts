/**
 * @jest-environment jsdom
 */
import React from 'react'
import { expect, jest, test } from '@jest/globals'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { InteractionRequiredAuthError } from '@azure/msal-browser'

const auth = {
  initialize: async () => {},
  getAllAccounts: () => [{ username: 'admin' }],
  acquireTokenSilent: async () => ({ accessToken: 'test-token' }),
  acquireTokenPopup: async () => ({ accessToken: 'popup-token' }),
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
    fireEvent.click(screen.getByRole('button', { name: 'Sign in and save' }))
    expect(await screen.findByText('Settings saved.')).toBeTruthy()
    const unchanged = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')
    expect(unchanged?.[1]?.body).toBe(JSON.stringify({ queryTimeoutMs: 3000 }))
    fireEvent.change(input, { target: { value: '2200' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in and save' }))
    await screen.findByText('Settings saved.')
    const request = fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT').at(-1)
    expect(request?.[1]?.headers).toMatchObject({
      'content-type': 'application/json',
      authorization: 'Bearer test-token',
      accept: 'application/json',
      'x-requested-with': 'XMLHttpRequest',
    })
    deny = true
    fireEvent.change(input, { target: { value: '4000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in and save' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Request failed (403)')
    deny = false
    const silent = jest.spyOn(auth, 'acquireTokenSilent').mockRejectedValueOnce(new InteractionRequiredAuthError('interaction_required', 'test-correlation'))
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Sign in and save' }))
      expect(await screen.findByText('Settings saved.')).toBeTruthy()
      const lastRequest = fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT').at(-1)
      expect(lastRequest?.[1]?.headers).toMatchObject({
        'content-type': 'application/json',
        authorization: 'Bearer popup-token',
        accept: 'application/json',
        'x-requested-with': 'XMLHttpRequest',
      })
    } finally {
      silent.mockRestore()
    }
  } finally {
    cleanup()
    globalThis.fetch = originalFetch
    if (timeout) Object.defineProperty(AbortSignal, 'timeout', timeout)
    else Reflect.deleteProperty(AbortSignal, 'timeout')
    if (any) Object.defineProperty(AbortSignal, 'any', any)
    else Reflect.deleteProperty(AbortSignal, 'any')
  }
}, 15000)
