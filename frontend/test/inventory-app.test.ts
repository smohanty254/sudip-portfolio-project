/**
 * @jest-environment jsdom
 */
import React from 'react'
import { TextEncoder } from 'node:util'
import { expect, jest, test } from '@jest/globals'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

jest.unstable_mockModule('../src/FormDesignerRemote', () => ({ default: () => null }))
jest.unstable_mockModule('../src/SettingsPage', () => ({ default: () => null }))
jest.unstable_mockModule('ag-grid-react', () => ({
  AgGridReact: ({ rowData }: { rowData: { name: string }[] }) =>
    React.createElement('div', null, rowData.map((item) => React.createElement('span', { key: item.name }, item.name))),
}))

test('reports inventory errors and retries a failed write', async () => {
  const originalFetch = globalThis.fetch
  const timeout = Object.getOwnPropertyDescriptor(AbortSignal, 'timeout')
  const any = Object.getOwnPropertyDescriptor(AbortSignal, 'any')
  const encoder = Object.getOwnPropertyDescriptor(globalThis, 'TextEncoder')
  const scroll = jest.spyOn(window, 'scrollTo').mockImplementation(() => {})
  Object.defineProperty(globalThis, 'TextEncoder', { configurable: true, value: TextEncoder })
  Object.defineProperty(AbortSignal, 'timeout', { configurable: true, value: () => new AbortController().signal })
  Object.defineProperty(AbortSignal, 'any', { configurable: true, value: (signals: AbortSignal[]) => signals[0] })
  let attempts = 0
  const rows: object[] = []
  globalThis.fetch = jest.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const url = String(input)
    if (url === '/api/health') return { ok: false, status: 503 } as Response
    if (url === '/api/inventory' && init?.method === 'POST') {
      if (++attempts === 1) return { ok: false, status: 500 } as Response
      rows.push({ id: 1, name: 'Widget', category: 'Tools', stock: 5, status: 'Low stock' })
      return { ok: true, json: async () => rows[0] } as Response
    }
    const data = url === '/api/settings' ? { queryTimeoutMs: 3000 } :
      url === '/api/inventory/settings' ? { writesEnabled: true } : rows
    return { ok: true, json: async () => data } as Response
  })
  try {
    window.history.replaceState({}, '', '/')
    const { default: App } = await import('../src/App')
    render(React.createElement(App))
    expect(await screen.findByText('API offline')).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Inventory app' }))
    expect(await screen.findByText('No inventory items yet. Add one above to create the first record.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Item name'), { target: { value: 'Widget' } })
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Tools' } })
    fireEvent.change(screen.getByLabelText('Stock quantity'), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: /Add item/ }))
    expect((await screen.findByRole('alert')).textContent).toContain('Request failed (500)')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: /Add item/ }))
    expect(await screen.findByText('Widget')).toBeTruthy()
    await waitFor(() => expect((screen.getByLabelText('Item name') as HTMLInputElement).value).toBe(''))
  } finally {
    cleanup()
    scroll.mockRestore()
    globalThis.fetch = originalFetch
    if (encoder) Object.defineProperty(globalThis, 'TextEncoder', encoder)
    else Reflect.deleteProperty(globalThis, 'TextEncoder')
    if (timeout) Object.defineProperty(AbortSignal, 'timeout', timeout)
    else Reflect.deleteProperty(AbortSignal, 'timeout')
    if (any) Object.defineProperty(AbortSignal, 'any', any)
    else Reflect.deleteProperty(AbortSignal, 'any')
  }
}, 60000)
