import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { getDb } from './db'
import * as schema from './db/schema'
import type { Actor, Env } from './types'

const GUEST_ID_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/

export function parseTrustedOrigins(env: Env): string[] {
  const raw = env.TRUSTED_ORIGINS ?? ''
  const parsed = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (parsed.length > 0) return parsed
  return [
    'https://pad.bryanalvarado.com',
    'https://pad-anl.pages.dev',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]
}

export function createAuth(env: Env, requestOrigin?: string) {
  if (!env.DATABASE_URL || !env.BETTER_AUTH_SECRET) {
    throw new Error('Missing DATABASE_URL or BETTER_AUTH_SECRET')
  }
  const db = getDb(env.DATABASE_URL)
  const trustedOrigins = parseTrustedOrigins(env)
  const baseURL = env.BETTER_AUTH_URL || requestOrigin || trustedOrigins[0]

  const socialProviders: Record<string, { clientId: string; clientSecret: string }> = {}
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    socialProviders.google = {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    }
  }

  return betterAuth({
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema,
    }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL,
    basePath: '/api/auth',
    trustedOrigins,
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
    },
    ...(Object.keys(socialProviders).length > 0 ? { socialProviders } : {}),
    advanced: {
      ipAddress: {
        ipAddressHeaders: ['cf-connecting-ip', 'x-forwarded-for'],
      },
    },
  })
}

async function resolveNeonAuthToken(request: Request, env: Env): Promise<Actor | null> {
  if (!env.NEON_AUTH_JWKS_URL) return null
  const authHeader = request.headers.get('Authorization') ?? ''
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim())
  if (!match) return null
  try {
    const jwks = createRemoteJWKSet(new URL(env.NEON_AUTH_JWKS_URL))
    const { payload } = await jwtVerify(match[1], jwks)
    const sub = typeof payload.sub === 'string' ? payload.sub : null
    if (!sub) return null
    const email = typeof payload.email === 'string' ? payload.email : null
    const name =
      (typeof payload.name === 'string' && payload.name) ||
      (email ? email.split('@')[0] : null) ||
      'User'
    return {
      id: `neon:${sub}`,
      username: email ? email.split('@')[0] : sub.slice(0, 16),
      email,
      name,
      image: typeof payload.picture === 'string' ? payload.picture : null,
      isGuest: false,
    }
  } catch {
    return null
  }
}

export async function resolveActor(request: Request, env: Env): Promise<Actor | null> {
  if (env.DATABASE_URL && env.BETTER_AUTH_SECRET) {
    try {
      const origin = new URL(request.url).origin
      const auth = createAuth(env, origin)
      const result = await auth.api.getSession({ headers: request.headers })
      if (result?.user) {
        const u = result.user
        const emailPrefix = u.email ? u.email.split('@')[0] : u.id.slice(0, 12)
        return {
          id: `user:${u.id}`,
          username: u.name?.trim() || emailPrefix,
          email: u.email ?? null,
          name: u.name?.trim() || emailPrefix,
          image: u.image ?? null,
          isGuest: false,
        }
      }
    } catch {
      // Fall through to Neon Auth / guest identity
    }
  }

  const neonActor = await resolveNeonAuthToken(request, env)
  if (neonActor) return neonActor

  const guestId = (request.headers.get('X-Guest-Id') ?? '').trim()
  if (GUEST_ID_PATTERN.test(guestId)) {
    return {
      id: `guest:${guestId}`,
      username: `guest-${guestId.slice(0, 6)}`,
      email: null,
      name: 'Guest',
      image: null,
      isGuest: true,
    }
  }

  return null
}
