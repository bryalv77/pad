import { columnLabel, computeSheet, isFormulaError, parseCellRef, type CellValue, type SheetLookup } from '@/lib/formula'
import type { CellRange } from '@/lib/sheet-selection'

export type NumberFormat = 'general' | 'number' | 'currency' | 'percent' | 'date'
export type CellAlign = 'left' | 'center' | 'right'
export type ChartType = 'bar' | 'line' | 'donut'

export interface CellStyle {
  b?: boolean
  i?: boolean
  u?: boolean
  s?: boolean
  fg?: string
  bg?: string
  align?: CellAlign
  fmt?: NumberFormat
  dec?: number
}

export interface SheetChart {
  id: string
  type: ChartType
  range: string
  title?: string
}

export interface SheetTab {
  id: string
  name: string
  cells: Record<string, string>
  rows: number
  cols: number
  sizes?: Record<string, number>
  styles?: Record<string, CellStyle>
  freezeRows?: number
  freezeCols?: number
  charts?: SheetChart[]
}

export interface SheetData {
  cells: Record<string, string>
  rows: number
  cols: number
  /** Resized columns (`A`) and rows (`r1`), in px. */
  sizes?: Record<string, number>
  /** Per-cell formatting (`A1` -> style). */
  styles?: Record<string, CellStyle>
  /** Frozen header rows (0..10). */
  freezeRows?: number
  /** Frozen left columns (0..5). */
  freezeCols?: number
  /** Charts linked to cell ranges on the active tab. */
  charts?: SheetChart[]
  /** Optional multi-tab workbook; activeTab is always mirrored at the top level for compatibility. */
  tabs?: SheetTab[]
  activeTab?: number
}

export const DEFAULT_ROWS = 20
export const DEFAULT_COLS = 8
export const MAX_ROWS = 200
export const MAX_COLS = 26
export const MAX_TABS = 12

export const emptySheet = (): SheetData => ({ cells: {}, rows: DEFAULT_ROWS, cols: DEFAULT_COLS })

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback

export const DEFAULT_COL_WIDTH = 96
export const DEFAULT_ROW_HEIGHT = 32

export const clampSize = (key: string, px: number) =>
  key.startsWith('r') ? clamp(px, 24, 400, DEFAULT_ROW_HEIGHT) : clamp(px, 40, 800, DEFAULT_COL_WIDTH)

const HEX_COLOR = /^#[0-9a-f]{6}$/i
const FORMATS: ReadonlySet<string> = new Set(['general', 'number', 'currency', 'percent', 'date'])
const ALIGNS: ReadonlySet<string> = new Set(['left', 'center', 'right'])
const CHART_TYPES: ReadonlySet<string> = new Set(['bar', 'line', 'donut'])

function normalizeStyle(raw: unknown): CellStyle | null {
  if (!raw || typeof raw !== 'object') return null
  const src = raw as Record<string, unknown>
  const out: CellStyle = {}
  if (src.b === true) out.b = true
  if (src.i === true) out.i = true
  if (src.u === true) out.u = true
  if (src.s === true) out.s = true
  if (typeof src.fg === 'string' && HEX_COLOR.test(src.fg)) out.fg = src.fg
  if (typeof src.bg === 'string' && HEX_COLOR.test(src.bg)) out.bg = src.bg
  if (typeof src.align === 'string' && ALIGNS.has(src.align)) out.align = src.align as CellAlign
  if (typeof src.fmt === 'string' && FORMATS.has(src.fmt) && src.fmt !== 'general') out.fmt = src.fmt as NumberFormat
  if (typeof src.dec === 'number' && Number.isFinite(src.dec)) out.dec = clamp(src.dec, 0, 4, 2)
  return Object.keys(out).length ? out : null
}

