import { ForbiddenException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common'
import { createRemoteJWKSet, errors, jwtVerify } from 'jose'
import type { JWTVerifyGetKey } from 'jose'

export type AdminAuthConfig = { tenantId: string; apiClientId: string; spaClientId: string }

export function createAdminAuthorizer(config?: AdminAuthConfig, keySet?: JWTVerifyGetKey) {
  if (!config) {
    return async () => { throw new ServiceUnavailableException('Admin authentication is not configured') }
  }
  const { tenantId, apiClientId, spaClientId } = config
  const issuer = `https://login.microsoftonline.com/${tenantId}/v2.0`
  const keys = keySet ?? createRemoteJWKSet(new URL(`https://login.microsoftonline.com/${tenantId}/discovery/v2.0/keys`))

  return async (header?: string) => {
    const match = /^Bearer ([^\s]+)$/i.exec(header ?? '')
    if (!match) throw new UnauthorizedException('Bearer access token required')
    let payload
    try {
      ;({ payload } = await jwtVerify(match[1], keys, {
        algorithms: ['RS256'], issuer, audience: apiClientId, requiredClaims: ['exp', 'iat', 'tid', 'oid'],
      }))
    } catch (error) {
      if (error instanceof errors.JWTExpired || error instanceof errors.JWTClaimValidationFailed ||
          error instanceof errors.JWTInvalid || error instanceof errors.JWSInvalid ||
          error instanceof errors.JWSSignatureVerificationFailed || error instanceof errors.JWKSNoMatchingKey ||
          error instanceof errors.JOSENotSupported) {
        throw new UnauthorizedException('Invalid access token')
      }
      throw error
    }
    if (payload.tid !== tenantId || payload.azp !== spaClientId ||
        typeof payload.scp !== 'string' || !payload.scp.split(' ').includes('access_as_user') ||
        !Array.isArray(payload.roles) ||
        !payload.roles.some((role) => typeof role === 'string' && ['Settings.Admin', 'System.Admin', 'System Administrator', 'Admin'].includes(role))) {
      throw new ForbiddenException('Settings or System administrator role required')
    }
    if (typeof payload.exp !== 'number') throw new UnauthorizedException('Invalid access token')
    return payload.exp * 1000
  }
}
