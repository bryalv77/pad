import * as Sentry from '@sentry/cloudflare'

interface ServiceFetcher {
  fetch(request: Request): Promise<Response>
}

export interface Env {
  BACKEND?: ServiceFetcher
  BACKEND_URL?: string
  TURNSTILE_SECRET?: string
}

const json = (status: number, body: object) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

function forwardToBackend(request: Request, env: Env): Promise<Response> {
  if (env.BACKEND) {
    return env.BACKEND.fetch(request)
  }
  if (env.BACKEND_URL) {
    const incoming = new URL(request.url)
    const target = new URL(incoming.pathname + incoming.search, env.BACKEND_URL)
    return fetch(new Request(target.toString(), request))
  }
  return Promise.resolve(
    json(503, {
      status: 'error',
      code: 'backend-not-configured',
      error: 'backend-not-configured',
      message: 'Configure BACKEND service binding or BACKEND_URL in Cloudflare Pages.',
    }),
  )
}

/**
 * Proxies `/api/pads` and `/api/pads/:id(/ws)` to the `pad-api` Worker + Durable Objects.
 * On `POST /api/pads` (pad creation), validates the Cloudflare Turnstile token before forwarding.
 */
export async function onRequest({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const url = new URL(request.url)
  const isCreate =
    request.method === 'POST' && (url.pathname === '/api/pads' || url.pathname === '/api/pads/')

  if (!isCreate) {
    return forwardToBackend(request, env)
  }

  const rawBody = await request.text()
  let parsed: { turnstileToken?: unknown } | null = null
  try {
    parsed = JSON.parse(rawBody) as { turnstileToken?: unknown } | null
  } catch {
    return json(400, { status: 'error', code: 'bad-request' })
  }

  const token = typeof parsed?.turnstileToken === 'string' ? parsed.turnstileToken.trim() : ''
  if (!token) {
    Sentry.logger.warn('Pad creation rejected: missing Turnstile token')
    return json(400, { status: 'error', code: 'robot-check-400' })
  }

  if (!env.TURNSTILE_SECRET) {
    Sentry.logger.error('Pad creation rejected: TURNSTILE_SECRET not configured')
    return json(503, { status: 'error', code: 'turnstile-not-configured' })
  }

  const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token }),
  })
  const result = (await check.json().catch(() => null)) as {
    success?: boolean
    'error-codes'?: string[]
  } | null

  if (!result?.success) {
    Sentry.logger.warn('Pad creation rejected: Turnstile challenge failed', {
      errorCodes: (result?.['error-codes'] ?? []).join(','),
    })
    return json(403, { status: 'error', code: 'robot-check-403' })
  }

  const headers = new Headers(request.headers)
  headers.set('Content-Type', 'application/json')
  const forwarded = new Request(request.url, {
    method: 'POST',
    headers,
    body: rawBody,
  })
  return forwardToBackend(forwarded, env)
}