function normalizeCharts(raw: unknown): SheetChart[] {
  if (!Array.isArray(raw)) return []
  const out: SheetChart[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    if (typeof rec.id !== 'string' || !rec.id || typeof rec.range !== 'string' || !rec.range) continue
    const type: ChartType = typeof rec.type === 'string' && CHART_TYPES.has(rec.type) ? (rec.type as ChartType) : 'bar'
    const chart: SheetChart = { id: rec.id.slice(0, 40), type, range: rec.range.slice(0, 24) }
    if (typeof rec.title === 'string' && rec.title.trim()) chart.title = rec.title.slice(0, 80)
    out.push(chart)
    if (out.length >= 10) break
  }
  return out
}

function normalizeGridFields(stored: Record<string, unknown>): Omit<SheetTab, 'id' | 'name'> {
  const cells: Record<string, string> = {}
  if (stored.cells && typeof stored.cells === 'object') {
    for (const [address, raw] of Object.entries(stored.cells as Record<string, unknown>)) {
      if (typeof raw === 'string' && raw.length <= 10_000) cells[address] = raw
      else if (typeof raw === 'number' && Number.isFinite(raw)) cells[address] = String(raw)
    }
  }
  const sizes: Record<string, number> = {}
  if (stored.sizes && typeof stored.sizes === 'object') {
    for (const [key, px] of Object.entries(stored.sizes as Record<string, unknown>)) {
      if (/^([A-Z]|r\d+)$/.test(key) && typeof px === 'number') sizes[key] = clampSize(key, px)
    }
  }
  const styles: Record<string, CellStyle> = {}
  if (stored.styles && typeof stored.styles === 'object') {
    for (const [address, raw] of Object.entries(stored.styles as Record<string, unknown>)) {
      if (!parseCellRef(address)) continue
      const style = normalizeStyle(raw)
      if (style) styles[address] = style
    }
  }
  const freezeRows = typeof stored.freezeRows === 'number' ? clamp(stored.freezeRows, 0, 10, 0) : 0
  const freezeCols = typeof stored.freezeCols === 'number' ? clamp(stored.freezeCols, 0, 5, 0) : 0
  const charts = normalizeCharts(stored.charts)

  return {
    cells,
    rows: clamp(Number(stored.rows), 5, MAX_ROWS, DEFAULT_ROWS),
    cols: clamp(Number(stored.cols), 1, MAX_COLS, DEFAULT_COLS),
    ...(Object.keys(sizes).length ? { sizes } : {}),
    ...(Object.keys(styles).length ? { styles } : {}),
    ...(freezeRows ? { freezeRows } : {}),
    ...(freezeCols ? { freezeCols } : {}),
    ...(charts.length ? { charts } : {}),
  }
}

/** Normalize stored sheet data and drop anything malformed. */
export function normalizeSheet(value: unknown): SheetData {
  const stored = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const base = normalizeGridFields(stored)
  const rawTabs = Array.isArray(stored.tabs) ? stored.tabs : null
  if (!rawTabs || !rawTabs.length) return base

  const tabs: SheetTab[] = []
  for (let i = 0; i < Math.min(rawTabs.length, MAX_TABS); i++) {
    const item = rawTabs[i]
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const grid = normalizeGridFields(rec)
    tabs.push({
      id: typeof rec.id === 'string' && rec.id ? rec.id.slice(0, 32) : `tab-${i + 1}`,
      name: typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim().slice(0, 40) : `Sheet ${i + 1}`,
      ...grid,
    })
  }
  if (!tabs.length) return base
  const activeTab = clamp(Number(stored.activeTab), 0, tabs.length - 1, 0)
  const current = tabs[activeTab]
  return {
    ...base,
    cells: current.cells,
    rows: current.rows,
    cols: current.cols,
    ...(current.sizes ? { sizes: current.sizes } : {}),
    ...(current.styles ? { styles: current.styles } : {}),
    ...(current.freezeRows ? { freezeRows: current.freezeRows } : {}),
    ...(current.freezeCols ? { freezeCols: current.freezeCols } : {}),
    ...(current.charts ? { charts: current.charts } : {}),
    tabs,
    activeTab,
  }
}

