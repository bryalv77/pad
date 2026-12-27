import type { Env } from './types'

export const PAD_ID_PATTERN = /^[a-z0-9][a-z0-9-]{3,38}[a-z0-9]$/
export const MAX_CONTENT = 1_000_000
export const MAX_PDF_META = 10_000
export const MAX_PADS_PER_USER = 20
export const COOLDOWN_MS = 3_000

const DAY_MS = 24 * 60 * 60 * 1000
const MAX_EXPIRY_MS = 61 * DAY_MS

export type PadDuration = '1d' | '60d' | 'forever'
export type PadKind = 'pad' | 'sheet' | 'whiteboard' | 'slides' | 'pdf'

const VALID_FONTS = new Set([
  'default',
  'arial',
  'verdana',
  'tahoma',
  'trebuchet',
  'georgia',
  'times',
  'courier',
  'comic',
  'garamond',
])

const VALID_KINDS = new Set<PadKind>(['pad', 'sheet', 'whiteboard', 'slides', 'pdf'])

export interface StoredPad {
  content: string
  markdown: string
  markdownMode: boolean
  font: string
  kind: PadKind
  sheet: unknown | null
  board: string | null
  slides: string | null
  pdf: string | null
  createdAt: number
  updatedAt: number
  expiresAt: number
  owner: string
}

export interface PadSavePayload {
  content: string
  markdown: string
  markdownMode: boolean
  font: string
  kind: PadKind
  sheet: unknown | null
  board: string | null
  slides: string | null
  pdf: string | null
  clientId: string | null
}

type PadRow = {
  content: string
  markdown: string
  markdown_mode: number
  font: string
  kind: string
  sheet_json: string | null
  board_json: string | null
  slides_json: string | null
  pdf_json: string | null
  created_at: number
  updated_at: number
  expires_at: number
  owner: string
}

export function isValidPadId(id: string): boolean {
  return PAD_ID_PATTERN.test(id)
}

export function computeExpiresAt(duration: unknown, now = Date.now()): number | null {
  if (duration === 'forever') return 0
  if (duration === '1d') return now + DAY_MS - 60_000
  if (duration === '60d') return now + 60 * DAY_MS - 60_000
  return null
}

export function validatePadKind(kind: unknown): PadKind | null {
  if (typeof kind === 'string' && VALID_KINDS.has(kind as PadKind)) {
    return kind as PadKind
  }
  return null
}

function serializeOptionalString(value: unknown, maxBytes: number, field: string): { value: string | null } | { error: string } {
  if (value === null || value === undefined) return { value: null }
  const str = typeof value === 'string' ? value : JSON.stringify(value)
  if (str.length > maxBytes) {
    return { error: `${field} exceeds the ${maxBytes} byte limit.` }
  }
  return { value: str }
}

export function validatePadSave(body: unknown): { ok: true; data: PadSavePayload } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid payload.' }
  }
  const input = body as Record<string, unknown>

  const content = typeof input.content === 'string' ? input.content : ''
  if (content.length > MAX_CONTENT) {
    return { ok: false, error: 'Content exceeds the 1 MB limit.' }
  }

  const markdown = typeof input.markdown === 'string' ? input.markdown : ''
  if (markdown.length > MAX_CONTENT) {
    return { ok: false, error: 'Markdown exceeds the 1 MB limit.' }
  }

  const markdownMode = Boolean(input.markdownMode)
  const font = typeof input.font === 'string' && VALID_FONTS.has(input.font) ? input.font : 'default'
  const kind = validatePadKind(input.kind) ?? 'pad'

  let sheet: unknown | null = null
  if (input.sheet !== null && input.sheet !== undefined) {
    const encodedSheet = JSON.stringify(input.sheet)
    if (encodedSheet.length > MAX_CONTENT) {
      return { ok: false, error: 'Sheet exceeds the 1 MB limit.' }
    }
    sheet = input.sheet
  }

  const boardRes = serializeOptionalString(input.board, MAX_CONTENT, 'Whiteboard')
  if ('error' in boardRes) return { ok: false, error: boardRes.error }

  const slidesRes = serializeOptionalString(input.slides, MAX_CONTENT, 'Slides')
  if ('error' in slidesRes) return { ok: false, error: slidesRes.error }

  const pdfRes = serializeOptionalString(input.pdf, MAX_PDF_META, 'PDF metadata')
  if ('error' in pdfRes) return { ok: false, error: pdfRes.error }

  const rawClientId = typeof input.clientId === 'string' ? input.clientId.trim().slice(0, 64) : ''
  const clientId = rawClientId || null

  return {
    ok: true,
    data: {
      content,
      markdown,
      markdownMode,
      font,
      kind,
      sheet,
      board: boardRes.value,
      slides: slidesRes.value,
      pdf: pdfRes.value,
      clientId,
    },
  }
}

