// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { onRequest } from '../../functions/api/pads/[[path]]'

beforeAll(() => {
  vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
    if (String(url).includes('siteverify')) {
      const body = init?.body instanceof URLSearchParams ? init.body : null
      const response = body?.get('response')
      return Response.json({ success: response === 'good-token' })
    }
    return new Response('unexpected', { status: 500 })
  })
})

afterAll(() => vi.unstubAllGlobals())

describe('Cloudflare Pages /api/pads proxy & Turnstile gate', () => {
  it('validates Turnstile token before forwarding POST /api/pads to BACKEND', async () => {
    let forwardedBody = ''
    const backend = {
      async fetch(req: Request) {
        forwardedBody = await req.text()
        return Response.json({ status: 'created' }, { status: 201 })
      },
    }

    const ok = await onRequest({
      request: new Request('https://pad.bryanalvarado.com/api/pads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'my-pad', duration: '1d', turnstileToken: 'good-token' }),
      }),
      env: { BACKEND: backend, TURNSTILE_SECRET: 'secret' },
    })
    expect(ok.status).toBe(201)
    expect(JSON.parse(forwardedBody)).toMatchObject({ id: 'my-pad', duration: '1d' })
  })

  it('rejects missing, invalid, or unconfigured Turnstile on POST /api/pads', async () => {
    const backend = {
      async fetch() {
        throw new Error('should not reach backend')
      },
    }

    const badToken = await onRequest({
      request: new Request('https://pad.bryanalvarado.com/api/pads', {
        method: 'POST',
        body: JSON.stringify({ id: 'my-pad', duration: '1d', turnstileToken: 'bad-token' }),
      }),
      env: { BACKEND: backend, TURNSTILE_SECRET: 'secret' },
    })
    expect(badToken.status).toBe(403)

    const missingToken = await onRequest({
      request: new Request('https://pad.bryanalvarado.com/api/pads', {
        method: 'POST',
        body: JSON.stringify({ id: 'my-pad', duration: '1d' }),
      }),
      env: { BACKEND: backend, TURNSTILE_SECRET: 'secret' },
    })
    expect(missingToken.status).toBe(400)

    const missingSecret = await onRequest({
      request: new Request('https://pad.bryanalvarado.com/api/pads', {
        method: 'POST',
        body: JSON.stringify({ id: 'my-pad', duration: '1d', turnstileToken: 'good-token' }),
      }),
      env: { BACKEND: backend },
    })
    expect(missingSecret.status).toBe(503)
  })

  it('forwards GET/PUT/WebSocket requests directly to BACKEND without Turnstile', async () => {
    let seenUrl = ''
    const backend = {
      async fetch(req: Request) {
        seenUrl = req.url
        return Response.json({ pad: { content: 'hi' } })
      },
    }
    const res = await onRequest({
      request: new Request('https://pad.bryanalvarado.com/api/pads/my-pad', { method: 'GET' }),
      env: { BACKEND: backend },
    })
    expect(res.status).toBe(200)
    expect(seenUrl).toBe('https://pad.bryanalvarado.com/api/pads/my-pad')
  })
})
