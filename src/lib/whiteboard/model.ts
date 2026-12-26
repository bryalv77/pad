import { htmlToText } from '@/lib/sheet'
import { updateConnectors } from '@/lib/whiteboard/connectors'
import { boundsOf, inferParents } from '@/lib/whiteboard/geometry'
import {
  NOTE_COLORS,
  PEN_COLORS,
  type BoardComment,
  type BoardFontFamily,
  type BoardItem,
  type BoardItemType,
  type BoardPoll,
  type BoardTag,
  type BoardTimer,
  type CapKind,
  type GridStyle,
  type LineRouteType,
  type ReactionKey,
  type StrokeStyle,
  type TaskMeta,
  type TextAlign,
  type VerticalAlign,
  type VotingSession,
  type WhiteboardData,
} from '@/lib/whiteboard/types'

export const MAX_OBJECTS = 2500
export const MAX_PEN_POINTS = 5000

const VALID_ITEM_TYPES = new Set<string>([
  'note',
  'text',
  'rect',
  'ellipse',
  'shape',
  'arrow',
  'pen',
  'frame',
  'image',
  'table',
  'link',
  'embed',
  'mind',
])

const VALID_FONTS = new Set<string>(['sans', 'serif', 'mono', 'hand'])
const VALID_ALIGNS = new Set<string>(['left', 'center', 'right'])
const VALID_VALIGNS = new Set<string>(['top', 'middle', 'bottom'])
const VALID_STROKES = new Set<string>(['solid', 'dashed', 'dotted'])
const VALID_LINES = new Set<string>(['straight', 'elbow', 'curved'])
const VALID_CAPS = new Set<string>([
  'none',
  'arrow',
  'triangle',
  'triangle-open',
  'diamond',
  'diamond-open',
  'circle',
  'circle-open',
  'bar',
  'crowfoot',
])
const VALID_GRIDS = new Set<string>(['dots', 'lines', 'none'])

export function boardUid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 12)
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

export function emptyWhiteboard(): WhiteboardData {
  return {
    version: 1,
    items: [],
    tags: [],
    comments: [],
    polls: [],
    grid: 'dots',
    snapToGrid: false,
  }
}

export function createBoardItem(
  type: BoardItemType,
  x: number,
  y: number,
  extra: Partial<BoardItem> = {},
): BoardItem {
  const defaults: Record<BoardItemType, Partial<BoardItem>> = {
    note: {
      w: 200,
      h: 180,
      color: NOTE_COLORS[0],
      fontSize: 16,
      textAlign: 'center',
      verticalAlign: 'middle',
      autoFontSize: true,
    },
    text: {
      w: 260,
      h: 52,
      color: 'transparent',
      fontSize: 20,
      textAlign: 'left',
      verticalAlign: 'top',
      autoHeight: true,
    },
    rect: {
      w: 180,
      h: 110,
      color: '#dce5f7',
      strokeColor: '#3b82f6',
      strokeWidth: 2,
      fontSize: 16,
      textAlign: 'center',
      verticalAlign: 'middle',
    },
    ellipse: {
      w: 160,
      h: 110,
      color: '#d9e9d2',
      strokeColor: '#16a34a',
      strokeWidth: 2,
      fontSize: 16,
      textAlign: 'center',
      verticalAlign: 'middle',
    },
    shape: {
      w: 160,
      h: 110,
      color: '#eadcf0',
      strokeColor: '#7c3aed',
      strokeWidth: 2,
      shapeKind: 'diamond',
      fontSize: 15,
      textAlign: 'center',
      verticalAlign: 'middle',
    },
    arrow: {
      w: 180,
      h: 0,
      color: '#475569',
      strokeWidth: 2,
      lineType: 'straight',
      startCap: 'none',
      endCap: 'arrow',
      fontSize: 13,
    },
    pen: {
      w: 10,
      h: 10,
      color: PEN_COLORS[0],
      strokeWidth: 3,
      points: [[0, 0]],
    },
    frame: {
      w: 480,
      h: 340,
      color: '#ffffff',
      strokeColor: '#94a3b8',
      strokeWidth: 1.5,
      text: 'Frame',
      fontSize: 15,
    },
    image: {
      w: 280,
      h: 200,
      color: '#ffffff',
    },
    table: {
      w: 360,
      h: 168,
      color: '#ffffff',
      strokeColor: '#cbd5e1',
      fontSize: 13,
      cells: [
        ['Column 1', 'Column 2', 'Column 3'],
        ['', '', ''],
        ['', '', ''],
      ],
    },
    link: {
      w: 250,
      h: 88,
      color: '#ffffff',
      strokeColor: '#cbd5e1',
      fontSize: 14,
    },
    embed: {
      w: 360,
      h: 220,
      color: '#ffffff',
      strokeColor: '#cbd5e1',
      fontSize: 14,
    },
    mind: {
      w: 190,
      h: 64,
      color: '#d9e9d2',
      fontSize: 17,
      textAlign: 'center',
      verticalAlign: 'middle',
      autoFontSize: true,
      text: 'Central idea',
      mind: { parent: null, direction: 'right', line: 'curved', order: 0 },
    },
  }

  return {
    id: boardUid(),
    type,
    x: Math.round(x),
    y: Math.round(y),
    w: 180,
    h: 120,
    color: NOTE_COLORS[0],
    text: '',
    ...defaults[type],
    ...extra,
  }
}

