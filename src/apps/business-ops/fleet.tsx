import { Download, Fuel, Plus, Search, Trash2, Truck, Wrench } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MetricTile, ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadCsv, formatMoney, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

const VEHICLE_STATUSES = ['Active', 'In Service', 'Out of Service'] as const
type VehicleStatus = (typeof VEHICLE_STATUSES)[number]

const LOG_TYPES = ['Fuel', 'Maintenance', 'Repair'] as const
type LogType = (typeof LOG_TYPES)[number]

interface Vehicle {
  id: string
  name: string
  plate: string
  vin: string
  odometerKm: number
  status: VehicleStatus
  nextServiceKm: number
}

interface FleetLog {
  id: string
  vehicleId: string
  date: string
  type: LogType
  odometerKm: number
  liters: number
  cost: number
  vendor: string
  notes: string
}

const INITIAL_VEHICLES: Vehicle[] = [
  {
    id: 'veh_1',
    name: 'Ford Transit Cargo #12',
    plate: 'FLT-4821',
    vin: '1FTBW2CM9MKA10482',
    odometerKm: 64200,
    status: 'Active',
    nextServiceKm: 65000,
  },
  {
    id: 'veh_2',
    name: 'Mercedes Sprinter #07',
    plate: 'FLT-2910',
    vin: 'WD3PF4CD8KP992104',
    odometerKm: 91850,
    status: 'Active',
    nextServiceKm: 92000,
  },
  {
    id: 'veh_3',
    name: 'Isuzu NPR Box Truck #03',
    plate: 'FLT-1109',
    vin: 'JALC4W169N7003912',
    odometerKm: 128400,
    status: 'In Service',
    nextServiceKm: 135000,
  },
  {
    id: 'veh_4',
    name: 'Ram ProMaster #19',
    plate: 'FLT-7740',
    vin: '3C6TRVDG5NE118204',
    odometerKm: 41300,
    status: 'Out of Service',
    nextServiceKm: 45000,
  },
]

const INITIAL_LOGS: FleetLog[] = [
  {
    id: 'flog_1',
    vehicleId: 'veh_1',
    date: todayIso(),
    type: 'Fuel',
    odometerKm: 63620,
    liters: 68,
    cost: 112.2,
    vendor: 'Shell Fleet',
    notes: 'Regular highway route fill-up',
  },
  {
    id: 'flog_2',
    vehicleId: 'veh_1',
    date: todayIso(),
    type: 'Fuel',
    odometerKm: 64200,
    liters: 64,
    cost: 105.6,
    vendor: 'Chevron Station #14',
    notes: 'Full tank',
  },
  {
    id: 'flog_3',
    vehicleId: 'veh_2',
    date: todayIso(),
    type: 'Fuel',
    odometerKm: 91200,
    liters: 75,
    cost: 126,
    vendor: 'Shell Fleet',
    notes: 'Diesel refill',
  },
  {
    id: 'flog_4',
    vehicleId: 'veh_2',
    date: todayIso(),
    type: 'Fuel',
    odometerKm: 91850,
    liters: 72,
    cost: 120.96,
    vendor: 'Pilot Travel Center',
    notes: 'Diesel refill',
  },
  {
    id: 'flog_5',
    vehicleId: 'veh_3',
    date: todayIso(),
    type: 'Maintenance',
    odometerKm: 128400,
    liters: 0,
    cost: 640,
    vendor: 'Metro Truck Service',
    notes: 'Brake pad replacement & 128k PM inspection',
  },
]

function statusTone(status: VehicleStatus): 'success' | 'warning' | 'danger' {
  if (status === 'Active') return 'success'
  if (status === 'In Service') return 'warning'
  return 'danger'
}

