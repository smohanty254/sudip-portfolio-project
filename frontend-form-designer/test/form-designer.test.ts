/**
 * @jest-environment jsdom
 */
import React from 'react'
import { randomUUID } from 'node:crypto'
import { afterEach, expect, jest, test } from '@jest/globals'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

jest.setTimeout(30000)

const collaboration = {
  status: 'local', dirty: false, conflict: false, error: '', saving: false, authReady: false,
  changed: jest.fn(), connect: jest.fn(), save: jest.fn(), reload: jest.fn(),
}
jest.unstable_mockModule('../src/use-collaboration', () => ({ useCollaboration: () => collaboration }))
jest.unstable_mockModule('../src/entra-session', () => ({
  useEntraSession: () => ({ account: { username: 'admin@example.com' }, isAdmin: true, ready: true, busy: false, error: '', signIn: jest.fn(), getAccessToken: jest.fn(async () => 'test-token') }),
}))

afterEach(() => {
  Object.assign(collaboration, { status: 'local', dirty: false, conflict: false, error: '', saving: false, authReady: false })
  jest.clearAllMocks()
})

test('configures, reorders and removes a validated form field', async () => {
  const { default: FormDesigner } = await import('../src/FormDesigner')
  const uuid = Object.getOwnPropertyDescriptor(crypto, 'randomUUID')
  Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: randomUUID })
  try {
    render(React.createElement(FormDesigner))
    fireEvent.change(screen.getByLabelText('Field label'), { target: { value: 'Department' } })
    fireEvent.change(screen.getByLabelText('Minimum length'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('Maximum length'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: /Add field/ }))
    expect((await screen.findByRole('alert')).textContent).toContain('Minimum must not exceed maximum')
    fireEvent.change(screen.getByLabelText('Maximum length'), { target: { value: '8' } })
    fireEvent.click(screen.getByRole('button', { name: /Add field/ }))
    const field = await screen.findByRole('textbox', { name: 'Department' })
    expect(field.getAttribute('minlength')).toBe('5')
    fireEvent.click(screen.getByRole('button', { name: 'Move Department up' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Department' }))
    expect(screen.queryByRole('textbox', { name: 'Department' })).toBeNull()
  } finally {
    cleanup()
    if (uuid) Object.defineProperty(crypto, 'randomUUID', uuid)
    else Reflect.deleteProperty(crypto, 'randomUUID')
  }
}, 15000)

test('exposes collaboration status, prevents draft saves, and handles reloads', async () => {
  const { default: FormDesigner } = await import('../src/FormDesigner')
  Object.assign(collaboration, { status: 'ready', dirty: true, authReady: true })
  try {
    const view = render(React.createElement(FormDesigner))
    expect(screen.getByText('You have unsaved local edits.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Save shared form' }))
    expect(collaboration.save).toHaveBeenCalledTimes(1)
    fireEvent.change(screen.getByLabelText('Field label'), { target: { value: 'Draft' } })
    expect(screen.getByText('Save or cancel the field configuration before saving the shared form.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Save shared form' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Discard local edits and reload' }))
    expect(collaboration.reload).toHaveBeenCalledTimes(1)
    expect((screen.getByLabelText('Field label') as HTMLInputElement).value).toBe('')
    Object.assign(collaboration, { conflict: true, error: 'Conflict detected' })
    view.rerender(React.createElement(FormDesigner))
    expect(screen.getByText(/Your local edits are preserved/)).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toBe('Conflict detected')
    Object.assign(collaboration, { status: 'offline', dirty: false, conflict: false, error: '' })
    view.rerender(React.createElement(FormDesigner))
    expect(screen.getByText('The shared form is not synchronized.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Sign in to collaborate' }))
    expect(collaboration.connect).toHaveBeenCalledTimes(1)
  } finally {
    cleanup()
  }
}, 15000)

test('validates required and email preview fields and resets their values', async () => {
  const { default: FormDesigner } = await import('../src/FormDesigner')
  try {
    render(React.createElement(FormDesigner))
    fireEvent.click(screen.getByRole('button', { name: /Submit preview/ }))
    expect(await screen.findByText('Full name is required.')).toBeTruthy()
    expect(screen.getByText('Work email is required.')).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox', { name: /^Full name/ }), { target: { value: 'Alice' } })
    fireEvent.change(screen.getByRole('textbox', { name: /^Work email/ }), { target: { value: 'not-an-email' } })
    fireEvent.click(screen.getByRole('button', { name: 'Validate' }))
    expect(await screen.findByText('Enter a valid email address.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect((screen.getByRole('textbox', { name: /^Full name/ }) as HTMLInputElement).value).toBe('')
  } finally {
    cleanup()
  }
}, 15000)

test('applies numeric bounds and shows the empty preview', async () => {
  const { default: FormDesigner } = await import('../src/FormDesigner')
  const uuid = Object.getOwnPropertyDescriptor(crypto, 'randomUUID')
  Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: randomUUID })
  try {
    render(React.createElement(FormDesigner))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Full name' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Work email' }))
    expect(screen.getByText('Add a field to start building your form.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Field label'), { target: { value: 'Quantity' } })
    fireEvent.change(screen.getByLabelText('Input type'), { target: { value: 'number' } })
    fireEvent.change(screen.getByLabelText('Minimum value'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('Maximum value'), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: /Add field/ }))
    const input = await screen.findByRole('spinbutton', { name: 'Quantity' })
    expect(input.getAttribute('min')).toBe('1')
    expect(input.getAttribute('max')).toBe('5')
    fireEvent.click(screen.getByRole('button', { name: 'Edit Quantity' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Quantity' }))
    expect(screen.getByRole('button', { name: /Add field/ })).toBeTruthy()
  } finally {
    cleanup()
    if (uuid) Object.defineProperty(crypto, 'randomUUID', uuid)
    else Reflect.deleteProperty(crypto, 'randomUUID')
  }
}, 15000)

