import { useCallback, useEffect, useState } from 'react'
import { InteractionRequiredAuthError } from '@azure/msal-browser'
import type { AccountInfo } from '@azure/msal-browser'
import { msal, scope } from './auth-config'

export const ADMIN_ROLES = ['Settings.Admin', 'System.Admin', 'System Administrator', 'Admin'] as const

function accountIsAdmin(account: AccountInfo | null): boolean {
  const claims = account?.idTokenClaims as { roles?: unknown } | undefined
  return Array.isArray(claims?.roles) && claims.roles.some((role) => typeof role === 'string' && ADMIN_ROLES.includes(role as (typeof ADMIN_ROLES)[number]))
}

export function useEntraSession() {
  const [account, setAccount] = useState<AccountInfo | null>(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    if (!msal) { setReady(true); return }
    const client = msal
    void client.initialize().then(() => {
      if (!active) return
      setAccount(client.getAllAccounts()[0] ?? null)
      setReady(true)
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not initialize sign-in.')
    })
    return () => { active = false }
  }, [])

  const signIn = useCallback(async () => {
    if (!msal || !scope) { setError('Microsoft Entra sign-in is not configured.'); return null }
    setBusy(true)
    setError('')
    try {
      await msal.initialize()
      const result = await msal.loginPopup({ scopes: [scope] })
      setAccount(result.account ?? msal.getAllAccounts()[0] ?? null)
      return result.account ?? msal.getAllAccounts()[0] ?? null
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-in failed.')
      return null
    } finally {
      setBusy(false)
    }
  }, [])

  const signOut = useCallback(async () => {
    if (!msal) return
    setBusy(true)
    try {
      await msal.logoutPopup()
      setAccount(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-out failed.')
    } finally {
      setBusy(false)
    }
  }, [])

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    if (!msal || !scope) return null
    const current = account ?? msal.getAllAccounts()[0] ?? null
    if (!current) return null
    try {
      return (await msal.acquireTokenSilent({ account: current, scopes: [scope] })).accessToken
    } catch (cause) {
      if (!(cause instanceof InteractionRequiredAuthError)) return null
      try { return (await msal.acquireTokenPopup({ account: current, scopes: [scope] })).accessToken }
      catch { return null }
    }
  }, [account])

  return { account, isAdmin: accountIsAdmin(account), ready, busy, error, signIn, signOut, getAccessToken }
}
