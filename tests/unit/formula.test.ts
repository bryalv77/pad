import { describe, expect, it } from 'vitest'
import {
  canInsertCellRef,
  columnLabel,
  computeSheet,
  evaluateCell,
  extractFormulaRefs,
  formatRangeRef,
  parseCellRef,
} from '@/lib/formula'

const evalWith = (input: string, cells: Record<string, string> = { 'A1': input }) =>
  evaluateCell('A1', { ...cells, A1: input })

describe('cell addresses', () => {
  it('generates column labels beyond Z', () => {
    expect(columnLabel(0)).toBe('A')
    expect(columnLabel(25)).toBe('Z')
    expect(columnLabel(26)).toBe('AA')
    expect(columnLabel(27)).toBe('AB')
  })

  it('parses references and rejects invalid ones', () => {
    expect(parseCellRef('A1')).toEqual({ row: 0, col: 0 })
    expect(parseCellRef('B3')).toEqual({ row: 2, col: 1 })
    expect(parseCellRef('AA10')).toEqual({ row: 9, col: 26 })
    expect(parseCellRef('A0')).toBeNull()
    expect(parseCellRef('1A')).toBeNull()
    expect(parseCellRef('')).toBeNull()
  })
})

describe('evaluateCell', () => {
  it('reads plain numbers, text and blanks', () => {
    expect(evalWith('42')).toBe(42)
    expect(evalWith('3.5')).toBe(3.5)
    expect(evalWith('hello')).toBe('hello')
    expect(evalWith('')).toBeNull()
  })

  it('evaluates arithmetic with precedence and parentheses', () => {
    expect(evalWith('=1+2*3')).toBe(7)
    expect(evalWith('=(1+2)*3')).toBe(9)
    expect(evalWith('=10/4')).toBe(2.5)
    expect(evalWith('=7-2-1')).toBe(4)
    expect(evalWith('=-5')).toBe(-5)
  })

  it('resolves cell references', () => {
    expect(evaluateCell('B1', { A1: '4', B1: '=A1+2' })).toBe(6)
    expect(evaluateCell('B1', { A1: 'hi', B1: '=A1' })).toBe('hi')
  })

  it('supports SUM, AVERAGE, MIN, MAX and COUNT over ranges', () => {
    const cells = { A1: '10', A2: '5', A3: 'hi', B1: '=SUM(A1:A3)', B2: '=AVERAGE(A1:A3)', B3: '=MIN(A1:A3)', B4: '=MAX(A1:A3)', B5: '=COUNT(A1:A3)' }
    expect(evaluateCell('B1', cells)).toBe(15)
    expect(evaluateCell('B2', cells)).toBe(7.5)
    expect(evaluateCell('B3', cells)).toBe(5)
    expect(evaluateCell('B4', cells)).toBe(10)
    expect(evaluateCell('B5', cells)).toBe(2)
  })

  it('combines ranges with arithmetic', () => {
    const cells = { A1: '2', A2: '4', B1: '=SUM(A1:A2)/COUNT(A1:A2)' }
    expect(evaluateCell('B1', cells)).toBe(3)
  })

  it('returns spreadsheet-style errors', () => {
    expect(evalWith('=1/0')).toBe('#DIV/0!')
    expect(evalWith('=FOO(1)')).toBe('#NAME?')
    expect(evalWith('=ZZZ+1')).toBe('#REF!')
    expect(evalWith('=A1', { A1: '=B1', B1: '=A1' })).toBe('#CYCLE!')
  })

  it('propagates an error from a referenced cell', () => {
    expect(evaluateCell('B1', { A1: '=1/0', B1: '=A1+2' })).toBe('#DIV/0!')
  })
})

describe('computeSheet', () => {
  it('evaluates a formula that depends on another formula', () => {
    const cells = { A1: '10', A2: '=A1*2', A3: '=SUM(A1:A2)' }
    expect(computeSheet(cells)).toEqual({ A1: 10, A2: 20, A3: 30 })
  })
})

describe('formula point-mode helpers', () => {
  it('detects when a cell reference can be inserted at the caret', () => {
    expect(canInsertCellRef('=', 1)).toBe(true)
    expect(canInsertCellRef('=A1+', 4)).toBe(true)
    expect(canInsertCellRef('=A1 + ', 6)).toBe(true)
    expect(canInsertCellRef('=SUM(', 5)).toBe(true)
    expect(canInsertCellRef('=SUM(A1,', 8)).toBe(true)
    expect(canInsertCellRef('=SUM(A1:', 8)).toBe(true)
    expect(canInsertCellRef('=A1', 3)).toBe(false)
    expect(canInsertCellRef('=A1', 0)).toBe(false)
    expect(canInsertCellRef('hello', 5)).toBe(false)
  })

  it('normalizes single cells and ranges', () => {
    expect(formatRangeRef('A1', 'A1')).toBe('A1')
    expect(formatRangeRef('A1', 'B3')).toBe('A1:B3')
    expect(formatRangeRef('B3', 'A1')).toBe('A1:B3')
    expect(formatRangeRef('C1', 'A3')).toBe('A1:C3')
  })

  it('extracts cell references and ranges without matching function names', () => {
    expect(extractFormulaRefs('=SUM(A1:A3)+B2')).toEqual([
      { from: 'A1', to: 'A3' },
      { from: 'B2', to: 'B2' },
    ])
    expect(extractFormulaRefs('plain text')).toEqual([])
  })
})
