import { PublicClientApplication } from '@azure/msal-browser'

const tenantId: string | undefined = import.meta.env?.VITE_ENTRA_TENANT_ID
const spaClientId: string | undefined = import.meta.env?.VITE_ENTRA_SPA_CLIENT_ID
const apiClientId: string | undefined = import.meta.env?.VITE_ENTRA_API_CLIENT_ID

export const collaborationEnabled = import.meta.env.VITE_COLLABORATION_ENABLED === 'true'
export const collaborationUrl = import.meta.env.VITE_COLLABORATION_URL || window.location.origin
export const collaborationScope = apiClientId ? `api://${apiClientId}/access_as_user` : ''
export const collaborationAuth = tenantId && spaClientId && apiClientId ? new PublicClientApplication({
  auth: { clientId: spaClientId, authority: `https://login.microsoftonline.com/${tenantId}`, redirectUri: window.location.origin },
}) : null
