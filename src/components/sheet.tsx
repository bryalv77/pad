import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import { Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { SheetCell, type SheetCellHandlers } from '@/components/sheet-cell'
import { SheetCharts } from '@/components/sheet-charts'
import { SheetFindBar } from '@/components/sheet-find-bar'
import { SheetToolbar } from '@/components/sheet-toolbar'
import { usePointerDrag } from '@/hooks/use-pointer-drag'
import {
  canInsertCellRef,
  columnLabel,
  computeSheet,
  extractFormulaRefs,
  FORMULA_CATALOG,
  formatRangeRef,
  formulaTokenAtCaret,
  parseCellRef,
} from '@/lib/formula'
import {
  addChart,
  addColumn,
  addRow,
  addTab,
  clampSize,
  clearRange,
  DEFAULT_COL_WIDTH,
  DEFAULT_ROW_HEIGHT,
  deleteChart,
  deleteTab,
  duplicateTab,
  formatCellValue,
  getActiveTabIndex,
  getTabs,
  MAX_COLS,
  MAX_ROWS,
  MAX_TABS,
  renameTab,
  setCell,
  setFreeze,
  setRangeStyle,
  sheetsByName,
  sortRange,
  switchTab,
  syncActiveTab,
  updateChart,
  type CellStyle,
  type ChartType,
  type SheetData,
} from '@/lib/sheet'
import {
  exportSheetCsv,
  exportSheetXlsx,
  importSpreadsheetFile,
  parseClipboardGrid,
  rangeToHtml,
  rangeToTsv,
} from '@/lib/sheet-io'
import {
  addressOf,
  clampPos,
  extendRange,
  inRange as within,
  isSingleCell,
  jumpEdge,
  lastUsedCell,
  posOf,
  rangeBetween,
  rangeEdges,
  rangeLabel,
  singleRange,
  stepInSelection,
  type CellPos,
  type CellRange,
} from '@/lib/sheet-selection'

interface Props {
  sheet: SheetData
  sheetName?: string
  onChange: (sheet: SheetData) => void
}

const ROW_HEADER_WIDTH = 40
const COL_HEADER_HEIGHT = 25
const MAX_HISTORY = 50

const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}

const REF_HIGHLIGHTS = [
  'bg-blue-500/10 ring-1 ring-inset ring-blue-500',
  'bg-emerald-500/10 ring-1 ring-inset ring-emerald-500',
  'bg-purple-500/10 ring-1 ring-inset ring-purple-500',
  'bg-amber-500/10 ring-1 ring-inset ring-amber-500',
  'bg-rose-500/10 ring-1 ring-inset ring-rose-500',
]

const cellFrom = (target: EventTarget | null) =>
  (target as HTMLElement | null)?.closest<HTMLElement>('[data-address]')?.dataset.address ?? ''

const cellAt = (x: number, y: number) =>
  document.elementFromPoint?.(x, y)?.closest<HTMLElement>('[data-address]')?.dataset.address ?? ''

/**
 * Spreadsheet grid. The active cell holds focus: typing replaces its content (arrows move), and clicking it
 * again or F2 edits in place (arrows move the caret). It can also head a range of selected cells.
 */
