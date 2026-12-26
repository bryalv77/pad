import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { downloadBlob } from '@/lib/doc-io'
import { columnLabel, computeSheet, parseCellRef, type CellValue } from '@/lib/formula'
import {
  DEFAULT_COLS,
  DEFAULT_ROWS,
  formatCellValue,
  getTabs,
  MAX_COLS,
  MAX_ROWS,
  MAX_TABS,
  normalizeSheet,
  sheetsByName,
  syncActiveTab,
  type SheetData,
  type SheetTab,
} from '@/lib/sheet'
import type { CellRange } from '@/lib/sheet-selection'

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

/** Serialize the active sheet to RFC 4180 CSV (evaluated values). */
export function sheetToCsv(sheet: SheetData): string {
  const computed = computeSheet(sheet.cells, sheetsByName(sheet))
  let maxRow = -1
  let maxCol = -1
  for (const addr of Object.keys(sheet.cells)) {
    const pos = parseCellRef(addr)
    if (!pos) continue
    maxRow = Math.max(maxRow, pos.row)
    maxCol = Math.max(maxCol, pos.col)
  }
  if (maxRow < 0) return ''
  const lines: string[] = []
  for (let r = 0; r <= maxRow; r++) {
    const cols: string[] = []
    for (let c = 0; c <= maxCol; c++) {
      const addr = `${columnLabel(c)}${r + 1}`
      cols.push(escapeCsvCell(formatCellValue(computed[addr] ?? null, sheet.styles?.[addr])))
    }
    lines.push(cols.join(','))
  }
  return lines.join('\r\n')
}

/** Parse CSV or TSV text into a 2D array of strings. */
export function parseDelimitedText(text: string, delimiter = ','): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(field)
      field = ''
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

export function gridToSheetData(grid: string[][]): SheetData {
  const cells: Record<string, string> = {}
  const maxRows = Math.min(grid.length, MAX_ROWS)
  let maxCols = 0
  for (let r = 0; r < maxRows; r++) {
    const cols = Math.min(grid[r].length, MAX_COLS)
    maxCols = Math.max(maxCols, cols)
    for (let c = 0; c < cols; c++) {
      const val = grid[r][c]
      if (val !== '') cells[`${columnLabel(c)}${r + 1}`] = val
    }
  }
  return {
    cells,
    rows: Math.max(DEFAULT_ROWS, Math.min(MAX_ROWS, maxRows)),
    cols: Math.max(DEFAULT_COLS, Math.min(MAX_COLS, maxCols)),
  }
}