export default function FleetApp() {
  const [vehicles, setVehicles] = useAppState<Vehicle[]>('fleet', 'vehicles', INITIAL_VEHICLES)
  const [logs, setLogs] = useAppState<FleetLog[]>('fleet', 'logs', INITIAL_LOGS)

  const [tab, setTab] = useState<'vehicles' | 'logs'>('vehicles')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'All' | VehicleStatus>('All')

  const [vehModalOpen, setVehModalOpen] = useState(false)
  const [editingVeh, setEditingVeh] = useState<Vehicle | null>(null)
  const [vehForm, setVehForm] = useState({
    name: '',
    plate: '',
    vin: '',
    odometerKm: '0',
    status: 'Active' as VehicleStatus,
    nextServiceKm: '10000',
  })

  const [logModalOpen, setLogModalOpen] = useState(false)
  const [logForm, setLogForm] = useState({
    vehicleId: '',
    date: todayIso(),
    type: 'Fuel' as LogType,
    odometerKm: '',
    liters: '',
    cost: '',
    vendor: '',
    notes: '',
  })

  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles])

  const metrics = useMemo(() => {
    const active = vehicles.filter((v) => v.status === 'Active').length
    const serviceDue = vehicles.filter((v) => v.odometerKm >= v.nextServiceKm - 500).length
    const fuelLogs = logs.filter((l) => l.type === 'Fuel')
    const totalFuelCost = fuelLogs.reduce((s, l) => s + l.cost, 0)
    const totalServiceCost = logs.filter((l) => l.type !== 'Fuel').reduce((s, l) => s + l.cost, 0)

    // Compute average efficiency (L / 100 km) across consecutive fuel entries per vehicle
    const byVehicle = new Map<string, FleetLog[]>()
    for (const l of fuelLogs) {
      const list = byVehicle.get(l.vehicleId) ?? []
      list.push(l)
      byVehicle.set(l.vehicleId, list)
    }
    let totalDist = 0
    let totalLiters = 0
    for (const list of byVehicle.values()) {
      const sorted = [...list].sort((a, b) => a.odometerKm - b.odometerKm)
      for (let i = 1; i < sorted.length; i++) {
        const dist = sorted[i].odometerKm - sorted[i - 1].odometerKm
        if (dist > 0 && sorted[i].liters > 0) {
          totalDist += dist
          totalLiters += sorted[i].liters
        }
      }
    }
    const avgLPer100 = totalDist > 0 ? (totalLiters / totalDist) * 100 : null

    return { active, serviceDue, totalFuelCost, totalServiceCost, avgLPer100 }
  }, [logs, vehicles])

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase()
    return vehicles.filter((v) => {
      if (statusFilter !== 'All' && v.status !== statusFilter) return false
      if (!q) return true
      return (
        v.name.toLowerCase().includes(q) ||
        v.plate.toLowerCase().includes(q) ||
        v.vin.toLowerCase().includes(q)
      )
    })
  }, [search, statusFilter, vehicles])

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return logs.filter((l) => {
      if (!q) return true
      const v = vehicleMap.get(l.vehicleId)
      return (
        l.vendor.toLowerCase().includes(q) ||
        l.notes.toLowerCase().includes(q) ||
        l.type.toLowerCase().includes(q) ||
        (v?.name.toLowerCase().includes(q) ?? false) ||
        (v?.plate.toLowerCase().includes(q) ?? false)
      )
    })
  }, [logs, search, vehicleMap])

  function openNewVehicle() {
    setEditingVeh(null)
    setVehForm({ name: '', plate: '', vin: '', odometerKm: '0', status: 'Active', nextServiceKm: '10000' })
    setVehModalOpen(true)
  }

  function openEditVehicle(v: Vehicle) {
    setEditingVeh(v)
    setVehForm({
      name: v.name,
      plate: v.plate,
      vin: v.vin,
      odometerKm: String(v.odometerKm),
      status: v.status,
      nextServiceKm: String(v.nextServiceKm),
    })
    setVehModalOpen(true)
  }

  function saveVehicle(e: React.FormEvent) {
    e.preventDefault()
    if (!vehForm.name.trim()) return
    const next: Vehicle = {
      id: editingVeh?.id ?? uid('veh'),
      name: vehForm.name.trim(),
      plate: vehForm.plate.trim().toUpperCase(),
      vin: vehForm.vin.trim().toUpperCase(),
      odometerKm: Math.max(0, Number(vehForm.odometerKm) || 0),
      status: vehForm.status,
      nextServiceKm: Math.max(0, Number(vehForm.nextServiceKm) || 0),
    }
    setVehicles((prev) =>
      editingVeh ? prev.map((v) => (v.id === editingVeh.id ? next : v)) : [next, ...prev],
    )
    toast.success(editingVeh ? 'Vehicle updated' : 'Vehicle added to fleet')
    setVehModalOpen(false)
  }

  function openNewLog() {
    const firstVeh = vehicles[0]
    setLogForm({
      vehicleId: firstVeh?.id ?? '',
      date: todayIso(),
      type: 'Fuel',
      odometerKm: firstVeh ? String(firstVeh.odometerKm) : '',
      liters: '',
      cost: '',
      vendor: '',
      notes: '',
    })
    setLogModalOpen(true)
  }

  function saveLog(e: React.FormEvent) {
    e.preventDefault()
    if (!logForm.vehicleId) return
    const odo = Math.max(0, Number(logForm.odometerKm) || 0)
    const entry: FleetLog = {
      id: uid('flog'),
      vehicleId: logForm.vehicleId,
      date: logForm.date || todayIso(),
      type: logForm.type,
      odometerKm: odo,
      liters: logForm.type === 'Fuel' ? Math.max(0, Number(logForm.liters) || 0) : 0,
      cost: Math.max(0, Number(logForm.cost) || 0),
      vendor: logForm.vendor.trim(),
      notes: logForm.notes.trim(),
    }
    setLogs((prev) => [entry, ...prev])
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === entry.vehicleId && odo > v.odometerKm ? { ...v, odometerKm: odo } : v,
      ),
    )
    toast.success(`Recorded ${entry.type} entry`)
    setLogModalOpen(false)
  }

  function exportCsv() {
    if (tab === 'vehicles') {
      downloadCsv(
        `fleet-vehicles-${todayIso()}.csv`,
        ['name', 'plate', 'vin', 'odometerKm', 'status', 'nextServiceKm'],
        filteredVehicles.map((v) => ({ ...v })),
      )
    } else {
      downloadCsv(
        `fleet-logs-${todayIso()}.csv`,
        ['date', 'vehicle', 'type', 'odometerKm', 'liters', 'cost', 'vendor', 'notes'],
        filteredLogs.map((l) => ({
          ...l,
          vehicle: vehicleMap.get(l.vehicleId)?.name ?? l.vehicleId,
        })),
      )
    }
  }

  return (
    <WorkspaceFrame
      title="Fleet Management"
      subtitle="Vehicle registry, odometer & service intervals, and fuel/maintenance efficiency tracking."
      actions={
        <>
          <div className="flex rounded-md border p-0.5">
            <Button
              type="button"
              size="sm"
              variant={tab === 'vehicles' ? 'secondary' : 'ghost'}
              onClick={() => setTab('vehicles')}
              className="h-7 gap-1.5 px-2.5"
            >
              <Truck className="size-3.5" /> Vehicles ({vehicles.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tab === 'logs' ? 'secondary' : 'ghost'}
              onClick={() => setTab('logs')}
              className="h-7 gap-1.5 px-2.5"
            >
              <Fuel className="size-3.5" /> Fuel & Service ({logs.length})
            </Button>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={exportCsv} className="gap-1.5">
            <Download className="size-3.5" /> Export CSV
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={tab === 'vehicles' ? openNewVehicle : openNewLog}
            className="gap-1.5"
          >
            <Plus className="size-3.5" /> {tab === 'vehicles' ? 'Add Vehicle' : 'Log Entry'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile
          label="Active Vehicles"
          value={`${metrics.active} / ${vehicles.length}`}
          sub="Ready for dispatch"
          tone="positive"
        />
        <MetricTile
          label="Service Due Soon"
          value={metrics.serviceDue}
          sub="Within 500 km of interval"
          tone={metrics.serviceDue > 0 ? 'warning' : 'default'}
        />
        <MetricTile
          label="Total Fuel Cost"
          value={formatMoney(metrics.totalFuelCost)}
          sub={`Service & repairs: ${formatMoney(metrics.totalServiceCost)}`}
        />
        <MetricTile
          label="Avg Fuel Efficiency"
          value={metrics.avgLPer100 !== null ? `${metrics.avgLPer100.toFixed(1)} L/100km` : '—'}
          sub={
            metrics.avgLPer100 !== null
              ? `${(100 / metrics.avgLPer100).toFixed(1)} km/L across fill-ups`
              : 'Add 2+ fuel logs per vehicle'
          }
          tone="positive"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tab === 'vehicles' ? 'Search name, plate, or VIN...' : 'Search vehicle, vendor, or notes...'}
            className="pl-9"
          />
        </div>
        {tab === 'vehicles' && (
          <div className="flex flex-wrap gap-1">
            {(['All', ...VEHICLE_STATUSES] as const).map((st) => (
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

      {tab === 'vehicles' ? (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 font-medium">Vehicle</th>
                <th className="px-4 py-3 font-medium">Plate</th>
                <th className="px-4 py-3 font-medium">VIN</th>
                <th className="px-4 py-3 text-right font-medium">Odometer</th>
                <th className="px-4 py-3 text-right font-medium">Next Service</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredVehicles.map((v) => {
                const kmLeft = v.nextServiceKm - v.odometerKm
                return (
                  <tr key={v.id} className="border-b last:border-0 hover:bg-muted/20">
                    <td className="px-4 py-3 font-medium">
                      <button
                        type="button"
                        onClick={() => openEditVehicle(v)}
                        className="hover:text-primary hover:underline"
                      >
                        {v.name}
                      </button>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{v.plate}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{v.vin}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{v.odometerKm.toLocaleString()} km</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <div>{v.nextServiceKm.toLocaleString()} km</div>
                      {kmLeft <= 500 && (
                        <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                          {kmLeft <= 0 ? 'Overdue' : `${kmLeft} km left`}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill label={v.status} tone={statusTone(v.status)} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button type="button" variant="ghost" size="sm" onClick={() => openEditVehicle(v)}>
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Delete ${v.name}`}
                          onClick={() => setVehicles((prev) => prev.filter((item) => item.id !== v.id))}
                        >
                          <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {filteredVehicles.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                    No vehicles found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Vehicle</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 text-right font-medium">Odometer</th>
                <th className="px-4 py-3 text-right font-medium">Fuel (L)</th>
                <th className="px-4 py-3 text-right font-medium">Cost</th>
                <th className="px-4 py-3 font-medium">Vendor / Notes</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map((l) => {
                const v = vehicleMap.get(l.vehicleId)
                return (
                  <tr key={l.id} className="border-b last:border-0 hover:bg-muted/20">
                    <td className="px-4 py-3 text-muted-foreground tabular-nums">{l.date}</td>
                    <td className="px-4 py-3 font-medium">
                      {v ? `${v.name} (${v.plate})` : 'Unknown Vehicle'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill
                        label={l.type}
                        tone={l.type === 'Fuel' ? 'info' : l.type === 'Maintenance' ? 'warning' : 'danger'}
                      />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{l.odometerKm.toLocaleString()} km</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {l.liters > 0 ? `${l.liters.toFixed(1)} L` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">{formatMoney(l.cost)}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      <div className="font-medium text-foreground">{l.vendor || '—'}</div>
                      {l.notes && <div className="truncate max-w-xs">{l.notes}</div>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Delete log"
                        onClick={() => setLogs((prev) => prev.filter((item) => item.id !== l.id))}
                      >
                        <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </td>
                  </tr>
                )
              })}
              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                    <Wrench className="mx-auto mb-2 size-5 opacity-50" />
                    No fuel or service logs yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <ModalSheet
        open={vehModalOpen}
        title={editingVeh ? 'Edit Vehicle' : 'Add Vehicle'}
        onClose={() => setVehModalOpen(false)}
      >
        <form onSubmit={saveVehicle} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="v-name">Vehicle Name</Label>
            <Input
              id="v-name"
              required
              value={vehForm.name}
              onChange={(e) => setVehForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Ford Transit Cargo #14"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="v-plate">License Plate</Label>
              <Input
                id="v-plate"
                required
                value={vehForm.plate}
                onChange={(e) => setVehForm((f) => ({ ...f, plate: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="v-status">Status</Label>
              <select
                id="v-status"
                value={vehForm.status}
                onChange={(e) => setVehForm((f) => ({ ...f, status: e.target.value as VehicleStatus }))}
                className="h-9 rounded-md border bg-background px-3 text-sm"
              >
                {VEHICLE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="v-vin">VIN</Label>
            <Input
              id="v-vin"
              value={vehForm.vin}
              onChange={(e) => setVehForm((f) => ({ ...f, vin: e.target.value }))}
              placeholder="17-character VIN"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="v-odo">Odometer (km)</Label>
              <Input
                id="v-odo"
                type="number"
                min="0"
                required
                value={vehForm.odometerKm}
                onChange={(e) => setVehForm((f) => ({ ...f, odometerKm: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="v-next">Next Service (km)</Label>
              <Input
                id="v-next"
                type="number"
                min="0"
                required
                value={vehForm.nextServiceKm}
                onChange={(e) => setVehForm((f) => ({ ...f, nextServiceKm: e.target.value }))}
              />
            </div>
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setVehModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingVeh ? 'Save Vehicle' : 'Add Vehicle'}</Button>
          </div>
        </form>
      </ModalSheet>

      <ModalSheet open={logModalOpen} title="Add Fuel / Service Entry" onClose={() => setLogModalOpen(false)}>
        <form onSubmit={saveLog} className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="l-veh">Vehicle</Label>
              <select
                id="l-veh"
                value={logForm.vehicleId}
                onChange={(e) => setLogForm((f) => ({ ...f, vehicleId: e.target.value }))}
                className="h-9 rounded-md border bg-background px-3 text-sm"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.plate})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="l-type">Entry Type</Label>
              <select
                id="l-type"
                value={logForm.type}
                onChange={(e) => setLogForm((f) => ({ ...f, type: e.target.value as LogType }))}
                className="h-9 rounded-md border bg-background px-3 text-sm"
              >
                {LOG_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="l-date">Date</Label>
              <Input
                id="l-date"
                type="date"
                required
                value={logForm.date}
                onChange={(e) => setLogForm((f) => ({ ...f, date: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="l-odo">Odometer (km)</Label>
              <Input
                id="l-odo"
                type="number"
                min="0"
                required
                value={logForm.odometerKm}
                onChange={(e) => setLogForm((f) => ({ ...f, odometerKm: e.target.value }))}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {logForm.type === 'Fuel' && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="l-liters">Fuel Volume (L)</Label>
                <Input
                  id="l-liters"
                  type="number"
                  min="0"
                  step="0.1"
                  required
                  value={logForm.liters}
                  onChange={(e) => setLogForm((f) => ({ ...f, liters: e.target.value }))}
                />
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="l-cost">Total Cost (USD)</Label>
              <Input
                id="l-cost"
                type="number"
                min="0"
                step="0.01"
                required
                value={logForm.cost}
                onChange={(e) => setLogForm((f) => ({ ...f, cost: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="l-vendor">Vendor / Station</Label>
            <Input
              id="l-vendor"
              value={logForm.vendor}
              onChange={(e) => setLogForm((f) => ({ ...f, vendor: e.target.value }))}
              placeholder="e.g. Shell Fleet, Metro Garage"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="l-notes">Notes</Label>
            <Input
              id="l-notes"
              value={logForm.notes}
              onChange={(e) => setLogForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Optional receipt or service details"
            />
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLogModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Entry</Button>
          </div>
        </form>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