const num = (v: unknown, fallback: number, min = -1e6, max = 1e6) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback

function normalizeTask(raw: unknown): TaskMeta | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const status = r.status === 'in_progress' || r.status === 'blocked' || r.status === 'done' ? r.status : 'todo'
  const out: TaskMeta = { status }
  if (typeof r.assignee === 'string' && r.assignee.trim()) out.assignee = r.assignee.slice(0, 60)
  if (typeof r.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.startDate)) out.startDate = r.startDate
  if (typeof r.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.dueDate)) out.dueDate = r.dueDate
  if (r.priority === 'low' || r.priority === 'medium' || r.priority === 'high' || r.priority === 'urgent') {
    out.priority = r.priority
  }
  return out
}

function normalizeItem(raw: unknown): BoardItem | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.type !== 'string' || !VALID_ITEM_TYPES.has(r.type)) return null
  const type = r.type as BoardItemType
  const id = typeof r.id === 'string' && r.id ? r.id.slice(0, 48) : boardUid()

  const item: BoardItem = {
    id,
    type,
    x: num(r.x, 0),
    y: num(r.y, 0),
    w: type === 'arrow' ? num(r.w, 120) : Math.max(8, num(r.w, 180, 8, 20000)),
    h: type === 'arrow' ? num(r.h, 0) : Math.max(8, num(r.h, 120, 8, 20000)),
    color: typeof r.color === 'string' ? r.color.slice(0, 32) : NOTE_COLORS[0],
  }

  if (typeof r.text === 'string') item.text = r.text.slice(0, 20000)
  if (typeof r.rotation === 'number' && Number.isFinite(r.rotation)) item.rotation = ((r.rotation % 360) + 360) % 360
  if (typeof r.strokeColor === 'string') item.strokeColor = r.strokeColor.slice(0, 32)
  if (typeof r.strokeStyle === 'string' && VALID_STROKES.has(r.strokeStyle)) item.strokeStyle = r.strokeStyle as StrokeStyle
  if (typeof r.strokeWidth === 'number') item.strokeWidth = num(r.strokeWidth, 2, 0.5, 24)
  if (typeof r.opacity === 'number') item.opacity = num(r.opacity, 1, 0.1, 1)
  if (typeof r.fontSize === 'number') item.fontSize = num(r.fontSize, 16, 8, 120)
  if (typeof r.fontFamily === 'string' && VALID_FONTS.has(r.fontFamily)) item.fontFamily = r.fontFamily as BoardFontFamily
  if (typeof r.textColor === 'string') item.textColor = r.textColor.slice(0, 32)
  if (typeof r.textAlign === 'string' && VALID_ALIGNS.has(r.textAlign)) item.textAlign = r.textAlign as TextAlign
  if (typeof r.verticalAlign === 'string' && VALID_VALIGNS.has(r.verticalAlign)) item.verticalAlign = r.verticalAlign as VerticalAlign
  if (r.bold === true) item.bold = true
  if (r.italic === true) item.italic = true
  if (r.underline === true) item.underline = true
  if (r.strike === true) item.strike = true
  if (r.autoFontSize === true) item.autoFontSize = true
  if (r.autoHeight === true) item.autoHeight = true
  if (r.locked === true) item.locked = true
  if (typeof r.groupId === 'string' && r.groupId) item.groupId = r.groupId.slice(0, 48)
  if (typeof r.parentId === 'string' && r.parentId) item.parentId = r.parentId.slice(0, 48)
  if (typeof r.order === 'number' && Number.isFinite(r.order)) item.order = r.order
  if (typeof r.shapeKind === 'string' && r.shapeKind) item.shapeKind = r.shapeKind.slice(0, 48)
  if (typeof r.lineType === 'string' && VALID_LINES.has(r.lineType)) item.lineType = r.lineType as LineRouteType
  if (typeof r.startCap === 'string' && VALID_CAPS.has(r.startCap)) item.startCap = r.startCap as CapKind
  if (typeof r.endCap === 'string' && VALID_CAPS.has(r.endCap)) item.endCap = r.endCap as CapKind
  if (typeof r.startId === 'string' && r.startId) item.startId = r.startId.slice(0, 48)
  if (typeof r.endId === 'string' && r.endId) item.endId = r.endId.slice(0, 48)
  if (r.dependency === 'blocks' || r.dependency === 'depends') item.dependency = r.dependency
  if (typeof r.src === 'string' && (r.src.startsWith('data:image/') || r.src.startsWith('https://'))) {
    item.src = r.src
  }
  if (typeof r.alt === 'string') item.alt = r.alt.slice(0, 200)
  if (r.crop && typeof r.crop === 'object') {
    const c = r.crop as Record<string, unknown>
    item.crop = {
      x: num(c.x, 0, 0, 0.95),
      y: num(c.y, 0, 0, 0.95),
      w: num(c.w, 1, 0.05, 1),
      h: num(c.h, 1, 0.05, 1),
      ...(c.oval === true ? { oval: true } : {}),
    }
  }
  if (Array.isArray(r.points)) {
    const pts: [number, number][] = []
    for (const pt of r.points.slice(0, MAX_PEN_POINTS)) {
      if (Array.isArray(pt) && pt.length >= 2 && typeof pt[0] === 'number' && typeof pt[1] === 'number') {
        pts.push([Math.round(pt[0] * 10) / 10, Math.round(pt[1] * 10) / 10])
      }
    }
    if (pts.length) item.points = pts
  }
  if (Array.isArray(r.cells)) {
    const rows: string[][] = []
    for (const row of r.cells.slice(0, 20)) {
      if (Array.isArray(row)) rows.push(row.slice(0, 12).map((cell) => String(cell ?? '').slice(0, 500)))
    }
    if (rows.length) item.cells = rows
  }
  if (typeof r.url === 'string' && /^https?:\/\//i.test(r.url)) item.url = r.url.slice(0, 2000)
  if (typeof r.provider === 'string') item.provider = r.provider.slice(0, 60)
  if (r.mind && typeof r.mind === 'object') {
    const m = r.mind as Record<string, unknown>
    item.mind = {
      parent: typeof m.parent === 'string' && m.parent ? m.parent.slice(0, 48) : null,
      direction: m.direction === 'left' || m.direction === 'both' ? m.direction : 'right',
      line: m.line === 'straight' ? 'straight' : 'curved',
      ...(m.collapsed === true ? { collapsed: true } : {}),
      ...(typeof m.order === 'number' && Number.isFinite(m.order) ? { order: m.order } : {}),
    }
  }
  if (typeof r.frameFormat === 'string') item.frameFormat = r.frameFormat.slice(0, 24)
  if (r.staged === true) item.staged = true
  if (typeof r.agendaMinutes === 'number') item.agendaMinutes = num(r.agendaMinutes, 5, 1, 180)
  if (typeof r.agendaNotes === 'string') item.agendaNotes = r.agendaNotes.slice(0, 2000)
  if (typeof r.author === 'string') item.author = r.author.slice(0, 60)
  if (Array.isArray(r.tagIds)) {
    item.tagIds = r.tagIds.filter((t): t is string => typeof t === 'string').slice(0, 12)
  }
  if (typeof r.objectLink === 'string' && r.objectLink) item.objectLink = r.objectLink.slice(0, 2000)
  const task = normalizeTask(r.task)
  if (task) item.task = task
  if (r.reactions && typeof r.reactions === 'object') {
    const reactions: Partial<Record<ReactionKey, number>> = {}
    for (const [k, v] of Object.entries(r.reactions as Record<string, unknown>)) {
      if (typeof v === 'number' && v > 0) reactions[k as ReactionKey] = Math.min(999, Math.round(v))
    }
    if (Object.keys(reactions).length) item.reactions = reactions
  }
  if (r.hidden === true) item.hidden = true

  return item
}

