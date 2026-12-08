import { describe, expect, it } from 'vitest'
import { addColumn, addRow, emptySheet, normalizeSheet, setCell, sheetToHtml, textToSheet } from '@/lib/sheet'

describe('sheet model', () => {
  it('creates a default empty sheet', () => {
    expect(emptySheet()).toEqual({ cells: {}, rows: 20, cols: 8 })
  })

  it('normalizes corrupt stored data', () => {
    const sheet = normalizeSheet({ cells: { A1: 5, B2: null }, rows: 9999, cols: -3 })
    expect(sheet.rows).toBeLessThanOrEqual(200)
    expect(sheet.cols).toBeGreaterThanOrEqual(1)
    expect(sheet.cells.A1).toBe('5')
    expect(sheet.cells.B2).toBeUndefined()
  })

  it('sets and clears cells', () => {
    const sheet = setCell(emptySheet(), 'B2', '=SUM(A1:A3)')
    expect(sheet.cells.B2).toBe('=SUM(A1:A3)')
    expect(setCell(sheet, 'B2', '').cells.B2).toBeUndefined()
  })

  it('grows the grid', () => {
    const sheet = emptySheet()
    expect(addRow(sheet).rows).toBe(21)
    expect(addColumn(sheet).cols).toBe(9)
  })

  it('converts a sheet to plain text values when switching to a pad', () => {
    const sheet = setCell(setCell(emptySheet(), 'A1', 'Item'), 'B1', '10')
    const html = sheetToHtml(sheet)
    expect(html).toBe('<p>Item</p><p>10</p>')
    expect(html).not.toContain('A1')
    expect(html).not.toMatch(/^#|^-|\*\*/)
  })

  it('converts pad text into sheet cells, one line per row', () => {
    const sheet = textToSheet('first\nsecond\nthird')
    expect(sheet.cells.A1).toBe('first')
    expect(sheet.cells.A2).toBe('second')
    expect(sheet.cells.A3).toBe('third')
  })

  it('keeps valid column and row sizes and drops the rest', () => {
    expect(normalizeSheet({ sizes: { A: 5000, r2: 40, B: 'wide', junk: 50 } }).sizes).toEqual({ A: 800, r2: 40 })
    expect(normalizeSheet({})).not.toHaveProperty('sizes')
  })
})
