import { columnLabel, computeSheet } from '@/lib/formula'

export interface SheetData {
  cells: Record<string, string>
  rows: number
  cols: number
}

export const DEFAULT_ROWS = 20
export const DEFAULT_COLS = 8
export const MAX_ROWS = 200
export const MAX_COLS = 26

export const emptySheet = (): SheetData => ({ cells: {}, rows: DEFAULT_ROWS, cols: DEFAULT_COLS })

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback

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
  return {
    cells,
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

/** Flatten a sheet into readable HTML when converting it back into a text pad. */
export function sheetToHtml(sheet: SheetData): string {
  const computed = computeSheet(sheet.cells)
  const lines = Object.keys(sheet.cells)
    .sort((a, b) => {
      const [ac, ar] = /^([A-Z]+)(\d+)$/.exec(a)?.slice(1) ?? ['', '0']
      const [bc, br] = /^([A-Z]+)(\d+)$/.exec(b)?.slice(1) ?? ['', '0']
      return Number(ar) - Number(br) || ac.localeCompare(bc)
    })
    .map((address) => {
      const value = computed[address]
      const shown = value === null || value === undefined ? '' : String(value)
      return `<p>${address}: ${shown}</p>`
    })
  return lines.length ? lines.join('') : '<p></p>'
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
