import { and, asc, eq, gt } from 'drizzle-orm'
import { Hono } from 'hono'
import { resolveActor } from '../auth'
import { getDb } from '../db'
import { roomEvents, sharedRooms } from '../db/schema'
import type { Env } from '../types'

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,62}$/
const ROOM_RE = /^[a-zA-Z0-9_-]{3,80}$/
const MAX_STATE_BYTES = 500_000

export const roomRoutes = new Hono<{ Bindings: Env }>()

roomRoutes.get('/:app/:roomId', async (c) => {
  if (!c.env.DATABASE_URL) return c.json({ error: 'db-not-configured' }, 503)
  const appSlug = c.req.param('app').toLowerCase()
  const roomId = c.req.param('roomId')
  if (!SLUG_RE.test(appSlug) || !ROOM_RE.test(roomId)) {
    return c.json({ error: 'invalid-room' }, 400)
  }

  const since = Number(c.req.query('since') ?? 0)
  const db = getDb(c.env.DATABASE_URL)

  const [rooms, events] = await Promise.all([
    db
      .select()
      .from(sharedRooms)
      .where(and(eq(sharedRooms.appSlug, appSlug), eq(sharedRooms.roomId, roomId)))
      .limit(1),
    db
      .select()
      .from(roomEvents)
      .where(
        and(
          eq(roomEvents.appSlug, appSlug),
          eq(roomEvents.roomId, roomId),
          gt(roomEvents.id, Number.isFinite(since) ? since : 0),
        ),
      )
      .orderBy(asc(roomEvents.id))
      .limit(200),
  ])

  const room = rooms[0]
  return c.json({
    exists: Boolean(room),
    state: room ? JSON.parse(room.stateJson) : null,
    updatedAt: room ? room.updatedAt.getTime() : 0,
    events: events.map((ev) => ({
      id: ev.id,
      senderId: ev.senderId,
      type: ev.eventType,
      payload: JSON.parse(ev.payloadJson),
      createdAt: ev.createdAt.getTime(),
    })),
  })
})

roomRoutes.put('/:app/:roomId', async (c) => {
  if (!c.env.DATABASE_URL) return c.json({ error: 'db-not-configured' }, 503)
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const appSlug = c.req.param('app').toLowerCase()
  const roomId = c.req.param('roomId')
  if (!SLUG_RE.test(appSlug) || !ROOM_RE.test(roomId)) {
    return c.json({ error: 'invalid-room' }, 400)
  }

  const body = (await c.req.json().catch(() => null)) as {
    kind?: unknown
    state?: unknown
  } | null
  const stateJson = JSON.stringify(body?.state ?? {})
  if (stateJson.length > MAX_STATE_BYTES) {
    return c.json({ error: 'state-too-large' }, 413)
  }

  const db = getDb(c.env.DATABASE_URL)
  const now = new Date()
  const kind = typeof body?.kind === 'string' ? body.kind.slice(0, 32) : 'room'

  await db
    .insert(sharedRooms)
    .values({
      appSlug,
      roomId,
      kind,
      ownerId: actor.id,
      stateJson,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [sharedRooms.appSlug, sharedRooms.roomId],
      set: { stateJson, updatedAt: now },
    })

  return c.json({ ok: true, updatedAt: now.getTime() })
})

roomRoutes.post('/:app/:roomId/events', async (c) => {
  if (!c.env.DATABASE_URL) return c.json({ error: 'db-not-configured' }, 503)
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const appSlug = c.req.param('app').toLowerCase()
  const roomId = c.req.param('roomId')
  if (!SLUG_RE.test(appSlug) || !ROOM_RE.test(roomId)) {
    return c.json({ error: 'invalid-room' }, 400)
  }

  const body = (await c.req.json().catch(() => null)) as {
    type?: unknown
    payload?: unknown
  } | null
  const eventType = typeof body?.type === 'string' ? body.type.slice(0, 64) : 'message'
  const payloadJson = JSON.stringify(body?.payload ?? {})
  if (payloadJson.length > 100_000) {
    return c.json({ error: 'payload-too-large' }, 413)
  }

  const db = getDb(c.env.DATABASE_URL)
  const inserted = await db
    .insert(roomEvents)
    .values({
      appSlug,
      roomId,
      senderId: actor.id,
      eventType,
      payloadJson,
    })
    .returning({ id: roomEvents.id, createdAt: roomEvents.createdAt })

  return c.json({
    ok: true,
    id: inserted[0]?.id ?? 0,
    createdAt: inserted[0]?.createdAt.getTime() ?? Date.now(),
  })
})
