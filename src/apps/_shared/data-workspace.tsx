import { Download, Kanban, Plus, Search, Table2, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { MetricTile, ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadCsv, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

export type FieldType = 'text' | 'number' | 'date' | 'select' | 'textarea' | 'email'

export interface WorkspaceField {
  key: string
  label: string
  type: FieldType
  options?: readonly string[]
  required?: boolean
  placeholder?: string
  showInTable?: boolean
  format?: (value: unknown, row: WorkspaceRow) => string
}

export interface WorkspaceRow {
  id: string
  [key: string]: string | number | boolean | undefined
}

export interface WorkspaceMetric {
  label: string
  value: (rows: readonly WorkspaceRow[]) => string | number
  sub?: (rows: readonly WorkspaceRow[]) => string
  tone?: 'default' | 'positive' | 'warning' | 'danger'
}

export interface DataWorkspaceConfig {
  slug: string
  title: string
  subtitle: string
  entityLabel: string
  statusField?: string
  statusOptions?: readonly string[]
  statusTone?: (status: string) => 'neutral' | 'info' | 'success' | 'warning' | 'danger'
  fields: readonly WorkspaceField[]
  metrics?: readonly WorkspaceMetric[]
  initialRows: readonly WorkspaceRow[]
  enableKanban?: boolean
  extraToolbar?: React.ReactNode
}

export function DataWorkspace({ config }: { config: DataWorkspaceConfig }) {
  const [rows, setRows] = useAppState<WorkspaceRow[]>(config.slug, 'rows', [...config.initialRows])
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [view, setView] = useState<'table' | 'board'>('table')
  const [editing, setEditing] = useState<WorkspaceRow | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [formState, setFormState] = useState<Record<string, string>>({})

  const tableFields = useMemo(
    () => config.fields.filter((f) => f.showInTable !== false),
    [config.fields],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (config.statusField && statusFilter !== 'all' && String(row[config.statusField] ?? '') !== statusFilter) {
        return false
      }
      if (!q) return true
      return Object.values(row).some((v) => String(v ?? '').toLowerCase().includes(q))
    })
  }, [config.statusField, query, rows, statusFilter])

  function openNew() {
    const defaults: Record<string, string> = {}
    for (const f of config.fields) {
      defaults[f.key] = f.type === 'select' && f.options?.length ? f.options[0] : ''
    }
    setEditing(null)
    setFormState(defaults)
    setModalOpen(true)
  }

  function openEdit(row: WorkspaceRow) {
    const next: Record<string, string> = {}
    for (const f of config.fields) {
      next[f.key] = String(row[f.key] ?? '')
    }
    setEditing(row)
    setFormState(next)
    setModalOpen(true)
  }

  function saveForm(e: React.FormEvent) {
    e.preventDefault()
    const nextRow: WorkspaceRow = { id: editing?.id ?? uid(config.slug) }
    for (const f of config.fields) {
      const raw = formState[f.key] ?? ''
      nextRow[f.key] = f.type === 'number' ? Number(raw) || 0 : raw.trim()
    }
    setRows((prev) =>
      editing ? prev.map((r) => (r.id === editing.id ? nextRow : r)) : [nextRow, ...prev],
    )
    setModalOpen(false)
  }

  function removeRow(id: string) {
    setRows((prev) => prev.filter((r) => r.id !== id))
  }

  function moveStatus(id: string, status: string) {
    if (!config.statusField) return
    const key = config.statusField
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [key]: status } : r)))
  }

  const primaryField = config.fields[0]?.key ?? 'id'

  return (
    <WorkspaceFrame
      title={config.title}
      subtitle={config.subtitle}
      actions={
        <>
          {config.extraToolbar}
          {config.enableKanban && config.statusField && (
            <div className="flex rounded-md border p-0.5">
              <Button
                type="button"
                variant={view === 'table' ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setView('table')}
                className="h-7 gap-1 px-2"
              >
                <Table2 className="size-3.5" /> Table
              </Button>
              <Button
                type="button"
                variant={view === 'board' ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setView('board')}
                className="h-7 gap-1 px-2"
              >
                <Kanban className="size-3.5" /> Board
              </Button>
            </div>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              downloadCsv(
                `${config.slug}.csv`,
                config.fields.map((f) => f.key),
                filtered,
              )
            }
            className="gap-1.5"
          >
            <Download className="size-3.5" /> Export CSV
          </Button>
          <Button type="button" size="sm" onClick={openNew} className="gap-1.5">
            <Plus className="size-3.5" /> New {config.entityLabel}
          </Button>
        </>
      }
    >
      {config.metrics && config.metrics.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {config.metrics.map((m) => (
            <MetricTile
              key={m.label}
              label={m.label}
              value={m.value(rows)}
              sub={m.sub?.(rows)}
              tone={m.tone}
            />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${config.entityLabel.toLowerCase()}s...`}
            className="pl-9"
          />
        </div>
        {config.statusField && config.statusOptions && (
          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              size="sm"
              variant={statusFilter === 'all' ? 'default' : 'outline'}
              onClick={() => setStatusFilter('all')}
            >
              All ({rows.length})
            </Button>
            {config.statusOptions.map((st) => (
              <Button
                key={st}
                type="button"
                size="sm"
                variant={statusFilter === st ? 'default' : 'outline'}
                onClick={() => setStatusFilter(st)}
              >
                {st}
              </Button>
            ))}
          </div>
        )}
      </div>

      {view === 'board' && config.statusField && config.statusOptions ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {config.statusOptions.map((col) => {
            const colRows = filtered.filter((r) => String(r[config.statusField!] ?? '') === col)
            return (
              <div key={col} className="flex flex-col gap-2.5 rounded-xl border bg-muted/30 p-3">
                <div className="flex items-center justify-between">
                  <StatusPill label={col} tone={config.statusTone?.(col) ?? 'neutral'} />
                  <span className="text-xs text-muted-foreground">{colRows.length}</span>
                </div>
                <div className="flex flex-col gap-2">
                  {colRows.map((row) => (
                    <div key={row.id} className="rounded-lg border bg-card p-3 shadow-2xs">
                      <button
                        type="button"
                        onClick={() => openEdit(row)}
                        className="w-full text-left font-medium hover:text-primary"
                      >
                        {String(row[primaryField] ?? '')}
                      </button>
                      <div className="mt-1.5 flex flex-col gap-0.5 text-xs text-muted-foreground">
                        {tableFields.slice(1, 4).map((f) => {
                          if (f.key === config.statusField) return null
                          const val = f.format ? f.format(row[f.key], row) : String(row[f.key] ?? '')
                          if (!val) return null
                          return (
                            <span key={f.key} className="truncate">
                              {f.label}: <span className="text-foreground">{val}</span>
                            </span>
                          )
                        })}
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-1 border-t pt-2">
                        <select
                          aria-label="Move stage"
                          value={col}
                          onChange={(e) => moveStatus(row.id, e.target.value)}
                          className="rounded border bg-background px-1.5 py-0.5 text-xs"
                        >
                          {config.statusOptions!.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Delete"
                          onClick={() => removeRow(row.id)}
                        >
                          <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  {colRows.length === 0 && (
                    <p className="py-4 text-center text-xs text-muted-foreground">Empty</p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
                {tableFields.map((f) => (
                  <th key={f.key} className="px-4 py-3 font-medium">
                    {f.label}
                  </th>
                ))}
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={tableFields.length + 1} className="px-4 py-10 text-center text-muted-foreground">
                    No {config.entityLabel.toLowerCase()}s found. Click &ldquo;New {config.entityLabel}&rdquo; to add one.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr key={row.id} className="border-b last:border-0 hover:bg-muted/20">
                    {tableFields.map((f, i) => {
                      const raw = row[f.key]
                      const formatted = f.format ? f.format(raw, row) : String(raw ?? '—')
                      return (
                        <td key={f.key} className="px-4 py-3">
                          {f.key === config.statusField ? (
                            <StatusPill
                              label={String(raw ?? '')}
                              tone={config.statusTone?.(String(raw ?? '')) ?? 'neutral'}
                            />
                          ) : i === 0 ? (
                            <button
                              type="button"
                              onClick={() => openEdit(row)}
                              className="font-medium text-foreground hover:text-primary hover:underline"
                            >
                              {formatted}
                            </button>
                          ) : (
                            <span className="text-muted-foreground">{formatted || '—'}</span>
                          )}
                        </td>
                      )
                    })}
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button type="button" variant="ghost" size="sm" onClick={() => openEdit(row)}>
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Delete"
                          onClick={() => removeRow(row.id)}
                        >
                          <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <ModalSheet
        open={modalOpen}
        title={editing ? `Edit ${config.entityLabel}` : `New ${config.entityLabel}`}
        onClose={() => setModalOpen(false)}
      >
        <form className="flex flex-col gap-3" onSubmit={saveForm}>
          {config.fields.map((f) => (
            <div key={f.key} className="flex flex-col gap-1.5">
              <Label htmlFor={`field-${f.key}`}>{f.label}</Label>
              {f.type === 'select' && f.options ? (
                <select
                  id={`field-${f.key}`}
                  value={formState[f.key] ?? f.options[0] ?? ''}
                  onChange={(e) => setFormState((s) => ({ ...s, [f.key]: e.target.value }))}
                  className="h-9 rounded-md border bg-background px-3 text-sm"
                >
                  {f.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea
                  id={`field-${f.key}`}
                  rows={3}
                  value={formState[f.key] ?? ''}
                  onChange={(e) => setFormState((s) => ({ ...s, [f.key]: e.target.value }))}
                  placeholder={f.placeholder}
                  className="rounded-md border bg-background px-3 py-2 text-sm"
                />
              ) : (
                <Input
                  id={`field-${f.key}`}
                  type={f.type}
                  required={f.required}
                  step={f.type === 'number' ? 'any' : undefined}
                  value={formState[f.key] ?? ''}
                  onChange={(e) => setFormState((s) => ({ ...s, [f.key]: e.target.value }))}
                  placeholder={f.placeholder}
                />
              )}
            </div>
          ))}
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save {config.entityLabel}</Button>
          </div>
        </form>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
