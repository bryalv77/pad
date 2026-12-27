import { COOLDOWN_MS, MAX_PADS_PER_USER } from './pad-room'
import type { Env } from './types'

function json(body: object, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

/**
 * SQLite-backed Durable Object tracking per-actor pad creation quotas and cooldowns.
 * Automatically purges expired pads on check without relying on client clocks.
 */
export class PadQuota implements DurableObject {
  private readonly state: DurableObjectState
  private schemaReady = false

  constructor(state: DurableObjectState, _env: Env) {
    this.state = state
    this.state.blockConcurrencyWhile(async () => {
      this.ensureSchema()
    })
  }

  private ensureSchema(): void {
    if (this.schemaReady) return
    this.state.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS owned_pads (
        pad_id TEXT PRIMARY KEY,
        expires_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS quota_meta (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        last_created_at INTEGER NOT NULL
      );
    `)
    this.schemaReady = true
  }

  private purgeExpired(now: number): number {
    this.state.storage.sql.exec(
      'DELETE FROM owned_pads WHERE expires_at > 0 AND expires_at <= ?',
      now,
    )
    const rows = this.state.storage.sql
      .exec<{ count: number }>('SELECT COUNT(*) AS count FROM owned_pads')
      .toArray()
    return Number(rows[0]?.count ?? 0)
  }

  async fetch(request: Request): Promise<Response> {
    this.ensureSchema()
    const url = new URL(request.url)

    if (url.pathname === '/check' && request.method === 'POST') {
      const now = Date.now()
      const count = this.purgeExpired(now)
      if (count >= MAX_PADS_PER_USER) {
        return json({ status: 'limit', count }, 429)
      }
      const meta = this.state.storage.sql
        .exec<{ last_created_at: number }>('SELECT last_created_at FROM quota_meta WHERE id = 1')
        .toArray()[0]
      if (meta) {
        const waitMs = meta.last_created_at + COOLDOWN_MS - now
        if (waitMs > 0) {
          return json({ status: 'slow', waitMs }, 429)
        }
      }
      return json({ status: 'ok', count })
    }

    if (url.pathname === '/record' && request.method === 'POST') {
      const body = (await request.json().catch(() => null)) as {
        padId?: unknown
        expiresAt?: unknown
      } | null
      if (typeof body?.padId !== 'string' || typeof body?.expiresAt !== 'number') {
        return json({ error: 'bad-request' }, 400)
      }
      const now = Date.now()
      this.purgeExpired(now)
      this.state.storage.sql.exec(
        'INSERT OR REPLACE INTO owned_pads (pad_id, expires_at) VALUES (?, ?)',
        body.padId,
        body.expiresAt,
      )
      this.state.storage.sql.exec(
        'INSERT OR REPLACE INTO quota_meta (id, last_created_at) VALUES (1, ?)',
        now,
      )
      return json({ ok: true })
    }

    return json({ error: 'not-found' }, 404)
  }
}
