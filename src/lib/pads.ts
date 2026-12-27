import * as Sentry from '@sentry/react'
import type { CreateResult } from '@/lib/cooldown'
import { DEFAULT_FONT, type FontId } from '@/lib/fonts'
import type { PadKind } from '@/lib/pad-format'
import { emptyPdfPad, serializePdfPad, type PdfPadData } from '@/lib/pdf-pad'
import type { SheetData } from '@/lib/sheet'
import { emptySlidesDeck, serializeSlides } from '@/lib/slides/model'
import type { SlidesData } from '@/lib/slides/types'
import { workspaceHeaders } from '@/lib/use-app-state'
import { emptyWhiteboard, serializeWhiteboard } from '@/lib/whiteboard/model'
import type { WhiteboardData } from '@/lib/whiteboard/types'

export type Duration = '1d' | '60d' | 'forever'

export const DURATIONS: { value: Duration; label: string }[] = [
  { value: '1d', label: '1 day' },
  { value: '60d', label: '60 days' },
  { value: 'forever', label: 'Forever' },
]

export interface Pad {
  content: string
  /** Raw Markdown source, kept in sync with content when markdown mode is used. */
  markdown: string
  markdownMode: boolean
  font: FontId
  kind: PadKind
  /** Present only when kind is 'sheet'. */
  sheet: SheetData | null
  /** Present only when kind is 'whiteboard' (JSON string). */
  board?: string | WhiteboardData | null
  /** Present only when kind is 'slides' (JSON string). */
  slides?: string | SlidesData | null
  /** Present only when kind is 'pdf' (JSON string pointing to Cloudflare R2). */
  pdf?: string | PdfPadData | null
  createdAt: number
  updatedAt: number
  /** Epoch ms, or 0 when the pad never expires. */
  expiresAt: number
  owner: string
}

export const MAX_CONTENT = 1_000_000
export const MAX_PADS_PER_USER = 20

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{3,38}[a-z0-9]$/

export const normalizeId = (raw: string) => raw.trim().toLowerCase().replace(/\s+/g, '-')

export const isValidId = (id: string) => ID_PATTERN.test(id)

export const isExpired = (pad: Pad) => pad.expiresAt !== 0 && pad.expiresAt <= Date.now()

export type { CreateResult } from '@/lib/cooldown'

/** Generates a per-tab client identifier so WebSocket broadcasts skip our own saves. */
export function createClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '')
  }
  return `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

/** Returns the pad from Cloudflare Durable Objects, or null if it doesn't exist or has expired. */
export async function getPad(id: string): Promise<Pad | null> {
  const res = await fetch(`/api/pads/${encodeURIComponent(id)}`, {
    method: 'GET',
    credentials: 'include',
    headers: workspaceHeaders(),
  })
  if (res.status === 404) return null
  if (!res.ok) {
    throw Object.assign(new Error(`Failed to load pad (${res.status})`), { code: `http-${res.status}` })
  }
  const data = (await res.json()) as { pad?: Pad | null }
  return data.pad ?? null
}

/** Atomically creates a pad on Cloudflare (Turnstile + Durable Object quota + room). */
export async function createPad(
  id: string,
  duration: Duration,
  turnstileToken: string,
  kind: PadKind = 'pad',
): Promise<CreateResult> {
  const res = await fetch('/api/pads', {
    method: 'POST',
    credentials: 'include',
    headers: workspaceHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      id,
      duration,
      kind,
      font: DEFAULT_FONT,
      turnstileToken,
      ...(kind === 'sheet' ? { sheet: { cells: {}, rows: 20, cols: 8 } } : {}),
      ...(kind === 'whiteboard' ? { board: serializeWhiteboard(emptyWhiteboard()) } : {}),
      ...(kind === 'slides' ? { slides: serializeSlides(emptySlidesDeck()) } : {}),
      ...(kind === 'pdf' ? { pdf: serializePdfPad(emptyPdfPad()) } : {}),
    }),
  })

  const payload = (await res.json().catch(() => null)) as
    | { status?: string; waitMs?: number; code?: string }
    | null

  if (res.ok && payload?.status === 'created') {
    Sentry.logger.info('Pad created', { padId: id, kind, duration })
    return { status: 'created' }
  }
  if (res.status === 409 || payload?.status === 'taken') {
    Sentry.logger.info('Pad creation rejected: name already taken', { padId: id, kind })
    return { status: 'taken' }
  }
  if (payload?.status === 'limit') {
    Sentry.logger.warn('Pad creation blocked: quota limit reached', { padId: id, kind })
    return { status: 'limit' }
  }
  if (payload?.status === 'slow' && typeof payload.waitMs === 'number') {
    Sentry.logger.warn('Pad creation blocked: cooldown active', { padId: id, kind, waitMs: payload.waitMs })
    return { status: 'slow', waitMs: payload.waitMs }
  }

  const code = payload?.code ?? `http-${res.status}`
  Sentry.logger.error('Pad creation rejected', { padId: id, kind, duration, code })
  return { status: 'error', code }
}

export interface PadSave {
  content: string
  markdown: string
  markdownMode: boolean
  font: FontId
  kind: PadKind
  sheet: SheetData | null
  board: WhiteboardData | null
  slides: SlidesData | null
  pdf: PdfPadData | null
}

export async function savePad(id: string, data: PadSave, clientId?: string): Promise<void> {
  const serializedBoard = data.board ? serializeWhiteboard(data.board) : null
  if (serializedBoard && serializedBoard.length > MAX_CONTENT) {
    throw new Error('Whiteboard exceeds the 1 MB storage limit.')
  }
  const serializedSlides = data.slides ? serializeSlides(data.slides) : null
  if (serializedSlides && serializedSlides.length > MAX_CONTENT) {
    throw new Error('Slides presentation exceeds the 1 MB storage limit.')
  }
  const serializedPdf = data.pdf ? serializePdfPad(data.pdf) : null

  const res = await fetch(`/api/pads/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: workspaceHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      ...data,
      sheet: data.sheet ?? null,
      board: serializedBoard,
      slides: serializedSlides,
      pdf: serializedPdf,
      ...(clientId ? { clientId } : {}),
    }),
  })

  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { message?: string; error?: string } | null
    throw Object.assign(new Error(err?.message || `Failed to save pad (${res.status})`), {
      code: err?.error || `http-${res.status}`,
    })
  }
}

