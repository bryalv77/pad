// @vitest-environment node
import { decodeJwt, exportJWK, exportPKCS8, generateKeyPair, SignJWT } from 'jose'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { onRequestOptions, onRequestPost } from '../../functions/api/verify'

const google = await generateKeyPair('RS256')
const signer = await generateKeyPair('RS256', { extractable: true })
const env = {
  TURNSTILE_SECRET: 's',
  FIREBASE_SIGNER: JSON.stringify({ client_email: 'sa@x', private_key: await exportPKCS8(signer.privateKey) }),
}

beforeAll(async () => {
  const jwk = { ...(await exportJWK(google.publicKey)), kid: 'k', alg: 'RS256' }
  vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) =>
    String(url).includes('siteverify')
      ? Response.json({ success: (init!.body as URLSearchParams).get('response') === 'good' })
      : Response.json({ keys: [jwk] }),
  )
})
afterAll(() => vi.unstubAllGlobals())

const idToken = (aud = 'pad-note', key = google.privateKey) =>
  new SignJWT({}).setProtectedHeader({ alg: 'RS256', kid: 'k' }).setSubject('alice').setAudience(aud)
    .setIssuer(`https://securetoken.google.com/${aud}`).setIssuedAt().setExpirationTime('1h').sign(key)

const call = (body: unknown) =>
  onRequestPost({ request: new Request('https://x/', { method: 'POST', body: JSON.stringify(body) }), env })

test('issues a human claim for the caller only after both checks pass', async () => {
  const res = await call({ idToken: await idToken(), token: 'good' })
  expect(res.status).toBe(200)
  const claims = decodeJwt(((await res.json()) as { customToken: string }).customToken)
  expect(claims.uid).toBe('alice')
  expect((claims.claims as { human: number }).human).toBeGreaterThan(Date.now() - 5000)
})

test('rejects failed challenges, foreign or forged sessions, and malformed bodies', async () => {
  expect((await call({ idToken: await idToken(), token: 'bad' })).status).toBe(403)
  expect((await call({ idToken: await idToken('other'), token: 'good' })).status).toBe(401)
  expect((await call({ idToken: await idToken('pad-note', signer.privateKey), token: 'good' })).status).toBe(401)
  expect((await call({ token: 'good' })).status).toBe(400)
  expect((await call(null)).status).toBe(400)
})

test('allows Sentry trace headers on CORS preflight', () => {
  const res = onRequestOptions()
  expect(res.status).toBe(204)
  const allowHeaders = res.headers.get('access-control-allow-headers') ?? ''
  expect(allowHeaders).toContain('sentry-trace')
  expect(allowHeaders).toContain('baggage')
})