export function Sheet({ sheet, sheetName = 'sheet', onChange }: Props) {
  // The anchor is the active cell: it takes typing and feeds the formula bar.
  const [anchor, setAnchor] = useState<CellPos>({ row: 0, col: 0 })
  // The anchor as of the latest event, for focus handlers that run before React re-renders.
  const anchorRef = useRef(anchor)
  // What is highlighted: the anchor alone, or a range it anchors.
  const [range, setRange] = useState<CellRange>(() => singleRange({ row: 0, col: 0 }))
  // The focused cell shows its raw value (formula or text); every other cell shows its result.
  const [editing, setEditing] = useState<string | null>(null)
  const [formulaBarFocused, setFormulaBarFocused] = useState(false)
  const [findState, setFindState] = useState<{ open: boolean; replace: boolean }>({ open: false, replace: false })
  const [autocompleteIdx, setAutocompleteIdx] = useState(0)
  const [autocompleteDismissed, setAutocompleteDismissed] = useState(false)
  const [historyLen, setHistoryLen] = useState({ past: 0, future: 0 })
  const pastRef = useRef<SheetData[]>([])
  const futureRef = useRef<SheetData[]>([])
  const typingSnapshotTaken = useRef(false)

  const cellInputs = useRef(new Map<string, HTMLInputElement>())
  const formulaBarRef = useRef<HTMLInputElement>(null)
  // Tracks the span of a reference just inserted by clicking/dragging/arrows so the next pick updates it (like Excel).
  const activeRefRange = useRef<{ start: number; end: number } | null>(null)
  const dragAnchor = useRef<string | null>(null)
  const pointAnchor = useRef<string | null>(null)
  const pointCursor = useRef<string | null>(null)
  const pendingCaret = useRef<{ input: HTMLInputElement; pos: number } | null>(null)
  const editMode = useRef(false)
  const resizing = useRef<{ key: string; origin: number; sizes: Record<string, number> } | null>(null)
  // The cell where the current press went down, where a drag-select starts.
  const pressOrigin = useRef('')

  const lookup = useMemo(() => sheetsByName(sheet), [sheet])
  const computed = useMemo(() => computeSheet(sheet.cells, lookup), [sheet.cells, lookup])

  const selected = addressOf(anchor)
  const selectedRaw = sheet.cells[selected] ?? ''
  const isEditingFormula = (editing !== null || formulaBarFocused) && selectedRaw.startsWith('=')

  const commitChange = useCallback(
    (next: SheetData) => {
      typingSnapshotTaken.current = false
      pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY - 1)), sheet]
      futureRef.current = []
      setHistoryLen({ past: pastRef.current.length, future: 0 })
      onChange(next)
    },
    [sheet, onChange],
  )

  /** Coalesces consecutive keystrokes in one cell edit into a single undo step. */
  const commitTyping = useCallback(
    (next: SheetData) => {
      if (!typingSnapshotTaken.current) {
        pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY - 1)), sheet]
        futureRef.current = []
        setHistoryLen({ past: pastRef.current.length, future: 0 })
        typingSnapshotTaken.current = true
      }
      onChange(next)
    },
    [sheet, onChange],
  )

  const undo = useCallback(() => {
    typingSnapshotTaken.current = false
    const prev = pastRef.current.pop()
    if (!prev) return
    futureRef.current.push(sheet)
    setHistoryLen({ past: pastRef.current.length, future: futureRef.current.length })
    onChange(prev)
  }, [sheet, onChange])

  const redo = useCallback(() => {
    typingSnapshotTaken.current = false
    const next = futureRef.current.pop()
    if (!next) return
    pastRef.current.push(sheet)
    setHistoryLen({ past: pastRef.current.length, future: futureRef.current.length })
    onChange(next)
  }, [sheet, onChange])

  // Formula autocomplete suggestions
  const autocompleteToken = useMemo(() => {
    if (!isEditingFormula || autocompleteDismissed) return null
    return formulaTokenAtCaret(selectedRaw, selectedRaw.length)
  }, [isEditingFormula, autocompleteDismissed, selectedRaw])

  const autocompleteMatches = useMemo(() => {
    if (!autocompleteToken) return []
    return FORMULA_CATALOG.filter((f) => f.name.startsWith(autocompleteToken.prefix)).slice(0, 7)
  }, [autocompleteToken])

  const highlightedCells = useMemo(() => {
    const map = new Map<string, number>()
    if (!isEditingFormula) return map
    const refs = extractFormulaRefs(selectedRaw)
    refs.forEach((ref, index) => {
      const a = parseCellRef(ref.from)
      const b = parseCellRef(ref.to)
      if (!a || !b) return
      const minRow = Math.min(a.row, b.row)
      const maxRow = Math.max(a.row, b.row)
      const minCol = Math.min(a.col, b.col)
      const maxCol = Math.max(a.col, b.col)
      for (let r = minRow; r <= maxRow; r++) {
        for (let c = minCol; c <= maxCol; c++) {
          const addr = `${columnLabel(c)}${r + 1}`
          if (!map.has(addr)) map.set(addr, index)
        }
      }
    })
    return map
  }, [isEditingFormula, selectedRaw])

  useLayoutEffect(() => {
    const pending = pendingCaret.current
    if (!pending) return
    pendingCaret.current = null
    if (document.activeElement === pending.input) {
      pending.input.setSelectionRange(pending.pos, pending.pos)
    }
  })

  // After the raw value is rendered, select it so typing replaces it.
  useLayoutEffect(() => {
    if (editing && !editMode.current) cellInputs.current.get(editing)?.select()
  }, [editing])

  useEffect(() => {
    const stopDrag = () => {
      dragAnchor.current = null
    }
    window.addEventListener('mouseup', stopDrag)
    return () => window.removeEventListener('mouseup', stopDrag)
  }, [])

  // Global sheet shortcuts: Ctrl/Cmd+F, Ctrl/Cmd+H
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return
      const key = event.key.toLowerCase()
      if (key === 'f') {
        event.preventDefault()
        setFindState({ open: true, replace: false })
      } else if (key === 'h') {
        event.preventDefault()
        setFindState({ open: true, replace: true })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  /** Moves the active cell and what is selected, then focuses the cell so typing lands there. */
  function select(nextAnchor: CellPos, nextRange: CellRange) {
    anchorRef.current = nextAnchor
    setAnchor(nextAnchor)
    setRange(nextRange)
    cellInputs.current.get(addressOf(nextAnchor))?.focus()
  }

  function collapseTo(pos: CellPos) {
    select(pos, singleRange(pos))
  }

  function resetPointMode() {
    activeRefRange.current = null
    dragAnchor.current = null
    pointAnchor.current = null
    pointCursor.current = null
  }

  function activeFormulaInput(): HTMLInputElement | null {
    if (formulaBarFocused) return formulaBarRef.current
    if (editing) return cellInputs.current.get(editing) ?? null
    return null
  }

  function applyAutocomplete(fnName: string) {
    if (!autocompleteToken) return
    const input = activeFormulaInput()
    const caret = input?.selectionStart ?? selectedRaw.length
    const insert = `${fnName}(`
    const nextFormula = selectedRaw.slice(0, autocompleteToken.start) + insert + selectedRaw.slice(caret)
    const nextCaret = autocompleteToken.start + insert.length
    if (input) pendingCaret.current = { input, pos: nextCaret }
    setAutocompleteDismissed(true)
    commitChange(setCell(sheet, selected, nextFormula))
  }

  function moveOnEnter(address: string, shiftKey: boolean) {
    resetPointMode()
    const pos = posOf(address)
    if (!isSingleCell(range)) {
      // As in Excel, Enter walks down through the selection and wraps to the next column.
      select(stepInSelection(pos, range, shiftKey ? 'up' : 'down'), range)
      return
    }
    const next = { row: pos.row + (shiftKey ? -1 : 1), col: pos.col }
    if (next.row >= 0 && next.row < sheet.rows) collapseTo(next)
  }

  /** Tab mirrors Enter, walking right through the selection instead of down. It never leaves the grid. */
  function moveOnTab(shiftKey: boolean) {
    resetPointMode()
    const pos = anchorRef.current
    if (!isSingleCell(range)) {
      select(stepInSelection(pos, range, shiftKey ? 'left' : 'right'), range)
      return
    }
    const next = { row: pos.row, col: pos.col + (shiftKey ? -1 : 1) }
    if (next.col >= 0 && next.col < sheet.cols) collapseTo(next)
  }

  function handleFormulaArrowKey(event: KeyboardEvent<HTMLInputElement>): boolean {
    const delta = ARROWS[event.key]
    if (!delta || !selectedRaw.startsWith('=')) return false

    const input = event.currentTarget
    const selStart = input.selectionStart ?? selectedRaw.length
    const selEnd = input.selectionEnd ?? selectedRaw.length
    const active = activeRefRange.current
    const canReplace = active !== null && selStart === active.end && selEnd === active.end
    const canInsert = canInsertCellRef(selectedRaw, selStart)
    if (!canReplace && !canInsert) return false

    const baseAddr = canReplace && pointCursor.current ? pointCursor.current : selected
    const base = parseCellRef(baseAddr)
    if (!base) return false

    const nextRow = Math.max(0, Math.min(sheet.rows - 1, base.row + delta[0]))
    const nextCol = Math.max(0, Math.min(sheet.cols - 1, base.col + delta[1]))
    const nextAddr = `${columnLabel(nextCol)}${nextRow + 1}`

    event.preventDefault()
    const anchorAddr = event.shiftKey && canReplace && pointAnchor.current ? pointAnchor.current : nextAddr
    const refText = event.shiftKey ? formatRangeRef(anchorAddr, nextAddr) : nextAddr
    const replaceStart = canReplace ? active.start : selStart
    const replaceEnd = canReplace ? active.end : selEnd
    const nextFormula = selectedRaw.slice(0, replaceStart) + refText + selectedRaw.slice(replaceEnd)
    const nextCaret = replaceStart + refText.length

    activeRefRange.current = { start: replaceStart, end: nextCaret }
    pointAnchor.current = anchorAddr
    pointCursor.current = nextAddr
    pendingCaret.current = { input, pos: nextCaret }
    commitChange(setCell(sheet, selected, nextFormula))
    return true
  }

  /** While a formula is being edited, a press on another cell inserts its address. Returns whether it did. */
  function pickFormulaRef(event: MouseEvent<HTMLInputElement>, address: string): boolean {
    if (event.button !== 0 || address === selected) return false
    const input = activeFormulaInput()
    if (!input || !selectedRaw.startsWith('=')) return false

    const selStart = input.selectionStart ?? selectedRaw.length
    const selEnd = input.selectionEnd ?? selectedRaw.length
    const active = activeRefRange.current
    const canReplace = active !== null && selStart === active.end && selEnd === active.end
    const canInsert = canInsertCellRef(selectedRaw, selStart)
    if (!canReplace && !canInsert) return false

    // Keep focus in the formula input and insert/replace the cell reference.
    event.preventDefault()
    const replaceStart = canReplace ? active.start : selStart
    const replaceEnd = canReplace ? active.end : selEnd
    const nextFormula = selectedRaw.slice(0, replaceStart) + address + selectedRaw.slice(replaceEnd)
    const nextCaret = replaceStart + address.length

    activeRefRange.current = { start: replaceStart, end: nextCaret }
    dragAnchor.current = address
    pointAnchor.current = address
    pointCursor.current = address
    pendingCaret.current = { input, pos: nextCaret }
    commitChange(setCell(sheet, selected, nextFormula))
    return true
  }

  function handleCellMouseEnter(address: string) {
    if (!dragAnchor.current || !activeRefRange.current) return
    const input = activeFormulaInput()
    if (!input || !selectedRaw.startsWith('=')) return

    const rangeText = formatRangeRef(dragAnchor.current, address)
    const { start, end } = activeRefRange.current
    const nextFormula = selectedRaw.slice(0, start) + rangeText + selectedRaw.slice(end)
    const nextCaret = start + rangeText.length

    activeRefRange.current = { start, end: nextCaret }
    pointCursor.current = address
    pendingCaret.current = { input, pos: nextCaret }
    onChange(setCell(sheet, selected, nextFormula))
  }

  const drag = usePointerDrag({
    canStart: (event) => !event.shiftKey && !editMode.current && !!cellFrom(event.target),
    onPress: (event) => {
      pressOrigin.current = cellFrom(event.target)
    },
    onStart: () => {
      if (pressOrigin.current) collapseTo(posOf(pressOrigin.current))
    },
    onMove: (event) => {
      const address = cellAt(event.clientX, event.clientY)
      if (address) setRange(rangeBetween(anchorRef.current, posOf(address)))
    },
  })

  function handleCellFocus(address: string) {
    editMode.current = false
    typingSnapshotTaken.current = false
    setEditing(address)
    setAutocompleteDismissed(false)
    resetPointMode()
    // Focus arriving from outside our own navigation (Tab, a click) selects that cell alone.
    if (addressOf(anchorRef.current) !== address) {
      const pos = posOf(address)
      anchorRef.current = pos
      setAnchor(pos)
      setRange(singleRange(pos))
    }
  }

  function handleCellBlur() {
    typingSnapshotTaken.current = false
    setEditing(null)
    resetPointMode()
  }

  function handleCellMouseDown(event: MouseEvent<HTMLInputElement>, address: string) {
    if (pickFormulaRef(event, address)) {
      drag.cancel()
      return
    }
    if (event.button !== 0) return
    const pos = posOf(address)
    if (event.shiftKey) {
      // Shift+click extends the selection from the active cell, which keeps focus.
      event.preventDefault()
      setRange(rangeBetween(anchorRef.current, pos))
      drag.cancel()
      return
    }
    if (document.activeElement === event.currentTarget) {
      // Clicking the active cell again edits in place; while a range is selected, it first narrows to that cell.
      if (!isSingleCell(range)) setRange(singleRange(pos))
      else editMode.current = true
      drag.cancel()
      return
    }
    // Focus by hand so the mouseup doesn't collapse the selection.
    event.preventDefault()
    event.currentTarget.focus()
  }

  /** Clicking a header selects its whole row or column (the corner: everything); Shift+click extends to it. */
  function selectFromHeader(event: MouseEvent<HTMLElement>, kind: 'row' | 'column' | 'all', index: number) {
    if (event.button !== 0 || (event.target as HTMLElement).closest('[role="separator"]')) return
    // Keep focus in the grid rather than on the header.
    event.preventDefault()
    const current = anchorRef.current
    const whole = { top: 0, left: 0, bottom: sheet.rows - 1, right: sheet.cols - 1 }
    if (kind === 'all') {
      select({ row: 0, col: 0 }, whole)
      return
    }
    const [first, last] = [
      Math.min(kind === 'row' ? current.row : current.col, index),
      Math.max(kind === 'row' ? current.row : current.col, index),
    ]
    if (event.shiftKey) {
      select(current, kind === 'row' ? { ...whole, top: first, bottom: last } : { ...whole, left: first, right: last })
      return
    }
    // The active cell becomes the first cell of that row or column.
    select(
      kind === 'row' ? { row: index, col: 0 } : { row: 0, col: index },
      kind === 'row' ? { ...whole, top: index, bottom: index } : { ...whole, left: index, right: index },
    )
  }

  /** Ctrl+Arrow: to the edge of the data. With Shift, the selection stretches to there instead. */
  function jump(delta: [number, number], shiftKey: boolean, pos: CellPos) {
    // An extension starts from the edge the selection already reaches.
    const from = {
      row: delta[0] > 0 ? range.bottom : delta[0] < 0 ? range.top : pos.row,
      col: delta[1] > 0 ? range.right : delta[1] < 0 ? range.left : pos.col,
    }
    const target = jumpEdge(sheet.cells, shiftKey ? from : pos, { row: delta[0], col: delta[1] }, sheet.rows, sheet.cols)
    select(target, shiftKey ? rangeBetween(anchorRef.current, target) : singleRange(target))
  }

  function handleCellKeyDown(event: KeyboardEvent<HTMLInputElement>, address: string) {
    const input = event.currentTarget
    const pos = posOf(address)
    if (event.key === 'F2') {
      editMode.current = true
      input.setSelectionRange(input.value.length, input.value.length)
      return
    }
    if (event.altKey) return
    const mod = event.ctrlKey || event.metaKey
    if (mod && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
      return
    }
    if (mod && event.key.toLowerCase() === 'y') {
      event.preventDefault()
      redo()
      return
    }
    if (mod && (event.key === 'a' || event.key === 'A')) {
      event.preventDefault()
      select(anchorRef.current, { top: 0, left: 0, bottom: sheet.rows - 1, right: sheet.cols - 1 })
      return
    }
    if (mod && event.key.toLowerCase() === 'b') {
      event.preventDefault()
      commitChange(setRangeStyle(sheet, range, { b: !sheet.styles?.[selected]?.b }))
      return
    }
    if (mod && event.key.toLowerCase() === 'i') {
      event.preventDefault()
      commitChange(setRangeStyle(sheet, range, { i: !sheet.styles?.[selected]?.i }))
      return
    }
    if (mod && event.key.toLowerCase() === 'u') {
      event.preventDefault()
      commitChange(setRangeStyle(sheet, range, { u: !sheet.styles?.[selected]?.u }))
      return
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && !isSingleCell(range)) {
      event.preventDefault()
      commitChange(clearRange(sheet, range))
      return
    }
    if (event.shiftKey && event.key === ' ') {
      event.preventDefault()
      select(anchorRef.current, { top: pos.row, left: 0, bottom: pos.row, right: sheet.cols - 1 })
      return
    }
    const delta = ARROWS[event.key]
    if (delta) {
      event.preventDefault()
      if (mod) return jump(delta, event.shiftKey, pos)
      if (event.shiftKey) {
        setRange(extendRange(range, anchorRef.current, { row: delta[0], col: delta[1] }, sheet.rows, sheet.cols))
        return
      }
      collapseTo(clampPos({ row: pos.row + delta[0], col: pos.col + delta[1] }, sheet.rows, sheet.cols))
      return
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      const last = event.key === 'End'
      const target = mod
        ? last
          ? lastUsedCell(sheet.cells, sheet.rows, sheet.cols)
          : { row: 0, col: 0 }
        : { row: pos.row, col: last ? sheet.cols - 1 : 0 }
      select(target, event.shiftKey ? rangeBetween(anchorRef.current, target) : singleRange(target))
      return
    }
    if (event.key === 'Escape') {
      setAutocompleteDismissed(true)
      if (!isSingleCell(range)) collapseTo(anchorRef.current)
    }
  }

  function handleCellKeyDownEvent(event: KeyboardEvent<HTMLInputElement>, address: string) {
    if (event.key === 'Enter') {
      event.preventDefault()
      moveOnEnter(address, event.shiftKey)
      return
    }
    if (event.key === 'Tab') {
      event.preventDefault()
      if (autocompleteMatches.length > 0 && isEditingFormula) {
        applyAutocomplete(autocompleteMatches[autocompleteIdx % autocompleteMatches.length].name)
        return
      }
      moveOnTab(event.shiftKey)
      return
    }
    if (handleFormulaArrowKey(event)) return
    if (event.key !== 'Shift') resetPointMode()
    if (editMode.current) return
    handleCellKeyDown(event, address)
  }

  function handleCopy(event: ClipboardEvent<HTMLDivElement>) {
    if (editMode.current && isSingleCell(range)) return
    event.preventDefault()
    event.clipboardData.setData('text/plain', rangeToTsv(sheet, computed, range))
    event.clipboardData.setData('text/html', rangeToHtml(sheet, computed, range))
  }

  function handleCut(event: ClipboardEvent<HTMLDivElement>) {
    if (editMode.current && isSingleCell(range)) return
    event.preventDefault()
    event.clipboardData.setData('text/plain', rangeToTsv(sheet, computed, range))
    event.clipboardData.setData('text/html', rangeToHtml(sheet, computed, range))
    commitChange(clearRange(sheet, range))
  }

  function handlePaste(event: ClipboardEvent<HTMLDivElement>) {
    if (editMode.current) return
    const text = event.clipboardData.getData('text/plain')
    if (!text) return
    const grid = parseClipboardGrid(text)
    if (grid.length === 1 && grid[0].length === 1 && isSingleCell(range)) {
      // Single-cell paste replaces active cell cleanly
      event.preventDefault()
      commitChange(setCell(sheet, selected, grid[0][0]))
      return
    }
    event.preventDefault()
    const cells = { ...sheet.cells }
    let nextRows = sheet.rows
    let nextCols = sheet.cols
    const base = anchorRef.current
    grid.forEach((rowVals, dr) => {
      const r = base.row + dr
      if (r >= MAX_ROWS) return
      nextRows = Math.max(nextRows, r + 1)
      rowVals.forEach((val, dc) => {
        const c = base.col + dc
        if (c >= MAX_COLS) return
        nextCols = Math.max(nextCols, c + 1)
        const addr = `${columnLabel(c)}${r + 1}`
        if (val === '') delete cells[addr]
        else cells[addr] = val
      })
    })
    commitChange(syncActiveTab({ ...sheet, cells, rows: nextRows, cols: nextCols }))
  }

  /** Current sizes to resize from. Columns are all frozen at once, so stretched neighbours don't absorb the drag. */
  function measure(handle: HTMLElement, key: string) {
    const sizes = { ...sheet.sizes }
    if (key.startsWith('r')) {
      sizes[key] ??= DEFAULT_ROW_HEIGHT
    } else {
      handle.closest('tr')!.querySelectorAll('th').forEach((th, index) => {
        if (index === 0) return
        const column = columnLabel(index - 1)
        sizes[column] = clampSize(column, th.offsetWidth || sheet.sizes?.[column] || DEFAULT_COL_WIDTH)
      })
    }
    return sizes
  }

  function resize(sizes: Record<string, number>, key: string, delta: number) {
    onChange(syncActiveTab({ ...sheet, sizes: { ...sizes, [key]: clampSize(key, sizes[key] + delta) } }))
  }

  function resizeHandle(key: string) {
    const isRow = key.startsWith('r')
    return (
      <div
        role="separator"
        tabIndex={0}
        aria-label={isRow ? `Resize row ${key.slice(1)}` : `Resize column ${key}`}
        aria-orientation={isRow ? 'horizontal' : 'vertical'}
        onPointerDown={(event) => {
          event.preventDefault()
          event.currentTarget.setPointerCapture?.(event.pointerId)
          resizing.current = { key, origin: isRow ? event.clientY : event.clientX, sizes: measure(event.currentTarget, key) }
        }}
        onPointerMove={(event) => {
          const dragState = resizing.current
          if (dragState?.key === key) resize(dragState.sizes, key, (isRow ? event.clientY : event.clientX) - dragState.origin)
        }}
        onLostPointerCapture={() => (resizing.current = null)}
        onPointerUp={() => (resizing.current = null)}
        onKeyDown={(event) => {
          const delta = ARROWS[event.key]?.[isRow ? 0 : 1]
          if (!delta) return
          event.preventDefault()
          resize(measure(event.currentTarget, key), key, delta * 10)
        }}
        className={`absolute touch-none hover:bg-ring focus-visible:bg-ring ${isRow ? 'inset-x-0 bottom-0 h-1.5 cursor-row-resize' : 'inset-y-0 right-0 w-1.5 cursor-col-resize'}`}
      />
    )
  }

  const registerInput = useCallback((address: string, element: HTMLInputElement | null) => {
    if (element) cellInputs.current.set(address, element)
    else cellInputs.current.delete(address)
  }, [])

  // Memoised cells keep these callbacks for good; they forward to the latest render's handlers.
  const cellApi = useRef<SheetCellHandlers | null>(null)
  useLayoutEffect(() => {
    cellApi.current = {
      mouseDown: handleCellMouseDown,
      mouseEnter: handleCellMouseEnter,
      focus: handleCellFocus,
      blur: handleCellBlur,
      keyDown: handleCellKeyDownEvent,
      change: (value, address) => {
        resetPointMode()
        setAutocompleteDismissed(false)
        setAutocompleteIdx(0)
        commitTyping(setCell(sheet, address, value))
      },
    }
  })
  const cellHandlers = useMemo<SheetCellHandlers>(
    () => ({
      mouseDown: (event, address) => cellApi.current?.mouseDown(event, address),
      mouseEnter: (address) => cellApi.current?.mouseEnter(address),
      focus: (address) => cellApi.current?.focus(address),
      blur: () => cellApi.current?.blur(),
      keyDown: (event, address) => cellApi.current?.keyDown(event, address),
      change: (value, address) => cellApi.current?.change(value, address),
    }),
    [],
  )

  async function handleImport(file: File) {
    try {
      const imported = await importSpreadsheetFile(file)
      commitChange(imported)
      collapseTo({ row: 0, col: 0 })
      toast.success(`Imported ${file.name}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not import spreadsheet')
    }
  }

  function handleInsertChart(type: ChartType) {
    const label = rangeLabel(range)
    commitChange(
      addChart(sheet, {
        id: `chart-${Date.now().toString(36)}`,
        type,
        range: label,
        title: `${type[0].toUpperCase()}${type.slice(1)} (${label})`,
      }),
    )
  }

  const columns = Array.from({ length: sheet.cols }, (_, col) => columnLabel(col))
  const tableWidth = columns.reduce((sum, c) => sum + (sheet.sizes?.[c] ?? DEFAULT_COL_WIDTH), ROW_HEADER_WIDTH)
  const allSized = columns.every((c) => sheet.sizes?.[c])

  // Precompute cumulative frozen offsets for sticky frozen rows/cols
  const freezeRows = sheet.freezeRows ?? 0
  const freezeCols = sheet.freezeCols ?? 0
  const frozenRowTops: number[] = []
  let accTop = COL_HEADER_HEIGHT
  for (let r = 0; r < freezeRows; r++) {
    frozenRowTops[r] = accTop
    accTop += sheet.sizes?.[`r${r + 1}`] ?? DEFAULT_ROW_HEIGHT
  }
  const frozenColLefts: number[] = []
  let accLeft = ROW_HEADER_WIDTH
  for (let c = 0; c < freezeCols; c++) {
    frozenColLefts[c] = accLeft
    accLeft += sheet.sizes?.[columnLabel(c)] ?? DEFAULT_COL_WIDTH
  }

  const tabs = getTabs(sheet)
  const activeTabIdx = getActiveTabIndex(sheet)

  const displayed = (address: string) => formatCellValue(computed[address] ?? null, sheet.styles?.[address])

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <SheetToolbar
        activeStyle={sheet.styles?.[selected]}
        canUndo={historyLen.past > 0}
        canRedo={historyLen.future > 0}
        isFrozen={freezeRows > 0 || freezeCols > 0}
        findOpen={findState.open}
        onUndo={undo}
        onRedo={redo}
        onStyle={(patch: Partial<CellStyle>) => commitChange(setRangeStyle(sheet, range, patch))}
        onSort={(dir) => commitChange(sortRange(sheet, range, anchor.col, dir))}
        onToggleFreeze={() =>
          commitChange(
            freezeRows > 0 || freezeCols > 0 ? setFreeze(sheet, 0, 0) : setFreeze(sheet, anchor.row + 1, anchor.col),
          )
        }
        onAddChart={handleInsertChart}
        onToggleFind={() => setFindState((s) => ({ open: !s.open, replace: false }))}
        onExportCsv={() => exportSheetCsv(sheet, sheetName)}
        onExportXlsx={() => exportSheetXlsx(sheet, sheetName)}
        onImportFile={(file) => void handleImport(file)}
      />

      {findState.open && (
        <SheetFindBar
          sheet={sheet}
          computed={computed}
          showReplace={findState.replace}
          onSelectAddress={(addr) => collapseTo(posOf(addr))}
          onChangeSheet={commitChange}
          onClose={() => setFindState({ open: false, replace: false })}
        />
      )}

      <div className="relative flex items-center gap-2 border-b bg-card px-2 py-1.5">
        <div
          aria-label="Name box"
          className="flex w-16 shrink-0 items-center justify-center font-mono text-xs font-medium text-muted-foreground"
        >
          {rangeLabel(range)}
        </div>
        <input
          ref={formulaBarRef}
          id="formula-bar"
          aria-label="Formula bar"
          value={selectedRaw}
          onFocus={() => {
            typingSnapshotTaken.current = false
            setFormulaBarFocused(true)
            setAutocompleteDismissed(false)
          }}
          onBlur={() => {
            typingSnapshotTaken.current = false
            setFormulaBarFocused(false)
            resetPointMode()
          }}
          onMouseDown={() => {
            resetPointMode()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              moveOnEnter(selected, event.shiftKey)
              return
            }
            if (event.key === 'Tab') {
              event.preventDefault()
              if (autocompleteMatches.length > 0 && isEditingFormula) {
                applyAutocomplete(autocompleteMatches[autocompleteIdx % autocompleteMatches.length].name)
                return
              }
              moveOnTab(event.shiftKey)
              return
            }
            if (event.key === 'Escape') {
              setAutocompleteDismissed(true)
              return
            }
            if (handleFormulaArrowKey(event)) return
            if (event.key !== 'Shift') resetPointMode()
          }}
          onChange={(event) => {
            resetPointMode()
            setAutocompleteDismissed(false)
            setAutocompleteIdx(0)
            commitTyping(setCell(sheet, selected, event.target.value))
          }}
          placeholder="Enter a value or =SUM(A1:A3)"
          className="h-8 flex-1 rounded-lg border border-input bg-transparent px-2 font-mono text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
        {autocompleteMatches.length > 0 && (
          <div
            role="listbox"
            aria-label="Formula suggestions"
            className="absolute top-full left-20 z-40 mt-1 w-72 rounded-lg border bg-popover p-1 shadow-md"
          >
            {autocompleteMatches.map((fn, idx) => (
              <button
                key={fn.name}
                type="button"
                role="option"
                aria-selected={idx === autocompleteIdx % autocompleteMatches.length}
                onMouseDown={(e) => {
                  e.preventDefault()
                  applyAutocomplete(fn.name)
                }}
                className={`flex w-full flex-col rounded px-2 py-1 text-left text-xs ${
                  idx === autocompleteIdx % autocompleteMatches.length ? 'bg-accent' : 'hover:bg-muted'
                }`}
              >
                <span className="font-mono font-semibold">{fn.signature}</span>
                <span className="text-[11px] text-muted-foreground">{fn.summary}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div
        className="overflow-auto"
        onCopy={handleCopy}
        onCut={handleCut}
        onPaste={handlePaste}
        onPointerDown={drag.onPointerDown}
        onPointerMove={drag.onPointerMove}
        onPointerUp={drag.onPointerUp}
        onPointerCancel={drag.onPointerCancel}
      >
        <table className="table-fixed border-collapse text-sm" style={{ width: allSized ? tableWidth : '100%', minWidth: tableWidth }}>
          <colgroup>
            <col style={{ width: ROW_HEADER_WIDTH }} />
            {columns.map((column) => (
              <col key={column} style={{ width: sheet.sizes?.[column] }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th
                scope="col"
                aria-label="Select all"
                onMouseDown={(event) => selectFromHeader(event, 'all', 0)}
                className="sticky top-0 left-0 z-30 w-10 border-b border-r bg-muted"
              />
              {Array.from({ length: sheet.cols }, (_, col) => {
                const isColFrozen = col < freezeCols
                const colSticky: CSSProperties | undefined = isColFrozen
                  ? { position: 'sticky', left: frozenColLefts[col], zIndex: 25 }
                  : undefined
                return (
                  <th
                    key={col}
                    scope="col"
                    aria-label={`Column ${columnLabel(col)}`}
                    onMouseDown={(event) => selectFromHeader(event, 'column', col)}
                    style={colSticky}
                    className={`sticky top-0 z-20 border-b border-r bg-muted px-2 py-1 text-center text-xs font-medium text-muted-foreground ${
                      col === freezeCols - 1 ? 'border-r-2 border-r-ring/60' : ''
                    }`}
                  >
                    {columnLabel(col)}
                    {resizeHandle(columnLabel(col))}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: sheet.rows }, (_, row) => {
              const isRowFrozen = row < freezeRows
              const rowHeaderSticky: CSSProperties | undefined = isRowFrozen
                ? { position: 'sticky', top: frozenRowTops[row], zIndex: 24 }
                : undefined
              return (
                <tr key={row}>
                  <th
                    scope="row"
                    aria-label={`Row ${row + 1}`}
                    onMouseDown={(event) => selectFromHeader(event, 'row', row)}
                    style={rowHeaderSticky}
                    className={`sticky left-0 z-10 w-10 border-b border-r bg-muted px-2 text-xs font-normal text-muted-foreground ${
                      row === freezeRows - 1 ? 'border-b-2 border-b-ring/60' : ''
                    }`}
                  >
                    {row + 1}
                    {resizeHandle(`r${row + 1}`)}
                  </th>
                  {Array.from({ length: sheet.cols }, (_, col) => {
                    const address = `${columnLabel(col)}${row + 1}`
                    const pos = { row, col }
                    const inSelection = !isSingleCell(range) && within(range, pos)
                    const refColorIndex = highlightedCells.get(address)
                    const isColFrozen = col < freezeCols
                    let stickyStyle: CSSProperties | undefined
                    if (isRowFrozen || isColFrozen) {
                      stickyStyle = {
                        position: 'sticky',
                        ...(isRowFrozen ? { top: frozenRowTops[row] } : {}),
                        ...(isColFrozen ? { left: frozenColLefts[col] } : {}),
                        zIndex: isRowFrozen && isColFrozen ? 18 : 15,
                        ...(row === freezeRows - 1 ? { borderBottomWidth: 2 } : {}),
                        ...(col === freezeCols - 1 ? { borderRightWidth: 2 } : {}),
                      }
                    }
                    return (
                      <SheetCell
                        key={address}
                        address={address}
                        value={editing === address ? (sheet.cells[address] ?? '') : displayed(address)}
                        title={sheet.cells[address] || undefined}
                        height={sheet.sizes?.[`r${row + 1}`] ?? DEFAULT_ROW_HEIGHT}
                        cellStyle={sheet.styles?.[address]}
                        stickyStyle={stickyStyle}
                        inRange={inSelection}
                        active={anchor.row === row && anchor.col === col}
                        edges={inSelection ? rangeEdges(range, pos).join(' ') : ''}
                        refHighlight={refColorIndex !== undefined ? REF_HIGHLIGHTS[refColorIndex % REF_HIGHLIGHTS.length] : ''}
                        isFormula={(sheet.cells[address] ?? '').startsWith('=')}
                        register={registerInput}
                        handlers={cellHandlers}
                      />
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <SheetCharts
        charts={sheet.charts ?? []}
        computed={computed}
        onUpdate={(id, patch) => commitChange(updateChart(sheet, id, patch))}
        onDelete={(id) => commitChange(deleteChart(sheet, id))}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-card px-2 py-1.5">
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Sheet tabs">
          {tabs.map((tab, idx) => {
            const isActive = idx === activeTabIdx
            return (
              <div
                key={tab.id}
                className={`inline-flex items-center rounded-md border text-xs ${
                  isActive ? 'border-ring bg-muted font-medium' : 'border-transparent hover:bg-muted/60'
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    if (!isActive) {
                      commitChange(switchTab(sheet, idx))
                      collapseTo({ row: 0, col: 0 })
                    }
                  }}
                  onDoubleClick={() => {
                    const nextName = window.prompt('Rename sheet', tab.name)
                    if (nextName !== null && nextName.trim()) commitChange(renameTab(sheet, idx, nextName))
                  }}
                  className="px-2.5 py-1"
                >
                  {tab.name}
                </button>
                {isActive && (
                  <div className="flex items-center pr-1 text-muted-foreground">
                    <button
                      type="button"
                      aria-label={`Rename ${tab.name}`}
                      title="Rename sheet"
                      onClick={() => {
                        const nextName = window.prompt('Rename sheet', tab.name)
                        if (nextName !== null && nextName.trim()) commitChange(renameTab(sheet, idx, nextName))
                      }}
                      className="rounded p-0.5 hover:text-foreground"
                    >
                      <Pencil className="size-3" />
                    </button>
                    {tabs.length < MAX_TABS && (
                      <button
                        type="button"
                        aria-label={`Duplicate ${tab.name}`}
                        title="Duplicate sheet"
                        onClick={() => commitChange(duplicateTab(sheet, idx))}
                        className="rounded p-0.5 hover:text-foreground"
                      >
                        <Copy className="size-3" />
                      </button>
                    )}
                    {tabs.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Delete ${tab.name}`}
                        title="Delete sheet"
                        onClick={() => {
                          commitChange(deleteTab(sheet, idx))
                          collapseTo({ row: 0, col: 0 })
                        }}
                        className="rounded p-0.5 hover:text-destructive"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
          {tabs.length < MAX_TABS && (
            <button
              type="button"
              aria-label="Add sheet tab"
              title="Add sheet"
              onClick={() => {
                commitChange(addTab(sheet))
                collapseTo({ row: 0, col: 0 })
              }}
              className="inline-flex items-center rounded-md border px-2 py-1 text-xs hover:bg-muted"
            >
              <Plus className="size-3" />
            </button>
          )}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            aria-label="Add row"
            onClick={() => commitChange(addRow(sheet))}
            className="flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-muted"
          >
            <Plus className="size-3" /> Row
          </button>
          <button
            type="button"
            aria-label="Add column"
            onClick={() => commitChange(addColumn(sheet))}
            className="flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-muted"
          >
            <Plus className="size-3" /> Column
          </button>
        </div>
      </div>
    </div>
  )
}
