import { and, eq, like } from 'drizzle-orm'
import { Hono } from 'hono'
import { resolveActor } from '../auth'
import { getDb } from '../db'
import { appKv } from '../db/schema'
import type { Env } from '../types'

const APP_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,62}$/
const MAX_VALUE_BYTES = 400_000

function normalizeAppSlug(raw: string | undefined | null): string {
  const cleaned = (raw ?? 'default').trim().toLowerCase()
  return APP_SLUG_RE.test(cleaned) ? cleaned : 'default'
}

export function globToSqlLike(pattern: string): string {
  const escaped = pattern.replace(/[\\%_]/g, (ch) => `\\${ch}`)
  return escaped.replace(/\*/g, '%').replace(/\?/g, '_')
}

export const kvRoutes = new Hono<{ Bindings: Env }>()

kvRoutes.get('/', async (c) => {
  if (!c.env.DATABASE_URL) return c.json({ error: 'db-not-configured' }, 503)
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const appSlug = normalizeAppSlug(c.req.query('app'))
  const key = c.req.query('key') ?? ''
  if (!key) return c.json({ error: 'missing-key' }, 400)

  const db = getDb(c.env.DATABASE_URL)
  const rows = await db
    .select({ value: appKv.value })
    .from(appKv)
    .where(and(eq(appKv.ownerId, actor.id), eq(appKv.appSlug, appSlug), eq(appKv.key, key)))
    .limit(1)

  if (rows.length === 0) return c.json({ found: false, value: null })
  return c.json({ found: true, value: rows[0].value })
})

kvRoutes.get('/list', async (c) => {
  if (!c.env.DATABASE_URL) return c.json({ error: 'db-not-configured' }, 503)
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const appSlug = normalizeAppSlug(c.req.query('app'))
  const pattern = c.req.query('pattern') ?? ''
  const returnValues = c.req.query('returnValues') === '1' || c.req.query('returnValues') === 'true'

  const db = getDb(c.env.DATABASE_URL)
  const conditions = [eq(appKv.ownerId, actor.id), eq(appKv.appSlug, appSlug)]
  if (pattern && pattern !== '*') {
    conditions.push(like(appKv.key, globToSqlLike(pattern)))
  }

  const rows = await db
    .select({ key: appKv.key, value: appKv.value })
    .from(appKv)
    .where(and(...conditions))

  if (returnValues) {
    return c.json({ items: rows.map((r) => ({ key: r.key, value: r.value })) })
  }
  return c.json({ keys: rows.map((r) => r.key) })
})

kvRoutes.put('/', async (c) => {
  if (!c.env.DATABASE_URL) return c.json({ error: 'db-not-configured' }, 503)
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const body = (await c.req.json().catch(() => null)) as {
    app?: unknown
    key?: unknown
    value?: unknown
  } | null
  const appSlug = normalizeAppSlug(typeof body?.app === 'string' ? body.app : c.req.query('app'))
  const key = typeof body?.key === 'string' ? body.key : ''
  if (!key || key.length > 512) return c.json({ error: 'invalid-key' }, 400)

  const serialized = typeof body?.value === 'string' ? body.value : JSON.stringify(body?.value ?? null)
  if (serialized.length > MAX_VALUE_BYTES) {
    return c.json({ error: 'value-too-large', maxBytes: MAX_VALUE_BYTES }, 413)
  }

  const db = getDb(c.env.DATABASE_URL)
  const now = new Date()
  await db
    .insert(appKv)
    .values({ ownerId: actor.id, appSlug, key, value: serialized, updatedAt: now })
    .onConflictDoUpdate({
      target: [appKv.ownerId, appKv.appSlug, appKv.key],
      set: { value: serialized, updatedAt: now },
    })

  return c.json({ ok: true })
})

kvRoutes.post('/incr', async (c) => {
  if (!c.env.DATABASE_URL) return c.json({ error: 'db-not-configured' }, 503)
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const body = (await c.req.json().catch(() => null)) as {
    app?: unknown
    key?: unknown
    amount?: unknown
  } | null
  const appSlug = normalizeAppSlug(typeof body?.app === 'string' ? body.app : c.req.query('app'))
  const key = typeof body?.key === 'string' ? body.key : ''
  const amount = typeof body?.amount === 'number' && Number.isFinite(body.amount) ? body.amount : 1
  if (!key || key.length > 512) return c.json({ error: 'invalid-key' }, 400)

  const db = getDb(c.env.DATABASE_URL)
  const existing = await db
    .select({ value: appKv.value })
    .from(appKv)
    .where(and(eq(appKv.ownerId, actor.id), eq(appKv.appSlug, appSlug), eq(appKv.key, key)))
    .limit(1)

  const current = existing.length > 0 ? Number(existing[0].value) : 0
  const next = (Number.isFinite(current) ? current : 0) + amount
  const now = new Date()

  await db
    .insert(appKv)
    .values({ ownerId: actor.id, appSlug, key, value: String(next), updatedAt: now })
    .onConflictDoUpdate({
      target: [appKv.ownerId, appKv.appSlug, appKv.key],
      set: { value: String(next), updatedAt: now },
    })

  return c.json({ value: next })
})

kvRoutes.delete('/flush', async (c) => {
  if (!c.env.DATABASE_URL) return c.json({ error: 'db-not-configured' }, 503)
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const appSlug = normalizeAppSlug(c.req.query('app'))
  const db = getDb(c.env.DATABASE_URL)
  await db.delete(appKv).where(and(eq(appKv.ownerId, actor.id), eq(appKv.appSlug, appSlug)))
  return c.json({ ok: true })
})

kvRoutes.delete('/', async (c) => {
  if (!c.env.DATABASE_URL) return c.json({ error: 'db-not-configured' }, 503)
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const appSlug = normalizeAppSlug(c.req.query('app'))
  const key = c.req.query('key') ?? ''
  if (!key) return c.json({ error: 'missing-key' }, 400)

  const db = getDb(c.env.DATABASE_URL)
  await db
    .delete(appKv)
    .where(and(eq(appKv.ownerId, actor.id), eq(appKv.appSlug, appSlug), eq(appKv.key, key)))
  return c.json({ ok: true })
})
