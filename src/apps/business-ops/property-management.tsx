import { Building2, CheckCircle2, Download, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MetricTile, ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadCsv, formatMoney, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

const RENT_STATUSES = ['Paid', 'Due', 'Late'] as const
type RentStatus = (typeof RENT_STATUSES)[number]

const MAINT_STATUSES = ['None', 'Open', 'Scheduled', 'Resolved'] as const
type MaintenanceStatus = (typeof MAINT_STATUSES)[number]

interface LeaseUnit {
  id: string
  property: string
  unit: string
  tenant: string
  monthlyRent: number
  leaseEnd: string
  rentStatus: RentStatus
  maintenanceStatus: MaintenanceStatus
}

const INITIAL_UNITS: LeaseUnit[] = [
  {
    id: 'pm_1',
    property: 'Oakwood Residences',
    unit: '101A',
    tenant: 'Hannah Abbott',
    monthlyRent: 2150,
    leaseEnd: '2027-03-31',
    rentStatus: 'Paid',
    maintenanceStatus: 'None',
  },
  {
    id: 'pm_2',
    property: 'Oakwood Residences',
    unit: '204B',
    tenant: 'Owen Gallagher',
    monthlyRent: 2300,
    leaseEnd: '2026-11-30',
    rentStatus: 'Due',
    maintenanceStatus: 'Scheduled',
  },
  {
    id: 'pm_3',
    property: 'Riverview Lofts',
    unit: '305',
    tenant: 'Nadia Benali',
    monthlyRent: 2850,
    leaseEnd: '2027-06-30',
    rentStatus: 'Late',
    maintenanceStatus: 'Open',
  },
  {
    id: 'pm_4',
    property: 'Riverview Lofts',
    unit: '402',
    tenant: '',
    monthlyRent: 2700,
    leaseEnd: '',
    rentStatus: 'Due',
    maintenanceStatus: 'Resolved',
  },
  {
    id: 'pm_5',
    property: 'Maple Terrace',
    unit: '12',
    tenant: 'Lucas & Mei Chen',
    monthlyRent: 1950,
    leaseEnd: '2027-01-31',
    rentStatus: 'Paid',
    maintenanceStatus: 'None',
  },
]

function rentTone(status: RentStatus, occupied: boolean): 'neutral' | 'success' | 'warning' | 'danger' {
  if (!occupied) return 'neutral'
  if (status === 'Paid') return 'success'
  if (status === 'Due') return 'warning'
  return 'danger'
}

function maintTone(status: MaintenanceStatus): 'neutral' | 'info' | 'warning' | 'success' {
  if (status === 'Open') return 'warning'
  if (status === 'Scheduled') return 'info'
  if (status === 'Resolved') return 'success'
  return 'neutral'
}

export default function PropertyManagementApp() {
  const [units, setUnits] = useAppState<LeaseUnit[]>('property-management', 'units', INITIAL_UNITS)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'All' | RentStatus | 'Vacant'>('All')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<LeaseUnit | null>(null)
  const [form, setForm] = useState({
    property: '',
    unit: '',
    tenant: '',
    monthlyRent: '2000',
    leaseEnd: '',
    rentStatus: 'Due' as RentStatus,
    maintenanceStatus: 'None' as MaintenanceStatus,
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return units.filter((u) => {
      const occupied = u.tenant.trim().length > 0
      if (statusFilter === 'Vacant' && occupied) return false
      if (statusFilter !== 'All' && statusFilter !== 'Vacant') {
        if (!occupied || u.rentStatus !== statusFilter) return false
      }
      if (!q) return true
      return (
        u.property.toLowerCase().includes(q) ||
        u.unit.toLowerCase().includes(q) ||
        u.tenant.toLowerCase().includes(q)
      )
    })
  }, [search, statusFilter, units])

  const kpis = useMemo(() => {
    const total = units.length
    const occupiedList = units.filter((u) => u.tenant.trim().length > 0)
    const occupancyPct = total > 0 ? Math.round((occupiedList.length / total) * 100) : 0
    const collected = occupiedList
      .filter((u) => u.rentStatus === 'Paid')
      .reduce((s, u) => s + u.monthlyRent, 0)
    const potential = occupiedList.reduce((s, u) => s + u.monthlyRent, 0)
    const openMaint = units.filter((u) => u.maintenanceStatus === 'Open' || u.maintenanceStatus === 'Scheduled').length
    const lateCount = occupiedList.filter((u) => u.rentStatus === 'Late').length
    return { total, occupied: occupiedList.length, occupancyPct, collected, potential, openMaint, lateCount }
  }, [units])

  function markPaid(id: string) {
    setUnits((prev) =>
      prev.map((u) => (u.id === id ? { ...u, rentStatus: 'Paid' } : u)),
    )
    toast.success('Rent marked as Paid')
  }

  function openNew() {
    setEditing(null)
    setForm({
      property: '',
      unit: '',
      tenant: '',
      monthlyRent: '2000',
      leaseEnd: '',
      rentStatus: 'Due',
      maintenanceStatus: 'None',
    })
    setModalOpen(true)
  }

  function openEdit(u: LeaseUnit) {
    setEditing(u)
    setForm({
      property: u.property,
      unit: u.unit,
      tenant: u.tenant,
      monthlyRent: String(u.monthlyRent),
      leaseEnd: u.leaseEnd,
      rentStatus: u.rentStatus,
      maintenanceStatus: u.maintenanceStatus,
    })
    setModalOpen(true)
  }

  function saveUnit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.property.trim() || !form.unit.trim()) return
    const next: LeaseUnit = {
      id: editing?.id ?? uid('unit'),
      property: form.property.trim(),
      unit: form.unit.trim(),
      tenant: form.tenant.trim(),
      monthlyRent: Math.max(0, Number(form.monthlyRent) || 0),
      leaseEnd: form.leaseEnd,
      rentStatus: form.rentStatus,
      maintenanceStatus: form.maintenanceStatus,
    }
    setUnits((prev) => (editing ? prev.map((u) => (u.id === editing.id ? next : u)) : [next, ...prev]))
    toast.success(editing ? 'Unit updated' : 'Unit added to ledger')
    setModalOpen(false)
  }

  function exportCsv() {
    downloadCsv(
      `property-ledger-${todayIso()}.csv`,
      ['property', 'unit', 'tenant', 'monthlyRent', 'leaseEnd', 'rentStatus', 'maintenanceStatus'],
      filtered.map((u) => ({
        ...u,
        tenant: u.tenant || 'Vacant',
        rentStatus: u.tenant ? u.rentStatus : 'Vacant',
      })),
    )
  }

  return (
    <WorkspaceFrame
      title="Property Management"
      subtitle="Units & leases ledger, rent collection tracking, occupancy KPIs, and maintenance status."
      actions={
        <>
          <Button type="button" variant="outline" size="sm" onClick={exportCsv} className="gap-1.5">
            <Download className="size-3.5" /> Export CSV
          </Button>
          <Button type="button" size="sm" onClick={openNew} className="gap-1.5">
            <Plus className="size-3.5" /> Add Unit
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile
          label="Occupancy Rate"
          value={`${kpis.occupancyPct}%`}
          sub={`${kpis.occupied} of ${kpis.total} units leased`}
          tone={kpis.occupancyPct >= 85 ? 'positive' : 'warning'}
        />
        <MetricTile
          label="Monthly Collected Rent"
          value={formatMoney(kpis.collected)}
          sub={`of ${formatMoney(kpis.potential)} billed`}
          tone="positive"
        />
        <MetricTile
          label="Outstanding Rent"
          value={formatMoney(Math.max(0, kpis.potential - kpis.collected))}
          sub={kpis.lateCount > 0 ? `${kpis.lateCount} late account(s)` : 'No late accounts'}
          tone={kpis.lateCount > 0 ? 'danger' : 'default'}
        />
        <MetricTile
          label="Active Maintenance"
          value={kpis.openMaint}
          sub="Open or scheduled requests"
          tone={kpis.openMaint > 0 ? 'warning' : 'default'}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search property, unit, or tenant..."
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {(['All', ...RENT_STATUSES, 'Vacant'] as const).map((st) => (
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
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <th className="px-4 py-3 font-medium">Property / Unit</th>
              <th className="px-4 py-3 font-medium">Tenant</th>
              <th className="px-4 py-3 text-right font-medium">Monthly Rent</th>
              <th className="px-4 py-3 font-medium">Lease End</th>
              <th className="px-4 py-3 font-medium">Rent Status</th>
              <th className="px-4 py-3 font-medium">Maintenance</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => {
              const occupied = u.tenant.trim().length > 0
              return (
                <tr key={u.id} className="border-b last:border-0 hover:bg-muted/20">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openEdit(u)}
                      className="text-left font-medium hover:text-primary hover:underline"
                    >
                      {u.property}
                    </button>
                    <div className="text-xs text-muted-foreground">Unit {u.unit}</div>
                  </td>
                  <td className="px-4 py-3">
                    {occupied ? (
                      u.tenant
                    ) : (
                      <span className="italic text-muted-foreground">Vacant</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-medium tabular-nums">
                    {formatMoney(u.monthlyRent)}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground tabular-nums">
                    {u.leaseEnd || '—'}
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill
                      label={occupied ? u.rentStatus : 'Vacant'}
                      tone={rentTone(u.rentStatus, occupied)}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill label={u.maintenanceStatus} tone={maintTone(u.maintenanceStatus)} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      {occupied && u.rentStatus !== 'Paid' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => markPaid(u.id)}
                          className="gap-1 text-emerald-600 dark:text-emerald-400"
                        >
                          <CheckCircle2 className="size-3" /> Mark Paid
                        </Button>
                      )}
                      <Button type="button" variant="ghost" size="sm" onClick={() => openEdit(u)}>
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete unit ${u.unit}`}
                        onClick={() => setUnits((prev) => prev.filter((item) => item.id !== u.id))}
                      >
                        <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </div>
                  </td>
                </tr>
              )
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                  <Building2 className="mx-auto mb-2 size-5 opacity-50" />
                  No units match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <ModalSheet
        open={modalOpen}
        title={editing ? 'Edit Unit & Lease' : 'Add Unit'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={saveUnit} className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pm-prop">Property Name</Label>
              <Input
                id="pm-prop"
                required
                value={form.property}
                onChange={(e) => setForm((f) => ({ ...f, property: e.target.value }))}
                placeholder="Oakwood Residences"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pm-unit">Unit #</Label>
              <Input
                id="pm-unit"
                required
                value={form.unit}
                onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                placeholder="204B"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pm-tenant">Tenant Name (leave blank if Vacant)</Label>
            <Input
              id="pm-tenant"
              value={form.tenant}
              onChange={(e) => setForm((f) => ({ ...f, tenant: e.target.value }))}
              placeholder="Tenant full name"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pm-rent">Monthly Rent (USD)</Label>
              <Input
                id="pm-rent"
                type="number"
                min="0"
                step="25"
                required
                value={form.monthlyRent}
                onChange={(e) => setForm((f) => ({ ...f, monthlyRent: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pm-end">Lease End Date</Label>
              <Input
                id="pm-end"
                type="date"
                value={form.leaseEnd}
                onChange={(e) => setForm((f) => ({ ...f, leaseEnd: e.target.value }))}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pm-status">Rent Status</Label>
              <select
                id="pm-status"
                value={form.rentStatus}
                onChange={(e) => setForm((f) => ({ ...f, rentStatus: e.target.value as RentStatus }))}
                className="h-9 rounded-md border bg-background px-3 text-sm"
              >
                {RENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pm-maint">Maintenance Status</Label>
              <select
                id="pm-maint"
                value={form.maintenanceStatus}
                onChange={(e) =>
                  setForm((f) => ({ ...f, maintenanceStatus: e.target.value as MaintenanceStatus }))
                }
                className="h-9 rounded-md border bg-background px-3 text-sm"
              >
                {MAINT_STATUSES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Add Unit'}</Button>
          </div>
        </form>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
