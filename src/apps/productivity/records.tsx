import { useMemo, useState } from 'react'
import {
  Columns3,
  Download,
  Kanban,
  LayoutGrid,
  Plus,
  Search,
  Star,
  Table2,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { WorkspaceFrame, MetricTile, StatusPill, ModalSheet } from '@/apps/_shared/app-shell'
import { downloadCsv, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

type ColumnType = 'text' | 'number' | 'select' | 'checkbox' | 'date' | 'rating'
type CellValue = string | number | boolean
type ViewMode = 'grid' | 'kanban' | 'gallery'

interface TableColumn {
  id: string
  name: string
  type: ColumnType
  options?: string[]
}

interface TableRow {
  id: string
  cells: Record<string, CellValue>
}

interface DataTable {
  id: string
  name: string
  columns: TableColumn[]
  rows: TableRow[]
}

interface RecordsWorkspaceState {
  tables: DataTable[]
}

const INITIAL_STATE: RecordsWorkspaceState = {
  tables: [
    {
      id: 'tbl_roadmap',
      name: 'Product Roadmap',
      columns: [
        { id: 'c_feature', name: 'Feature', type: 'text' },
        {
          id: 'c_stage',
          name: 'Stage',
          type: 'select',
          options: ['Discovery', 'In Progress', 'Beta', 'Shipped'],
        },
        { id: 'c_effort', name: 'Effort (d)', type: 'number' },
        { id: 'c_impact', name: 'Impact', type: 'rating' },
        { id: 'c_target', name: 'Target Date', type: 'date' },
        { id: 'c_approved', name: 'Approved', type: 'checkbox' },
      ],
      rows: [
        {
          id: 'r_1',
          cells: {
            c_feature: 'Offline Sync Engine',
            c_stage: 'In Progress',
            c_effort: 12,
            c_impact: 5,
            c_target: '2026-06-15',
            c_approved: true,
          },
        },
        {
          id: 'r_2',
          cells: {
            c_feature: 'CSV Smart Importer',
            c_stage: 'Beta',
            c_effort: 5,
            c_impact: 4,
            c_target: '2026-05-20',
            c_approved: true,
          },
        },
        {
          id: 'r_3',
          cells: {
            c_feature: 'Webhook Automations',
            c_stage: 'Discovery',
            c_effort: 8,
            c_impact: 4,
            c_target: '2026-07-01',
            c_approved: false,
          },
        },
        {
          id: 'r_4',
          cells: {
            c_feature: 'Keyboard Navigation',
            c_stage: 'Shipped',
            c_effort: 3,
            c_impact: 5,
            c_target: '2026-04-10',
            c_approved: true,
          },
        },
      ],
    },
    {
      id: 'tbl_vendors',
      name: 'Vendor Directory',
      columns: [
        { id: 'v_name', name: 'Vendor', type: 'text' },
        {
          id: 'v_category',
          name: 'Category',
          type: 'select',
          options: ['Infrastructure', 'Design', 'Analytics', 'Security'],
        },
        { id: 'v_cost', name: 'Monthly ($)', type: 'number' },
        { id: 'v_score', name: 'Rating', type: 'rating' },
        { id: 'v_renewal', name: 'Renewal', type: 'date' },
        { id: 'v_active', name: 'Active', type: 'checkbox' },
      ],
      rows: [
        {
          id: 'vr_1',
          cells: {
            v_name: 'Cloudflare Workers',
            v_category: 'Infrastructure',
            v_cost: 45,
            v_score: 5,
            v_renewal: '2026-12-01',
            v_active: true,
          },
        },
        {
          id: 'vr_2',
          cells: {
            v_name: 'Sentry Monitoring',
            v_category: 'Analytics',
            v_cost: 80,
            v_score: 4,
            v_renewal: '2026-09-15',
            v_active: true,
          },
        },
        {
          id: 'vr_3',
          cells: {
            v_name: 'PenTest Partners',
            v_category: 'Security',
            v_cost: 350,
            v_score: 5,
            v_renewal: '2026-11-01',
            v_active: false,
          },
        },
      ],
    },
  ],
}

function defaultCellValue(col: TableColumn): CellValue {
  switch (col.type) {
    case 'number':
      return 0
    case 'checkbox':
      return false
    case 'rating':
      return 3
    case 'date':
      return todayIso()
    case 'select':
      return col.options?.[0] ?? ''
    case 'text':
      return ''
  }
}

function selectTone(value: string, options: string[] | undefined): 'neutral' | 'info' | 'success' | 'warning' | 'danger' {
  if (!options || options.length === 0) return 'neutral'
  const idx = options.indexOf(value)
  const tones = ['info', 'warning', 'success', 'neutral', 'danger'] as const
  return idx >= 0 ? tones[idx % tones.length] : 'neutral'
}

export default function RecordsApp() {
  const [state, setState] = useAppState<RecordsWorkspaceState>('records', 'workspace', INITIAL_STATE)
  const [activeTableId, setActiveTableId] = useState<string>(() => state.tables[0]?.id ?? '')
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [search, setSearch] = useState('')
  const [selectFilter, setSelectFilter] = useState<string>('all')

  const [tableModalOpen, setTableModalOpen] = useState(false)
  const [newTableName, setNewTableName] = useState('')

  const [colModalOpen, setColModalOpen] = useState(false)
  const [newColName, setNewColName] = useState('')
  const [newColType, setNewColType] = useState<ColumnType>('text')
  const [newColOptions, setNewColOptions] = useState('Todo, Doing, Done')

  const [editingRowId, setEditingRowId] = useState<string | null>(null)

  const activeTable = useMemo(() => {
    return state.tables.find((t) => t.id === activeTableId) ?? state.tables[0] ?? null
  }, [state.tables, activeTableId])

  const selectColumns = useMemo(() => {
    return activeTable?.columns.filter((c) => c.type === 'select') ?? []
  }, [activeTable])

  const primarySelectCol = selectColumns[0] ?? null
  const primaryTextCol =
    activeTable?.columns.find((c) => c.type === 'text') ?? activeTable?.columns[0] ?? null

  const filteredRows = useMemo(() => {
    if (!activeTable) return []
    const q = search.trim().toLowerCase()
    return activeTable.rows.filter((row) => {
      if (selectFilter !== 'all' && primarySelectCol) {
        if (String(row.cells[primarySelectCol.id] ?? '') !== selectFilter) return false
      }
      if (!q) return true
      return activeTable.columns.some((col) =>
        String(row.cells[col.id] ?? '')
          .toLowerCase()
          .includes(q),
      )
    })
  }, [activeTable, search, selectFilter, primarySelectCol])

  const metrics = useMemo(() => {
    if (!activeTable) return { total: 0, cols: 0, checked: 0, avgRating: '—' }
    const checkboxCol = activeTable.columns.find((c) => c.type === 'checkbox')
    const ratingCol = activeTable.columns.find((c) => c.type === 'rating')
    const checked = checkboxCol
      ? activeTable.rows.filter((r) => Boolean(r.cells[checkboxCol.id])).length
      : 0
    let avgRating = '—'
    if (ratingCol && activeTable.rows.length > 0) {
      const sum = activeTable.rows.reduce((acc, r) => acc + Number(r.cells[ratingCol.id] ?? 0), 0)
      avgRating = `${(sum / activeTable.rows.length).toFixed(1)} / 5`
    }
    return {
      total: activeTable.rows.length,
      cols: activeTable.columns.length,
      checked,
      avgRating,
    }
  }, [activeTable])

  const updateActiveTable = (updater: (table: DataTable) => DataTable) => {
    if (!activeTable) return
    setState((prev) => ({
      tables: prev.tables.map((t) => (t.id === activeTable.id ? updater(t) : t)),
    }))
  }

  const updateCell = (rowId: string, colId: string, value: CellValue) => {
    updateActiveTable((table) => ({
      ...table,
      rows: table.rows.map((row) =>
        row.id === rowId ? { ...row, cells: { ...row.cells, [colId]: value } } : row,
      ),
    }))
  }

  const addRow = (overrides?: Record<string, CellValue>) => {
    if (!activeTable) return
    const cells: Record<string, CellValue> = {}
    for (const col of activeTable.columns) {
      cells[col.id] = defaultCellValue(col)
    }
    if (primaryTextCol && !overrides?.[primaryTextCol.id]) {
      cells[primaryTextCol.id] = `New Record ${activeTable.rows.length + 1}`
    }
    if (overrides) {
      Object.assign(cells, overrides)
    }
    const newRow: TableRow = { id: uid('row'), cells }
    updateActiveTable((t) => ({ ...t, rows: [...t.rows, newRow] }))
    toast.success('Row added')
  }

  const deleteRow = (rowId: string) => {
    updateActiveTable((t) => ({ ...t, rows: t.rows.filter((r) => r.id !== rowId) }))
    if (editingRowId === rowId) setEditingRowId(null)
    toast.success('Row deleted')
  }

  const addColumn = () => {
    const name = newColName.trim()
    if (!name) return
    const options =
      newColType === 'select'
        ? newColOptions
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined
    const col: TableColumn = {
      id: uid('col'),
      name,
      type: newColType,
      options: newColType === 'select' && (!options || options.length === 0) ? ['Option 1', 'Option 2'] : options,
    }
    const fallback = defaultCellValue(col)
    updateActiveTable((table) => ({
      ...table,
      columns: [...table.columns, col],
      rows: table.rows.map((r) => ({ ...r, cells: { ...r.cells, [col.id]: fallback } })),
    }))
    setNewColName('')
    setColModalOpen(false)
    toast.success(`Added column "${name}"`)
  }

  const deleteColumn = (colId: string) => {
    if (!activeTable || activeTable.columns.length <= 1) {
      toast.error('Table needs at least one column')
      return
    }
    updateActiveTable((table) => ({
      ...table,
      columns: table.columns.filter((c) => c.id !== colId),
      rows: table.rows.map((r) => {
        const nextCells = { ...r.cells }
        delete nextCells[colId]
        return { ...r, cells: nextCells }
      }),
    }))
    toast.success('Column removed')
  }

  const createTable = () => {
    const name = newTableName.trim()
    if (!name) return
    const statusColId = uid('col')
    const titleColId = uid('col')
    const newTable: DataTable = {
      id: uid('tbl'),
      name,
      columns: [
        { id: titleColId, name: 'Name', type: 'text' },
        { id: statusColId, name: 'Status', type: 'select', options: ['New', 'Active', 'Done'] },
        { id: uid('col'), name: 'Date', type: 'date' },
      ],
      rows: [
        {
          id: uid('row'),
          cells: {
            [titleColId]: 'First Entry',
            [statusColId]: 'New',
          },
        },
      ],
    }
    setState((prev) => ({ tables: [...prev.tables, newTable] }))
    setActiveTableId(newTable.id)
    setSelectFilter('all')
    setNewTableName('')
    setTableModalOpen(false)
    toast.success(`Created table "${name}"`)
  }

  const deleteTable = (tableId: string) => {
    if (state.tables.length <= 1) {
      toast.error('At least one table must remain')
      return
    }
    const nextTable = state.tables.find((t) => t.id !== tableId)
    setState((prev) => ({ tables: prev.tables.filter((t) => t.id !== tableId) }))
    if (activeTableId === tableId && nextTable) {
      setActiveTableId(nextTable.id)
      setSelectFilter('all')
    }
    toast.success('Table deleted')
  }

  const exportCsv = () => {
    if (!activeTable) return
    const headers = activeTable.columns.map((c) => c.name)
    const rows = filteredRows.map((row) => {
      const record: Record<string, unknown> = {}
      for (const col of activeTable.columns) {
        record[col.name] = row.cells[col.id] ?? ''
      }
      return record
    })
    const slug = activeTable.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    downloadCsv(`${slug || 'records'}.csv`, headers, rows)
    toast.success('Exported CSV')
  }

  const renderCellControl = (row: TableRow, col: TableColumn) => {
    const val = row.cells[col.id]
    switch (col.type) {
      case 'text':
        return (
          <input
            type="text"
            value={String(val ?? '')}
            onChange={(e) => updateCell(row.id, col.id, e.target.value)}
            className="w-full min-w-[130px] rounded bg-transparent px-1.5 py-1 text-sm outline-none focus:bg-muted/60"
          />
        )
      case 'number':
        return (
          <input
            type="number"
            value={Number(val ?? 0)}
            onChange={(e) => updateCell(row.id, col.id, Number(e.target.value))}
            className="w-24 rounded bg-transparent px-1.5 py-1 text-sm tabular-nums outline-none focus:bg-muted/60"
          />
        )
      case 'date':
        return (
          <input
            type="date"
            value={String(val ?? '')}
            onChange={(e) => updateCell(row.id, col.id, e.target.value)}
            className="rounded bg-transparent px-1.5 py-1 text-xs outline-none focus:bg-muted/60"
          />
        )
      case 'checkbox':
        return (
          <input
            type="checkbox"
            checked={Boolean(val)}
            onChange={(e) => updateCell(row.id, col.id, e.target.checked)}
            className="size-4 accent-primary"
            aria-label={col.name}
          />
        )
      case 'select':
        return (
          <select
            value={String(val ?? '')}
            onChange={(e) => updateCell(row.id, col.id, e.target.value)}
            aria-label={col.name}
            className="h-7 rounded-md border border-input bg-background px-2 text-xs font-medium outline-none focus-visible:border-ring"
          >
            {(col.options ?? []).map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        )
      case 'rating': {
        const rating = Number(val ?? 0)
        return (
          <div className="inline-flex items-center gap-0.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => updateCell(row.id, col.id, n)}
                aria-label={`Rate ${n} stars`}
                className="p-0.5 text-amber-500 transition-transform hover:scale-110"
              >
                <Star className={cn('size-3.5', n <= rating ? 'fill-amber-400' : 'text-muted-foreground/40')} />
              </button>
            ))}
          </div>
        )
      }
    }
  }

  const editingRow = activeTable?.rows.find((r) => r.id === editingRowId) ?? null

  return (
    <WorkspaceFrame
      title="Records"
      subtitle="Multi-table relational workspace with Grid, Kanban, and Gallery views"
      actions={
        <>
          <Button variant="outline" size="sm" onClick={() => setColModalOpen(true)}>
            <Columns3 className="size-4" />
            Add Field
          </Button>
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download className="size-4" />
            Export CSV
          </Button>
          <Button size="sm" onClick={() => addRow()}>
            <Plus className="size-4" />
            Add Row
          </Button>
        </>
      }
    >
      {/* Table Switcher Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b pb-3">
        {state.tables.map((tbl) => {
          const isActive = tbl.id === activeTable?.id
          return (
            <div
              key={tbl.id}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors',
                isActive
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveTableId(tbl.id)
                  setSelectFilter('all')
                }}
              >
                {tbl.name}
              </button>
              <span className="text-xs opacity-70">{tbl.rows.length}</span>
              {state.tables.length > 1 && (
                <button
                  type="button"
                  onClick={() => deleteTable(tbl.id)}
                  aria-label={`Delete ${tbl.name}`}
                  className="ml-0.5 opacity-60 hover:opacity-100"
                >
                  <Trash2 className="size-3" />
                </button>
              )}
            </div>
          )
        })}
        <Button variant="ghost" size="sm" onClick={() => setTableModalOpen(true)}>
          <Plus className="size-4" />
          New Table
        </Button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricTile label="Records" value={metrics.total} sub={`${filteredRows.length} visible`} />
        <MetricTile label="Fields" value={metrics.cols} sub="Typed columns" />
        <MetricTile label="Checked" value={metrics.checked} tone="positive" sub="Boolean true" />
        <MetricTile label="Avg Rating" value={metrics.avgRating} sub="Across table" />
      </div>

      {/* View Bar & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border bg-card p-0.5">
          {(
            [
              { id: 'grid', label: 'Grid', icon: Table2 },
              { id: 'kanban', label: 'Kanban', icon: Kanban },
              { id: 'gallery', label: 'Gallery', icon: LayoutGrid },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewMode(id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                viewMode === id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter records..."
              className="pl-8"
            />
          </div>
          {primarySelectCol && (
            <select
              aria-label={`Filter by ${primarySelectCol.name}`}
              value={selectFilter}
              onChange={(e) => setSelectFilter(e.target.value)}
              className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs font-medium outline-none"
            >
              <option value="all">All {primarySelectCol.name}</option>
              {(primarySelectCol.options ?? []).map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Active View */}
      {!activeTable ? null : viewMode === 'grid' ? (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-xs font-medium text-muted-foreground">
                <th className="w-10 px-3 py-2.5 text-center">#</th>
                {activeTable.columns.map((col) => (
                  <th key={col.id} className="px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        {col.name}{' '}
                        <span className="font-normal opacity-60">({col.type})</span>
                      </span>
                      {activeTable.columns.length > 1 && (
                        <button
                          type="button"
                          onClick={() => deleteColumn(col.id)}
                          aria-label={`Remove column ${col.name}`}
                          className="text-muted-foreground/60 hover:text-destructive"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
                <th className="w-12 px-2 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredRows.map((row, idx) => (
                <tr key={row.id} className="hover:bg-muted/20">
                  <td className="px-3 py-2 text-center text-xs text-muted-foreground">
                    {idx + 1}
                  </td>
                  {activeTable.columns.map((col) => (
                    <td key={col.id} className="px-2 py-1.5">
                      {renderCellControl(row, col)}
                    </td>
                  ))}
                  <td className="px-2 py-1.5 text-right">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => deleteRow(row.id)}
                      aria-label="Delete row"
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
              {filteredRows.length === 0 && (
                <tr>
                  <td
                    colSpan={activeTable.columns.length + 2}
                    className="py-10 text-center text-sm text-muted-foreground"
                  >
                    No matching records.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="border-t bg-muted/20 px-3 py-2">
            <Button variant="ghost" size="xs" onClick={() => addRow()}>
              <Plus className="size-3.5" />
              Add Row
            </Button>
          </div>
        </div>
      ) : viewMode === 'kanban' ? (
        !primarySelectCol ? (
          <div className="rounded-xl border border-dashed bg-card p-10 text-center">
            <p className="text-sm font-medium">Add a Select field to group records in Kanban view</p>
            <Button size="sm" className="mt-3" onClick={() => { setNewColType('select'); setColModalOpen(true) }}>
              <Plus className="size-4" />
              Add Select Field
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {(primarySelectCol.options ?? []).map((option) => {
              const laneRows = filteredRows.filter(
                (r) => String(r.cells[primarySelectCol.id] ?? '') === option,
              )
              return (
                <div key={option} className="flex flex-col gap-2.5 rounded-xl border bg-muted/25 p-3">
                  <div className="flex items-center justify-between">
                    <StatusPill
                      label={option}
                      tone={selectTone(option, primarySelectCol.options)}
                    />
                    <span className="text-xs text-muted-foreground">{laneRows.length}</span>
                  </div>
                  <div className="space-y-2">
                    {laneRows.map((row) => (
                      <div key={row.id} className="rounded-lg border bg-card p-3 shadow-xs">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingRowId(row.id)}
                            className="text-left text-sm font-medium hover:underline"
                          >
                            {primaryTextCol ? String(row.cells[primaryTextCol.id] || 'Untitled') : 'Record'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteRow(row.id)}
                            className="text-muted-foreground hover:text-destructive"
                            aria-label="Delete card"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                        <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                          {activeTable.columns
                            .filter((c) => c.id !== primaryTextCol?.id && c.id !== primarySelectCol.id)
                            .slice(0, 3)
                            .map((col) => (
                              <div key={col.id} className="flex items-center justify-between gap-2">
                                <span>{col.name}</span>
                                <span className="font-medium text-foreground">
                                  {col.type === 'checkbox'
                                    ? row.cells[col.id]
                                      ? 'Yes'
                                      : 'No'
                                    : col.type === 'rating'
                                      ? `${row.cells[col.id] ?? 0} ★`
                                      : String(row.cells[col.id] ?? '—')}
                                </span>
                              </div>
                            ))}
                        </div>
                        <div className="mt-2.5 border-t pt-2">
                          <select
                            aria-label="Move lane"
                            value={option}
                            onChange={(e) => updateCell(row.id, primarySelectCol.id, e.target.value)}
                            className="h-7 w-full rounded-md border border-input bg-background px-2 text-xs outline-none"
                          >
                            {(primarySelectCol.options ?? []).map((opt) => (
                              <option key={opt} value={opt}>
                                Move to: {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                  <Button
                    variant="ghost"
                    size="xs"
                    className="justify-start"
                    onClick={() => addRow({ [primarySelectCol.id]: option })}
                  >
                    <Plus className="size-3.5" />
                    Add Card
                  </Button>
                </div>
              )
            })}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredRows.map((row) => (
            <div key={row.id} className="flex flex-col justify-between rounded-xl border bg-card p-4">
              <div>
                <div className="flex items-start justify-between gap-2 border-b pb-3">
                  <h3 className="text-sm font-semibold">
                    {primaryTextCol ? String(row.cells[primaryTextCol.id] || 'Untitled') : 'Record'}
                  </h3>
                  {primarySelectCol && (
                    <StatusPill
                      label={String(row.cells[primarySelectCol.id] ?? '')}
                      tone={selectTone(
                        String(row.cells[primarySelectCol.id] ?? ''),
                        primarySelectCol.options,
                      )}
                    />
                  )}
                </div>
                <dl className="mt-3 space-y-2 text-xs">
                  {activeTable.columns
                    .filter((c) => c.id !== primaryTextCol?.id && c.id !== primarySelectCol?.id)
                    .map((col) => (
                      <div key={col.id} className="flex items-center justify-between gap-2">
                        <dt className="text-muted-foreground">{col.name}</dt>
                        <dd className="font-medium">
                          {col.type === 'checkbox'
                            ? row.cells[col.id]
                              ? 'Yes'
                              : 'No'
                            : col.type === 'rating'
                              ? `${row.cells[col.id] ?? 0} / 5 ★`
                              : String(row.cells[col.id] ?? '—')}
                        </dd>
                      </div>
                    ))}
                </dl>
              </div>
              <div className="mt-4 flex justify-end gap-2 border-t pt-3">
                <Button size="xs" variant="outline" onClick={() => setEditingRowId(row.id)}>
                  Edit
                </Button>
                <Button size="xs" variant="destructive" onClick={() => deleteRow(row.id)}>
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Table Modal */}
      <ModalSheet open={tableModalOpen} title="Create New Table" onClose={() => setTableModalOpen(false)}>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="table-name">Table Name</Label>
            <Input
              id="table-name"
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') createTable()
              }}
              placeholder="e.g. Customers, Inventory, Content Calendar"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTableModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={createTable} disabled={!newTableName.trim()}>
              Create Table
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Add Column Modal */}
      <ModalSheet open={colModalOpen} title="Add Typed Field" onClose={() => setColModalOpen(false)}>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="col-name">Field Name</Label>
            <Input
              id="col-name"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="e.g. Owner, Priority, Budget"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="col-type">Field Type</Label>
            <select
              id="col-type"
              value={newColType}
              onChange={(e) => setNewColType(e.target.value as ColumnType)}
              className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none"
            >
              <option value="text">Text</option>
              <option value="number">Number</option>
              <option value="select">Select (Single choice)</option>
              <option value="checkbox">Checkbox</option>
              <option value="date">Date</option>
              <option value="rating">Rating (1–5 stars)</option>
            </select>
          </div>
          {newColType === 'select' && (
            <div className="space-y-1.5">
              <Label htmlFor="col-opts">Options (comma-separated)</Label>
              <Input
                id="col-opts"
                value={newColOptions}
                onChange={(e) => setNewColOptions(e.target.value)}
                placeholder="Todo, In Progress, Done"
              />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setColModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={addColumn} disabled={!newColName.trim()}>
              Add Field
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Edit Record Modal (for Gallery / Kanban) */}
      <ModalSheet
        open={Boolean(editingRow)}
        title="Edit Record"
        onClose={() => setEditingRowId(null)}
      >
        {editingRow && activeTable && (
          <div className="space-y-4">
            {activeTable.columns.map((col) => (
              <div key={col.id} className="space-y-1.5">
                <Label>{col.name}</Label>
                <div className="rounded-lg border p-2">{renderCellControl(editingRow, col)}</div>
              </div>
            ))}
            <div className="flex justify-end pt-2">
              <Button onClick={() => setEditingRowId(null)}>Done</Button>
            </div>
          </div>
        )}
      </ModalSheet>
    </WorkspaceFrame>
  )
}