export function normalizeWhiteboard(raw: unknown): WhiteboardData {
  if (!raw) return emptyWhiteboard()
  let parsed = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      return emptyWhiteboard()
    }
  }
  if (!parsed || typeof parsed !== 'object') return emptyWhiteboard()
  const src = parsed as Record<string, unknown>

  const items: BoardItem[] = []
  if (Array.isArray(src.items)) {
    for (const entry of src.items.slice(0, MAX_OBJECTS)) {
      const normalized = normalizeItem(entry)
      if (normalized) items.push(normalized)
    }
  }

  const tags: BoardTag[] = []
  if (Array.isArray(src.tags)) {
    for (const t of src.tags.slice(0, 40)) {
      if (t && typeof t === 'object') {
        const rec = t as Record<string, unknown>
        if (typeof rec.id === 'string' && typeof rec.label === 'string' && rec.label.trim()) {
          tags.push({
            id: rec.id.slice(0, 32),
            label: rec.label.slice(0, 40),
            color: typeof rec.color === 'string' ? rec.color.slice(0, 24) : '#3b82f6',
          })
        }
      }
    }
  }

  const comments: BoardComment[] = []
  if (Array.isArray(src.comments)) {
    for (const c of src.comments.slice(0, 200)) {
      if (c && typeof c === 'object') {
        const rec = c as Record<string, unknown>
        if (typeof rec.id === 'string' && typeof rec.text === 'string') {
          const replies = Array.isArray(rec.replies)
            ? rec.replies
                .filter((rp): rp is Record<string, unknown> => Boolean(rp && typeof rp === 'object'))
                .slice(0, 50)
                .map((rp) => ({
                  id: typeof rp.id === 'string' ? rp.id : boardUid(),
                  author: typeof rp.author === 'string' ? rp.author.slice(0, 40) : 'Guest',
                  text: typeof rp.text === 'string' ? rp.text.slice(0, 2000) : '',
                  createdAt: typeof rp.createdAt === 'number' ? rp.createdAt : Date.now(),
                }))
            : undefined
          comments.push({
            id: rec.id.slice(0, 32),
            x: num(rec.x, 0),
            y: num(rec.y, 0),
            ...(typeof rec.itemId === 'string' ? { itemId: rec.itemId.slice(0, 48) } : {}),
            author: typeof rec.author === 'string' ? rec.author.slice(0, 40) : 'Guest',
            text: rec.text.slice(0, 2000),
            createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : Date.now(),
            ...(rec.resolved === true ? { resolved: true } : {}),
            ...(replies?.length ? { replies } : {}),
          })
        }
      }
    }
  }

  let timer: BoardTimer | undefined
  if (src.timer && typeof src.timer === 'object') {
    const t = src.timer as Record<string, unknown>
    timer = {
      durationSec: num(t.durationSec, 300, 10, 7200),
      remainingSec: num(t.remainingSec, 300, 0, 7200),
      running: Boolean(t.running),
      ...(typeof t.startedAt === 'number' ? { startedAt: t.startedAt } : {}),
      ...(t.chime !== undefined ? { chime: Boolean(t.chime) } : {}),
    }
  }

  let voting: VotingSession | undefined
  if (src.voting && typeof src.voting === 'object') {
    const v = src.voting as Record<string, unknown>
    const votes: Record<string, number> = {}
    if (v.votes && typeof v.votes === 'object') {
      for (const [k, count] of Object.entries(v.votes as Record<string, unknown>)) {
        if (typeof count === 'number' && count > 0) votes[k] = Math.round(count)
      }
    }
    voting = {
      active: Boolean(v.active),
      revealed: Boolean(v.revealed),
      title: typeof v.title === 'string' ? v.title.slice(0, 100) : 'Dot vote',
      votesPerPerson: num(v.votesPerPerson, 3, 1, 20),
      anonymous: Boolean(v.anonymous),
      votes,
    }
  }

  const polls: BoardPoll[] = []
  if (Array.isArray(src.polls)) {
    for (const p of src.polls.slice(0, 20)) {
      if (p && typeof p === 'object') {
        const rec = p as Record<string, unknown>
        if (typeof rec.id === 'string' && typeof rec.question === 'string' && Array.isArray(rec.options)) {
          polls.push({
            id: rec.id.slice(0, 32),
            question: rec.question.slice(0, 200),
            multiple: Boolean(rec.multiple),
            anonymous: Boolean(rec.anonymous),
            closed: Boolean(rec.closed),
            options: rec.options
              .filter((o): o is Record<string, unknown> => Boolean(o && typeof o === 'object'))
              .slice(0, 12)
              .map((o) => ({
                id: typeof o.id === 'string' ? o.id : boardUid(),
                label: typeof o.label === 'string' ? o.label.slice(0, 120) : 'Option',
                votes: typeof o.votes === 'number' && o.votes > 0 ? Math.round(o.votes) : 0,
              })),
          })
        }
      }
    }
  }

  const grid: GridStyle =
    typeof src.grid === 'string' && VALID_GRIDS.has(src.grid) ? (src.grid as GridStyle) : 'dots'

  return {
    version: 1,
    items,
    tags,
    comments,
    polls,
    grid,
    snapToGrid: Boolean(src.snapToGrid),
    ...(timer ? { timer } : {}),
    ...(voting ? { voting } : {}),
    ...(src.planning && typeof src.planning === 'object'
      ? { planning: { statusSync: Boolean((src.planning as Record<string, unknown>).statusSync) } }
      : {}),
    ...(src.privateMode === true ? { privateMode: true } : {}),
    ...(src.showAuthors === true ? { showAuthors: true } : {}),
  }
}

