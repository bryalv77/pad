import * as Sentry from '@sentry/cloudflare'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { createAuth, parseTrustedOrigins, resolveActor } from './auth'
import { PadQuota } from './pad-quota'
import { PadRoom } from './pad-room'
import { fsRoutes } from './routes/fs'
import { kvRoutes } from './routes/kv'
import { netRoutes } from './routes/net'
import { padRoutes } from './routes/pads'
import { roomRoutes } from './routes/rooms'
import type { Env } from './types'

const DEFAULT_SENTRY_DSN =
  'https://88b1629a983260edb1f181d5e5dbdb53@o4512526793703424.ingest.de.sentry.io/4512526839578704'

const app = new Hono<{ Bindings: Env }>()

// Must be first: traces requests and captures unhandled errors.
app.use(Sentry.honoMiddleware(app))

app.use('/api/*', async (c, next) => {
  const allowed = parseTrustedOrigins(c.env)
  const handler = cors({
    origin: (origin) => (allowed.includes(origin) ? origin : allowed[0]),
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: [
      'Content-Type',
      'Authorization',
      'X-Guest-Id',
      'X-App-Slug',
      'X-File-Name',
      'X-Overwrite',
    ],
  })
  return handler(c, next)
})

app.get('/api/health', (c) =>
  c.json({
    ok: true,
    service: 'pad-api',
    dbConfigured: Boolean(c.env.DATABASE_URL),
    authConfigured: Boolean(c.env.DATABASE_URL && c.env.BETTER_AUTH_SECRET),
    r2Configured: Boolean(c.env.STORAGE_BUCKET),
    padsConfigured: Boolean(c.env.PAD_ROOM && c.env.PAD_QUOTA),
    googleOAuthConfigured: Boolean(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET),
    neonAuthConfigured: Boolean(c.env.NEON_AUTH_JWKS_URL),
  }),
)

app.on(['GET', 'POST', 'OPTIONS'], '/api/auth/*', (c) => {
  if (!c.env.DATABASE_URL || !c.env.BETTER_AUTH_SECRET) {
    return c.json(
      {
        error: 'auth-not-configured',
        message: 'Configure DATABASE_URL and BETTER_AUTH_SECRET in Wrangler secrets.',
      },
      503,
    )
  }
  const origin = new URL(c.req.url).origin
  const auth = createAuth(c.env, origin)
  return auth.handler(c.req.raw)
})

app.get('/api/workspace/whoami', async (c) => {
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) {
    return c.json({ signedIn: false, user: null })
  }
  return c.json({
    signedIn: !actor.isGuest,
    user: {
      id: actor.id,
      username: actor.username,
      email: actor.email,
      name: actor.name,
      image: actor.image,
      isGuest: actor.isGuest,
    },
  })
})

app.route('/api/pads', padRoutes)
app.route('/api/workspace/state', kvRoutes)
app.route('/api/workspace/files', fsRoutes)
app.route('/api/workspace/proxy', netRoutes)
app.route('/api/workspace/rooms', roomRoutes)

app.onError((err, c) => {
  Sentry.captureException(err)
  Sentry.logger.error('Unhandled API error', {
    method: c.req.method,
    path: c.req.path,
    error: err instanceof Error ? err.message : String(err),
  })
  return c.json({ error: 'internal' }, 500)
})

export { PadQuota, PadRoom }
const instrumented = Sentry.withSentry<Env>(
  (env) => {
    if (typeof process !== 'undefined' && process.env?.VITEST) return { enabled: false }
    return {
      dsn: env?.SENTRY_DSN || DEFAULT_SENTRY_DSN,
      environment: env?.SENTRY_ENVIRONMENT || 'production',
      tracesSampleRate: 0.2,
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
        genAI: { inputs: false, outputs: false },
        databaseQueryData: false,
      },
      initialScope: { tags: { service: 'pad-api' } },
      integrations: [Sentry.consoleLoggingIntegration({ levels: ['warn', 'error'] })],
    }
  },
  app,
)
export default instrumented as typeof app
