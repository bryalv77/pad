import { describe, expect, it } from 'vitest'
import {
  addressOf,
  clampPos,
  extendRange,
  inRange,
  isSingleCell,
  jumpEdge,
  lastUsedCell,
  posOf,
  rangeAddresses,
  rangeBetween,
  rangeEdges,
  rangeLabel,
  rangeSize,
  singleRange,
  stepInSelection,
} from '@/lib/sheet-selection'

const pos = (row: number, col: number) => ({ row, col })

describe('sheet selection', () => {
  it('converts between addresses and positions', () => {
    expect(posOf('A1')).toEqual(pos(0, 0))
    expect(posOf('C4')).toEqual(pos(3, 2))
    expect(addressOf(pos(2, 2))).toBe('C3')
    expect(posOf('AA27')).toEqual(pos(26, 26))
  })

  it('builds a range from two corners in any order', () => {
    expect(rangeBetween(pos(2, 2), pos(0, 0))).toEqual({ top: 0, left: 0, bottom: 2, right: 2 })
    expect(rangeBetween(pos(0, 0), pos(2, 2))).toEqual({ top: 0, left: 0, bottom: 2, right: 2 })
    expect(singleRange(pos(1, 1))).toEqual({ top: 1, left: 1, bottom: 1, right: 1 })
  })

  it('lists the addresses of a range row by row and names it', () => {
    const range = rangeBetween(pos(0, 0), pos(1, 1))
    expect(rangeAddresses(range)).toEqual(['A1', 'B1', 'A2', 'B2'])
    expect(rangeSize(range)).toBe(4)
    expect(rangeLabel(range)).toBe('A1:B2')
    expect(rangeLabel(singleRange(pos(0, 0)))).toBe('A1')
    expect(isSingleCell(range)).toBe(false)
    expect(inRange(range, pos(1, 0))).toBe(true)
    expect(inRange(range, pos(2, 0))).toBe(false)
  })

  it('clamps positions to the grid', () => {
    expect(clampPos(pos(-3, 9), 20, 8)).toEqual(pos(0, 7))
  })

  it('extends and shrinks a range away from the active cell with Shift+Arrow', () => {
    const anchor = pos(0, 0)
    let range = singleRange(anchor)
    range = extendRange(range, anchor, pos(1, 0), 20, 8)
    range = extendRange(range, anchor, pos(1, 0), 20, 8)
    range = extendRange(range, anchor, pos(0, 1), 20, 8)
    expect(rangeLabel(range)).toBe('A1:B3')

    // Back toward the active cell shrinks it, and never crosses it.
    range = extendRange(range, anchor, pos(-1, 0), 20, 8)
    expect(rangeLabel(range)).toBe('A1:B2')
    range = extendRange(range, anchor, pos(-1, 0), 20, 8)
    range = extendRange(range, anchor, pos(-1, 0), 20, 8)
    expect(rangeLabel(range)).toBe('A1:B1')
  })

  it('extends from whichever corner is active', () => {
    // Active at the bottom-right: only the opposite corner ever moves.
    const anchor = pos(2, 2)
    const range = rangeBetween(anchor, pos(1, 1))
    expect(rangeLabel(extendRange(range, anchor, pos(-1, 0), 20, 8))).toBe('B1:C3')
    expect(rangeLabel(extendRange(range, anchor, pos(-1, -1), 20, 8))).toBe('A1:C3')
    expect(rangeLabel(extendRange(range, anchor, pos(1, 0), 20, 8))).toBe('B3:C3')
  })

  it('extends in the arrow direction when the active cell sits inside the range', () => {
    const anchor = pos(1, 1)
    const range = rangeBetween(pos(0, 0), pos(2, 2))
    expect(rangeLabel(extendRange(range, anchor, pos(1, 0), 20, 8))).toBe('A1:C4')
    expect(rangeLabel(extendRange(range, anchor, pos(-1, 0), 20, 8))).toBe('A1:C3')
  })

  it('names the outer edges of a range at a cell', () => {
    const range = rangeBetween(pos(0, 0), pos(2, 2))
    expect(rangeEdges(range, pos(0, 1))).toEqual(['top'])
    expect(rangeEdges(range, pos(1, 0))).toEqual(['left'])
    expect(rangeEdges(range, pos(2, 2))).toEqual(['bottom', 'right'])
    expect(rangeEdges(range, pos(1, 1))).toEqual([])
  })

  it('stops at the grid edge', () => {
    const anchor = pos(0, 0)
    expect(rangeLabel(extendRange(singleRange(anchor), anchor, pos(-1, 0), 20, 8))).toBe('A1')
    expect(rangeLabel(extendRange(singleRange(anchor), anchor, pos(0, 10), 20, 8))).toBe('A1:H1')
  })

  it('steps through a selection column by column with Enter, wrapping at the end', () => {
    const range = rangeBetween(pos(0, 0), pos(1, 1))
    expect(stepInSelection(pos(0, 0), range, 'down')).toEqual(pos(1, 0))
    expect(stepInSelection(pos(1, 0), range, 'down')).toEqual(pos(0, 1))
    expect(stepInSelection(pos(1, 1), range, 'down')).toEqual(pos(0, 0))
    expect(stepInSelection(pos(0, 0), range, 'up')).toEqual(pos(1, 1))
  })

  it('steps through a selection row by row with Tab, wrapping at the end', () => {
    const range = rangeBetween(pos(0, 0), pos(1, 1))
    expect(stepInSelection(pos(0, 0), range, 'right')).toEqual(pos(0, 1))
    expect(stepInSelection(pos(0, 1), range, 'right')).toEqual(pos(1, 0))
    expect(stepInSelection(pos(1, 1), range, 'right')).toEqual(pos(0, 0))
    expect(stepInSelection(pos(0, 0), range, 'left')).toEqual(pos(1, 1))
  })

  it('jumps to the edge of the data with Ctrl+Arrow', () => {
    const cells = { A1: '1', A2: '2', A5: '5', B4: 'x', C1: 'c' }
    // From inside a block: to its last filled cell.
    expect(addressOf(jumpEdge(cells, pos(0, 0), pos(1, 0), 20, 8))).toBe('A2')
    // From a blank cell: to the next filled cell.
    expect(addressOf(jumpEdge(cells, pos(5, 0), pos(-1, 0), 20, 8))).toBe('A5')
    // Nothing ahead: the grid edge.
    expect(addressOf(jumpEdge(cells, pos(4, 0), pos(1, 0), 20, 8))).toBe('A20')
    expect(addressOf(jumpEdge(cells, pos(0, 2), pos(0, 1), 20, 8))).toBe('H1')
  })

  it('finds the last used cell', () => {
    expect(addressOf(lastUsedCell({ B3: 'x', D2: 'y' }, 20, 8))).toBe('D3')
    expect(addressOf(lastUsedCell({}, 20, 8))).toBe('A1')
  })
})