/** Sync top-level grid fields back into the active tab whenever tabs are present. */
export function syncActiveTab(sheet: SheetData): SheetData {
  if (!sheet.tabs?.length) return sheet
  const activeTab = Math.max(0, Math.min(sheet.tabs.length - 1, sheet.activeTab ?? 0))
  const existing = sheet.tabs[activeTab]
  const updated: SheetTab = {
    id: existing.id,
    name: existing.name,
    cells: sheet.cells,
    rows: sheet.rows,
    cols: sheet.cols,
    ...(sheet.sizes && Object.keys(sheet.sizes).length ? { sizes: sheet.sizes } : {}),
    ...(sheet.styles && Object.keys(sheet.styles).length ? { styles: sheet.styles } : {}),
    ...(sheet.freezeRows ? { freezeRows: sheet.freezeRows } : {}),
    ...(sheet.freezeCols ? { freezeCols: sheet.freezeCols } : {}),
    ...(sheet.charts?.length ? { charts: sheet.charts } : {}),
  }
  const tabs = sheet.tabs.map((tab, idx) => (idx === activeTab ? updated : tab))
  return { ...sheet, tabs, activeTab }
}

function fromTab(tabs: SheetTab[], activeTab: number): SheetData {
  const current = tabs[activeTab]
  return {
    cells: current.cells,
    rows: current.rows,
    cols: current.cols,
    ...(current.sizes && Object.keys(current.sizes).length ? { sizes: current.sizes } : {}),
    ...(current.styles && Object.keys(current.styles).length ? { styles: current.styles } : {}),
    ...(current.freezeRows ? { freezeRows: current.freezeRows } : {}),
    ...(current.freezeCols ? { freezeCols: current.freezeCols } : {}),
    ...(current.charts?.length ? { charts: current.charts } : {}),
    tabs,
    activeTab,
  }
}

export function getTabs(sheet: SheetData): SheetTab[] {
  if (sheet.tabs?.length) return sheet.tabs
  return [
    {
      id: 'tab-1',
      name: 'Sheet 1',
      cells: sheet.cells,
      rows: sheet.rows,
      cols: sheet.cols,
      ...(sheet.sizes ? { sizes: sheet.sizes } : {}),
      ...(sheet.styles ? { styles: sheet.styles } : {}),
      ...(sheet.freezeRows ? { freezeRows: sheet.freezeRows } : {}),
      ...(sheet.freezeCols ? { freezeCols: sheet.freezeCols } : {}),
      ...(sheet.charts ? { charts: sheet.charts } : {}),
    },
  ]
}

export function getActiveTabIndex(sheet: SheetData): number {
  return sheet.tabs?.length ? Math.max(0, Math.min(sheet.tabs.length - 1, sheet.activeTab ?? 0)) : 0
}

export function sheetsByName(sheet: SheetData): SheetLookup | undefined {
  const tabs = getTabs(sheet)
  if (tabs.length <= 1) return undefined
  const activeIdx = getActiveTabIndex(sheet)
  const map: SheetLookup = {}
  tabs.forEach((tab, idx) => {
    map[tab.name] = idx === activeIdx ? sheet.cells : tab.cells
  })
  return map
}

export function switchTab(sheet: SheetData, index: number): SheetData {
  const synced = syncActiveTab(sheet)
  const tabs = getTabs(synced)
  const next = Math.max(0, Math.min(tabs.length - 1, index))
  return fromTab(tabs, next)
}

export function addTab(sheet: SheetData): SheetData {
  const synced = syncActiveTab(sheet)
  const tabs = getTabs(synced)
  if (tabs.length >= MAX_TABS) return synced
  let n = tabs.length + 1
  const names = new Set(tabs.map((t) => t.name.toLowerCase()))
  while (names.has(`sheet ${n}`)) n++
  const nextTab: SheetTab = {
    id: `tab-${Date.now().toString(36)}`,
    name: `Sheet ${n}`,
    cells: {},
    rows: DEFAULT_ROWS,
    cols: DEFAULT_COLS,
  }
  const nextTabs = [...tabs, nextTab]
  return fromTab(nextTabs, nextTabs.length - 1)
}

