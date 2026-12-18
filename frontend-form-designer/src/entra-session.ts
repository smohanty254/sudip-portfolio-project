import { useCallback, useEffect, useState } from 'react'
import { InteractionRequiredAuthError } from '@azure/msal-browser'
import type { AccountInfo } from '@azure/msal-browser'
import { collaborationAuth, collaborationScope } from './collaboration-config'

const ADMIN_ROLES = ['Settings.Admin', 'System.Admin', 'System Administrator', 'Admin']

export function useEntraSession() {
  const [account, setAccount] = useState<AccountInfo | null>(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    if (!collaborationAuth) { setReady(true); return }
    const client = collaborationAuth
    void client.initialize().then(() => {
      if (active) setAccount(client.getAllAccounts()[0] ?? null)
      if (active) setReady(true)
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not initialize sign-in.')
    })
    return () => { active = false }
  }, [])

  const signIn = useCallback(async () => {
    if (!collaborationAuth || !collaborationScope) { setError('Microsoft Entra sign-in is not configured.'); return null }
    setBusy(true)
    setError('')
    try {
      await collaborationAuth.initialize()
      const result = await collaborationAuth.loginPopup({ scopes: [collaborationScope] })
      const next = result.account ?? collaborationAuth.getAllAccounts()[0] ?? null
      setAccount(next)
      return next
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-in failed.')
      return null
    } finally { setBusy(false) }
  }, [])

  const getAccessToken = useCallback(async () => {
    if (!collaborationAuth || !collaborationScope) return null
    const current = account ?? collaborationAuth.getAllAccounts()[0] ?? null
    if (!current) return null
    try {
      return (await collaborationAuth.acquireTokenSilent({ account: current, scopes: [collaborationScope] })).accessToken
    } catch (cause) {
      if (!(cause instanceof InteractionRequiredAuthError)) return null
      try { return (await collaborationAuth.acquireTokenPopup({ account: current, scopes: [collaborationScope] })).accessToken }
      catch { return null }
    }
  }, [account])

  const roles = (account?.idTokenClaims as { roles?: unknown } | undefined)?.roles
  const isAdmin = Array.isArray(roles) && roles.some((role) => typeof role === 'string' && ADMIN_ROLES.includes(role))

  return { account, isAdmin, ready, busy, error, signIn, getAccessToken }
}
