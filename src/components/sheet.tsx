import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import {
  canInsertCellRef,
  columnLabel,
  computeSheet,
  extractFormulaRefs,
  formatRangeRef,
  parseCellRef,
} from '@/lib/formula'
import {
  addColumn,
  addRow,
  clampSize,
  DEFAULT_COL_WIDTH,
  DEFAULT_ROW_HEIGHT,
  setCell,
  type SheetData,
} from '@/lib/sheet'

interface Props {
  sheet: SheetData
  onChange: (sheet: SheetData) => void
}

const ROW_HEADER_WIDTH = 40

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

/**
 * Spreadsheet grid. As in Excel: a selected cell has its content selected (typing replaces it, arrows move);
 * clicking it again or F2 edits in place (arrows move the caret).
 */
export function Sheet({ sheet, onChange }: Props) {
  const [selected, setSelected] = useState('A1')
  // The focused cell shows its raw value (formula or text); every other cell shows its result.
  const [editing, setEditing] = useState<string | null>(null)
  const [formulaBarFocused, setFormulaBarFocused] = useState(false)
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
  const computed = useMemo(() => computeSheet(sheet.cells), [sheet.cells])

  const selectedRaw = sheet.cells[selected] ?? ''
  const isEditingFormula = (editing !== null || formulaBarFocused) && selectedRaw.startsWith('=')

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

  function moveOnEnter(address: string, shiftKey: boolean) {
    resetPointMode()
    const row = Number(address.replace(/[A-Z]/g, ''))
    const column = address.replace(/\d/g, '')
    const next = `${column}${row + (shiftKey ? -1 : 1)}`
    cellInputs.current.get(next)?.focus()
  }

  function handleFormulaArrowKey(event: React.KeyboardEvent<HTMLInputElement>): boolean {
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
    const anchor = event.shiftKey && canReplace && pointAnchor.current ? pointAnchor.current : nextAddr
    const refText = event.shiftKey ? formatRangeRef(anchor, nextAddr) : nextAddr
    const replaceStart = canReplace ? active.start : selStart
    const replaceEnd = canReplace ? active.end : selEnd
    const nextFormula = selectedRaw.slice(0, replaceStart) + refText + selectedRaw.slice(replaceEnd)
    const nextCaret = replaceStart + refText.length

    activeRefRange.current = { start: replaceStart, end: nextCaret }
    pointAnchor.current = anchor
    pointCursor.current = nextAddr
    pendingCaret.current = { input, pos: nextCaret }
    onChange(setCell(sheet, selected, nextFormula))
    return true
  }

  function handleCellMouseDown(event: React.MouseEvent<HTMLInputElement>, address: string) {
    if (event.button !== 0 || address === selected) return
    const input = activeFormulaInput()
    if (!input || !selectedRaw.startsWith('=')) return

    const selStart = input.selectionStart ?? selectedRaw.length
    const selEnd = input.selectionEnd ?? selectedRaw.length
    const active = activeRefRange.current
    const canReplace = active !== null && selStart === active.end && selEnd === active.end
    const canInsert = canInsertCellRef(selectedRaw, selStart)
    if (!canReplace && !canInsert) return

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
    onChange(setCell(sheet, selected, nextFormula))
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

  function handleCellKeyDown(event: React.KeyboardEvent<HTMLInputElement>, row: number, col: number) {
    const input = event.currentTarget
    if (event.key === 'F2') {
      editMode.current = true
      input.setSelectionRange(input.value.length, input.value.length)
      return
    }
    const delta = ARROWS[event.key]
    if (!delta || editMode.current || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return
    event.preventDefault()
    cellInputs.current.get(`${columnLabel(col + delta[1])}${row + 1 + delta[0]}`)?.focus()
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
    onChange({ ...sheet, sizes: { ...sizes, [key]: clampSize(key, sizes[key] + delta) } })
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
          const drag = resizing.current
          if (drag?.key === key) resize(drag.sizes, key, (isRow ? event.clientY : event.clientX) - drag.origin)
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

  const columns = Array.from({ length: sheet.cols }, (_, col) => columnLabel(col))
  const tableWidth = columns.reduce((sum, c) => sum + (sheet.sizes?.[c] ?? DEFAULT_COL_WIDTH), ROW_HEADER_WIDTH)
  // Unsized columns share the free space; once all are sized the table is exactly their sum.
  const allSized = columns.every((c) => sheet.sizes?.[c])

  const displayed = (address: string) => {
    const value = computed[address]
    return value === null || value === undefined ? '' : String(value)
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b bg-card px-2 py-1.5">
        <label htmlFor="formula-bar" className="w-12 shrink-0 text-center font-mono text-xs font-medium text-muted-foreground">
          {selected}
        </label>
        <input
          ref={formulaBarRef}
          id="formula-bar"
          aria-label="Formula bar"
          value={selectedRaw}
          onFocus={() => setFormulaBarFocused(true)}
          onBlur={() => {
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
            if (handleFormulaArrowKey(event)) return
            if (event.key !== 'Shift') resetPointMode()
          }}
          onChange={(event) => {
            resetPointMode()
            onChange(setCell(sheet, selected, event.target.value))
          }}
          placeholder="Enter a value or =SUM(A1:A3)"
          className="h-8 flex-1 rounded-lg border border-input bg-transparent px-2 font-mono text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
      </div>

      <div className="overflow-x-auto">
      <table className="table-fixed border-collapse text-sm" style={{ width: allSized ? tableWidth : '100%', minWidth: tableWidth }}>
        <colgroup>
          <col style={{ width: ROW_HEADER_WIDTH }} />
          {columns.map((column) => (
            <col key={column} style={{ width: sheet.sizes?.[column] }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th className="sticky left-0 z-10 w-10 border-b border-r bg-muted text-xs text-muted-foreground" />
            {Array.from({ length: sheet.cols }, (_, col) => (
              <th key={col} className="relative border-b border-r bg-muted px-2 py-1 text-center text-xs font-medium text-muted-foreground">
                {columnLabel(col)}
                {resizeHandle(columnLabel(col))}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: sheet.rows }, (_, row) => (
            <tr key={row}>
              <th className="sticky left-0 z-10 w-10 border-b border-r bg-muted px-2 text-xs font-normal text-muted-foreground">
                {row + 1}
                {resizeHandle(`r${row + 1}`)}
              </th>
              {Array.from({ length: sheet.cols }, (_, col) => {
                const address = `${columnLabel(col)}${row + 1}`
                const isFormula = (sheet.cells[address] ?? '').startsWith('=')
                const refColorIndex = highlightedCells.get(address)
                const refHighlight = refColorIndex !== undefined ? REF_HIGHLIGHTS[refColorIndex % REF_HIGHLIGHTS.length] : ''
                return (
                  <td key={address} data-testid={`cell-${address}`} className="border-b border-r p-0">
                    <input
                      aria-label={`Cell ${address}`}
                      size={1}
                      title={sheet.cells[address] || undefined}
                      data-formula-ref={refColorIndex !== undefined ? 'true' : undefined}
                      ref={(element) => {
                        if (element) cellInputs.current.set(address, element)
                        else cellInputs.current.delete(address)
                      }}
                      value={editing === address ? (sheet.cells[address] ?? '') : displayed(address)}
                      onMouseDown={(event) => {
                        handleCellMouseDown(event, address)
                        if (event.defaultPrevented || event.button !== 0) return
                        if (document.activeElement === event.currentTarget) {
                          editMode.current = true
                          return
                        }
                        // Focus by hand so the mouseup doesn't collapse the selection.
                        event.preventDefault()
                        event.currentTarget.focus()
                      }}
                      onMouseEnter={() => handleCellMouseEnter(address)}
                      onFocus={() => {
                        editMode.current = false
                        setSelected(address)
                        setEditing(address)
                        resetPointMode()
                      }}
                      onBlur={() => {
                        setEditing(null)
                        resetPointMode()
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault()
                          moveOnEnter(address, event.shiftKey)
                          return
                        }
                        if (handleFormulaArrowKey(event)) return
                        if (event.key !== 'Shift') resetPointMode()
                        handleCellKeyDown(event, row, col)
                      }}
                      onChange={(event) => {
                        resetPointMode()
                        onChange(setCell(sheet, address, event.target.value))
                      }}
                      style={{ height: sheet.sizes?.[`r${row + 1}`] ?? DEFAULT_ROW_HEIGHT }}
                      className={`w-full min-w-0 rounded-none bg-transparent px-2 font-mono text-sm outline-none focus:relative focus:z-10 focus:ring-2 focus:ring-ring ${isFormula ? 'text-foreground' : ''} ${refHighlight}`}
                    />
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      </div>

      <div className="flex gap-2 p-2">
        <button
          type="button"
          aria-label="Add row"
          onClick={() => onChange(addRow(sheet))}
          className="flex items-center gap-1 rounded-md border px-2 py-1 text-xs"
        >
          <Plus className="size-3" /> Row
        </button>
        <button
          type="button"
          aria-label="Add column"
          onClick={() => onChange(addColumn(sheet))}
          className="flex items-center gap-1 rounded-md border px-2 py-1 text-xs"
        >
          <Plus className="size-3" /> Column
        </button>
      </div>
    </div>
  )
}
