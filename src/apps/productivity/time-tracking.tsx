import { useEffect, useMemo, useState } from 'react'
import {
  Clock,
  DollarSign,
  Download,
  FolderPlus,
  Play,
  Plus,
  Square,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { WorkspaceFrame, MetricTile, StatusPill, ModalSheet } from '@/apps/_shared/app-shell'
import { downloadCsv, formatMoney, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

interface TimeProject {
  id: string
  name: string
  client: string
  hourlyRate: number
  color: string
}

interface TimeEntry {
  id: string
  projectId: string
  description: string
  date: string
  durationSeconds: number
  billable: boolean
}

interface RunningTimer {
  projectId: string
  description: string
  billable: boolean
  startedAt: number
}

interface TimeTrackingState {
  projects: TimeProject[]
  entries: TimeEntry[]
  runningTimer: RunningTimer | null
}

const COLORS = [
  'bg-blue-500',
  'bg-emerald-500',
  'bg-violet-500',
  'bg-amber-500',
  'bg-rose-500',
] as const

function offsetDays(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

const INITIAL_STATE: TimeTrackingState = {
  projects: [
    { id: 'tp_acme', name: 'Web Platform Redesign', client: 'Acme Corp', hourlyRate: 125, color: 'bg-blue-500' },
    { id: 'tp_nova', name: 'API Performance Audit', client: 'Nova Labs', hourlyRate: 150, color: 'bg-emerald-500' },
    { id: 'tp_int', name: 'Internal Operations', client: 'Internal', hourlyRate: 0, color: 'bg-violet-500' },
  ],
  entries: [
    {
      id: 'te_1',
      projectId: 'tp_acme',
      description: 'Design system token migration & responsive grid',
      date: todayIso(),
      durationSeconds: 9000,
      billable: true,
    },
    {
      id: 'te_2',
      projectId: 'tp_nova',
      description: 'Profile database slow queries and add composite indexes',
      date: offsetDays(-1),
      durationSeconds: 12600,
      billable: true,
    },
    {
      id: 'te_3',
      projectId: 'tp_int',
      description: 'Weekly sprint planning & architecture review',
      date: offsetDays(-1),
      durationSeconds: 3600,
      billable: false,
    },
    {
      id: 'te_4',
      projectId: 'tp_acme',
      description: 'Checkout modal accessibility keyboard traps fix',
      date: offsetDays(-2),
      durationSeconds: 7200,
      billable: true,
    },
    {
      id: 'te_5',
      projectId: 'tp_nova',
      description: 'Load testing checkout worker endpoints',
      date: offsetDays(-4),
      durationSeconds: 10800,
      billable: true,
    },
  ],
  runningTimer: null,
}

function formatHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = safe % 60
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':')
}

function formatHoursShort(totalSeconds: number): string {
  const hours = totalSeconds / 3600
  return `${hours.toFixed(2)}h`
}

function buildLastSevenDays(): { date: string; label: string }[] {
  const days: { date: string; label: string }[] = []
  for (let offset = -6; offset <= 0; offset += 1) {
    const d = new Date()
    d.setDate(d.getDate() + offset)
    days.push({
      date: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString('en-US', { weekday: 'short' }),
    })
  }
  return days
}

export default function TimeTrackingApp() {
  const [state, setState] = useAppState<TimeTrackingState>(
    'time-tracking',
    'workspace',
    INITIAL_STATE,
  )
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const [weekDays] = useState<{ date: string; label: string }[]>(() => buildLastSevenDays())

  // Stopwatch draft controls (when stopped)
  const [draftDesc, setDraftDesc] = useState('')
  const [draftProjectId, setDraftProjectId] = useState<string>(() => state.projects[0]?.id ?? '')
  const [draftBillable, setDraftBillable] = useState(true)

  // Filters
  const [projectFilter, setProjectFilter] = useState<string>('all')

  // Manual Entry Modal
  const [manualOpen, setManualOpen] = useState(false)
  const [mDesc, setMDesc] = useState('')
  const [mProjectId, setMProjectId] = useState<string>(() => state.projects[0]?.id ?? '')
  const [mDate, setMDate] = useState(todayIso())
  const [mHours, setMHours] = useState('1')
  const [mMinutes, setMMinutes] = useState('30')
  const [mBillable, setMBillable] = useState(true)

  // Project Modal
  const [projectModalOpen, setProjectModalOpen] = useState(false)
  const [pName, setPName] = useState('')
  const [pClient, setPClient] = useState('')
  const [pRate, setPRate] = useState('120')
  const [pColor, setPColor] = useState<string>(COLORS[0])

  useEffect(() => {
    if (!state.runningTimer) return
    const timer = setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => clearInterval(timer)
  }, [state.runningTimer])

  const projectMap = useMemo(
    () => new Map(state.projects.map((p) => [p.id, p])),
    [state.projects],
  )

  const elapsedSeconds = state.runningTimer
    ? Math.max(0, Math.floor((nowMs - state.runningTimer.startedAt) / 1000))
    : 0

  const filteredEntries = useMemo(() => {
    return state.entries
      .filter((e) => (projectFilter === 'all' ? true : e.projectId === projectFilter))
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [state.entries, projectFilter])

  const kpis = useMemo(() => {
    let totalSec = 0
    let billableSec = 0
    let revenue = 0
    for (const e of filteredEntries) {
      totalSec += e.durationSeconds
      if (e.billable) {
        billableSec += e.durationSeconds
        const rate = projectMap.get(e.projectId)?.hourlyRate ?? 0
        revenue += (e.durationSeconds / 3600) * rate
      }
    }
    const billablePct = totalSec > 0 ? Math.round((billableSec / totalSec) * 100) : 0
    return { totalSec, billableSec, revenue, billablePct }
  }, [filteredEntries, projectMap])

  // Last 7 days bar visualization
  const weeklyBars = useMemo(() => {
    const days = weekDays.map(({ date, label }) => {
      let bSec = 0
      let nbSec = 0
      for (const e of filteredEntries) {
        if (e.date === date) {
          if (e.billable) bSec += e.durationSeconds
          else nbSec += e.durationSeconds
        }
      }
      return {
        date,
        label,
        billableHrs: bSec / 3600,
        nonBillableHrs: nbSec / 3600,
      }
    })
    const maxHrs = Math.max(1, ...days.map((d) => d.billableHrs + d.nonBillableHrs))
    return { days, maxHrs }
  }, [filteredEntries, weekDays])

  const projectSummary = useMemo(() => {
    return state.projects.map((p) => {
      const entries = state.entries.filter((e) => e.projectId === p.id)
      const totalSec = entries.reduce((s, e) => s + e.durationSeconds, 0)
      const billableSec = entries.filter((e) => e.billable).reduce((s, e) => s + e.durationSeconds, 0)
      return {
        project: p,
        hours: totalSec / 3600,
        revenue: (billableSec / 3600) * p.hourlyRate,
      }
    })
  }, [state.projects, state.entries])

  const startTimer = () => {
    const projId = projectMap.has(draftProjectId)
      ? draftProjectId
      : state.projects[0]?.id ?? ''
    const startedAt = Date.now()
    setNowMs(startedAt)
    setState((prev) => ({
      ...prev,
      runningTimer: {
        projectId: projId,
        description: draftDesc.trim() || 'Focused work session',
        billable: draftBillable,
        startedAt,
      },
    }))
    toast.success('Timer started')
  }

  const stopTimer = () => {
    if (!state.runningTimer) return
    const durationSeconds = Math.max(60, Math.floor((Date.now() - state.runningTimer.startedAt) / 1000))
    const entry: TimeEntry = {
      id: uid('te'),
      projectId: state.runningTimer.projectId,
      description: state.runningTimer.description || 'Tracked session',
      date: todayIso(),
      durationSeconds,
      billable: state.runningTimer.billable,
    }
    setState((prev) => ({
      ...prev,
      runningTimer: null,
      entries: [entry, ...prev.entries],
    }))
    setDraftDesc('')
    toast.success(`Logged ${formatHms(durationSeconds)}`)
  }

  const addManualEntry = () => {
    const hrs = Math.max(0, Number(mHours) || 0)
    const mins = Math.max(0, Number(mMinutes) || 0)
    const durationSeconds = Math.round(hrs * 3600 + mins * 60)
    if (durationSeconds <= 0) {
      toast.error('Enter a duration greater than 0')
      return
    }
    const projId = projectMap.has(mProjectId) ? mProjectId : state.projects[0]?.id ?? ''
    const entry: TimeEntry = {
      id: uid('te'),
      projectId: projId,
      description: mDesc.trim() || 'Manual time entry',
      date: mDate || todayIso(),
      durationSeconds,
      billable: mBillable,
    }
    setState((prev) => ({ ...prev, entries: [entry, ...prev.entries] }))
    setMDesc('')
    setManualOpen(false)
    toast.success('Manual time entry logged')
  }

  const toggleEntryBillable = (id: string) => {
    setState((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => (e.id === id ? { ...e, billable: !e.billable } : e)),
    }))
  }

  const deleteEntry = (id: string) => {
    setState((prev) => ({ ...prev, entries: prev.entries.filter((e) => e.id !== id) }))
    toast.success('Time entry deleted')
  }

  const addProject = () => {
    const name = pName.trim()
    if (!name) return
    const proj: TimeProject = {
      id: uid('tp'),
      name,
      client: pClient.trim() || 'Direct',
      hourlyRate: Math.max(0, Number(pRate) || 0),
      color: pColor,
    }
    setState((prev) => ({ ...prev, projects: [...prev.projects, proj] }))
    setPName('')
    setPClient('')
    setProjectModalOpen(false)
    toast.success(`Added project "${name}"`)
  }

  const exportTimesheet = () => {
    const columns = ['Date', 'Project', 'Client', 'Description', 'Hours', 'Billable', 'Rate', 'Amount']
    const rows = filteredEntries.map((e) => {
      const proj = projectMap.get(e.projectId)
      const hours = Number((e.durationSeconds / 3600).toFixed(2))
      const rate = proj?.hourlyRate ?? 0
      const amount = e.billable ? Number((hours * rate).toFixed(2)) : 0
      return {
        Date: e.date,
        Project: proj?.name ?? 'General',
        Client: proj?.client ?? '',
        Description: e.description,
        Hours: hours,
        Billable: e.billable ? 'Yes' : 'No',
        Rate: rate,
        Amount: amount,
      }
    })
    downloadCsv(`timesheet-${todayIso()}.csv`, columns, rows)
    toast.success('Exported CSV timesheet')
  }

  // Group entries by date
  const groupedEntries = useMemo(() => {
    const groups = new Map<string, TimeEntry[]>()
    for (const e of filteredEntries) {
      const list = groups.get(e.date) ?? []
      list.push(e)
      groups.set(e.date, list)
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]))
  }, [filteredEntries])

  return (
    <WorkspaceFrame
      title="Time Tracking"
      subtitle="Live stopwatch, billable project rates, weekly analytics, and timesheet exports"
      actions={
        <>
          <Button variant="outline" size="sm" onClick={() => setProjectModalOpen(true)}>
            <FolderPlus className="size-4" />
            Add Project
          </Button>
          <Button variant="outline" size="sm" onClick={() => setManualOpen(true)}>
            <Plus className="size-4" />
            Manual Entry
          </Button>
          <Button size="sm" onClick={exportTimesheet}>
            <Download className="size-4" />
            Export CSV
          </Button>
        </>
      }
    >
      {/* Live Stopwatch Bar */}
      <div
        className={cn(
          'flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs lg:flex-row lg:items-center',
          state.runningTimer && 'border-primary/50 ring-1 ring-primary/20',
        )}
      >
        <Input
          value={state.runningTimer ? state.runningTimer.description : draftDesc}
          onChange={(e) => {
            if (state.runningTimer) {
              setState((prev) =>
                prev.runningTimer
                  ? { ...prev, runningTimer: { ...prev.runningTimer, description: e.target.value } }
                  : prev,
              )
            } else {
              setDraftDesc(e.target.value)
            }
          }}
          placeholder="What are you working on right now?"
          className="flex-1"
        />

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Timer project"
            value={state.runningTimer ? state.runningTimer.projectId : draftProjectId}
            onChange={(e) => {
              if (state.runningTimer) {
                setState((prev) =>
                  prev.runningTimer
                    ? { ...prev, runningTimer: { ...prev.runningTimer, projectId: e.target.value } }
                    : prev,
                )
              } else {
                setDraftProjectId(e.target.value)
              }
            }}
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs font-medium outline-none"
          >
            {state.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (${p.hourlyRate}/hr)
              </option>
            ))}
          </select>

          <Button
            type="button"
            variant={(state.runningTimer ? state.runningTimer.billable : draftBillable) ? 'default' : 'outline'}
            size="sm"
            onClick={() => {
              if (state.runningTimer) {
                setState((prev) =>
                  prev.runningTimer
                    ? {
                        ...prev,
                        runningTimer: {
                          ...prev.runningTimer,
                          billable: !prev.runningTimer.billable,
                        },
                      }
                    : prev,
                )
              } else {
                setDraftBillable((b) => !b)
              }
            }}
            title="Toggle billable"
          >
            <DollarSign className="size-3.5" />
            Billable
          </Button>

          <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-1 font-mono text-base font-semibold tabular-nums">
            <Clock className={cn('size-4', state.runningTimer && 'animate-pulse text-primary')} />
            {formatHms(elapsedSeconds)}
          </div>

          {state.runningTimer ? (
            <Button variant="destructive" size="sm" onClick={stopTimer}>
              <Square className="size-3.5 fill-current" />
              Stop & Log
            </Button>
          ) : (
            <Button size="sm" onClick={startTimer}>
              <Play className="size-3.5 fill-current" />
              Start
            </Button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricTile
          label="Tracked Hours"
          value={formatHoursShort(kpis.totalSec)}
          sub={`${filteredEntries.length} logged entries`}
        />
        <MetricTile
          label="Billable Hours"
          value={formatHoursShort(kpis.billableSec)}
          tone="positive"
          sub={`${kpis.billablePct}% utilization`}
        />
        <MetricTile
          label="Billable Total"
          value={formatMoney(kpis.revenue)}
          tone="positive"
          sub="Based on project rates"
        />
        <MetricTile
          label="Active Projects"
          value={state.projects.length}
          sub="With custom hourly rates"
        />
      </div>

      {/* Weekly Bar Visualization + Project Rates */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-xl border bg-card p-4">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Last 7 Days Hours</h2>
              <p className="text-xs text-muted-foreground">Billable vs non-billable breakdown</p>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-xs bg-emerald-500" /> Billable
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-xs bg-muted-foreground/40" /> Non-billable
              </span>
            </div>
          </div>

          <div className="grid h-44 grid-cols-7 items-end gap-2 pt-4">
            {weeklyBars.days.map((day) => {
              const total = day.billableHrs + day.nonBillableHrs
              const totalPct = Math.round((total / weeklyBars.maxHrs) * 100)
              const billableRatio = total > 0 ? (day.billableHrs / total) * 100 : 0
              return (
                <div key={day.date} className="flex h-full flex-col items-center justify-end gap-1.5">
                  <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                    {total > 0 ? `${total.toFixed(1)}h` : ''}
                  </span>
                  <div className="flex w-full max-w-10 flex-1 items-end">
                    <div
                      style={{ height: `${Math.max(total > 0 ? 8 : 2, totalPct)}%` }}
                      className="flex w-full flex-col justify-end overflow-hidden rounded-t-md bg-muted-foreground/30 transition-all"
                    >
                      <div
                        style={{ height: `${billableRatio}%` }}
                        className="w-full bg-emerald-500"
                      />
                    </div>
                  </div>
                  <span className="text-xs font-medium">{day.label}</span>
                  <span className="text-[10px] text-muted-foreground">{day.date.slice(5)}</span>
                </div>
              )
            })}
          </div>
        </div>

        <div className="rounded-xl border bg-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Projects & Rates</h2>
            <select
              aria-label="Filter entries by project"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="h-7 rounded-md border border-input bg-background px-2 text-xs"
            >
              <option value="all">All Projects</option>
              {state.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2.5">
            {projectSummary.map(({ project, hours, revenue }) => (
              <div
                key={project.id}
                className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={cn('size-2.5 shrink-0 rounded-full', project.color)} />
                    <p className="truncate text-sm font-medium">{project.name}</p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {project.client} · {formatMoney(project.hourlyRate)}/hr
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold tabular-nums">{hours.toFixed(2)}h</p>
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatMoney(revenue)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Time Entries Log */}
      <div className="space-y-3">
        {groupedEntries.map(([date, entries]) => {
          const daySec = entries.reduce((s, e) => s + e.durationSeconds, 0)
          return (
            <div key={date} className="overflow-hidden rounded-xl border bg-card">
              <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-2 text-xs font-medium">
                <span>{date}</span>
                <span className="font-mono tabular-nums">Day total: {formatHms(daySec)}</span>
              </div>
              <div className="divide-y">
                {entries.map((entry) => {
                  const proj = projectMap.get(entry.projectId)
                  const amount = entry.billable
                    ? (entry.durationSeconds / 3600) * (proj?.hourlyRate ?? 0)
                    : 0
                  return (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted/20"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{entry.description}</p>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                          <span
                            className={cn('size-2 rounded-full', proj?.color ?? 'bg-muted-foreground')}
                          />
                          <span>{proj?.name ?? 'Project'}</span>
                          <span>·</span>
                          <span>{proj?.client ?? ''}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => toggleEntryBillable(entry.id)}
                          title="Toggle billable status"
                        >
                          <StatusPill
                            label={entry.billable ? formatMoney(amount) : 'Non-billable'}
                            tone={entry.billable ? 'success' : 'neutral'}
                          />
                        </button>
                        <span className="w-20 text-right font-mono text-sm font-semibold tabular-nums">
                          {formatHms(entry.durationSeconds)}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => deleteEntry(entry.id)}
                          aria-label="Delete entry"
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
        {groupedEntries.length === 0 && (
          <div className="rounded-xl border border-dashed bg-card py-12 text-center text-sm text-muted-foreground">
            No time entries logged yet. Start the timer above or add a manual entry.
          </div>
        )}
      </div>

      {/* Manual Time Entry Modal */}
      <ModalSheet open={manualOpen} title="Log Manual Time Entry" onClose={() => setManualOpen(false)}>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="m-desc">Description</Label>
            <Input
              id="m-desc"
              value={mDesc}
              onChange={(e) => setMDesc(e.target.value)}
              placeholder="e.g. Client architecture workshop"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="m-proj">Project</Label>
              <select
                id="m-proj"
                value={mProjectId}
                onChange={(e) => setMProjectId(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm"
              >
                {state.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-date">Date</Label>
              <Input id="m-date" type="date" value={mDate} onChange={(e) => setMDate(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="m-hrs">Hours</Label>
              <Input
                id="m-hrs"
                type="number"
                min="0"
                max="24"
                value={mHours}
                onChange={(e) => setMHours(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-mins">Minutes</Label>
              <Input
                id="m-mins"
                type="number"
                min="0"
                max="59"
                value={mMinutes}
                onChange={(e) => setMMinutes(e.target.value)}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={mBillable}
              onChange={(e) => setMBillable(e.target.checked)}
              className="size-4 accent-primary"
            />
            Billable entry
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setManualOpen(false)}>
              Cancel
            </Button>
            <Button onClick={addManualEntry}>Log Time</Button>
          </div>
        </div>
      </ModalSheet>

      {/* New Project Modal */}
      <ModalSheet
        open={projectModalOpen}
        title="New Billable Project"
        onClose={() => setProjectModalOpen(false)}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="tp-name">Project Name</Label>
            <Input
              id="tp-name"
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              placeholder="e.g. Mobile App Retainer"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="tp-client">Client</Label>
              <Input
                id="tp-client"
                value={pClient}
                onChange={(e) => setPClient(e.target.value)}
                placeholder="e.g. Meridian Inc"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tp-rate">Hourly Rate ($)</Label>
              <Input
                id="tp-rate"
                type="number"
                min="0"
                value={pRate}
                onChange={(e) => setPRate(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Color</Label>
            <div className="flex gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setPColor(c)}
                  className={cn(
                    'size-7 rounded-full',
                    c,
                    pColor === c && 'ring-2 ring-foreground ring-offset-2 ring-offset-background',
                  )}
                  aria-label={`Color ${c}`}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setProjectModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={addProject} disabled={!pName.trim()}>
              Add Project
            </Button>
          </div>
        </div>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