/** Build a valid multi-sheet `.xlsx` OOXML archive using fflate. */
export function sheetToXlsxBytes(sheet: SheetData): Uint8Array {
  const synced = syncActiveTab(sheet)
  const tabs = getTabs(synced)
  const lookup = sheetsByName(synced)

  const files: Record<string, Uint8Array> = {}
  const sheetOverrides: string[] = []
  const sheetRefs: string[] = []
  const wbRels: string[] = []

  tabs.forEach((tab, idx) => {
    const num = idx + 1
    const computed = computeSheet(tab.cells, lookup)
    const rowsByNum = new Map<number, Array<{ col: number; addr: string; raw: string; val: CellValue }>>()
    for (const [addr, raw] of Object.entries(tab.cells)) {
      const pos = parseCellRef(addr)
      if (!pos) continue
      const rowNum = pos.row + 1
      const list = rowsByNum.get(rowNum) ?? []
      list.push({ col: pos.col, addr, raw, val: computed[addr] ?? null })
      rowsByNum.set(rowNum, list)
    }

    const rowXml = Array.from(rowsByNum.keys())
      .sort((a, b) => a - b)
      .map((rowNum) => {
        const items = rowsByNum.get(rowNum)!.sort((a, b) => a.col - b.col)
        const cellsXml = items
          .map(({ addr, raw, val }) => {
            if (raw.startsWith('=')) {
              const cached = typeof val === 'number' ? `<v>${val}</v>` : ''
              return `<c r="${addr}"><f>${escapeXml(raw.slice(1))}</f>${cached}</c>`
            }
            if (typeof val === 'number') {
              return `<c r="${addr}"><v>${val}</v></c>`
            }
            if (typeof val === 'boolean') {
              return `<c r="${addr}" t="b"><v>${val ? 1 : 0}</v></c>`
            }
            return `<c r="${addr}" t="inlineStr"><is><t>${escapeXml(raw)}</t></is></c>`
          })
          .join('')
        return `<row r="${rowNum}">${cellsXml}</row>`
      })
      .join('')

    const wsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      `<sheetData>${rowXml}</sheetData></worksheet>`

    files[`xl/worksheets/sheet${num}.xml`] = strToU8(wsXml)
    sheetOverrides.push(
      `<Override PartName="/xl/worksheets/sheet${num}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    sheetRefs.push(`<sheet name="${escapeXml(tab.name)}" sheetId="${num}" r:id="rId${num}"/>`)
    wbRels.push(
      `<Relationship Id="rId${num}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${num}.xml"/>`,
    )
  })

  files['[Content_Types].xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      sheetOverrides.join('') +
      '</Types>',
  )
  files['_rels/.rels'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>',
  )
  files['xl/workbook.xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      `<sheets>${sheetRefs.join('')}</sheets></workbook>`,
  )
  files['xl/_rels/workbook.xml.rels'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      wbRels.join('') +
      '</Relationships>',
  )

  return zipSync(files)
}

/** Parse a `.xlsx` archive into a multi-tab SheetData object. */
export function xlsxBytesToSheet(bytes: Uint8Array): SheetData {
  const archive = unzipSync(bytes)
  const parser = new DOMParser()

  // Parse shared strings table if present.
  const sharedStrings: string[] = []
  if (archive['xl/sharedStrings.xml']) {
    const ssDoc = parser.parseFromString(strFromU8(archive['xl/sharedStrings.xml']), 'application/xml')
    Array.from(ssDoc.getElementsByTagName('si')).forEach((si) => {
      const parts = Array.from(si.getElementsByTagName('t')).map((t) => t.textContent ?? '')
      sharedStrings.push(parts.join(''))
    })
  }

  // Resolve sheet names & targets from workbook.xml + workbook.xml.rels.
  const relTargets = new Map<string, string>()
  if (archive['xl/_rels/workbook.xml.rels']) {
    const relDoc = parser.parseFromString(strFromU8(archive['xl/_rels/workbook.xml.rels']), 'application/xml')
    Array.from(relDoc.getElementsByTagName('Relationship')).forEach((rel) => {
      const id = rel.getAttribute('Id')
      const target = rel.getAttribute('Target')
      if (id && target) relTargets.set(id, target.replace(/^\/?xl\//, '').replace(/^\//, ''))
    })
  }

  const sheetSpecs: Array<{ name: string; path: string }> = []
  if (archive['xl/workbook.xml']) {
    const wbDoc = parser.parseFromString(strFromU8(archive['xl/workbook.xml']), 'application/xml')
    Array.from(wbDoc.getElementsByTagName('sheet')).forEach((el, idx) => {
      const name = el.getAttribute('name') || `Sheet ${idx + 1}`
      const rid = el.getAttribute('r:id') || el.getAttribute('id') || ''
      const target = relTargets.get(rid) || `worksheets/sheet${idx + 1}.xml`
      sheetSpecs.push({ name, path: target.startsWith('xl/') ? target : `xl/${target}` })
    })
  }
  if (!sheetSpecs.length && archive['xl/worksheets/sheet1.xml']) {
    sheetSpecs.push({ name: 'Sheet 1', path: 'xl/worksheets/sheet1.xml' })
  }
  if (!sheetSpecs.length) throw new Error('Invalid .xlsx file (no worksheets found)')

  const tabs: SheetTab[] = []
  for (let i = 0; i < Math.min(sheetSpecs.length, MAX_TABS); i++) {
    const spec = sheetSpecs[i]
    const wsBytes = archive[spec.path]
    if (!wsBytes) continue
    const wsDoc = parser.parseFromString(strFromU8(wsBytes), 'application/xml')
    const cells: Record<string, string> = {}
    let maxRow = DEFAULT_ROWS
    let maxCol = DEFAULT_COLS
    Array.from(wsDoc.getElementsByTagName('c')).forEach((cEl) => {
      const ref = cEl.getAttribute('r')?.toUpperCase()
      if (!ref) return
      const pos = parseCellRef(ref)
      if (!pos || pos.row >= MAX_ROWS || pos.col >= MAX_COLS) return
      maxRow = Math.max(maxRow, pos.row + 1)
      maxCol = Math.max(maxCol, pos.col + 1)

      const fEl = cEl.getElementsByTagName('f')[0]
      if (fEl && fEl.textContent) {
        cells[ref] = `=${fEl.textContent}`
        return
      }
      const type = cEl.getAttribute('t')
      if (type === 'inlineStr') {
        const text = Array.from(cEl.getElementsByTagName('t'))
          .map((t) => t.textContent ?? '')
          .join('')
        if (text !== '') cells[ref] = text
        return
      }
      const vEl = cEl.getElementsByTagName('v')[0]
      if (!vEl || vEl.textContent === null) return
      const raw = vEl.textContent
      if (type === 's') {
        const str = sharedStrings[Number(raw)] ?? ''
        if (str !== '') cells[ref] = str
      } else if (type === 'b') {
        cells[ref] = raw === '1' ? 'TRUE' : 'FALSE'
      } else if (raw !== '') {
        cells[ref] = raw
      }
    })
    tabs.push({
      id: `tab-${i + 1}`,
      name: spec.name.slice(0, 40),
      cells,
      rows: Math.min(MAX_ROWS, maxRow),
      cols: Math.min(MAX_COLS, maxCol),
    })
  }

  if (!tabs.length) throw new Error('Could not read any worksheet from .xlsx')
  if (tabs.length === 1) {
    return normalizeSheet({ cells: tabs[0].cells, rows: tabs[0].rows, cols: tabs[0].cols })
  }
  return normalizeSheet({ ...tabs[0], tabs, activeTab: 0 })
}

export function exportSheetCsv(sheet: SheetData, name = 'sheet') {
  downloadBlob(new Blob([sheetToCsv(sheet)], { type: 'text/csv;charset=utf-8' }), `${name}.csv`)
}

export function exportSheetXlsx(sheet: SheetData, name = 'sheet') {
  const bytes = sheetToXlsxBytes(sheet)
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  downloadBlob(
    new Blob([copy], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${name}.xlsx`,
  )
}

export async function importSpreadsheetFile(file: File): Promise<SheetData> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const bytes = new Uint8Array(await file.arrayBuffer())
  const isZip = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b
  if (ext === 'xlsx' || isZip) {
    return xlsxBytesToSheet(bytes)
  }
  const text = new TextDecoder().decode(bytes)
  const delimiter = ext === 'tsv' ? '\t' : ','
  return gridToSheetData(parseDelimitedText(text, delimiter))
}

/** Serialize a selected range as TSV for clipboard copy. */
export function rangeToTsv(sheet: SheetData, computed: Record<string, CellValue>, range: CellRange): string {
  const rows: string[] = []
  for (let r = range.top; r <= range.bottom; r++) {
    const cols: string[] = []
    for (let c = range.left; c <= range.right; c++) {
      const addr = `${columnLabel(c)}${r + 1}`
      cols.push(formatCellValue(computed[addr] ?? null, sheet.styles?.[addr]))
    }
    rows.push(cols.join('\t'))
  }
  return rows.join('\n')
}

/** Serialize a selected range as an HTML table preserving basic styles. */
export function rangeToHtml(sheet: SheetData, computed: Record<string, CellValue>, range: CellRange): string {
  const rows: string[] = []
  for (let r = range.top; r <= range.bottom; r++) {
    const cols: string[] = []
    for (let c = range.left; c <= range.right; c++) {
      const addr = `${columnLabel(c)}${r + 1}`
      const st = sheet.styles?.[addr]
      const css: string[] = []
      if (st?.b) css.push('font-weight:700')
      if (st?.i) css.push('font-style:italic')
      if (st?.u) css.push('text-decoration:underline')
      if (st?.fg) css.push(`color:${st.fg}`)
      if (st?.bg) css.push(`background:${st.bg}`)
      if (st?.align) css.push(`text-align:${st.align}`)
      const styleAttr = css.length ? ` style="${css.join(';')}"` : ''
      const val = formatCellValue(computed[addr] ?? null, st)
      cols.push(`<td${styleAttr}>${escapeHtml(val)}</td>`)
    }
    rows.push(`<tr>${cols.join('')}</tr>`)
  }
  return `<table><tbody>${rows.join('')}</tbody></table>`
}

/** Parse pasted clipboard text (TSV/newline) into a 2D cell grid. */
export function parseClipboardGrid(text: string): string[][] {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\n$/, '')
    .split('\n')
    .map((line) => line.split('\t'))
}