export function renameTab(sheet: SheetData, index: number, name: string): SheetData {
  const trimmed = name.trim().slice(0, 40)
  if (!trimmed) return sheet
  const synced = syncActiveTab(sheet)
  const tabs = getTabs(synced).map((tab, i) => (i === index ? { ...tab, name: trimmed } : tab))
  return fromTab(tabs, getActiveTabIndex(synced))
}

export function duplicateTab(sheet: SheetData, index: number): SheetData {
  const synced = syncActiveTab(sheet)
  const tabs = getTabs(synced)
  if (tabs.length >= MAX_TABS || !tabs[index]) return synced
  const src = tabs[index]
  const copy: SheetTab = {
    ...src,
    id: `tab-${Date.now().toString(36)}`,
    name: `${src.name} copy`.slice(0, 40),
    cells: { ...src.cells },
    ...(src.sizes ? { sizes: { ...src.sizes } } : {}),
    ...(src.styles ? { styles: { ...src.styles } } : {}),
    ...(src.charts ? { charts: src.charts.map((c) => ({ ...c, id: `${c.id}-${Date.now().toString(36)}` })) } : {}),
  }
  const nextTabs = [...tabs.slice(0, index + 1), copy, ...tabs.slice(index + 1)]
  return fromTab(nextTabs, index + 1)
}

export function deleteTab(sheet: SheetData, index: number): SheetData {
  const synced = syncActiveTab(sheet)
  const tabs = getTabs(synced)
  if (tabs.length <= 1 || !tabs[index]) return synced
  const nextTabs = tabs.filter((_, i) => i !== index)
  const active = Math.min(getActiveTabIndex(synced), nextTabs.length - 1)
  return fromTab(nextTabs, active)
}

export function setCell(sheet: SheetData, address: string, value: string): SheetData {
  const cells = { ...sheet.cells }
  if (value.trim() === '') delete cells[address]
  else cells[address] = value
  return syncActiveTab({ ...sheet, cells })
}

export function clearRange(sheet: SheetData, range: CellRange): SheetData {
  const cells = { ...sheet.cells }
  for (let r = range.top; r <= range.bottom; r++) {
    for (let c = range.left; c <= range.right; c++) {
      delete cells[`${columnLabel(c)}${r + 1}`]
    }
  }
  return syncActiveTab({ ...sheet, cells })
}

export function setRangeStyle(sheet: SheetData, range: CellRange, patch: Partial<CellStyle>): SheetData {
  const styles: Record<string, CellStyle> = { ...sheet.styles }
  for (let r = range.top; r <= range.bottom; r++) {
    for (let c = range.left; c <= range.right; c++) {
      const addr = `${columnLabel(c)}${r + 1}`
      const merged: CellStyle = { ...(styles[addr] ?? {}), ...patch }
      // Drop falsy / default entries so stored sheet JSON stays compact
      if (!merged.b) delete merged.b
      if (!merged.i) delete merged.i
      if (!merged.u) delete merged.u
      if (!merged.s) delete merged.s
      if (!merged.fg) delete merged.fg
      if (!merged.bg) delete merged.bg
      if (!merged.align) delete merged.align
      if (!merged.fmt || merged.fmt === 'general') delete merged.fmt
      if (merged.dec === undefined) delete merged.dec
      if (Object.keys(merged).length) styles[addr] = merged
      else delete styles[addr]
    }
  }
  const next: SheetData = { ...sheet }
  if (Object.keys(styles).length) next.styles = styles
  else delete next.styles
  return syncActiveTab(next)
}

