import assert from 'node:assert/strict'
import { test } from '@jest/globals'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { createAdminAuthorizer } from '../src/admin-auth.js'
import { parseAppSettings } from '../src/app-settings.js'

test('requires a valid scoped Entra access token with the admin role', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256')
  const jwk = { ...await exportJWK(publicKey), kid: 'test' }
  const config = { tenantId: 'tenant', apiClientId: 'api', spaClientId: 'spa' }
  const authorize = createAdminAuthorizer(config, createLocalJWKSet({ keys: [jwk] }))
  async function token(overrides: Record<string, unknown> = {}, issuer = 'https://login.microsoftonline.com/tenant/v2.0', audience = 'api') {
    return new SignJWT({ tid: 'tenant', oid: 'user', azp: 'spa', scp: 'access_as_user', roles: ['Settings.Admin'], ...overrides })
      .setProtectedHeader({ alg: 'RS256', kid: 'test' }).setIssuer(issuer).setAudience(audience)
      .setIssuedAt().setExpirationTime('5m').sign(privateKey)
  }
  await authorize(`Bearer ${await token()}`)
  await authorize(`Bearer ${await token({ roles: ['System.Admin'] })}`)
  await assert.rejects(authorize(), { status: 401 })
  await assert.rejects(authorize(`Bearer ${await token({}, undefined, 'other')}`), { status: 401 })
  await assert.rejects(authorize(`Bearer ${await token({}, 'https://login.microsoftonline.com/other/v2.0')}`), { status: 401 })
  await assert.rejects(authorize('Bearer not-a-token'), { status: 401 })
  await assert.rejects(authorize(`Bearer ${await token({ roles: [] })}`), { status: 403 })
  await assert.rejects(authorize(`Bearer ${await token({ scp: 'other' })}`), { status: 403 })
  await assert.rejects(authorize(`Bearer ${await token({ azp: 'other' })}`), { status: 403 })
  await assert.rejects(createAdminAuthorizer()(), { status: 503 })
})

test('rejects invalid timeout settings', () => {
  assert.deepEqual(parseAppSettings({ queryTimeoutMs: 1000 }), { queryTimeoutMs: 1000 })
  for (const input of [{ queryTimeoutMs: 999 }, { queryTimeoutMs: 60001 }, { queryTimeoutMs: 1.5 }, { queryTimeoutMs: 5000, extra: true }, null]) {
    assert.throws(() => parseAppSettings(input), { status: 400 })
  }
})
