import * as Sentry from '@sentry/react'
import { get, onValue, ref, serverTimestamp, update } from 'firebase/database'
import { db, ensureUser, proveHuman } from '@/lib/firebase'
import { DEFAULT_FONT, type FontId } from '@/lib/fonts'
import type { PadKind } from '@/lib/pad-format'
import { emptyPdfPad, serializePdfPad, type PdfPadData } from '@/lib/pdf-pad'
import type { SheetData } from '@/lib/sheet'
import { emptySlidesDeck, serializeSlides } from '@/lib/slides/model'
import type { SlidesData } from '@/lib/slides/types'
import { emptyWhiteboard, serializeWhiteboard } from '@/lib/whiteboard/model'
import type { WhiteboardData } from '@/lib/whiteboard/types'
import { cooldownRemaining, type CreateResult } from '@/lib/cooldown'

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
  /** Present only when kind is 'whiteboard' (JSON string in RTDB). */
  board?: string | WhiteboardData | null
  /** Present only when kind is 'slides' (JSON string in RTDB). */
  slides?: string | SlidesData | null
  /** Present only when kind is 'pdf' (JSON string in RTDB pointing to Cloudflare R2). */
  pdf?: string | PdfPadData | null
  createdAt: number
  updatedAt: number
  /** Epoch ms, or 0 when the pad never expires. */
  expiresAt: number
  owner: string
}

export const MAX_CONTENT = 1_000_000
export const MAX_PADS_PER_USER = 20

const DAY = 24 * 60 * 60 * 1000
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{3,38}[a-z0-9]$/

export const normalizeId = (raw: string) => raw.trim().toLowerCase().replace(/\s+/g, '-')

export const isValidId = (id: string) => ID_PATTERN.test(id)

export const isExpired = (pad: Pad) => pad.expiresAt !== 0 && pad.expiresAt <= Date.now()

export const padRef = (id: string) => ref(db, `pads/${id}`)

/** The database reports denials as `PERMISSION_DENIED` over the socket, but the REST path throws a bare "Permission denied" Error. */
const isDenied = (e: unknown) => {
  const { code, message } = e as { code?: string; message?: string }
  return /permission[-_ ]?denied/i.test(`${code ?? ''} ${message ?? ''}`)
}

/** Returns the pad, or null if it doesn't exist or has expired (rules hide expired pads). */
export async function getPad(id: string): Promise<Pad | null> {
  await ensureUser()
  try {
    const snap = await get(padRef(id))
    return snap.exists() ? (snap.val() as Pad) : null
  } catch (e) {
    if (isDenied(e)) return null
    throw e
  }
}

/** Clock skew between this device and the database server, in ms (0 if unavailable). */
const serverTimeOffset = () =>
  new Promise<number>((resolve) => {
    const timeout = setTimeout(() => resolve(0), 3000)
    onValue(
      ref(db, '.info/serverTimeOffset'),
      (snap) => {
        clearTimeout(timeout)
        resolve((snap.val() as number | null) ?? 0)
      },
      () => resolve(0),
      { onlyOnce: true },
    )
  })

export type { CreateResult } from '@/lib/cooldown'