export function serializeWhiteboard(board: WhiteboardData): string {
  return JSON.stringify(board)
}

export interface CopiedStyle {
  color?: string
  strokeColor?: string
  strokeStyle?: StrokeStyle
  strokeWidth?: number
  fontSize?: number
  fontFamily?: BoardFontFamily
  textColor?: string
  textAlign?: TextAlign
  verticalAlign?: VerticalAlign
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  autoFontSize?: boolean
  lineType?: LineRouteType
  startCap?: CapKind
  endCap?: CapKind
}

export function extractStyle(item: BoardItem): CopiedStyle {
  return {
    color: item.color,
    strokeColor: item.strokeColor,
    strokeStyle: item.strokeStyle,
    strokeWidth: item.strokeWidth,
    fontSize: item.fontSize,
    fontFamily: item.fontFamily,
    textColor: item.textColor,
    textAlign: item.textAlign,
    verticalAlign: item.verticalAlign,
    bold: item.bold,
    italic: item.italic,
    underline: item.underline,
    strike: item.strike,
    autoFontSize: item.autoFontSize,
    lineType: item.lineType,
    startCap: item.startCap,
    endCap: item.endCap,
  }
}

export function applyStyle(item: BoardItem, style: CopiedStyle): BoardItem {
  if (item.locked) return item
  const next: BoardItem = { ...item }
  if (style.color && item.type !== 'image') next.color = style.color
  if (style.strokeColor !== undefined) next.strokeColor = style.strokeColor
  if (style.strokeStyle !== undefined) next.strokeStyle = style.strokeStyle
  if (style.strokeWidth !== undefined) next.strokeWidth = style.strokeWidth
  if (style.fontSize !== undefined) next.fontSize = style.fontSize
  if (style.fontFamily !== undefined) next.fontFamily = style.fontFamily
  if (style.textColor !== undefined) next.textColor = style.textColor
  if (style.textAlign !== undefined) next.textAlign = style.textAlign
  if (style.verticalAlign !== undefined) next.verticalAlign = style.verticalAlign
  if (style.bold !== undefined) next.bold = style.bold
  if (style.italic !== undefined) next.italic = style.italic
  if (style.underline !== undefined) next.underline = style.underline
  if (style.strike !== undefined) next.strike = style.strike
  if (style.autoFontSize !== undefined && (item.type === 'note' || item.type === 'rect' || item.type === 'ellipse' || item.type === 'shape')) {
    next.autoFontSize = style.autoFontSize
  }
  if (item.type === 'arrow') {
    if (style.lineType) next.lineType = style.lineType
    if (style.startCap) next.startCap = style.startCap
    if (style.endCap) next.endCap = style.endCap
  }
  return next
}

