import { and, eq, like, or, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { resolveActor } from '../auth'
import { getDb, type Database } from '../db'
import { appFsEntries } from '../db/schema'
import type { Env, FsItemPayload } from '../types'

const MAX_FILE_BYTES = 100 * 1024 * 1024

export function normalizeFsPath(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return '/'
  const trimmed = raw.trim().replace(/\\/g, '/')
  const parts = trimmed.split('/').filter((seg) => seg.length > 0 && seg !== '.')
  const resolved: string[] = []
  for (const part of parts) {
    if (part === '..') return null
    if (part.includes('\0')) return null
    resolved.push(part)
  }
  return '/' + resolved.join('/')
}

export function parentOf(fsPath: string): string {
  if (fsPath === '/') return '/'
  const idx = fsPath.lastIndexOf('/')
  return idx <= 0 ? '/' : fsPath.slice(0, idx)
}

export function basenameOf(fsPath: string): string {
  if (fsPath === '/') return '/'
  const idx = fsPath.lastIndexOf('/')
  return idx < 0 ? fsPath : fsPath.slice(idx + 1)
}

function r2KeyFor(ownerId: string, fsPath: string): string {
  const safeOwner = ownerId.replace(/[^a-zA-Z0-9:_-]/g, '_')
  return `user-fs/${safeOwner}${fsPath}`
}

function toFsItem(row: typeof appFsEntries.$inferSelect): FsItemPayload {
  return {
    id: `${row.ownerId}:${row.path}`,
    uid: `${row.ownerId}:${row.path}`,
    name: row.name,
    path: row.path,
    is_dir: row.isDir,
    size: Number(row.size) || 0,
    mime_type: row.mimeType,
    created: row.createdAt.getTime(),
    modified: row.updatedAt.getTime(),
  }
}

async function ensureParentDirs(db: Database, ownerId: string, fsPath: string): Promise<void> {
  const parts = fsPath.split('/').filter(Boolean)
  let acc = ''
  const now = new Date()
  for (let i = 0; i < parts.length - 1; i++) {
    const parent = acc || '/'
    acc += '/' + parts[i]
    await db
      .insert(appFsEntries)
      .values({
        ownerId,
        path: acc,
        name: parts[i],
        parentPath: parent,
        isDir: true,
        size: 0,
        mimeType: null,
        r2Key: null,
        etag: null,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing()
  }
}

export const fsRoutes = new Hono<{ Bindings: Env }>()

fsRoutes.get('/space', async (c) => {
  if (!c.env.DATABASE_URL) return c.json({ error: 'db-not-configured' }, 503)
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const db = getDb(c.env.DATABASE_URL)
  const rows = await db
    .select({ used: sql<number>`COALESCE(SUM(${appFsEntries.size}), 0)` })
    .from(appFsEntries)
    .where(and(eq(appFsEntries.ownerId, actor.id), eq(appFsEntries.isDir, false)))

  const used = Number(rows[0]?.used ?? 0)
  const capacity = 5 * 1024 * 1024 * 1024
  return c.json({ capacity, used })
})

fsRoutes.get('/list', async (c) => {
  if (!c.env.DATABASE_URL) return c.json({ error: 'db-not-configured' }, 503)
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const dirPath = normalizeFsPath(c.req.query('path') ?? '/')
  if (!dirPath) return c.json({ error: 'invalid-path' }, 400)

  const db = getDb(c.env.DATABASE_URL)
  const rows = await db
    .select()
    .from(appFsEntries)
    .where(and(eq(appFsEntries.ownerId, actor.id), eq(appFsEntries.parentPath, dirPath)))

  return c.json({ items: rows.map(toFsItem) })
})

fsRoutes.get('/stat', async (c) => {
  if (!c.env.DATABASE_URL) return c.json({ error: 'db-not-configured' }, 503)
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const target = normalizeFsPath(c.req.query('path'))
  if (!target) return c.json({ error: 'invalid-path' }, 400)
  if (target === '/') {
    const now = Date.now()
    return c.json({
      item: {
        id: `${actor.id}:/`,
        uid: `${actor.id}:/`,
        name: '/',
        path: '/',
        is_dir: true,
        size: 0,
        mime_type: null,
        created: now,
        modified: now,
      } satisfies FsItemPayload,
    })
  }

  const db = getDb(c.env.DATABASE_URL)
  const rows = await db
    .select()
    .from(appFsEntries)
    .where(and(eq(appFsEntries.ownerId, actor.id), eq(appFsEntries.path, target)))
    .limit(1)

  if (rows.length === 0) return c.json({ error: 'ENOENT', message: 'Path not found' }, 404)
  return c.json({ item: toFsItem(rows[0]) })
})

fsRoutes.get('/read', async (c) => {
  if (!c.env.DATABASE_URL || !c.env.STORAGE_BUCKET) {
    return c.json({ error: 'storage-not-configured' }, 503)
  }
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const target = normalizeFsPath(c.req.query('path'))
  if (!target || target === '/') return c.json({ error: 'invalid-path' }, 400)

  const db = getDb(c.env.DATABASE_URL)
  const rows = await db
    .select()
    .from(appFsEntries)
    .where(and(eq(appFsEntries.ownerId, actor.id), eq(appFsEntries.path, target)))
    .limit(1)

  const entry = rows[0]
  if (!entry || entry.isDir || !entry.r2Key) {
    return c.json({ error: 'ENOENT', message: 'File not found' }, 404)
  }

  const obj = await c.env.STORAGE_BUCKET.get(entry.r2Key)
  if (!obj) return c.json({ error: 'ENOENT', message: 'File blob not found' }, 404)

  return new Response(obj.body, {
    status: 200,
    headers: {
      'Content-Type': entry.mimeType || obj.httpMetadata?.contentType || 'application/octet-stream',
      'Content-Length': String(obj.size),
      ETag: obj.etag,
      'Cache-Control': 'no-store',
    },
  })
})

fsRoutes.put('/write', async (c) => {
  if (!c.env.DATABASE_URL || !c.env.STORAGE_BUCKET) {
    return c.json({ error: 'storage-not-configured' }, 503)
  }
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  let target = normalizeFsPath(c.req.query('path'))
  if (!target || target === '/') return c.json({ error: 'invalid-path' }, 400)

  const contentLength = Number(c.req.header('Content-Length') ?? 0)
  if (Number.isFinite(contentLength) && contentLength > MAX_FILE_BYTES) {
    return c.json({ error: 'file-too-large' }, 413)
  }

  const db = getDb(c.env.DATABASE_URL)
  const dedupe = c.req.query('dedupeName') === '1' || c.req.query('dedupeName') === 'true'
  if (dedupe) {
    const existing = await db
      .select({ path: appFsEntries.path })
      .from(appFsEntries)
      .where(and(eq(appFsEntries.ownerId, actor.id), eq(appFsEntries.path, target)))
      .limit(1)
    if (existing.length > 0) {
      const parent = parentOf(target)
      const base = basenameOf(target)
      const dot = base.lastIndexOf('.')
      const stem = dot > 0 ? base.slice(0, dot) : base
      const ext = dot > 0 ? base.slice(dot) : ''
      for (let i = 2; i <= 100; i++) {
        const candidate = `${parent === '/' ? '' : parent}/${stem} (${i})${ext}`
        const check = await db
          .select({ path: appFsEntries.path })
          .from(appFsEntries)
          .where(and(eq(appFsEntries.ownerId, actor.id), eq(appFsEntries.path, candidate)))
          .limit(1)
        if (check.length === 0) {
          target = candidate
          break
        }
      }
    }
  }

  await ensureParentDirs(db, actor.id, target)

  const buf = await c.req.arrayBuffer()
  if (buf.byteLength > MAX_FILE_BYTES) {
    return c.json({ error: 'file-too-large' }, 413)
  }

  const mimeType = c.req.header('Content-Type') || 'application/octet-stream'
  const r2Key = r2KeyFor(actor.id, target)
  const stored = await c.env.STORAGE_BUCKET.put(r2Key, buf, {
    httpMetadata: { contentType: mimeType },
    customMetadata: { ownerId: actor.id, path: target },
  })
  if (!stored) return c.json({ error: 'write-failed' }, 500)

  const now = new Date()
  const name = basenameOf(target)
  const parentPath = parentOf(target)

  await db
    .insert(appFsEntries)
    .values({
      ownerId: actor.id,
      path: target,
      name,
      parentPath,
      isDir: false,
      size: buf.byteLength,
      mimeType,
      r2Key,
      etag: stored.etag,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [appFsEntries.ownerId, appFsEntries.path],
      set: {
        name,
        parentPath,
        isDir: false,
        size: buf.byteLength,
        mimeType,
        r2Key,
        etag: stored.etag,
        updatedAt: now,
      },
    })

  return c.json({
    item: {
      id: `${actor.id}:${target}`,
      uid: `${actor.id}:${target}`,
      name,
      path: target,
      is_dir: false,
      size: buf.byteLength,
      mime_type: mimeType,
      created: now.getTime(),
      modified: now.getTime(),
    } satisfies FsItemPayload,
  })
})

fsRoutes.post('/mkdir', async (c) => {
  if (!c.env.DATABASE_URL) return c.json({ error: 'db-not-configured' }, 503)
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const body = (await c.req.json().catch(() => null)) as { path?: unknown } | null
  const target = normalizeFsPath(typeof body?.path === 'string' ? body.path : '')
  if (!target || target === '/') return c.json({ error: 'invalid-path' }, 400)

  const db = getDb(c.env.DATABASE_URL)
  await ensureParentDirs(db, actor.id, target)

  const now = new Date()
  const name = basenameOf(target)
  const parentPath = parentOf(target)
  await db
    .insert(appFsEntries)
    .values({
      ownerId: actor.id,
      path: target,
      name,
      parentPath,
      isDir: true,
      size: 0,
      mimeType: null,
      r2Key: null,
      etag: null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()

  return c.json({
    item: {
      id: `${actor.id}:${target}`,
      uid: `${actor.id}:${target}`,
      name,
      path: target,
      is_dir: true,
      size: 0,
      mime_type: null,
      created: now.getTime(),
      modified: now.getTime(),
    } satisfies FsItemPayload,
  })
})

fsRoutes.post('/rename', async (c) => {
  if (!c.env.DATABASE_URL || !c.env.STORAGE_BUCKET) {
    return c.json({ error: 'storage-not-configured' }, 503)
  }
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const body = (await c.req.json().catch(() => null)) as { path?: unknown; newName?: unknown } | null
  const source = normalizeFsPath(typeof body?.path === 'string' ? body.path : '')
  const newName = typeof body?.newName === 'string' ? body.newName.trim() : ''
  if (!source || source === '/' || !newName || newName.includes('/') || newName.includes('..')) {
    return c.json({ error: 'invalid-path' }, 400)
  }

  const parent = parentOf(source)
  const dest = `${parent === '/' ? '' : parent}/${newName}`
  return moveOrCopyEntry(c.env, actor.id, source, dest, false)
})

fsRoutes.post('/move', async (c) => {
  if (!c.env.DATABASE_URL || !c.env.STORAGE_BUCKET) {
    return c.json({ error: 'storage-not-configured' }, 503)
  }
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const body = (await c.req.json().catch(() => null)) as { source?: unknown; destination?: unknown } | null
  const source = normalizeFsPath(typeof body?.source === 'string' ? body.source : '')
  const dest = normalizeFsPath(typeof body?.destination === 'string' ? body.destination : '')
  if (!source || source === '/' || !dest || dest === '/') {
    return c.json({ error: 'invalid-path' }, 400)
  }
  return moveOrCopyEntry(c.env, actor.id, source, dest, false)
})

fsRoutes.post('/copy', async (c) => {
  if (!c.env.DATABASE_URL || !c.env.STORAGE_BUCKET) {
    return c.json({ error: 'storage-not-configured' }, 503)
  }
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const body = (await c.req.json().catch(() => null)) as { source?: unknown; destination?: unknown } | null
  const source = normalizeFsPath(typeof body?.source === 'string' ? body.source : '')
  const dest = normalizeFsPath(typeof body?.destination === 'string' ? body.destination : '')
  if (!source || source === '/' || !dest || dest === '/') {
    return c.json({ error: 'invalid-path' }, 400)
  }
  return moveOrCopyEntry(c.env, actor.id, source, dest, true)
})

async function moveOrCopyEntry(
  env: Env,
  ownerId: string,
  source: string,
  dest: string,
  isCopy: boolean,
): Promise<Response> {
  if (!env.DATABASE_URL || !env.STORAGE_BUCKET) {
    return Response.json({ error: 'storage-not-configured' }, { status: 503 })
  }
  const db = getDb(env.DATABASE_URL)
  const rows = await db
    .select()
    .from(appFsEntries)
    .where(and(eq(appFsEntries.ownerId, ownerId), eq(appFsEntries.path, source)))
    .limit(1)

  const entry = rows[0]
  if (!entry) return Response.json({ error: 'ENOENT' }, { status: 404 })
  if (source === dest) return Response.json({ item: toFsItem(entry) })

  await ensureParentDirs(db, ownerId, dest)
  const now = new Date()

  if (!entry.isDir && entry.r2Key) {
    const obj = await env.STORAGE_BUCKET.get(entry.r2Key)
    if (!obj) return Response.json({ error: 'ENOENT' }, { status: 404 })
    const newR2Key = r2KeyFor(ownerId, dest)
    const putRes = await env.STORAGE_BUCKET.put(newR2Key, obj.body, {
      httpMetadata: obj.httpMetadata,
      customMetadata: { ownerId, path: dest },
    })
    if (!putRes) return Response.json({ error: 'write-failed' }, { status: 500 })

    const name = basenameOf(dest)
    const parentPath = parentOf(dest)
    await db
      .insert(appFsEntries)
      .values({
        ownerId,
        path: dest,
        name,
        parentPath,
        isDir: false,
        size: entry.size,
        mimeType: entry.mimeType,
        r2Key: newR2Key,
        etag: putRes.etag,
        createdAt: isCopy ? now : entry.createdAt,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [appFsEntries.ownerId, appFsEntries.path],
        set: {
          name,
          parentPath,
          size: entry.size,
          mimeType: entry.mimeType,
          r2Key: newR2Key,
          etag: putRes.etag,
          updatedAt: now,
        },
      })

    if (!isCopy) {
      await db.delete(appFsEntries).where(and(eq(appFsEntries.ownerId, ownerId), eq(appFsEntries.path, source)))
      await env.STORAGE_BUCKET.delete(entry.r2Key)
    }

    return Response.json({
      item: {
        id: `${ownerId}:${dest}`,
        uid: `${ownerId}:${dest}`,
        name,
        path: dest,
        is_dir: false,
        size: Number(entry.size) || 0,
        mime_type: entry.mimeType,
        created: (isCopy ? now : entry.createdAt).getTime(),
        modified: now.getTime(),
      } satisfies FsItemPayload,
    })
  }

  // Directory rename/move/copy
  const prefix = `${source}/`
  const descendants = await db
    .select()
    .from(appFsEntries)
    .where(
      and(
        eq(appFsEntries.ownerId, ownerId),
        or(eq(appFsEntries.path, source), like(appFsEntries.path, `${prefix}%`)),
      ),
    )

  for (const item of descendants) {
    const nextPath = item.path === source ? dest : dest + item.path.slice(source.length)
    const nextName = basenameOf(nextPath)
    const nextParent = parentOf(nextPath)
    let nextR2Key: string | null = null
    if (!item.isDir && item.r2Key) {
      const obj = await env.STORAGE_BUCKET.get(item.r2Key)
      if (obj) {
        nextR2Key = r2KeyFor(ownerId, nextPath)
        await env.STORAGE_BUCKET.put(nextR2Key, obj.body, {
          httpMetadata: obj.httpMetadata,
          customMetadata: { ownerId, path: nextPath },
        })
      }
    }
    await db
      .insert(appFsEntries)
      .values({
        ownerId,
        path: nextPath,
        name: nextName,
        parentPath: nextParent,
        isDir: item.isDir,
        size: item.size,
        mimeType: item.mimeType,
        r2Key: nextR2Key,
        etag: item.etag,
        createdAt: isCopy ? now : item.createdAt,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [appFsEntries.ownerId, appFsEntries.path],
        set: {
          name: nextName,
          parentPath: nextParent,
          r2Key: nextR2Key,
          updatedAt: now,
        },
      })
  }

  if (!isCopy) {
    const oldKeys = descendants.map((d) => d.r2Key).filter((k): k is string => Boolean(k))
    await db
      .delete(appFsEntries)
      .where(
        and(
          eq(appFsEntries.ownerId, ownerId),
          or(eq(appFsEntries.path, source), like(appFsEntries.path, `${prefix}%`)),
        ),
      )
    if (oldKeys.length > 0) await env.STORAGE_BUCKET.delete(oldKeys)
  }

  return Response.json({
    item: {
      id: `${ownerId}:${dest}`,
      uid: `${ownerId}:${dest}`,
      name: basenameOf(dest),
      path: dest,
      is_dir: true,
      size: 0,
      mime_type: null,
      created: now.getTime(),
      modified: now.getTime(),
    } satisfies FsItemPayload,
  })
}

fsRoutes.delete('/', async (c) => {
  if (!c.env.DATABASE_URL || !c.env.STORAGE_BUCKET) {
    return c.json({ error: 'storage-not-configured' }, 503)
  }
  const actor = await resolveActor(c.req.raw, c.env)
  if (!actor) return c.json({ error: 'unauthorized' }, 401)

  const target = normalizeFsPath(c.req.query('path'))
  if (!target || target === '/') return c.json({ error: 'invalid-path' }, 400)

  const db = getDb(c.env.DATABASE_URL)
  const prefix = `${target}/`
  const rows = await db
    .select()
    .from(appFsEntries)
    .where(
      and(
        eq(appFsEntries.ownerId, actor.id),
        or(eq(appFsEntries.path, target), like(appFsEntries.path, `${prefix}%`)),
      ),
    )

  if (rows.length === 0) return c.json({ error: 'ENOENT' }, 404)

  const r2Keys = rows.map((r) => r.r2Key).filter((k): k is string => Boolean(k))
  await db
    .delete(appFsEntries)
    .where(
      and(
        eq(appFsEntries.ownerId, actor.id),
        or(eq(appFsEntries.path, target), like(appFsEntries.path, `${prefix}%`)),
      ),
    )

  if (r2Keys.length > 0) {
    await c.env.STORAGE_BUCKET.delete(r2Keys)
  }

  return c.json({ deleted: true, count: rows.length })
})
