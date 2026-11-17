import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { computeSheet, columnLabel } from '@/lib/formula'
import { addColumn, addRow, setCell, type SheetData } from '@/lib/sheet'

interface Props {
  sheet: SheetData
  onChange: (sheet: SheetData) => void
}

/** Spreadsheet grid: click a cell to edit it; formulas show their computed result. */
export function Sheet({ sheet, onChange }: Props) {
  const [selected, setSelected] = useState('A1')
  const [editing, setEditing] = useState<string | null>(null)
  const computed = useMemo(() => computeSheet(sheet.cells), [sheet.cells])

  const displayed = (address: string) => {
    const value = computed[address]
    return value === null || value === undefined ? '' : String(value)
  }

  const startEditing = (address: string) => {
    setSelected(address)
    setEditing(address)
  }

  return (
    <div className="flex flex-1 flex-col overflow-auto">
      <div className="flex items-center gap-2 border-b bg-card px-2 py-1.5">
        <label htmlFor="formula-bar" className="w-12 shrink-0 text-center font-mono text-xs font-medium text-muted-foreground">
          {selected}
        </label>
        <input
          id="formula-bar"
          aria-label="Formula bar"
          value={sheet.cells[selected] ?? ''}
          onChange={(event) => onChange(setCell(sheet, selected, event.target.value))}
          placeholder="Enter a value or =SUM(A1:A3)"
          className="h-8 flex-1 rounded-lg border border-input bg-transparent px-2 font-mono text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
      </div>

      <table className="border-collapse text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 w-10 border-b border-r bg-muted text-xs text-muted-foreground" />
            {Array.from({ length: sheet.cols }, (_, col) => (
              <th key={col} className="min-w-24 border-b border-r bg-muted px-2 py-1 text-center text-xs font-medium text-muted-foreground">
                {columnLabel(col)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: sheet.rows }, (_, row) => (
            <tr key={row}>
              <th className="sticky left-0 z-10 border-b border-r bg-muted px-2 text-xs font-normal text-muted-foreground">
                {row + 1}
              </th>
              {Array.from({ length: sheet.cols }, (_, col) => {
                const address = `${columnLabel(col)}${row + 1}`
                const isFormula = (sheet.cells[address] ?? '').startsWith('=')
                return (
                  <td key={address} data-testid={`cell-${address}`} className="border-b border-r p-0">
                    {editing === address ? (
                      <input
                        aria-label={`Cell ${address}`}
                        autoFocus
                        value={sheet.cells[address] ?? ''}
                        onChange={(event) => onChange(setCell(sheet, address, event.target.value))}
                        onBlur={() => setEditing(null)}
                        onKeyDown={(event) => { if (event.key === 'Enter') setEditing(null) }}
                        className="h-8 w-full bg-transparent px-2 font-mono text-sm outline-none ring-2 ring-ring"
                      />
                    ) : (
                      <button
                        type="button"
                        aria-label={`Cell ${address}`}
                        onClick={() => startEditing(address)}
                        onDoubleClick={() => startEditing(address)}
                        title={sheet.cells[address] || undefined}
                        className={`h-8 w-full px-2 text-left font-mono text-sm ${isFormula ? 'text-foreground' : ''}`}
                      >
                        {displayed(address)}
                      </button>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>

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
