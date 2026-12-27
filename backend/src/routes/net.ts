import { Hono } from 'hono'
import type { Env } from '../types'

const BLOCKED_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '[::1]',
  'metadata.google.internal',
  '169.254.169.254',
])

export function isAllowedProxyUrl(raw: string): URL | null {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
  const host = parsed.hostname.toLowerCase()
  if (BLOCKED_HOSTS.has(host)) return null
  if (host.endsWith('.local') || host.endsWith('.internal')) return null
  if (/^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) {
    return null
  }
  if (host.startsWith('[fc') || host.startsWith('[fd') || host.startsWith('[fe80')) {
    return null
  }
  return parsed
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(bin)
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
])

export const netRoutes = new Hono<{ Bindings: Env }>()

netRoutes.post('/fetch', async (c) => {
  const payload = (await c.req.json().catch(() => null)) as {
    url?: unknown
    method?: unknown
    headers?: unknown
    body?: unknown
    bodyBase64?: unknown
  } | null

  const target = typeof payload?.url === 'string' ? isAllowedProxyUrl(payload.url) : null
  if (!target) {
    return c.json({ error: 'invalid-url', message: 'Only public http(s) URLs are allowed.' }, 400)
  }

  const method =
    typeof payload?.method === 'string' && /^[A-Z]{3,12}$/.test(payload.method.toUpperCase())
      ? payload.method.toUpperCase()
      : 'GET'

  const reqHeaders = new Headers()
  if (payload?.headers && typeof payload.headers === 'object') {
    for (const [k, v] of Object.entries(payload.headers as Record<string, unknown>)) {
      if (!HOP_BY_HOP.has(k.toLowerCase()) && typeof v === 'string') {
        reqHeaders.set(k, v)
      }
    }
  }

  let body: BodyInit | undefined
  if (method !== 'GET' && method !== 'HEAD') {
    if (typeof payload?.bodyBase64 === 'string') {
      const bytes = base64ToBytes(payload.bodyBase64)
      const buf = new ArrayBuffer(bytes.byteLength)
      new Uint8Array(buf).set(bytes)
      body = buf
    } else if (typeof payload?.body === 'string') {
      body = payload.body
    }
  }

  try {
    const res = await fetch(target.toString(), {
      method,
      headers: reqHeaders,
      body,
      redirect: 'follow',
    })
    const resBytes = new Uint8Array(await res.arrayBuffer())
    const outHeaders: Record<string, string> = {}
    res.headers.forEach((v, k) => {
      outHeaders[k] = v
    })
    return c.json({
      ok: res.ok,
      status: res.status,
      statusText: res.statusText,
      url: res.url,
      headers: outHeaders,
      bodyBase64: bytesToBase64(resBytes),
    })
  } catch (err) {
    return c.json(
      { error: 'fetch-failed', message: err instanceof Error ? err.message : 'Upstream fetch failed' },
      502,
    )
  }
})
