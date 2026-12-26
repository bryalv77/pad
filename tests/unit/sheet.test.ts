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

  it('formats numbers, sorts ranges, manages styles, freeze, charts and tabs', async () => {
    const mod = await import('@/lib/sheet')
    let s = mod.emptySheet()
    s = mod.setCell(mod.setCell(mod.setCell(s, 'A1', '30'), 'A2', '10'), 'A3', '20')
    s = mod.setRangeStyle(s, { top: 0, left: 0, bottom: 2, right: 0 }, { b: true, fmt: 'currency', dec: 2 })
    expect(mod.formatCellValue(1234.5, s.styles?.A1)).toBe('$1,234.50')
    expect(mod.formatCellValue(0.256, { fmt: 'percent', dec: 1 })).toBe('25.6%')

    s = mod.sortRange(s, { top: 0, left: 0, bottom: 2, right: 0 }, 0, 'asc')
    expect([s.cells.A1, s.cells.A2, s.cells.A3]).toEqual(['10', '20', '30'])

    s = mod.setFreeze(s, 1, 1)
    expect(s.freezeRows).toBe(1)
    expect(s.freezeCols).toBe(1)

    s = mod.addChart(s, { id: 'c1', type: 'bar', range: 'A1:A3', title: 'Numbers' })
    expect(s.charts?.length).toBe(1)

    s = mod.addTab(s)
    expect(s.tabs?.length).toBe(2)
    s = mod.renameTab(s, 1, 'Totals')
    expect(s.tabs?.[1].name).toBe('Totals')
    s = mod.duplicateTab(s, 1)
    expect(s.tabs?.length).toBe(3)
    s = mod.deleteTab(s, 2)
    expect(s.tabs?.length).toBe(2)

    const roundtripped = mod.normalizeSheet(s)
    expect(roundtripped.tabs?.length).toBe(2)
    expect(roundtripped.tabs?.[0].charts?.[0].id).toBe('c1')
  })
})
