import { columnLabel, computeSheet } from '@/lib/formula'

export interface SheetData {
  cells: Record<string, string>
  rows: number
  cols: number
  /** Resized columns (`A`) and rows (`r1`), in px. */
  sizes?: Record<string, number>
}

export const DEFAULT_ROWS = 20
export const DEFAULT_COLS = 8
export const MAX_ROWS = 200
export const MAX_COLS = 26

export const emptySheet = (): SheetData => ({ cells: {}, rows: DEFAULT_ROWS, cols: DEFAULT_COLS })

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback

export const DEFAULT_COL_WIDTH = 96
export const DEFAULT_ROW_HEIGHT = 32

export const clampSize = (key: string, px: number) =>
  key.startsWith('r') ? clamp(px, 24, 400, DEFAULT_ROW_HEIGHT) : clamp(px, 40, 800, DEFAULT_COL_WIDTH)

/** Normalize stored sheet data and drop anything malformed. */
export function normalizeSheet(value: unknown): SheetData {
  const stored = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const cells: Record<string, string> = {}
  if (stored.cells && typeof stored.cells === 'object') {
    for (const [address, raw] of Object.entries(stored.cells)) {
      if (typeof raw === 'string' && raw.length <= 10_000) cells[address] = raw
      else if (typeof raw === 'number' && Number.isFinite(raw)) cells[address] = String(raw)
    }
  }
  const sizes: Record<string, number> = {}
  if (stored.sizes && typeof stored.sizes === 'object') {
    for (const [key, px] of Object.entries(stored.sizes)) {
      if (/^([A-Z]|r\d+)$/.test(key) && typeof px === 'number') sizes[key] = clampSize(key, px)
    }
  }
  return {
    cells,
    // Omitted when empty: Firebase rejects `undefined`.
    ...(Object.keys(sizes).length ? { sizes } : {}),
    rows: clamp(Number(stored.rows), 5, MAX_ROWS, DEFAULT_ROWS),
    cols: clamp(Number(stored.cols), 1, MAX_COLS, DEFAULT_COLS),
  }
}

export function setCell(sheet: SheetData, address: string, value: string): SheetData {
  const cells = { ...sheet.cells }
  if (value.trim() === '') delete cells[address]
  else cells[address] = value
  return { ...sheet, cells }
}

export const addRow = (sheet: SheetData): SheetData => ({ ...sheet, rows: Math.min(sheet.rows + 1, MAX_ROWS) })
export const addColumn = (sheet: SheetData): SheetData => ({ ...sheet, cols: Math.min(sheet.cols + 1, MAX_COLS) })

/** Flatten a sheet into plain rich-editor HTML (never Markdown) when converting back to a pad. */
export function sheetToHtml(sheet: SheetData): string {
  const computed = computeSheet(sheet.cells)
  const compare = (a: string, b: string) => {
    const parse = (address: string) => {
      const match = /^([A-Z]+)(\d+)$/.exec(address)
      return { col: match?.[1] ?? '', row: Number(match?.[2] ?? 0) }
    }
    const first = parse(a)
    const second = parse(b)
    return first.row - second.row || first.col.localeCompare(second.col)
  }
  const lines = Object.keys(sheet.cells)
    .sort(compare)
    .map((address) => {
      const value = computed[address]
      return value === null || value === undefined ? '' : `<p>${escapeHtml(String(value))}</p>`
    })
    .filter(Boolean)
  return lines.length ? lines.join('') : '<p></p>'
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  )
}

/** Seed a sheet from pad text: one line per row, starting at A1. */
export function textToSheet(text: string): SheetData {
  const sheet = emptySheet()
  const cells: Record<string, string> = {}
  text.split('\n').forEach((line, index) => {
    if (line.trim()) cells[`A${index + 1}`] = line
  })
  return { ...sheet, cells }
}

/** Rough HTML -> plain text, used only to seed a new sheet from an existing pad. */
export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export const allAddresses = (sheet: SheetData): string[] =>
  Array.from({ length: sheet.rows }, (_, row) =>
    Array.from({ length: sheet.cols }, (_, col) => `${columnLabel(col)}${row + 1}`),
  ).flat()