function rowToPad(row: PadRow): StoredPad {
  let sheet: unknown | null = null
  if (row.sheet_json) {
    try {
      sheet = JSON.parse(row.sheet_json) as unknown
    } catch {
      sheet = null
    }
  }
  return {
    content: row.content,
    markdown: row.markdown,
    markdownMode: row.markdown_mode === 1,
    font: VALID_FONTS.has(row.font) ? row.font : 'default',
    kind: validatePadKind(row.kind) ?? 'pad',
    sheet,
    board: row.board_json,
    slides: row.slides_json,
    pdf: row.pdf_json,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at,
    owner: row.owner,
  }
}

function json(body: object, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

/**
 * SQLite-backed Durable Object storing one shared pad and coordinating
 * real-time WebSocket updates with WebSocket Hibernation + automatic expiry alarms.
 */
export class PadRoom implements DurableObject {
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
      CREATE TABLE IF NOT EXISTS pad_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        content TEXT NOT NULL DEFAULT '',
        markdown TEXT NOT NULL DEFAULT '',
        markdown_mode INTEGER NOT NULL DEFAULT 0,
        font TEXT NOT NULL DEFAULT 'default',
        kind TEXT NOT NULL DEFAULT 'pad',
        sheet_json TEXT,
        board_json TEXT,
        slides_json TEXT,
        pdf_json TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        owner TEXT NOT NULL
      )
    `)
    this.schemaReady = true
  }

  private readAlivePad(): StoredPad | null {
    this.ensureSchema()
    const rows = this.state.storage.sql
      .exec<PadRow>('SELECT * FROM pad_state WHERE id = 1')
      .toArray()
    const row = rows[0]
    if (!row) return null
    if (row.expires_at !== 0 && row.expires_at <= Date.now()) {
      this.state.storage.sql.exec('DELETE FROM pad_state WHERE id = 1')
      return null
    }
    return rowToPad(row)
  }

  private broadcast(payload: object, excludeClientId?: string | null): void {
    const encoded = JSON.stringify(payload)
    for (const ws of this.state.getWebSockets()) {
      if (excludeClientId) {
        const tags = this.state.getTags(ws)
        if (tags.includes(excludeClientId)) continue
      }
      try {
        ws.send(encoded)
      } catch {
        try {
          ws.close(1011, 'Send failed')
        } catch {
          // ignore
        }
      }
    }
  }

  private closeAll(code: number, reason: string): void {
    this.broadcast({ type: 'pad:gone' })
    for (const ws of this.state.getWebSockets()) {
      try {
        ws.close(code, reason)
      } catch {
        // ignore
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    this.ensureSchema()
    const url = new URL(request.url)

    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return json({ error: 'expected-websocket' }, 426)
      }
      const pad = this.readAlivePad()
      if (!pad) {
        return json({ error: 'not-found' }, 404)
      }
      const clientId = (url.searchParams.get('clientId') ?? '').trim().slice(0, 64)
      const pair = new WebSocketPair()
      const client = pair[0]
      const server = pair[1]
      this.state.acceptWebSocket(server, clientId ? [clientId] : [])
      try {
        server.send(JSON.stringify({ type: 'pad:sync', pad }))
      } catch {
        // ignore initial send failure
      }
      return new Response(null, { status: 101, webSocket: client })
    }

    if (url.pathname === '/state' && request.method === 'GET') {
      const pad = this.readAlivePad()
      if (!pad) return json({ error: 'not-found' }, 404)
      return json({ pad })
    }

    if (url.pathname === '/create' && request.method === 'POST') {
      const existing = this.readAlivePad()
      if (existing) {
        return json({ status: 'taken' }, 409)
      }
      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
      if (!body) return json({ status: 'error', code: 'bad-request' }, 400)

      const now = Date.now()
      const kind = validatePadKind(body.kind) ?? 'pad'
      const owner = typeof body.owner === 'string' && body.owner ? body.owner.slice(0, 128) : 'guest:anon'
      const rawExpires = typeof body.expiresAt === 'number' && Number.isFinite(body.expiresAt) ? body.expiresAt : 0
      const expiresAt = rawExpires === 0 ? 0 : Math.min(Math.max(rawExpires, now + 60_000), now + MAX_EXPIRY_MS)

      const validated = validatePadSave({
        content: body.content ?? '',
        markdown: body.markdown ?? '',
        markdownMode: Boolean(body.markdownMode),
        font: body.font ?? 'default',
        kind,
        sheet: body.sheet ?? (kind === 'sheet' ? { cells: {}, rows: 20, cols: 8 } : null),
        board: body.board ?? null,
        slides: body.slides ?? null,
        pdf: body.pdf ?? null,
      })
      if (!validated.ok) {
        return json({ status: 'error', code: 'invalid-payload', message: validated.error }, 400)
      }

      const data = validated.data
      const sheetJson = data.sheet !== null ? JSON.stringify(data.sheet) : null
      this.state.storage.sql.exec(
        `INSERT OR REPLACE INTO pad_state (
          id, content, markdown, markdown_mode, font, kind,
          sheet_json, board_json, slides_json, pdf_json,
          created_at, updated_at, expires_at, owner
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        data.content,
        data.markdown,
        data.markdownMode ? 1 : 0,
        data.font,
        data.kind,
        sheetJson,
        data.board,
        data.slides,
        data.pdf,
        now,
        now,
        expiresAt,
        owner,
      )

      if (expiresAt > 0) {
        await this.state.storage.setAlarm(expiresAt)
      } else {
        await this.state.storage.deleteAlarm()
      }

      const pad = this.readAlivePad()
      return json({ status: 'created', pad }, 201)
    }

    if (url.pathname === '/state' && request.method === 'PUT') {
      const existing = this.readAlivePad()
      if (!existing) {
        this.closeAll(4100, 'Pad expired')
        return json({ error: 'not-found' }, 404)
      }

      const body = await request.json().catch(() => null)
      const validated = validatePadSave(body)
      if (!validated.ok) {
        return json({ error: 'invalid-payload', message: validated.error }, 400)
      }

      const now = Date.now()
      const data = validated.data
      const sheetJson = data.sheet !== null ? JSON.stringify(data.sheet) : null

      this.state.storage.sql.exec(
        `UPDATE pad_state
         SET content = ?, markdown = ?, markdown_mode = ?, font = ?, kind = ?,
             sheet_json = ?, board_json = ?, slides_json = ?, pdf_json = ?,
             updated_at = ?
         WHERE id = 1`,
        data.content,
        data.markdown,
        data.markdownMode ? 1 : 0,
        data.font,
        data.kind,
        sheetJson,
        data.board,
        data.slides,
        data.pdf,
        now,
      )

      const updated: StoredPad = {
        content: data.content,
        markdown: data.markdown,
        markdownMode: data.markdownMode,
        font: data.font,
        kind: data.kind,
        sheet: data.sheet,
        board: data.board,
        slides: data.slides,
        pdf: data.pdf,
        createdAt: existing.createdAt,
        updatedAt: now,
        expiresAt: existing.expiresAt,
        owner: existing.owner,
      }

      this.broadcast({ type: 'pad:update', pad: updated, senderClientId: data.clientId }, data.clientId)
      return json({ ok: true, updatedAt: now })
    }

    if (url.pathname === '/state' && request.method === 'DELETE') {
      const existing = this.readAlivePad()
      if (!existing) return json({ error: 'not-found' }, 404)
      const body = (await request.json().catch(() => null)) as { owner?: unknown } | null
      if (typeof body?.owner !== 'string' || body.owner !== existing.owner) {
        return json({ error: 'forbidden' }, 403)
      }
      this.state.storage.sql.exec('DELETE FROM pad_state WHERE id = 1')
      await this.state.storage.deleteAlarm()
      this.closeAll(4100, 'Pad deleted')
      return json({ deleted: true })
    }

    return json({ error: 'not-found' }, 404)
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    if (typeof message !== 'string') return
    if (message === 'ping') {
      ws.send('pong')
      return
    }
    try {
      const parsed = JSON.parse(message) as { type?: string }
      if (parsed?.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', now: Date.now() }))
      }
    } catch {
      // ignore malformed messages
    }
  }

  webSocketClose(ws: WebSocket, code: number, reason: string): void {
    try {
      ws.close(code, reason)
    } catch {
      // ignore
    }
  }

  webSocketError(ws: WebSocket): void {
    try {
      ws.close(1011, 'WebSocket error')
    } catch {
      // ignore
    }
  }

  async alarm(): Promise<void> {
    this.ensureSchema()
    const rows = this.state.storage.sql
      .exec<{ expires_at: number }>('SELECT expires_at FROM pad_state WHERE id = 1')
      .toArray()
    const row = rows[0]
    if (!row) return
    if (row.expires_at !== 0 && row.expires_at <= Date.now()) {
      this.state.storage.sql.exec('DELETE FROM pad_state WHERE id = 1')
      this.closeAll(4100, 'Pad expired')
    } else if (row.expires_at > Date.now()) {
      await this.state.storage.setAlarm(row.expires_at)
    }
  }
}
