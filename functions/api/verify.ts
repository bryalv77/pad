import * as Sentry from '@sentry/cloudflare'
import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT } from 'jose'

interface Env {
  TURNSTILE_SECRET: string
  /** JSON key of a Firebase-project service account; it needs no IAM roles to sign custom tokens. */
  FIREBASE_SIGNER: string
}

const PROJECT = 'pad-note'
const jwks = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
)

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, sentry-trace, baggage',
}

// Any origin: credentials travel in the body, and Firebase Hosting / local dev call this cross-origin.
const reply = (status: number, body: object) =>
  Response.json(body, { status, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } })

export function onRequestOptions(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS })
}

/** Checks a Turnstile token, then re-issues the caller's own session with a `human` timestamp claim that database.rules.json requires. */
export async function onRequestPost({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { idToken?: unknown; token?: unknown } | null
  const { idToken, token } = body ?? {}
  if (typeof idToken !== 'string' || typeof token !== 'string') {
    Sentry.logger.warn('Verify rejected: malformed request body')
    return reply(400, { error: 'bad-request' })
  }

  // The uid comes only from a verified ID token, so nobody can obtain a session for someone else.
  let uid: string | undefined
  try {
    const { payload } = await jwtVerify(idToken, jwks, {
      algorithms: ['RS256'],
      issuer: `https://securetoken.google.com/${PROJECT}`,
      audience: PROJECT,
    })
    uid = payload.sub
  } catch (e) {
    Sentry.logger.warn('Verify rejected: invalid Firebase ID token', {
      reason: e instanceof Error ? e.message : 'unknown',
    })
    console.error('ID token rejected', e)
  }
  if (!uid) return reply(401, { error: 'bad-session' })

  const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token }),
  })
  const result = (await check.json()) as { success: boolean; 'error-codes'?: string[] }
  if (!result.success) {
    Sentry.logger.warn('Verify rejected: Turnstile challenge failed', {
      uid,
      errorCodes: (result['error-codes'] ?? []).join(','),
    })
    console.error('Turnstile rejected', result['error-codes'])
    return reply(403, { error: 'not-verified' })
  }

  const signer = JSON.parse(env.FIREBASE_SIGNER) as { client_email: string; private_key: string }
  const customToken = await new SignJWT({ uid, claims: { human: Date.now() } })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(signer.client_email)
    .setSubject(signer.client_email)
    .setAudience('https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(await importPKCS8(signer.private_key, 'RS256'))
  Sentry.logger.info('Verify succeeded: issued human custom token', { uid })
  return reply(200, { customToken })
}
