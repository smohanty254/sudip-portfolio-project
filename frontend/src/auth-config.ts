import { PublicClientApplication } from '@azure/msal-browser'

const tenantId: string | undefined = import.meta.env?.VITE_ENTRA_TENANT_ID
const spaClientId: string | undefined = import.meta.env?.VITE_ENTRA_SPA_CLIENT_ID
const apiClientId: string | undefined = import.meta.env?.VITE_ENTRA_API_CLIENT_ID

export const msal = tenantId && spaClientId && apiClientId ? new PublicClientApplication({
  auth: { clientId: spaClientId, authority: `https://login.microsoftonline.com/${tenantId}`, redirectUri: window.location.origin },
}) : null
export const scope = apiClientId ? `api://${apiClientId}/access_as_user` : ''
