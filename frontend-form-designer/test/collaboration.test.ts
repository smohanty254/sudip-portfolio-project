/**
 * @jest-environment jsdom
 */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, jest, test } from '@jest/globals'
import type { FieldDefinition } from '../src/form-rules'

type Document = { revision: number; fields: FieldDefinition[] }
type Reply = { ok: boolean; document?: Document; conflict?: boolean; error?: string }
type Callback = (error: Error | null, response: Reply) => void
const initial: Document = { revision: 1, fields: [{ id: 'name', label: 'Name', type: 'text', required: true }] }
let current = initial
let saveCallback: Callback | undefined
let loadReply: Reply | undefined
const handlers = new Map<string, (document?: Document) => void>()
const socket = {
  connected: false,
  auth: {},
  on(event: string, handler: (document?: Document) => void) { handlers.set(event, handler); return this },
  connect() { this.connected = true; handlers.get('connect')?.(); return this },
  disconnect() { this.connected = false; handlers.get('disconnect')?.(); return this },
  timeout() {
    return {
      emit(event: string, payload: unknown, callback?: Callback) {
        if (event === 'form:load') (payload as Callback)(null, loadReply ?? { ok: true, document: current })
        else saveCallback = callback
      },
    }
  },
}
const auth = {
  initialize: async () => {},
  getAllAccounts: () => [{ username: 'admin' }],
  acquireTokenSilent: async () => ({ accessToken: 'test-token' }),
}

jest.unstable_mockModule('../src/collaboration-config', () => ({
  collaborationAuth: auth, collaborationEnabled: true,
  collaborationScope: 'api://test/access_as_user', collaborationUrl: 'http://localhost',
}))
jest.unstable_mockModule('socket.io-client', () => ({ io: () => socket }))

afterEach(() => {
  cleanup()
  handlers.clear()
  socket.connected = false
  current = initial
  saveCallback = undefined
  loadReply = undefined
})

test('preserves local edits when another editor changes the shared form', async () => {
  const { useCollaboration } = await import('../src/use-collaboration')
  const setFields = jest.fn<(fields: FieldDefinition[]) => void>()
  const { result } = renderHook(() => useCollaboration(setFields))
  await waitFor(() => expect(result.current.authReady).toBe(true))
  await act(async () => { await result.current.connect() })
  expect(result.current.status).toBe('ready')
  expect(setFields).toHaveBeenLastCalledWith(initial.fields)

  act(() => result.current.changed())
  current = { revision: 2, fields: [] }
  act(() => handlers.get('form:updated')?.(current))
  expect(result.current.conflict).toBe(true)
  expect(setFields).toHaveBeenCalledTimes(1)
  act(() => result.current.reload())
  expect(setFields).toHaveBeenLastCalledWith([])
  expect(result.current.dirty).toBe(false)
  expect(result.current.conflict).toBe(false)
}, 15000)

test('keeps edits made during an in-flight save', async () => {
  const { useCollaboration } = await import('../src/use-collaboration')
  const setFields = jest.fn<(fields: FieldDefinition[]) => void>()
  const { result } = renderHook(() => useCollaboration(setFields))
  await waitFor(() => expect(result.current.authReady).toBe(true))
  await act(async () => { await result.current.connect() })
  act(() => { result.current.changed(); result.current.save(initial.fields) })
  expect(result.current.saving).toBe(true)
  act(() => result.current.changed())
  act(() => saveCallback?.(null, { ok: true, document: { ...initial, revision: 2 } }))
  expect(result.current.dirty).toBe(true)
  expect(result.current.saving).toBe(false)
}, 15000)

test('reloads the latest revision after a rejected save without losing the draft', async () => {
  const { useCollaboration } = await import('../src/use-collaboration')
  const setFields = jest.fn<(fields: FieldDefinition[]) => void>()
  const { result } = renderHook(() => useCollaboration(setFields))
  await waitFor(() => expect(result.current.authReady).toBe(true))
  await act(async () => { await result.current.connect() })
  act(() => { result.current.changed(); result.current.save(initial.fields) })
  current = { revision: 2, fields: [] }
  act(() => saveCallback?.(null, { ok: false, conflict: true, error: 'The form changed' }))
  expect(result.current.conflict).toBe(true)
  expect(result.current.dirty).toBe(true)
  expect(setFields).toHaveBeenCalledTimes(1)
  act(() => result.current.reload())
  expect(setFields).toHaveBeenLastCalledWith([])
  expect(result.current.conflict).toBe(false)
}, 15000)

test('marks a successful save as synchronized', async () => {
  const { useCollaboration } = await import('../src/use-collaboration')
  const setFields = jest.fn<(fields: FieldDefinition[]) => void>()
  const { result } = renderHook(() => useCollaboration(setFields))
  await waitFor(() => expect(result.current.authReady).toBe(true))
  await act(async () => { await result.current.connect() })
  act(() => { result.current.changed(); result.current.save(initial.fields) })
  act(() => saveCallback?.(null, { ok: true, document: { ...initial, revision: 2 } }))
  expect(result.current.dirty).toBe(false)
  expect(result.current.conflict).toBe(false)
  expect(result.current.saving).toBe(false)
}, 15000)

test('requires a connection to save or reload and reports invalid updates', async () => {
  const { useCollaboration } = await import('../src/use-collaboration')
  const setFields = jest.fn<(fields: FieldDefinition[]) => void>()
  const { result } = renderHook(() => useCollaboration(setFields))
  await waitFor(() => expect(result.current.authReady).toBe(true))
  act(() => result.current.save(initial.fields))
  expect(result.current.error).toContain('Connect and resolve')
  act(() => result.current.reload())
  expect(result.current.error).toContain('Reconnect')
  await act(async () => { await result.current.connect() })
  act(() => handlers.get('form:updated')?.())
  expect(result.current.error).toBe('Received an invalid shared form.')
  expect(setFields).toHaveBeenCalledTimes(1)
  act(() => handlers.get('connect_error')?.())
  expect(result.current.status).toBe('offline')
  expect(result.current.error).toContain('Settings.Admin')
}, 15000)

test('preserves local edits when a save times out', async () => {
  const { useCollaboration } = await import('../src/use-collaboration')
  const setFields = jest.fn<(fields: FieldDefinition[]) => void>()
  const { result } = renderHook(() => useCollaboration(setFields))
  await waitFor(() => expect(result.current.authReady).toBe(true))
  await act(async () => { await result.current.connect() })
  act(() => { result.current.changed(); result.current.save(initial.fields) })
  act(() => saveCallback?.(new Error('timeout'), { ok: false }))
  expect(result.current.error).toContain('Save timed out')
  expect(result.current.dirty).toBe(true)
  expect(result.current.conflict).toBe(true)
  expect(setFields).toHaveBeenCalledTimes(1)
}, 15000)

test('reports load failures and allows retrying while connected', async () => {
  const { useCollaboration } = await import('../src/use-collaboration')
  const setFields = jest.fn<(fields: FieldDefinition[]) => void>()
  loadReply = { ok: false, error: 'Shared form unavailable' }
  const { result } = renderHook(() => useCollaboration(setFields))
  await waitFor(() => expect(result.current.authReady).toBe(true))
  await act(async () => { await result.current.connect() })
  expect(result.current.status).toBe('offline')
  expect(result.current.error).toBe('Shared form unavailable')
  loadReply = undefined
  act(() => result.current.reload())
  expect(result.current.status).toBe('ready')
  expect(setFields).toHaveBeenCalledWith(initial.fields)
}, 15000)
