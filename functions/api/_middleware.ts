import * as Sentry from '@sentry/cloudflare'

interface Env {
  SENTRY_DSN?: string
  SENTRY_ENVIRONMENT?: string
}

const DEFAULT_DSN =
  'https://d9f7d27fbfe15c8ca13c600b76fe1386@o4512526793703424.ingest.de.sentry.io/4512526866186320'

export const onRequest = [
  Sentry.sentryPagesPlugin<Env>((context) => ({
    dsn: context.env.SENTRY_DSN || DEFAULT_DSN,
    environment: context.env.SENTRY_ENVIRONMENT || 'production',
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
    },
    initialScope: { tags: { service: 'pad-functions' } },
    // Lower to e.g. 0.1–0.2 once production traffic grows.
    tracesSampleRate: 1.0,
    integrations: [Sentry.consoleLoggingIntegration({ levels: ['warn', 'error'] })],
  })),
]