/** Duplicates a set of items with an offset, preserving internal groups, frame containment, mind links and connectors. */
export function duplicateItems(
  items: BoardItem[],
  ids: ReadonlySet<string>,
  offsetX = 28,
  offsetY = 28,
): { nextItems: BoardItem[]; createdIds: string[] } {
  const expanded = new Set(ids)
  // Include contents of any selected frame
  for (const it of items) {
    if (it.parentId && expanded.has(it.parentId)) expanded.add(it.id)
  }
  const source = items.filter((i) => expanded.has(i.id))
  if (!source.length) return { nextItems: items, createdIds: [] }

  const idMap = new Map<string, string>()
  const groupMap = new Map<string, string>()
  for (const it of source) {
    idMap.set(it.id, boardUid())
    if (it.groupId && !groupMap.has(it.groupId)) groupMap.set(it.groupId, boardUid())
  }

  const copies: BoardItem[] = source.map((it) => {
    const copy: BoardItem = {
      ...structuredClone(it),
      id: idMap.get(it.id)!,
      x: it.x + offsetX,
      y: it.y + offsetY,
      locked: false,
    }
    if (it.groupId) copy.groupId = groupMap.get(it.groupId)
    if (it.parentId && idMap.has(it.parentId)) copy.parentId = idMap.get(it.parentId)
    else copy.parentId = undefined
    if (it.startId) copy.startId = idMap.get(it.startId)
    if (it.endId) copy.endId = idMap.get(it.endId)
    if (copy.mind?.parent) {
      copy.mind = { ...copy.mind, parent: idMap.get(copy.mind.parent) ?? null }
    }
    return copy
  })

  const combined = updateConnectors(inferParents([...items, ...copies]))
  return { nextItems: combined, createdIds: copies.map((c) => c.id) }
}

