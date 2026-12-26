import { memo, useCallback, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react'
import type { CellStyle } from '@/lib/sheet'

const EDGE_CLASSES: Record<string, string> = {
  top: 'sheet-range-top',
  left: 'sheet-range-left',
  bottom: 'sheet-range-bottom',
  right: 'sheet-range-right',
}

/** Cell events forwarded to the sheet, keyed by cell address. */
export interface SheetCellHandlers {
  mouseDown: (event: MouseEvent<HTMLInputElement>, address: string) => void
  mouseEnter: (address: string) => void
  focus: (address: string) => void
  blur: () => void
  keyDown: (event: KeyboardEvent<HTMLInputElement>, address: string) => void
  change: (value: string, address: string) => void
}

interface Props {
  address: string
  /** What the input shows: the raw value while editing, the result otherwise. */
  value: string
  title: string | undefined
  height: number
  cellStyle?: CellStyle
  stickyStyle?: CSSProperties
  /** Part of a selection larger than one cell. */
  inRange: boolean
  /** The active cell: it holds focus and takes typing. */
  active: boolean
  /** Sides of the selection this cell outlines (`top left`), or ''. */
  edges: string
  /** Extra classes for a cell referenced by the formula being edited. */
  refHighlight: string
  isFormula: boolean
  register: (address: string, element: HTMLInputElement | null) => void
  handlers: SheetCellHandlers
}

/**
 * One grid cell: a permanent input (the editing surface, so tests and assistive tech always find it)
 * plus the selection overlay. Memoised, so dragging a selection only re-renders the cells it crosses.
 */
export const SheetCell = memo(function SheetCell({
  address,
  value,
  title,
  height,
  cellStyle,
  stickyStyle,
  inRange,
  active,
  edges,
  refHighlight,
  isFormula,
  register,
  handlers,
}: Props) {
  const inputRef = useCallback((element: HTMLInputElement | null) => register(address, element), [address, register])
  const overlay = inRange
    ? ['pointer-events-none absolute inset-0', active ? 'sheet-range-active' : 'sheet-range-tint', ...edges.split(' ').map((edge) => EDGE_CLASSES[edge])]
        .join(' ')
        .trim()
    : ''

  const textDecoration =
    cellStyle?.u && cellStyle?.s
      ? 'underline line-through'
      : cellStyle?.u
        ? 'underline'
        : cellStyle?.s
          ? 'line-through'
          : undefined

  const inputStyle: CSSProperties = {
    height,
    fontWeight: cellStyle?.b ? 700 : undefined,
    fontStyle: cellStyle?.i ? 'italic' : undefined,
    textDecoration,
    color: cellStyle?.fg,
    textAlign: cellStyle?.align,
  }

  const tdStyle: CSSProperties = {
    ...(cellStyle?.bg ? { backgroundColor: cellStyle.bg } : stickyStyle ? { backgroundColor: 'var(--card)' } : {}),
    ...stickyStyle,
  }

  return (
    <td
      data-testid={`cell-${address}`}
      data-address={address}
      data-in-range={inRange ? 'true' : undefined}
      data-active={active ? 'true' : undefined}
      data-range-edges={edges || undefined}
      style={Object.keys(tdStyle).length ? tdStyle : undefined}
      className="relative border-b border-r p-0"
    >
      <input
        aria-label={`Cell ${address}`}
        size={1}
        title={title}
        data-formula-ref={refHighlight ? 'true' : undefined}
        ref={inputRef}
        value={value}
        onMouseDown={(event) => handlers.mouseDown(event, address)}
        onMouseEnter={() => handlers.mouseEnter(address)}
        onFocus={() => handlers.focus(address)}
        onBlur={handlers.blur}
        onKeyDown={(event) => handlers.keyDown(event, address)}
        onChange={(event) => handlers.change(event.target.value, address)}
        style={inputStyle}
        className={`w-full min-w-0 rounded-none bg-transparent px-2 font-mono text-sm outline-none focus:relative focus:z-10 focus:ring-2 focus:ring-ring ${isFormula ? 'text-foreground' : ''} ${refHighlight}`}
      />
      {overlay && <div aria-hidden className={overlay} />}
    </td>
  )
})
