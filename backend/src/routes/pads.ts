import { Hono } from 'hono'
import { resolveActor } from '../auth'
import { computeExpiresAt, isValidPadId, validatePadKind } from '../pad-room'
import type { Env } from '../types'

export const padRoutes = new Hono<{ Bindings: Env }>()

function padRoomStub(env: Env, padId: string): DurableObjectStub | null {
  if (!env.PAD_ROOM) return null
  return env.PAD_ROOM.get(env.PAD_ROOM.idFromName(padId))
}

function padQuotaStub(env: Env, actorId: string): DurableObjectStub | null {
  if (!env.PAD_QUOTA) return null
  return env.PAD_QUOTA.get(env.PAD_QUOTA.idFromName(actorId))
}

async function resolvePadActorId(request: Request, env: Env): Promise<string> {
  const actor = await resolveActor(request, env)
  if (actor) return actor.id
  const ip =
    request.headers.get('cf-connecting-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'anonymous'
  return `ip:${ip.slice(0, 64)}`
}

async function verifyTurnstileIfConfigured(token: string, env: Env): Promise<boolean> {
  if (!env.TURNSTILE_SECRET) return true
  if (!token) return false
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token }),
  })
  if (!res.ok) return false
  const result = (await res.json().catch(() => null)) as { success?: boolean } | null
  return Boolean(result?.success)
}

padRoutes.post('/', async (c) => {
  if (!c.env.PAD_ROOM || !c.env.PAD_QUOTA) {
    return c.json({ status: 'error', code: 'pads-not-configured' }, 503)
  }

  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return c.json({ status: 'error', code: 'bad-request' }, 400)
  }

  const padId = typeof body.id === 'string' ? body.id.trim().toLowerCase() : ''
  if (!isValidPadId(padId)) {
    return c.json({ status: 'error', code: 'invalid-id' }, 400)
  }

  const expiresAt = computeExpiresAt(body.duration)
  if (expiresAt === null) {
    return c.json({ status: 'error', code: 'invalid-duration' }, 400)
  }

  const kind = validatePadKind(body.kind ?? 'pad')
  if (!kind) {
    return c.json({ status: 'error', code: 'invalid-kind' }, 400)
  }

  const turnstileToken = typeof body.turnstileToken === 'string' ? body.turnstileToken : ''
  const humanOk = await verifyTurnstileIfConfigured(turnstileToken, c.env)
  if (!humanOk) {
    return c.json({ status: 'error', code: 'robot-check-403' }, 403)
  }

  const actorId = await resolvePadActorId(c.req.raw, c.env)
  const quota = padQuotaStub(c.env, actorId)!
  const quotaCheck = await quota.fetch('https://pad-quota/check', { method: 'POST' })
  if (!quotaCheck.ok) {
    const payload = await quotaCheck.json()
    return c.json(payload as object, quotaCheck.status as 429)
  }

  const room = padRoomStub(c.env, padId)!
  const createRes = await room.fetch('https://pad-room/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind,
      expiresAt,
      owner: actorId,
      font: body.font ?? 'default',
      sheet: body.sheet ?? null,
      board: body.board ?? null,
      slides: body.slides ?? null,
      pdf: body.pdf ?? null,
    }),
  })

  if (!createRes.ok) {
    const payload = (await createRes.json().catch(() => ({ status: 'error' }))) as object
    return c.json(payload, createRes.status as 400 | 409)
  }

  await quota.fetch('https://pad-quota/record', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ padId, expiresAt }),
  })

  const created = (await createRes.json()) as object
  return c.json(created, 201)
})

padRoutes.get('/:id', async (c) => {
  const padId = c.req.param('id').trim().toLowerCase()
  if (!isValidPadId(padId)) return c.json({ error: 'invalid-id' }, 400)

  const room = padRoomStub(c.env, padId)
  if (!room) return c.json({ error: 'pads-not-configured' }, 503)

  return room.fetch('https://pad-room/state', { method: 'GET' })
})

padRoutes.put('/:id', async (c) => {
  const padId = c.req.param('id').trim().toLowerCase()
  if (!isValidPadId(padId)) return c.json({ error: 'invalid-id' }, 400)

  const room = padRoomStub(c.env, padId)
  if (!room) return c.json({ error: 'pads-not-configured' }, 503)

  const body = await c.req.text()
  return room.fetch('https://pad-room/state', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body,
  })
})

padRoutes.delete('/:id', async (c) => {
  const padId = c.req.param('id').trim().toLowerCase()
  if (!isValidPadId(padId)) return c.json({ error: 'invalid-id' }, 400)

  const room = padRoomStub(c.env, padId)
  if (!room) return c.json({ error: 'pads-not-configured' }, 503)

  const actorId = await resolvePadActorId(c.req.raw, c.env)
  return room.fetch('https://pad-room/state', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ owner: actorId }),
  })
})

padRoutes.get('/:id/ws', async (c) => {
  const padId = c.req.param('id').trim().toLowerCase()
  if (!isValidPadId(padId)) return c.json({ error: 'invalid-id' }, 400)

  const room = padRoomStub(c.env, padId)
  if (!room) return c.json({ error: 'pads-not-configured' }, 503)

  const clientId = c.req.query('clientId') ?? ''
  const target = new URL('https://pad-room/ws')
  if (clientId) target.searchParams.set('clientId', clientId)

  return room.fetch(new Request(target.toString(), c.req.raw))
})
