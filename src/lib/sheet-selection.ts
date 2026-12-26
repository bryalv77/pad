import { columnLabel, parseCellRef } from '@/lib/formula'

/** Zero-based grid position. */
export interface CellPos {
  row: number
  col: number
}

/** Inclusive, zero-based rectangular range of cells. */
export interface CellRange {
  top: number
  left: number
  bottom: number
  right: number
}

export type RangeEdge = 'top' | 'left' | 'bottom' | 'right'

export type StepDirection = 'up' | 'down' | 'left' | 'right'

/** `A1` -> { row: 0, col: 0 } (zero-based internally). */
export function posOf(address: string): CellPos {
  const { row, col } = parseCellRef(address)!
  return { row, col }
}

export const addressOf = (pos: CellPos): string => `${columnLabel(pos.col)}${pos.row + 1}`

export const singleRange = (pos: CellPos): CellRange => ({ top: pos.row, left: pos.col, bottom: pos.row, right: pos.col })

/** The smallest range covering both positions, given in any order. */
export function rangeBetween(a: CellPos, b: CellPos): CellRange {
  return {
    top: Math.min(a.row, b.row),
    left: Math.min(a.col, b.col),
    bottom: Math.max(a.row, b.row),
    right: Math.max(a.col, b.col),
  }
}

export const isSingleCell = (range: CellRange): boolean => range.top === range.bottom && range.left === range.right

export const rangeSize = (range: CellRange): number => (range.bottom - range.top + 1) * (range.right - range.left + 1)

export const inRange = (range: CellRange, pos: CellPos): boolean =>
  pos.row >= range.top && pos.row <= range.bottom && pos.col >= range.left && pos.col <= range.right

/** `A1` for one cell, `A1:C3` for more. */
export const rangeLabel = (range: CellRange): string =>
  isSingleCell(range) ? addressOf({ row: range.top, col: range.left }) : `${addressOf({ row: range.top, col: range.left })}:${addressOf({ row: range.bottom, col: range.right })}`

/** Every address in the range, row by row. */
export function rangeAddresses(range: CellRange): string[] {
  const addresses: string[] = []
  for (let row = range.top; row <= range.bottom; row++) {
    for (let col = range.left; col <= range.right; col++) addresses.push(`${columnLabel(col)}${row + 1}`)
  }
  return addresses
}

/** The sides of the range that this cell touches. */
export function rangeEdges(range: CellRange, pos: CellPos): RangeEdge[] {
  const edges: RangeEdge[] = []
  if (pos.row === range.top) edges.push('top')
  if (pos.col === range.left) edges.push('left')
  if (pos.row === range.bottom) edges.push('bottom')
  if (pos.col === range.right) edges.push('right')
  return edges
}

export const clampPos = (pos: CellPos, rows: number, cols: number): CellPos => ({
  row: Math.max(0, Math.min(rows - 1, pos.row)),
  col: Math.max(0, Math.min(cols - 1, pos.col)),
})

/** Shift+Arrow per axis: moves the edge opposite the active cell (or the one in the arrow's direction when the active cell sits inside), never past it. */
function shiftAxis(lo: number, hi: number, active: number, delta: number, limit: number) {
  let nextLo = lo
  let nextHi = hi
  if (active === lo || (active !== hi && delta > 0)) nextHi = Math.max(active, Math.min(limit - 1, hi + delta))
  else if (active === hi || delta < 0) nextLo = Math.min(active, Math.max(0, lo + delta))
  return [nextLo, nextHi] as const
}

/** Shift+Arrow: moves the edge opposite the active cell, so the range extends or shrinks but never crosses it. */
export function extendRange(range: CellRange, anchor: CellPos, delta: CellPos, rows: number, cols: number): CellRange {
  const [top, bottom] = shiftAxis(range.top, range.bottom, anchor.row, delta.row, rows)
  const [left, right] = shiftAxis(range.left, range.right, anchor.col, delta.col, cols)
  return { top, left, bottom, right }
}

/** Enter and Tab inside a selection: down walks column by column, right walks row by row, and both wrap around. */
export function stepInSelection(pos: CellPos, range: CellRange, direction: StepDirection): CellPos {
  if (isSingleCell(range) || !inRange(range, pos)) return pos
  const vertical = direction === 'down' || direction === 'up'
  const forward = direction === 'down' || direction === 'right'
  const major = vertical ? pos.row - range.top : pos.col - range.left
  const minor = vertical ? pos.col - range.left : pos.row - range.top
  const majorLength = (vertical ? range.bottom - range.top : range.right - range.left) + 1
  const total = rangeSize(range)
  const index = minor * majorLength + major
  const next = ((forward ? index + 1 : index - 1) + total) % total
  const nextMajor = next % majorLength
  const nextMinor = Math.floor(next / majorLength)
  return vertical ? { row: range.top + nextMajor, col: range.left + nextMinor } : { row: range.top + nextMinor, col: range.left + nextMajor }
}

/** Ctrl+Arrow: to the last filled cell of the current block, or across blanks to the next filled cell or the grid edge. */
export function jumpEdge(cells: Record<string, string>, pos: CellPos, delta: CellPos, rows: number, cols: number): CellPos {
  const inside = (p: CellPos) => p.row >= 0 && p.row < rows && p.col >= 0 && p.col < cols
  const filled = (p: CellPos) => (cells[addressOf(p)] ?? '') !== ''
  const step = (p: CellPos): CellPos => ({ row: p.row + delta.row, col: p.col + delta.col })
  let cur = pos
  if (filled(cur)) {
    while (inside(step(cur)) && filled(step(cur))) cur = step(cur)
    if (cur !== pos) return cur
  }
  while (inside(step(cur))) {
    cur = step(cur)
    if (filled(cur)) break
  }
  return cur
}

/** Bottom-right corner of the data, for Ctrl+End. */
export function lastUsedCell(cells: Record<string, string>, rows: number, cols: number): CellPos {
  let last = { row: 0, col: 0 }
  for (const address of Object.keys(cells)) {
    const parsed = parseCellRef(address)
    if (parsed) last = { row: Math.max(last.row, parsed.row), col: Math.max(last.col, parsed.col) }
  }
  return clampPos(last, rows, cols)
}
