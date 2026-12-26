import { describe, expect, it } from 'vitest'
import { computeSheet } from '@/lib/formula'
import { addTab, emptySheet, extractChartData, renameTab, setCell, setRangeStyle, switchTab } from '@/lib/sheet'
import {
  gridToSheetData,
  parseClipboardGrid,
  parseDelimitedText,
  rangeToHtml,
  rangeToTsv,
  sheetToCsv,
  sheetToXlsxBytes,
  xlsxBytesToSheet,
} from '@/lib/sheet-io'

describe('sheet-io', () => {
  it('exports and parses CSV with quoted commas and formulas evaluated', () => {
    let sheet = emptySheet()
    sheet = setCell(sheet, 'A1', 'Item, Name')
    sheet = setCell(sheet, 'B1', '10')
    sheet = setCell(sheet, 'B2', '=B1*2')
    const csv = sheetToCsv(sheet)
    expect(csv).toBe('"Item, Name",10\r\n,20')

    const parsed = parseDelimitedText(csv)
    expect(parsed).toEqual([['Item, Name', '10'], ['', '20']])
    expect(gridToSheetData(parsed).cells).toEqual({ A1: 'Item, Name', B1: '10', B2: '20' })
  })

  it('roundtrips multi-tab workbooks via .xlsx preserving formulas and tabs', () => {
    let sheet = setCell(setCell(emptySheet(), 'A1', 'Revenue'), 'B1', '100')
    sheet = setCell(sheet, 'B2', '=B1*2')
    sheet = addTab(sheet)
    sheet = renameTab(sheet, 1, 'Summary')
    sheet = setCell(sheet, 'A1', '=SUM(1,2,3)')
    sheet = switchTab(sheet, 0)

    const bytes = sheetToXlsxBytes(sheet)
    const restored = xlsxBytesToSheet(bytes)
    expect(restored.tabs?.length).toBe(2)
    expect(restored.tabs?.[0].name).toBe('Sheet 1')
    expect(restored.tabs?.[1].name).toBe('Summary')
    expect(restored.cells.A1).toBe('Revenue')
    expect(restored.cells.B2).toBe('=B1*2')
    expect(restored.tabs?.[1].cells.A1).toBe('=SUM(1,2,3)')
  })

  it('serializes range clipboard TSV/HTML and parses pasted grids', () => {
    let sheet = setCell(setCell(emptySheet(), 'A1', '10'), 'B1', '20')
    sheet = setRangeStyle(sheet, { top: 0, left: 0, bottom: 0, right: 0 }, { b: true, fmt: 'currency', dec: 0 })
    const computed = computeSheet(sheet.cells)
    const range = { top: 0, left: 0, bottom: 0, right: 1 }

    expect(rangeToTsv(sheet, computed, range)).toBe('$10\t20')
    expect(rangeToHtml(sheet, computed, range)).toContain('font-weight:700')
    expect(parseClipboardGrid('a\tb\nc\td\n')).toEqual([['a', 'b'], ['c', 'd']])
  })

  it('extracts chart labels and series from a computed range', () => {
    const computed = computeSheet({
      A1: 'Month',
      B1: 'Sales',
      A2: 'Jan',
      B2: '10',
      A3: 'Feb',
      B3: '=B2*3',
    })
    const data = extractChartData('A1:B3', computed)
    expect(data.labels).toEqual(['Jan', 'Feb'])
    expect(data.series).toEqual([{ name: 'Sales', values: [10, 30] }])
  })
})
