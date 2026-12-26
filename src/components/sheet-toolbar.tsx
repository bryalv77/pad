import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownZA,
  ArrowUpAZ,
  BarChart3,
  Bold,
  Download,
  Italic,
  PaintBucket,
  Palette,
  Redo2,
  Search,
  Snowflake,
  Strikethrough,
  Underline,
  Undo2,
  Upload,
} from 'lucide-react'
import { useRef, useState } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Separator } from '@/components/ui/separator'
import { Toggle } from '@/components/ui/toggle'
import type { CellStyle, ChartType, NumberFormat } from '@/lib/sheet'

const FG_COLORS = ['#111827', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#2563eb', '#7c3aed', '#db2777']
const BG_COLORS = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fecaca', '#fed7aa', '#e9d5ff', '#f3f4f6', '#dcfce7']

interface Props {
  activeStyle?: CellStyle
  canUndo: boolean
  canRedo: boolean
  isFrozen: boolean
  findOpen: boolean
  onUndo: () => void
  onRedo: () => void
  onStyle: (patch: Partial<CellStyle>) => void
  onSort: (dir: 'asc' | 'desc') => void
  onToggleFreeze: () => void
  onAddChart: (type: ChartType) => void
  onToggleFind: () => void
  onExportCsv: () => void
  onExportXlsx: () => void
  onImportFile: (file: File) => void
}

function Btn({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Toggle
      size="sm"
      aria-label={label}
      title={label}
      pressed={!!active}
      disabled={disabled}
      onPressedChange={onClick}
      onMouseDown={(e) => e.preventDefault()}
    >
      {children}
    </Toggle>
  )
}

const Sep = () => <Separator orientation="vertical" className="mx-1 h-5" />

function SheetColorMenu({
  label,
  colors,
  icon,
  resetLabel,
  onPick,
  onReset,
}: {
  label: string
  colors: string[]
  icon: React.ReactNode
  resetLabel: string
  onPick: (color: string) => void
  onReset: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        aria-label={label}
        title={label}
        className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted"
        onMouseDown={(e) => e.preventDefault()}
      >
        {icon}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto p-2">
        <div className="grid grid-cols-4 gap-1.5">
          {colors.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`${label} ${color}`}
              onClick={() => {
                onPick(color)
                setOpen(false)
              }}
              className="size-5 rounded border border-border"
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            onReset()
            setOpen(false)
          }}
          className="mt-2 w-full rounded px-2 py-1 text-left text-xs hover:bg-muted"
        >
          {resetLabel}
        </button>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function SheetToolbar({
  activeStyle,
  canUndo,
  canRedo,
  isFrozen,
  findOpen,
  onUndo,
  onRedo,
  onStyle,
  onSort,
  onToggleFreeze,
  onAddChart,
  onToggleFind,
  onExportCsv,
  onExportXlsx,
  onImportFile,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const fmt = activeStyle?.fmt ?? 'general'
  const dec = activeStyle?.dec ?? 2

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b bg-card px-2 py-1">
      <input
        ref={fileRef}
        type="file"
        accept=".csv,.tsv,.xlsx"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onImportFile(file)
          e.target.value = ''
        }}
      />
      <Btn label="Undo" disabled={!canUndo} onClick={onUndo}><Undo2 /></Btn>
      <Btn label="Redo" disabled={!canRedo} onClick={onRedo}><Redo2 /></Btn>
      <Sep />
      <Btn label="Bold" active={activeStyle?.b} onClick={() => onStyle({ b: !activeStyle?.b })}><Bold /></Btn>
      <Btn label="Italic" active={activeStyle?.i} onClick={() => onStyle({ i: !activeStyle?.i })}><Italic /></Btn>
      <Btn label="Underline" active={activeStyle?.u} onClick={() => onStyle({ u: !activeStyle?.u })}><Underline /></Btn>
      <Btn label="Strikethrough" active={activeStyle?.s} onClick={() => onStyle({ s: !activeStyle?.s })}><Strikethrough /></Btn>

      <SheetColorMenu
        label="Cell text color"
        colors={FG_COLORS}
        icon={<Palette className="size-4" style={activeStyle?.fg ? { color: activeStyle.fg } : undefined} />}
        resetLabel="Reset color"
        onPick={(color) => onStyle({ fg: color })}
        onReset={() => onStyle({ fg: undefined })}
      />

      <SheetColorMenu
        label="Cell fill color"
        colors={BG_COLORS}
        icon={<PaintBucket className="size-4" />}
        resetLabel="Clear fill"
        onPick={(color) => onStyle({ bg: color })}
        onReset={() => onStyle({ bg: undefined })}
      />

      <Sep />
      <Btn label="Align left" active={activeStyle?.align === 'left'} onClick={() => onStyle({ align: 'left' })}><AlignLeft /></Btn>
      <Btn label="Align center" active={activeStyle?.align === 'center'} onClick={() => onStyle({ align: 'center' })}><AlignCenter /></Btn>
      <Btn label="Align right" active={activeStyle?.align === 'right'} onClick={() => onStyle({ align: 'right' })}><AlignRight /></Btn>
      <Sep />

      <select
        aria-label="Number format"
        value={fmt}
        onChange={(e) => onStyle({ fmt: e.target.value as NumberFormat })}
        className="h-7 rounded-md border border-input bg-transparent px-1.5 text-xs outline-none focus-visible:border-ring"
      >
        <option value="general">General</option>
        <option value="number">1,234.00</option>
        <option value="currency">$ Currency</option>
        <option value="percent">% Percent</option>
        <option value="date">Date</option>
      </select>
      <button
        type="button"
        aria-label="Decrease decimals"
        title="Decrease decimals"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onStyle({ dec: Math.max(0, dec - 1) })}
        className="rounded px-1.5 py-1 font-mono text-[11px] hover:bg-muted"
      >
        .0
      </button>
      <button
        type="button"
        aria-label="Increase decimals"
        title="Increase decimals"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onStyle({ dec: Math.min(4, dec + 1) })}
        className="rounded px-1.5 py-1 font-mono text-[11px] hover:bg-muted"
      >
        .00
      </button>

      <Sep />
      <Btn label="Sort ascending" onClick={() => onSort('asc')}><ArrowUpAZ /></Btn>
      <Btn label="Sort descending" onClick={() => onSort('desc')}><ArrowDownZA /></Btn>
      <Btn label={isFrozen ? 'Unfreeze panes' : 'Freeze up to active cell'} active={isFrozen} onClick={onToggleFreeze}>
        <Snowflake />
      </Btn>

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Insert chart"
          title="Insert chart from selection"
          className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs hover:bg-muted"
          onMouseDown={(e) => e.preventDefault()}
        >
          <BarChart3 className="size-3.5" /> Chart
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onClick={() => onAddChart('bar')}>Bar chart</DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAddChart('line')}>Line chart</DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAddChart('donut')}>Donut chart</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Btn label="Find and replace" active={findOpen} onClick={onToggleFind}><Search /></Btn>

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Import and export sheet"
          title="Import / Export"
          className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs hover:bg-muted"
          onMouseDown={(e) => e.preventDefault()}
        >
          <Download className="size-3.5" /> File
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onClick={() => fileRef.current?.click()}>
            <Upload className="size-3.5" /> Import (.csv, .tsv, .xlsx)
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onExportXlsx}>Export .xlsx</DropdownMenuItem>
          <DropdownMenuItem onClick={onExportCsv}>Export .csv</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