test('enforces visibility dependencies and submits the visible preview', async () => {
  const { default: FormDesigner } = await import('../src/FormDesigner')
  try {
    render(React.createElement(FormDesigner))
    fireEvent.click(screen.getByRole('button', { name: 'Edit Full name' }))
    fireEvent.change(screen.getByLabelText('Show when field'), { target: { value: 'email' } })
    fireEvent.click(screen.getByRole('button', { name: /Save field/ }))
    expect((await screen.findByRole('alert')).textContent).toContain('Enter a value for the visibility rule')
    fireEvent.change(screen.getByLabelText('Equals value'), { target: { value: 'admin@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: /Save field/ }))
    await screen.findByRole('button', { name: /Add field/ })
    fireEvent.click(screen.getByRole('button', { name: 'Remove Work email' }))
    expect(screen.getByRole('alert').textContent).toContain('dependent visibility rules')

    fireEvent.click(screen.getByRole('button', { name: 'Edit Work email' }))
    fireEvent.change(screen.getByLabelText('Show when field'), { target: { value: 'name' } })
    fireEvent.change(screen.getByLabelText('Equals value'), { target: { value: 'Alice' } })
    fireEvent.click(screen.getByRole('button', { name: /Save field/ }))
    expect((await screen.findByRole('alert')).textContent).toContain('cycle')

    fireEvent.click(screen.getByRole('button', { name: 'Cancel editing' }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit Full name' }))
    fireEvent.change(screen.getByLabelText('Show when field'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: /Save field/ }))
    await screen.findByRole('button', { name: /Add field/ })
    fireEvent.click(screen.getByRole('button', { name: 'Remove Work email' }))
    fireEvent.change(screen.getByRole('textbox', { name: /^Full name/ }), { target: { value: 'Alice' } })
    fireEvent.click(screen.getByRole('button', { name: /Submit preview/ }))
    expect((await screen.findByText(/"name": "Alice"/)).textContent).toContain('"name": "Alice"')
  } finally {
    cleanup()
  }
}, 15000)