/** Generates a grid of sticky notes from multiline input (one idea per line). */
export function createBulkNotes(
  lines: string[],
  originX: number,
  originY: number,
  color: string,
  columns = 4,
): BoardItem[] {
  const clean = lines.map((l) => l.trim()).filter(Boolean)
  const w = 190
  const h = 160
  const gap = 24
  return clean.map((text, idx) => {
    const col = idx % Math.max(1, columns)
    const row = Math.floor(idx / Math.max(1, columns))
    return createBoardItem('note', originX + col * (w + gap), originY + row * (h + gap), {
      w,
      h,
      text,
      color,
    })
  })
}

/** Clears text and tags from selected sticky notes and shapes without removing geometry or connectors. */
export function clearItemsContent(items: BoardItem[], ids: ReadonlySet<string>): BoardItem[] {
  const clearable = new Set<BoardItemType>(['note', 'rect', 'ellipse', 'shape'])
  let changed = false
  const next = items.map((it) => {
    if (!ids.has(it.id) || it.locked || !clearable.has(it.type)) return it
    if (!it.text && (!it.tagIds || !it.tagIds.length)) return it
    changed = true
    return { ...it, text: '', tagIds: undefined }
  })
  return changed ? next : items
}

/** Seeds a new whiteboard from existing Pad HTML text (creates sticky notes for each paragraph/line). */
export function textToWhiteboard(html: string): WhiteboardData {
  const board = emptyWhiteboard()
  const lines = htmlToText(html)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 24)
  if (!lines.length) return board
  board.items = lines.map((text, idx) =>
    createBoardItem('note', 80 + (idx % 4) * 220, 80 + Math.floor(idx / 4) * 190, {
      text,
      color: NOTE_COLORS[idx % (NOTE_COLORS.length - 1)],
    }),
  )
  return board
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Flattens a whiteboard's text objects into readable HTML when switching back to Pad mode. */
export function whiteboardToHtml(board: WhiteboardData): string {
  const parts: string[] = []
  for (const it of board.items) {
    if (it.type === 'frame' && it.text?.trim()) {
      parts.push(`<h2>${escapeHtml(it.text.trim())}</h2>`)
    } else if (it.type === 'table' && it.cells?.length) {
      const rows = it.cells
        .map((row, ri) => {
          const tag = ri === 0 ? 'th' : 'td'
          return `<tr>${row.map((c) => `<${tag}>${escapeHtml(c)}</${tag}>`).join('')}</tr>`
        })
        .join('')
      parts.push(`<table>${rows}</table>`)
    } else if (it.text?.trim()) {
      parts.push(`<p>${escapeHtml(it.text.trim())}</p>`)
    }
  }
  return parts.join('')
}

/** Shifts a batch of items so its center sits at (targetX, targetY). */
export function centerItemsAt(items: BoardItem[], targetX: number, targetY: number): BoardItem[] {
  const box = boundsOf(items)
  if (!box) return items
  const dx = Math.round(targetX - (box.x + box.w / 2))
  const dy = Math.round(targetY - (box.y + box.h / 2))
  return items.map((it) => ({ ...it, x: it.x + dx, y: it.y + dy }))
}