export function setFreeze(sheet: SheetData, freezeRows: number, freezeCols: number): SheetData {
  const next: SheetData = { ...sheet }
  const r = clamp(freezeRows, 0, Math.min(10, sheet.rows - 1), 0)
  const c = clamp(freezeCols, 0, Math.min(5, sheet.cols - 1), 0)
  if (r) next.freezeRows = r
  else delete next.freezeRows
  if (c) next.freezeCols = c
  else delete next.freezeCols
  return syncActiveTab(next)
}

/** Sort rows inside a range (or all populated rows if single cell) by the anchor column. */
export function sortRange(sheet: SheetData, range: CellRange, keyCol: number, direction: 'asc' | 'desc'): SheetData {
  const computed = computeSheet(sheet.cells, sheetsByName(sheet))
  const single = range.top === range.bottom && range.left === range.right
  const startRow = single ? 0 : range.top
  const endRow = single ? sheet.rows - 1 : range.bottom
  const startCol = single ? 0 : range.left
  const endCol = single ? sheet.cols - 1 : range.right

  interface RowEntry {
    sortKey: CellValue
    empty: boolean
    cells: Array<string | undefined>
    styles: Array<CellStyle | undefined>
  }

  const rows: RowEntry[] = []
  for (let r = startRow; r <= endRow; r++) {
    const rowCells: Array<string | undefined> = []
    const rowStyles: Array<CellStyle | undefined> = []
    let hasValue = false
    for (let c = startCol; c <= endCol; c++) {
      const addr = `${columnLabel(c)}${r + 1}`
      const v = sheet.cells[addr]
      if (v !== undefined && v !== '') hasValue = true
      rowCells.push(v)
      rowStyles.push(sheet.styles?.[addr])
    }
    const keyAddr = `${columnLabel(keyCol)}${r + 1}`
    rows.push({
      sortKey: computed[keyAddr] ?? null,
      empty: !hasValue,
      cells: rowCells,
      styles: rowStyles,
    })
  }

  // Keep empty rows at the bottom (Excel/Sheets behavior).
  const filled = rows.filter((r) => !r.empty)
  const blanks = rows.filter((r) => r.empty)
  const mul = direction === 'asc' ? 1 : -1
  filled.sort((a, b) => {
    const ka = a.sortKey
    const kb = b.sortKey
    if (ka === null && kb === null) return 0
    if (ka === null) return 1
    if (kb === null) return -1
    if (typeof ka === 'number' && typeof kb === 'number') return (ka - kb) * mul
    return String(ka).localeCompare(String(kb), undefined, { numeric: true, sensitivity: 'base' }) * mul
  })

  const ordered = [...filled, ...blanks]
  const cells = { ...sheet.cells }
  const styles: Record<string, CellStyle> = { ...sheet.styles }
  ordered.forEach((entry, offset) => {
    const r = startRow + offset
    for (let c = startCol; c <= endCol; c++) {
      const addr = `${columnLabel(c)}${r + 1}`
      const val = entry.cells[c - startCol]
      const st = entry.styles[c - startCol]
      if (val !== undefined && val !== '') cells[addr] = val
      else delete cells[addr]
      if (st) styles[addr] = st
      else delete styles[addr]
    }
  })

  const next: SheetData = { ...sheet, cells }
  if (Object.keys(styles).length) next.styles = styles
  else delete next.styles
  return syncActiveTab(next)
}

export function addChart(sheet: SheetData, chart: SheetChart): SheetData {
  const charts = [...(sheet.charts ?? []), chart].slice(0, 10)
  return syncActiveTab({ ...sheet, charts })
}

export function updateChart(sheet: SheetData, id: string, patch: Partial<Omit<SheetChart, 'id'>>): SheetData {
  const charts = (sheet.charts ?? []).map((c) => (c.id === id ? { ...c, ...patch } : c))
  return syncActiveTab({ ...sheet, charts })
}

export function deleteChart(sheet: SheetData, id: string): SheetData {
  const charts = (sheet.charts ?? []).filter((c) => c.id !== id)
  const next: SheetData = { ...sheet }
  if (charts.length) next.charts = charts
  else delete next.charts
  return syncActiveTab(next)
}

