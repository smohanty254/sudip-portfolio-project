import { useEffect, useRef, useState } from 'react'
import { InteractionRequiredAuthError, PublicClientApplication } from '@azure/msal-browser'
import { io } from 'socket.io-client'
import type { Socket } from 'socket.io-client'
import type { FieldDefinition } from './form-rules'

type Document = { revision: number; fields: FieldDefinition[] }
type Reply = { ok: boolean; document?: Document; conflict?: boolean; error?: string }
type Status = 'local' | 'connecting' | 'ready' | 'offline'

const tenantId: string | undefined = import.meta.env.VITE_ENTRA_TENANT_ID
const spaClientId: string | undefined = import.meta.env.VITE_ENTRA_SPA_CLIENT_ID
const apiClientId: string | undefined = import.meta.env.VITE_ENTRA_API_CLIENT_ID
const msal = tenantId && spaClientId && apiClientId ? new PublicClientApplication({
  auth: { clientId: spaClientId, authority: `https://login.microsoftonline.com/${tenantId}`, redirectUri: window.location.origin },
}) : null
const scope = apiClientId ? `api://${apiClientId}/access_as_user` : ''

export function useCollaboration(setFields: (fields: FieldDefinition[]) => void) {
  const enabled = import.meta.env.VITE_COLLABORATION_ENABLED === 'true'
  const [status, setStatus] = useState<Status>(enabled ? 'offline' : 'local')
  const [dirty, setDirty] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [authReady, setAuthReady] = useState(false)
  const socketRef = useRef<Socket | null>(null)
  const latest = useRef<Document | null>(null)
  const revision = useRef<number | null>(null)
  const changes = useRef(0)
  const dirtyRef = useRef(false)

  function load(socket: Socket) {
    setStatus('connecting')
    socket.timeout(10000).emit('form:load', (timeout: Error | null, response: Reply) => {
      if (socketRef.current !== socket || !socket.connected) return
      if (timeout || !response?.ok || !response.document ||
          !Number.isInteger(response.document.revision) || !Array.isArray(response.document.fields)) {
        setStatus('offline')
        setError(timeout ? 'Shared form request timed out.' : response?.error ?? 'Could not load shared form.')
        return
      }
      const document = response.document
      if (!latest.current || document.revision > latest.current.revision) latest.current = document
      const current = latest.current
      if (dirtyRef.current) {
        if (revision.current !== current.revision) setConflict(true)
      } else {
        revision.current = current.revision
        setFields(current.fields)
        setConflict(false)
      }
      setStatus('ready')
      setError('')
    })
  }

  function changed() {
    dirtyRef.current = true
    changes.current++
    setDirty(true)
  }

  useEffect(() => {
    if (!enabled) return
    if (!msal || !scope) {
      setError('Entra authentication is not configured for the form designer.')
      return
    }
    let active = true
    void msal.initialize().then(() => { if (active) setAuthReady(true) }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not initialize Entra authentication.')
    })
    const socket = io(import.meta.env.VITE_COLLABORATION_URL || window.location.origin, { transports: ['websocket'], autoConnect: false })
    socketRef.current = socket
    function receive(document: Document) {
      if (!document || !Number.isInteger(document.revision) || !Array.isArray(document.fields)) {
        setError('Received an invalid shared form.')
        return
      }
      if (latest.current && document.revision <= latest.current.revision) return
      latest.current = document
      if (dirtyRef.current) {
        if (revision.current !== document.revision) setConflict(true)
      } else {
        revision.current = document.revision
        setFields(document.fields)
        setConflict(false)
      }
    }
    socket.on('connect', () => load(socket))
    socket.on('form:updated', receive)
    socket.on('disconnect', () => { setStatus('offline'); setError('Collaboration disconnected. Sign in again to reconnect; local edits are retained.') })
    socket.on('connect_error', () => { setStatus('offline'); setError('Could not connect. Check your Settings.Admin access and try again.') })
    return () => { active = false; socket.disconnect(); socketRef.current = null }
  }, [enabled, setFields])

  async function connect() {
    const socket = socketRef.current
    if (!socket || !msal || !authReady || !scope || status === 'connecting') return
    setStatus('connecting')
    setError('')
    try {
      const account = msal.getAllAccounts()[0] ?? (await msal.loginPopup({ scopes: [scope] })).account
      if (!account) throw new Error('No signed-in account was returned.')
      let accessToken: string
      try {
        accessToken = (await msal.acquireTokenSilent({ account, scopes: [scope] })).accessToken
      } catch (cause) {
        if (!(cause instanceof InteractionRequiredAuthError)) throw cause
        accessToken = (await msal.acquireTokenPopup({ account, scopes: [scope] })).accessToken
      }
      if (socketRef.current !== socket) return
      socket.auth = { token: accessToken }
      socket.connect()
    } catch (cause) {
      if (socketRef.current !== socket) return
      setStatus('offline')
      setError(cause instanceof Error ? cause.message : 'Could not sign in for collaboration.')
    }
  }

  function reload() {
    if (status !== 'ready') {
      if (socketRef.current?.connected) load(socketRef.current)
      else setError('Reconnect before reloading the shared form.')
      return
    }
    if (!latest.current) { setError('No shared form is available yet.'); return }
    setFields(latest.current.fields)
    revision.current = latest.current.revision
    dirtyRef.current = false
    setDirty(false)
    setConflict(false)
    setError('')
  }

  function save(fields: FieldDefinition[]) {
    if (!socketRef.current?.connected || revision.current === null || conflict) {
      setError('Connect and resolve any conflict before saving.')
      return
    }
    setSaving(true)
    setError('')
    const atSave = changes.current
    socketRef.current.timeout(10000).emit('form:save', { revision: revision.current, fields }, (timeout: Error | null, response: Reply) => {
      setSaving(false)
      if (timeout || !response?.ok || !response.document) {
        if (response?.conflict || timeout) {
          setConflict(true)
          if (socketRef.current?.connected) load(socketRef.current)
        }
        setError(timeout ? 'Save timed out. Reload to check the current revision.' : response?.error ?? 'Could not save shared form.')
        return
      }
      revision.current = response.document.revision
      if (!latest.current || response.document.revision >= latest.current.revision) latest.current = response.document
      const newer = latest.current.revision > response.document.revision
      if (changes.current === atSave && !newer) {
        dirtyRef.current = false
        setDirty(false)
        setConflict(false)
      } else if (newer) setConflict(true)
    })
  }

  return { status, dirty, conflict, error, saving, authReady, changed, connect, save, reload }
}
