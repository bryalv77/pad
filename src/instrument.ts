import * as Sentry from '@sentry/react'
import { useEffect } from 'react'
import {
  createRoutesFromChildren,
  matchRoutes,
  useLocation,
  useNavigationType,
} from 'react-router-dom'

const DEFAULT_DSN =
  'https://0ab87181c809d005c6e26c07b223b140@o4512526793703424.ingest.de.sentry.io/4512526866120784'

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN || DEFAULT_DSN,
  environment: import.meta.env.MODE,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    genAI: { inputs: false, outputs: false },
    databaseQueryData: false,
  },
  initialScope: { tags: { service: 'pad' } },
  integrations: [
    Sentry.reactRouterBrowserTracingIntegration({
      useEffect,
      useLocation,
      useNavigationType,
      createRoutesFromChildren,
      matchRoutes,
    }),
    Sentry.consoleLoggingIntegration({ levels: ['warn', 'error'] }),
  ],
  // Lower to e.g. 0.1–0.2 once production traffic grows.
  tracesSampleRate: 1.0,
  tracePropagationTargets: [/^\//, /^https:\/\/pad\.bryanalvarado\.com\/api\//],
})
