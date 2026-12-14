/**
 * @jest-environment jsdom
 */
import React from 'react'
import { expect, jest, test } from '@jest/globals'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import PortfolioChat from '../src/PortfolioChat'

test('submits a portfolio question and displays the answer and sources', async () => {
  const originalFetch = globalThis.fetch
  const timeout = Object.getOwnPropertyDescriptor(AbortSignal, 'timeout')
  Object.defineProperty(AbortSignal, 'timeout', { configurable: true, value: () => new AbortController().signal })
  const request = jest.fn<typeof fetch>().mockResolvedValue({
    ok: true, json: async () => ({ answer: 'Forms support rules.', sources: ['Form designer'] }),
  } as Response)
  globalThis.fetch = request
  try {
    render(React.createElement(PortfolioChat))
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'Tell me about forms' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }))
    expect((await screen.findByRole('status')).textContent).toContain('Forms support rules.')
    expect(screen.getByText('Sources: Form designer')).toBeTruthy()
    expect(request.mock.calls[0][1]?.body).toBe(JSON.stringify({ question: 'Tell me about forms' }))
  } finally {
    cleanup()
    globalThis.fetch = originalFetch
    if (timeout) Object.defineProperty(AbortSignal, 'timeout', timeout)
    else Reflect.deleteProperty(AbortSignal, 'timeout')
  }
})

test('shows provider and response errors', async () => {
  const originalFetch = globalThis.fetch
  const timeout = Object.getOwnPropertyDescriptor(AbortSignal, 'timeout')
  Object.defineProperty(AbortSignal, 'timeout', { configurable: true, value: () => new AbortController().signal })
  globalThis.fetch = jest.fn<typeof fetch>()
    .mockResolvedValueOnce({ ok: false, status: 503 } as Response)
    .mockResolvedValueOnce({ ok: true, json: async () => ({ answer: 42 }) } as Response)
  try {
    render(React.createElement(PortfolioChat))
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'Inventory' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }))
    expect((await screen.findByRole('alert')).textContent).toContain('503')
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }))
    expect((await screen.findByRole('alert')).textContent).toContain('invalid response')
  } finally {
    cleanup()
    globalThis.fetch = originalFetch
    if (timeout) Object.defineProperty(AbortSignal, 'timeout', timeout)
    else Reflect.deleteProperty(AbortSignal, 'timeout')
  }
})