interface SubscribeHandlers {
  onUpdate: (pad: Pad) => void
  onGone: () => void
}

/**
 * Keeps a pad synced in real time via a Cloudflare Durable Object WebSocket.
 * Automatically reconnects with exponential backoff and sends heartbeats.
 */
export function subscribePad(id: string, clientId: string, { onUpdate, onGone }: SubscribeHandlers): () => void {
  let closed = false
  let ws: WebSocket | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined
  let pingTimer: ReturnType<typeof setInterval> | undefined
  let attempt = 0

  const wsUrl = () => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${proto}//${window.location.host}/api/pads/${encodeURIComponent(id)}/ws?clientId=${encodeURIComponent(clientId)}`
  }

  const cleanupSocket = () => {
    if (pingTimer) {
      clearInterval(pingTimer)
      pingTimer = undefined
    }
    if (ws) {
      ws.onopen = null
      ws.onmessage = null
      ws.onclose = null
      ws.onerror = null
      try {
        ws.close()
      } catch {
        // ignore
      }
      ws = null
    }
  }

  const scheduleReconnect = () => {
    if (closed) return
    const delay = Math.min(15_000, 1000 * 2 ** attempt)
    attempt = Math.min(attempt + 1, 5)
    reconnectTimer = setTimeout(() => {
      if (closed) return
      // Check if the pad expired while disconnected before opening a new socket.
      getPad(id)
        .then((pad) => {
          if (closed) return
          if (!pad || isExpired(pad)) {
            onGone()
            return
          }
          onUpdate(pad)
          connect()
        })
        .catch(() => {
          if (!closed) connect()
        })
    }, delay)
  }

  const connect = () => {
    if (closed || typeof WebSocket === 'undefined') return
    cleanupSocket()
    try {
      ws = new WebSocket(wsUrl())
    } catch {
      scheduleReconnect()
      return
    }

    ws.onopen = () => {
      attempt = 0
      pingTimer = setInterval(() => {
        if (ws?.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'ping' }))
          } catch {
            // ignore
          }
        }
      }, 25_000)
    }

    ws.onmessage = (event) => {
      if (closed || typeof event.data !== 'string') return
      try {
        const msg = JSON.parse(event.data) as {
          type?: string
          pad?: Pad
          senderClientId?: string | null
        }
        if (msg.type === 'pad:gone') {
          closed = true
          cleanupSocket()
          onGone()
          return
        }
        if ((msg.type === 'pad:update' || msg.type === 'pad:sync') && msg.pad) {
          if (msg.senderClientId && msg.senderClientId === clientId) return
          if (isExpired(msg.pad)) {
            closed = true
            cleanupSocket()
            onGone()
            return
          }
          onUpdate(msg.pad)
        }
      } catch {
        // ignore non-JSON messages (e.g. pong)
      }
    }

    ws.onclose = (event) => {
      cleanupSocket()
      if (closed) return
      if (event.code === 4100) {
        closed = true
        onGone()
        return
      }
      scheduleReconnect()
    }

    ws.onerror = () => {
      // onclose handles reconnection cleanly
    }
  }

  connect()

  return () => {
    closed = true
    clearTimeout(reconnectTimer)
    cleanupSocket()
  }
}
