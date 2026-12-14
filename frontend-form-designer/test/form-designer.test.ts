/**
 * @jest-environment jsdom
 */
import React from 'react'
import { randomUUID } from 'node:crypto'
import { expect, jest, test } from '@jest/globals'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

jest.unstable_mockModule('../src/use-collaboration', () => ({
  useCollaboration: () => ({
    status: 'local', dirty: false, conflict: false, error: '', saving: false, authReady: false,
    changed: jest.fn(), connect: jest.fn(), save: jest.fn(), reload: jest.fn(),
  }),
}))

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