export const addRow = (sheet: SheetData): SheetData =>
  syncActiveTab({ ...sheet, rows: Math.min(sheet.rows + 1, MAX_ROWS) })

export const addColumn = (sheet: SheetData): SheetData =>
  syncActiveTab({ ...sheet, cols: Math.min(sheet.cols + 1, MAX_COLS) })

/** Format a computed cell value according to its style's number format. */
export function formatCellValue(value: CellValue, style?: CellStyle): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  if (isFormulaError(value)) return value
  if (typeof value === 'number') {
    const fmt = style?.fmt ?? 'general'
    const dec = style?.dec ?? (fmt === 'currency' || fmt === 'number' ? 2 : fmt === 'percent' ? 1 : undefined)
    if (fmt === 'currency') {
      return value.toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: dec ?? 2,
        maximumFractionDigits: dec ?? 2,
      })
    }
    if (fmt === 'percent') {
      return `${(value * 100).toFixed(dec ?? 1)}%`
    }
    if (fmt === 'number') {
      return value.toLocaleString('en-US', {
        minimumFractionDigits: dec ?? 2,
        maximumFractionDigits: dec ?? 2,
      })
    }
    if (fmt === 'date') {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86_400_000)
      if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10)
    }
    if (dec !== undefined) return value.toFixed(dec)
    return String(value)
  }
  return String(value)
}

/** Flatten a sheet into plain rich-editor HTML (never Markdown) when converting back to a pad. */
export function sheetToHtml(sheet: SheetData): string {
  const computed = computeSheet(sheet.cells, sheetsByName(sheet))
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

export interface ChartDataset {
  labels: string[]
  series: Array<{ name: string; values: number[] }>
}

/** Extract labels and numeric series from a range like `A1:C5`. */
export function extractChartData(range: string, computed: Record<string, CellValue>): ChartDataset {
  const [rawFrom, rawTo] = range.split(':')
  const a = parseCellRef(rawFrom ?? '')
  const b = parseCellRef(rawTo ?? rawFrom ?? '')
  if (!a || !b) return { labels: [], series: [] }

  const top = Math.min(a.row, b.row)
  const bottom = Math.max(a.row, b.row)
  const left = Math.min(a.col, b.col)
  const right = Math.max(a.col, b.col)
  const numCols = right - left + 1
  const numRows = bottom - top + 1

  const val = (r: number, c: number) => computed[`${columnLabel(c)}${r + 1}`] ?? null

  if (numCols === 1) {
    const startRow = numRows > 1 && typeof val(top, left) === 'string' ? top + 1 : top
    const name = startRow > top ? String(val(top, left)) : columnLabel(left)
    const labels: string[] = []
    const values: number[] = []
    for (let r = startRow; r <= bottom; r++) {
      const v = val(r, left)
      labels.push(`${columnLabel(left)}${r + 1}`)
      values.push(typeof v === 'number' ? v : 0)
    }
    return { labels, series: [{ name, values }] }
  }

  const hasHeader =
    numRows > 1 &&
    Array.from({ length: numCols - 1 }, (_, i) => val(top, left + 1 + i)).every((v) => typeof v === 'string')
  const startRow = hasHeader ? top + 1 : top
  const labels: string[] = []
  for (let r = startRow; r <= bottom; r++) {
    const label = val(r, left)
    labels.push(label === null || label === '' ? `Row ${r + 1}` : String(label))
  }
  const series = Array.from({ length: numCols - 1 }, (_, i) => {
    const col = left + 1 + i
    const header = hasHeader ? String(val(top, col) ?? '') : columnLabel(col)
    const values: number[] = []
    for (let r = startRow; r <= bottom; r++) {
      const v = val(r, col)
      values.push(typeof v === 'number' ? v : 0)
    }
    return { name: header || columnLabel(col), values }
  })
  return { labels, series }
}
