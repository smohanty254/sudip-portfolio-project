import { useState } from 'react'
import type { FormEvent } from 'react'
import { InteractionRequiredAuthError, PublicClientApplication } from '@azure/msal-browser'
import { useQueryClient } from '@tanstack/react-query'
import { fetchWithTimeout, parseAppSettings, useAppSettings } from './settings'

const tenantId: string | undefined = import.meta.env.VITE_ENTRA_TENANT_ID
const spaClientId: string | undefined = import.meta.env.VITE_ENTRA_SPA_CLIENT_ID
const apiClientId: string | undefined = import.meta.env.VITE_ENTRA_API_CLIENT_ID

const msal = tenantId && spaClientId && apiClientId ? new PublicClientApplication({
  auth: { clientId: spaClientId, authority: `https://login.microsoftonline.com/${tenantId}`, redirectUri: window.location.origin },
}) : null
const scope = apiClientId ? `api://${apiClientId}/access_as_user` : ''

export default function SettingsPage() {
  const settings = useAppSettings()
  const queryClient = useQueryClient()
  const [timeout, setTimeoutValue] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!msal || !scope) { setError('Entra authentication is not configured.'); return }
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await msal.initialize()
      const account = msal.getAllAccounts()[0] ?? (await msal.loginPopup({ scopes: [scope] })).account
      if (!account) throw new Error('No signed-in account was returned.')
      let accessToken: string
      try {
        accessToken = (await msal.acquireTokenSilent({ account, scopes: [scope] })).accessToken
      } catch (cause) {
        if (!(cause instanceof InteractionRequiredAuthError)) throw cause
        accessToken = (await msal.acquireTokenPopup({ account, scopes: [scope] })).accessToken
      }
      const response = await fetchWithTimeout('/api/settings', 10000, undefined, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ queryTimeoutMs: Number(timeout || settings.data?.queryTimeoutMs) }),
      })
      const saved = parseAppSettings(await response.json())
      queryClient.setQueryData(['app-settings'], saved)
      setTimeoutValue('')
      setMessage('Settings saved.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Settings could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="inner-page">
    <header className="page-intro"><div className="section-kicker">ADMINISTRATION</div><h1>Application settings</h1><p>Changes require the Settings.Admin Entra application role.</p></header>
    <section className="lab-panel">
      {settings.isPending && <p>Loading settings…</p>}
      {settings.error && <p role="alert">{settings.error.message}</p>}
      {settings.data && <form className="designer-form" onSubmit={(event) => { void save(event) }}>
        <label>API query timeout (ms)<input type="number" min="1000" max="60000" step="1" value={timeout || String(settings.data.queryTimeoutMs)} onChange={(event) => setTimeoutValue(event.target.value)} required /></label>
        <button type="submit" disabled={busy || !msal}>{busy ? 'Saving…' : 'Sign in and save'}</button>
      </form>}
      {!msal && <p>Entra sign-in is not configured.</p>}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  </div>
}
