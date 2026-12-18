/**
 * @jest-environment jsdom
 */
import React from 'react'
import { TextEncoder } from 'node:util'
import { expect, jest, test } from '@jest/globals'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

jest.unstable_mockModule('../src/FormDesignerRemote', () => ({
  default: () => React.createElement('p', null, 'Form remote'),
}))
jest.unstable_mockModule('../src/SettingsPage', () => ({
  default: () => React.createElement('p', null, 'Settings page'),
}))
jest.unstable_mockModule('ag-grid-react', () => ({
  AgGridReact: ({ rowData }: { rowData: { name: string }[] }) =>
    React.createElement('div', null, rowData.map((item) => React.createElement('span', { key: item.name }, item.name))),
}))

test('navigates the shell and loads read-only inventory', async () => {
  const originalFetch = globalThis.fetch
  const timeout = Object.getOwnPropertyDescriptor(AbortSignal, 'timeout')
  const any = Object.getOwnPropertyDescriptor(AbortSignal, 'any')
  const encoder = Object.getOwnPropertyDescriptor(globalThis, 'TextEncoder')
  const scroll = jest.spyOn(window, 'scrollTo').mockImplementation(() => {})
  Object.defineProperty(globalThis, 'TextEncoder', { configurable: true, value: TextEncoder })
  Object.defineProperty(AbortSignal, 'timeout', { configurable: true, value: () => new AbortController().signal })
  Object.defineProperty(AbortSignal, 'any', { configurable: true, value: (signals: AbortSignal[]) => signals[0] })
  globalThis.fetch = jest.fn<typeof fetch>().mockImplementation(async (input) => {
    const url = String(input)
    let data: object
    if (url === '/api/settings') data = { queryTimeoutMs: 3000 }
    else if (url === '/api/inventory/settings') data = { writesEnabled: false }
    else if (url === '/api/inventory') data = [{ id: 1, name: 'Keyboard', stock: 3, category: 'Tools', status: 'Low stock' }]
    else data = { status: 'ok' }
    return { ok: true, json: async () => data } as Response
  })
  try {
    window.history.replaceState({}, '', '/')
    const { default: App } = await import('../src/App')
    render(React.createElement(App))
    expect(await screen.findByText('API connected')).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Inventory app' }))
    expect(await screen.findByText('Keyboard')).toBeTruthy()
    expect(screen.getByText('Inventory is read-only for this account.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Add item/ })).toBeNull()
    fireEvent.click(screen.getByRole('link', { name: /^Architecture$/ }))
    await waitFor(() => expect(screen.getByText('Composable by design')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Toggle compact layout' }))
    expect(await screen.findByText('Compact layout is enabled.')).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Projects' }))
    expect(await screen.findByText('Experience shaped by delivery.')).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: /^Form designer$/ }))
    expect(await screen.findByText('Form remote')).toBeTruthy()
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
