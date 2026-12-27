import { CalendarDays, Download, Plus, RotateCcw, Sparkles, Trash2, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MetricTile, ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadCsv, formatMoney, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
type DayKey = (typeof DAYS)[number]

type ShiftCode = 'off' | 'morning' | 'evening' | 'night'

interface ShiftMeta {
  code: ShiftCode
  label: string
  shortLabel: string
  time: string
  hours: number
  pillClass: string
}

const SHIFT_ORDER: readonly ShiftCode[] = ['off', 'morning', 'evening', 'night']

const SHIFTS: Record<ShiftCode, ShiftMeta> = {
  off: {
    code: 'off',
    label: 'Off',
    shortLabel: 'Off',
    time: '—',
    hours: 0,
    pillClass: 'border-dashed border-border bg-muted/20 text-muted-foreground hover:bg-muted/50',
  },
  morning: {
    code: 'morning',
    label: 'Morning 08-16',
    shortLabel: 'Morning',
    time: '08:00–16:00',
    hours: 8,
    pillClass: 'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20',
  },
  evening: {
    code: 'evening',
    label: 'Evening 14-22',
    shortLabel: 'Evening',
    time: '14:00–22:00',
    hours: 8,
    pillClass: 'border-blue-500/30 bg-blue-500/12 text-blue-700 dark:text-blue-300 hover:bg-blue-500/20',
  },
  night: {
    code: 'night',
    label: 'Night 22-06',
    shortLabel: 'Night',
    time: '22:00–06:00',
    hours: 8,
    pillClass: 'border-violet-500/30 bg-violet-500/12 text-violet-700 dark:text-violet-300 hover:bg-violet-500/20',
  },
}

interface StaffMember {
  id: string
  name: string
  role: string
  hourlyRate: number
  schedule: Record<DayKey, ShiftCode>
}

const INITIAL_STAFF: StaffMember[] = [
  {
    id: 'st_1',
    name: 'Elena Vance',
    role: 'Shift Lead',
    hourlyRate: 28,
    schedule: { Mon: 'morning', Tue: 'morning', Wed: 'morning', Thu: 'morning', Fri: 'morning', Sat: 'off', Sun: 'off' },
  },
  {
    id: 'st_2',
    name: 'Marcus Reid',
    role: 'Barista',
    hourlyRate: 21,
    schedule: { Mon: 'off', Tue: 'evening', Wed: 'evening', Thu: 'evening', Fri: 'evening', Sat: 'morning', Sun: 'off' },
  },
  {
    id: 'st_3',
    name: 'Priya Nair',
    role: 'Operations',
    hourlyRate: 25,
    schedule: { Mon: 'evening', Tue: 'off', Wed: 'morning', Thu: 'evening', Fri: 'off', Sat: 'evening', Sun: 'morning' },
  },
  {
    id: 'st_4',
    name: 'Devon Brooks',
    role: 'Night Supervisor',
    hourlyRate: 26,
    schedule: { Mon: 'night', Tue: 'night', Wed: 'off', Thu: 'off', Fri: 'night', Sat: 'night', Sun: 'night' },
  },
]

function staffHours(member: StaffMember): number {
  return DAYS.reduce((sum, day) => sum + SHIFTS[member.schedule[day]].hours, 0)
}

function nextShift(current: ShiftCode): ShiftCode {
  const idx = SHIFT_ORDER.indexOf(current)
  return SHIFT_ORDER[(idx + 1) % SHIFT_ORDER.length]
}

export default function ShiftsApp() {
  const [staff, setStaff] = useAppState<StaffMember[]>('shifts', 'staff', INITIAL_STAFF)
  const [weekLabel, setWeekLabel] = useAppState<string>('shifts', 'weekLabel', 'Current Week (Mon–Sun)')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [hourlyRate, setHourlyRate] = useState('22')

  const stats = useMemo(() => {
    let totalHours = 0
    let totalCost = 0
    let overtimeStaff = 0
    const dailyCounts: Record<DayKey, number> = { Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0 }

    for (const member of staff) {
      const hrs = staffHours(member)
      totalHours += hrs
      const regular = Math.min(hrs, 40)
      const overtime = Math.max(0, hrs - 40)
      totalCost += regular * member.hourlyRate + overtime * member.hourlyRate * 1.5
      if (overtime > 0) overtimeStaff += 1
      for (const day of DAYS) {
        if (member.schedule[day] !== 'off') dailyCounts[day] += 1
      }
    }

    const totalShifts = Object.values(dailyCounts).reduce((a, b) => a + b, 0)
    return { totalHours, totalCost, overtimeStaff, dailyCounts, totalShifts }
  }, [staff])

  function cycleCell(memberId: string, day: DayKey) {
    setStaff((prev) =>
      prev.map((m) =>
        m.id === memberId
          ? { ...m, schedule: { ...m.schedule, [day]: nextShift(m.schedule[day]) } }
          : m,
      ),
    )
  }

  function openNewModal() {
    setEditingId(null)
    setName('')
    setRole('')
    setHourlyRate('22')
    setModalOpen(true)
  }

  function openEditModal(member: StaffMember) {
    setEditingId(member.id)
    setName(member.name)
    setRole(member.role)
    setHourlyRate(String(member.hourlyRate))
    setModalOpen(true)
  }

  function saveStaff(e: React.FormEvent) {
    e.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) return
    const rate = Math.max(0, Number(hourlyRate) || 0)

    if (editingId) {
      setStaff((prev) =>
        prev.map((m) =>
          m.id === editingId ? { ...m, name: trimmedName, role: role.trim() || 'Team Member', hourlyRate: rate } : m,
        ),
      )
      toast.success(`Updated ${trimmedName}`)
    } else {
      const newMember: StaffMember = {
        id: uid('staff'),
        name: trimmedName,
        role: role.trim() || 'Team Member',
        hourlyRate: rate,
        schedule: { Mon: 'off', Tue: 'off', Wed: 'off', Thu: 'off', Fri: 'off', Sat: 'off', Sun: 'off' },
      }
      setStaff((prev) => [...prev, newMember])
      toast.success(`Added ${trimmedName} to roster`)
    }
    setModalOpen(false)
  }

  function removeStaff(id: string) {
    setStaff((prev) => prev.filter((m) => m.id !== id))
    toast.success('Staff member removed')
  }

  function clearSchedule() {
    setStaff((prev) =>
      prev.map((m) => ({
        ...m,
        schedule: { Mon: 'off', Tue: 'off', Wed: 'off', Thu: 'off', Fri: 'off', Sat: 'off', Sun: 'off' },
      })),
    )
    toast.info('Cleared all shifts for the week')
  }

  function autoFillBalanced() {
    const patterns: readonly ShiftCode[] = ['morning', 'evening', 'night']
    setStaff((prev) =>
      prev.map((m, idx) => {
        const shift = patterns[idx % patterns.length]
        const off1 = idx % 7
        const off2 = (idx + 1) % 7
        const schedule = { ...m.schedule }
        DAYS.forEach((day, dIdx) => {
          schedule[day] = dIdx === off1 || dIdx === off2 ? 'off' : shift
        })
        return { ...m, schedule }
      }),
    )
    toast.success('Auto-filled balanced 40h shifts')
  }

  function exportRosterCsv() {
    const rows = staff.map((m) => {
      const hrs = staffHours(m)
      const regular = Math.min(hrs, 40)
      const overtime = Math.max(0, hrs - 40)
      const cost = regular * m.hourlyRate + overtime * m.hourlyRate * 1.5
      return {
        name: m.name,
        role: m.role,
        hourlyRate: m.hourlyRate,
        Mon: SHIFTS[m.schedule.Mon].label,
        Tue: SHIFTS[m.schedule.Tue].label,
        Wed: SHIFTS[m.schedule.Wed].label,
        Thu: SHIFTS[m.schedule.Thu].label,
        Fri: SHIFTS[m.schedule.Fri].label,
        Sat: SHIFTS[m.schedule.Sat].label,
        Sun: SHIFTS[m.schedule.Sun].label,
        weeklyHours: hrs,
        weeklyLaborCost: Number(cost.toFixed(2)),
      }
    })
    downloadCsv(
      'shift-roster.csv',
      ['name', 'role', 'hourlyRate', ...DAYS, 'weeklyHours', 'weeklyLaborCost'],
      rows,
    )
  }

  return (
    <WorkspaceFrame
      title="Shifts & Roster"
      subtitle="Click any day cell to cycle shifts (Off → Morning → Evening → Night). Overtime (>40h) calculated at 1.5×."
      actions={
        <>
          <Button type="button" variant="outline" size="sm" onClick={autoFillBalanced} className="gap-1.5">
            <Sparkles className="size-3.5" /> Auto-Fill
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={clearSchedule} className="gap-1.5">
            <RotateCcw className="size-3.5" /> Clear Week
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={exportRosterCsv} className="gap-1.5">
            <Download className="size-3.5" /> Export CSV
          </Button>
          <Button type="button" size="sm" onClick={openNewModal} className="gap-1.5">
            <Plus className="size-3.5" /> Add Staff
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Team Size" value={staff.length} sub={`${stats.totalShifts} scheduled shifts`} />
        <MetricTile label="Total Weekly Hours" value={`${stats.totalHours}h`} sub="8h per assigned shift" tone="default" />
        <MetricTile
          label="Estimated Labor Cost"
          value={formatMoney(stats.totalCost)}
          sub={stats.overtimeStaff > 0 ? `${stats.overtimeStaff} staff with OT (1.5×)` : 'No overtime triggered'}
          tone={stats.overtimeStaff > 0 ? 'warning' : 'positive'}
        />
        <MetricTile
          label="Avg Hourly Rate"
          value={
            staff.length > 0
              ? formatMoney(staff.reduce((s, m) => s + m.hourlyRate, 0) / staff.length)
              : '$0.00'
          }
          sub="Across roster"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="size-4 text-muted-foreground" />
          <Input
            aria-label="Roster week label"
            value={weekLabel}
            onChange={(e) => setWeekLabel(e.target.value)}
            className="h-8 w-56 text-sm"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">Legend:</span>
          {SHIFT_ORDER.map((code) => (
            <span
              key={code}
              className={cn('rounded-md border px-2 py-0.5 font-medium', SHIFTS[code].pillClass)}
            >
              {SHIFTS[code].label}
            </span>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[820px] border-collapse text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <th className="w-52 px-4 py-3 font-medium">Staff Member</th>
              {DAYS.map((day) => (
                <th key={day} className="px-2 py-3 text-center font-medium">
                  {day}
                </th>
              ))}
              <th className="px-3 py-3 text-right font-medium">Hours</th>
              <th className="px-3 py-3 text-right font-medium">Cost</th>
              <th className="px-3 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {staff.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-12 text-center text-muted-foreground">
                  <Users className="mx-auto mb-2 size-6 opacity-50" />
                  No staff added yet. Click &ldquo;Add Staff&rdquo; to start building your weekly roster.
                </td>
              </tr>
            ) : (
              staff.map((member) => {
                const hrs = staffHours(member)
                const regular = Math.min(hrs, 40)
                const overtime = Math.max(0, hrs - 40)
                const cost = regular * member.hourlyRate + overtime * member.hourlyRate * 1.5
                return (
                  <tr key={member.id} className="border-b last:border-0 hover:bg-muted/15">
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(member)}
                        className="text-left font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {member.name}
                      </button>
                      <div className="text-xs text-muted-foreground">
                        {member.role} · {formatMoney(member.hourlyRate)}/hr
                      </div>
                    </td>
                    {DAYS.map((day) => {
                      const shift = SHIFTS[member.schedule[day]]
                      return (
                        <td key={day} className="px-1.5 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => cycleCell(member.id, day)}
                            title={`${member.name} — ${day}: ${shift.label}. Click to cycle.`}
                            className={cn(
                              'flex w-full flex-col items-center justify-center rounded-lg border px-2 py-1.5 text-xs transition-colors',
                              shift.pillClass,
                            )}
                          >
                            <span className="font-medium leading-tight">{shift.shortLabel}</span>
                            <span className="text-[10px] opacity-80">{shift.time}</span>
                          </button>
                        </td>
                      )
                    })}
                    <td className="px-3 py-2.5 text-right font-medium tabular-nums">
                      <span>{hrs}h</span>
                      {overtime > 0 && (
                        <div className="mt-0.5">
                          <StatusPill label={`+${overtime}h OT`} tone="warning" />
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium tabular-nums">
                      {formatMoney(cost)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${member.name}`}
                        onClick={() => removeStaff(member.id)}
                      >
                        <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
          {staff.length > 0 && (
            <tfoot>
              <tr className="border-t bg-muted/30 text-xs font-medium text-muted-foreground">
                <td className="px-4 py-2.5">Daily Coverage</td>
                {DAYS.map((day) => (
                  <td key={day} className="px-2 py-2.5 text-center tabular-nums">
                    {stats.dailyCounts[day]} on
                  </td>
                ))}
                <td className="px-3 py-2.5 text-right text-foreground tabular-nums">{stats.totalHours}h</td>
                <td className="px-3 py-2.5 text-right text-foreground tabular-nums">
                  {formatMoney(stats.totalCost)}
                </td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <ModalSheet
        open={modalOpen}
        title={editingId ? 'Edit Staff Member' : 'Add Staff Member'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={saveStaff} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="staff-name">Full Name</Label>
            <Input
              id="staff-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Jordan Rivera"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="staff-role">Role</Label>
            <Input
              id="staff-role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. Shift Lead, Cashier, Nurse"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="staff-rate">Hourly Rate (USD)</Label>
            <Input
              id="staff-rate"
              type="number"
              min="0"
              step="0.5"
              required
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
            />
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingId ? 'Save Changes' : 'Add to Roster'}</Button>
          </div>
        </form>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