/** Atomically creates a pad and bumps the caller's quota. The database rules enforce every limit. */
export async function createPad(id: string, duration: Duration, turnstileToken: string, kind: PadKind = 'pad'): Promise<CreateResult> {
  const uid = await ensureUser()
  await proveHuman(turnstileToken)
  await purgeOwnExpired(uid)
  const quota = (await get(ref(db, `quota/${uid}`))).val() as { count?: number; last?: number } | null
  const count = quota?.count ?? 0
  if (count >= MAX_PADS_PER_USER) {
    Sentry.logger.warn('Pad creation blocked: quota limit reached', { padId: id, kind, quotaCount: count })
    return { status: 'limit' }
  }

  // Use Firebase's server time: a skewed device clock must not make the client
  // think the cooldown ended while the rules still reject the write.
  const offset = await serverTimeOffset()
  const serverNow = Date.now() + offset
  const remaining = cooldownRemaining(quota?.last ?? null, serverNow)
  if (remaining > 0) {
    Sentry.logger.warn('Pad creation blocked: cooldown active', { padId: id, kind, waitMs: remaining })
    return { status: 'slow', waitMs: remaining }
  }

  const now = serverNow
  const expiresAt = duration === 'forever' ? 0 : now + (duration === '1d' ? 1 : 60) * DAY - 60_000
  try {
    await update(ref(db), {
      [`pads/${id}`]: {
        content: '',
        markdown: '',
        markdownMode: false,
        font: DEFAULT_FONT,
        kind,
        ...(kind === 'sheet' ? { sheet: { cells: {}, rows: 20, cols: 8 } } : {}),
        ...(kind === 'whiteboard' ? { board: serializeWhiteboard(emptyWhiteboard()) } : {}),
        ...(kind === 'slides' ? { slides: serializeSlides(emptySlidesDeck()) } : {}),
        ...(kind === 'pdf' ? { pdf: serializePdfPad(emptyPdfPad()) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        expiresAt,
        owner: uid,
      },
      [`quota/${uid}/count`]: count + 1,
      [`quota/${uid}/last`]: serverTimestamp(),
      [`quota/${uid}/pads/${id}`]: expiresAt,
    })
    Sentry.logger.info('Pad created', { padId: id, kind, duration, quotaCount: count + 1 })
    return { status: 'created' }
  } catch (e) {
    if (!isDenied(e)) throw e
    // Denied: either the name is taken, or something in the write failed validation.
    if (await getPad(id)) {
      Sentry.logger.info('Pad creation rejected: name already taken', { padId: id, kind })
      return { status: 'taken' }
    }
    const last = ((await get(ref(db, `quota/${uid}/last`))).val() as number | null) ?? null
    const remaining = cooldownRemaining(last, serverNow)
    if (remaining > 0) {
      Sentry.logger.warn('Pad creation rejected by rules: cooldown active', { padId: id, kind, waitMs: remaining })
      return { status: 'slow', waitMs: remaining }
    }
    // Not a rate limit — surface the real rejection instead of blaming the user's speed.
    const code = (e as { code?: string })?.code ?? 'unknown'
    Sentry.logger.error('Pad creation rejected by database rules', { padId: id, kind, duration, code })
    Sentry.captureException(e, { tags: { action: 'create_pad', kind } })
    console.error('[pad] create rejected', e)
    return { status: 'error', code }
  }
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

export const savePad = (id: string, data: PadSave) => {
  const serializedBoard = data.board ? serializeWhiteboard(data.board) : null
  if (serializedBoard && serializedBoard.length > MAX_CONTENT) {
    return Promise.reject(new Error('Whiteboard exceeds the 1 MB storage limit.'))
  }
  const serializedSlides = data.slides ? serializeSlides(data.slides) : null
  if (serializedSlides && serializedSlides.length > MAX_CONTENT) {
    return Promise.reject(new Error('Slides presentation exceeds the 1 MB storage limit.'))
  }
  const serializedPdf = data.pdf ? serializePdfPad(data.pdf) : null
  return update(padRef(id), {
    ...data,
    sheet: data.sheet ?? null,
    board: serializedBoard,
    slides: serializedSlides,
    pdf: serializedPdf,
    updatedAt: serverTimestamp(),
  })
}

/** Deletes the caller's expired pads and re-syncs their quota counter (once per tab session). */
async function purgeOwnExpired(uid: string) {
  if (sessionStorage.getItem('pad:purged')) return
  sessionStorage.setItem('pad:purged', '1')
  const mine = ((await get(ref(db, `quota/${uid}/pads`))).val() ?? {}) as Record<string, number>
  const now = Date.now()
  let alive = 0
  let purged = false
  for (const [id, expiresAt] of Object.entries(mine)) {
    if (expiresAt === 0 || expiresAt > now) {
      alive++
      continue
    }
    purged = true
    const index = { [`quota/${uid}/pads/${id}`]: null }
    // If someone else has since reused the name, the pad delete is denied; just drop our index entry.
    await update(ref(db), { ...index, [`pads/${id}`]: null }).catch(() => update(ref(db), index).catch(() => {}))
  }
  if (purged) {
    Sentry.logger.info('Purged expired pads from quota', { remainingCount: alive })
    await update(ref(db), { [`quota/${uid}/count`]: alive }).catch(() => {})
  }
}
