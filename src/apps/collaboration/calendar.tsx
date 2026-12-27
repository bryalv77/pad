import { useMemo, useState } from 'react'
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  List,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadTextFile, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

type ViewMode = 'month' | 'week' | 'agenda'
type EventColor = 'blue' | 'emerald' | 'violet' | 'amber' | 'rose'

interface CalendarEvent {
  id: string
  title: string
  date: string // YYYY-MM-DD
  startTime: string // HH:MM
  endTime: string // HH:MM
  color: EventColor
  location: string
  description: string
}

type EventDraft = Omit<CalendarEvent, 'id'>

const COLOR_STYLES: Record<
  EventColor,
  { label: string; pill: string; dot: string; border: string }
> = {
  blue: {
    label: 'Blue',
    pill: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
    dot: 'bg-blue-500',
    border: 'border-l-blue-500',
  },
  emerald: {
    label: 'Green',
    pill: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    dot: 'bg-emerald-500',
    border: 'border-l-emerald-500',
  },
  violet: {
    label: 'Violet',
    pill: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
    dot: 'bg-violet-500',
    border: 'border-l-violet-500',
  },
  amber: {
    label: 'Amber',
    pill: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    dot: 'bg-amber-500',
    border: 'border-l-amber-500',
  },
  rose: {
    label: 'Rose',
    pill: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    dot: 'bg-rose-500',
    border: 'border-l-rose-500',
  },
}

const COLOR_KEYS: readonly EventColor[] = ['blue', 'emerald', 'violet', 'amber', 'rose']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const WEEK_HOURS = Array.from({ length: 14 }, (_, i) => i + 7) // 07:00..20:00

function toIsoDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y || 2026, (m || 1) - 1, d || 1)
}

function addDays(d: Date, delta: number): Date {
  const next = new Date(d)
  next.setDate(next.getDate() + delta)
  return next
}

function startOfWeek(d: Date): Date {
  const next = new Date(d)
  next.setDate(next.getDate() - next.getDay())
  return next
}

function buildInitialEvents(): CalendarEvent[] {
  const base = parseIsoDate(todayIso())
  return [
    {
      id: 'ev_1',
      title: 'Product Design Sync',
      date: toIsoDate(base),
      startTime: '10:00',
      endTime: '11:00',
      color: 'blue',
      location: 'Pad Meetings · pad-weekly-sync',
      description: 'Walk through collaboration suite UI polish and launch milestones.',
    },
    {
      id: 'ev_2',
      title: 'Client Renewal Call — Acme Ventures',
      date: toIsoDate(base),
      startTime: '14:30',
      endTime: '15:15',
      color: 'emerald',
      location: 'Video Call',
      description: 'Confirm 60-seat annual plan and signature timeline with Claire Bennett.',
    },
    {
      id: 'ev_3',
      title: 'Architecture Review',
      date: toIsoDate(addDays(base, 1)),
      startTime: '11:00',
      endTime: '12:00',
      color: 'violet',
      location: 'Room B / Remote',
      description: 'Review room sync latency metrics and indexing improvements.',
    },
    {
      id: 'ev_4',
      title: 'Team Coffee & Demos',
      date: toIsoDate(addDays(base, 3)),
      startTime: '16:00',
      endTime: '17:00',
      color: 'amber',
      location: 'Main Lounge',
      description: 'Lightning demos from engineering and design.',
    },
    {
      id: 'ev_5',
      title: 'Q3 Roadmap Lock',
      date: toIsoDate(addDays(base, 6)),
      startTime: '09:30',
      endTime: '10:30',
      color: 'rose',
      location: 'Boardroom',
      description: 'Finalize quarterly OKRs and resource allocation.',
    },
  ]
}

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

function toIcsDateTime(dateIso: string, timeHm: string): string {
  const d = dateIso.replace(/-/g, '')
  const t = `${(timeHm || '09:00').replace(/:/g, '').slice(0, 4)}00`
  return `${d}T${t}`
}

function eventsToIcs(events: readonly CalendarEvent[]): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pad Suite//Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ]

  for (const ev of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${ev.id}@pad.workspace`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${toIcsDateTime(ev.date, ev.startTime)}`,
      `DTEND:${toIcsDateTime(ev.date, ev.endTime)}`,
      `SUMMARY:${escapeIcs(ev.title)}`,
    )
    if (ev.location) lines.push(`LOCATION:${escapeIcs(ev.location)}`)
    if (ev.description) lines.push(`DESCRIPTION:${escapeIcs(ev.description)}`)
    lines.push('END:VEVENT')
  }

  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

function hourLabel(hour: number): string {
  const suffix = hour >= 12 ? 'PM' : 'AM'
  const h12 = hour % 12 === 0 ? 12 : hour % 12
  return `${h12} ${suffix}`
}

export default function CalendarApp() {
  const [events, setEvents] = useAppState<CalendarEvent[]>(
    'calendar',
    'events',
    buildInitialEvents(),
  )
  const [view, setView] = useState<ViewMode>('month')
  const [cursorIso, setCursorIso] = useState<string>(todayIso())
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<EventDraft>({
    title: '',
    date: todayIso(),
    startTime: '09:00',
    endTime: '10:00',
    color: 'blue',
    location: '',
    description: '',
  })

  const today = todayIso()
  const cursorDate = useMemo(() => parseIsoDate(cursorIso), [cursorIso])

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    const sorted = [...events].sort((a, b) =>
      `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`),
    )
    for (const ev of sorted) {
      const list = map.get(ev.date) ?? []
      list.push(ev)
      map.set(ev.date, list)
    }
    return map
  }, [events])

  // 42-day Month grid
  const monthCells = useMemo(() => {
    const first = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1)
    const gridStart = addDays(first, -first.getDay())
    return Array.from({ length: 42 }, (_, idx) => {
      const date = addDays(gridStart, idx)
      return {
        date,
        iso: toIsoDate(date),
        inCurrentMonth: date.getMonth() === cursorDate.getMonth(),
      }
    })
  }, [cursorDate])

  // 7-day Week columns
  const weekDays = useMemo(() => {
    const start = startOfWeek(cursorDate)
    return Array.from({ length: 7 }, (_, idx) => {
      const date = addDays(start, idx)
      return { date, iso: toIsoDate(date) }
    })
  }, [cursorDate])

  // Agenda grouped by date
  const agendaGroups = useMemo(() => {
    const sorted = [...events].sort((a, b) =>
      `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`),
    )
    const groups: Array<{ date: string; items: CalendarEvent[] }> = []
    for (const ev of sorted) {
      const last = groups[groups.length - 1]
      if (last && last.date === ev.date) {
        last.items.push(ev)
      } else {
        groups.push({ date: ev.date, items: [ev] })
      }
    }
    return groups
  }, [events])

  const periodTitle = useMemo(() => {
    if (view === 'week') {
      const first = weekDays[0]?.date
      const last = weekDays[6]?.date
      if (first && last) {
        const fmt = (d: Date) => d.toLocaleDateString([], { month: 'short', day: 'numeric' })
        return `${fmt(first)} – ${fmt(last)}, ${last.getFullYear()}`
      }
    }
    return cursorDate.toLocaleDateString([], { month: 'long', year: 'numeric' })
  }, [view, cursorDate, weekDays])

  const handleNavigate = (direction: -1 | 1) => {
    if (view === 'week') {
      setCursorIso(toIsoDate(addDays(cursorDate, direction * 7)))
    } else {
      const next = new Date(cursorDate.getFullYear(), cursorDate.getMonth() + direction, 1)
      setCursorIso(toIsoDate(next))
    }
  }

  const openAddEvent = (dateIso: string, startHour?: number) => {
    const start =
      typeof startHour === 'number' ? `${String(startHour).padStart(2, '0')}:00` : '09:00'
    const end =
      typeof startHour === 'number'
        ? `${String(Math.min(startHour + 1, 23)).padStart(2, '0')}:00`
        : '10:00'
    setEditingId(null)
    setDraft({
      title: '',
      date: dateIso,
      startTime: start,
      endTime: end,
      color: 'blue',
      location: '',
      description: '',
    })
    setModalOpen(true)
  }

  const openEditEvent = (ev: CalendarEvent, e?: React.MouseEvent) => {
    e?.stopPropagation()
    setEditingId(ev.id)
    setDraft({
      title: ev.title,
      date: ev.date,
      startTime: ev.startTime,
      endTime: ev.endTime,
      color: ev.color,
      location: ev.location,
      description: ev.description,
    })
    setModalOpen(true)
  }

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault()
    if (!draft.title.trim()) {
      toast.error('Please enter an event title')
      return
    }
    if (!draft.date) {
      toast.error('Please choose a date')
      return
    }

    if (editingId) {
      setEvents((prev) =>
        prev.map((ev) =>
          ev.id === editingId ? { ...ev, ...draft, title: draft.title.trim() } : ev,
        ),
      )
      toast.success('Event updated')
    } else {
      const created: CalendarEvent = {
        id: uid('ev'),
        ...draft,
        title: draft.title.trim(),
      }
      setEvents((prev) => [...prev, created])
      toast.success(`Added "${created.title}"`)
    }
    setModalOpen(false)
    setEditingId(null)
  }

  const handleDeleteEvent = (id: string) => {
    setEvents((prev) => prev.filter((ev) => ev.id !== id))
    setModalOpen(false)
    setEditingId(null)
    toast('Event deleted')
  }

  const handleExportAllIcs = () => {
    if (events.length === 0) {
      toast.error('No events to export')
      return
    }
    downloadTextFile(
      `pad-calendar-${today}.ics`,
      eventsToIcs(events),
      'text/calendar;charset=utf-8',
    )
    toast.success(`Exported ${events.length} event${events.length === 1 ? '' : 's'} as .ics`)
  }

  const handleExportSingleIcs = (ev: CalendarEvent) => {
    const slug = ev.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    downloadTextFile(`${slug || 'event'}.ics`, eventsToIcs([ev]), 'text/calendar;charset=utf-8')
    toast.success('Exported event .ics')
  }

  return (
    <WorkspaceFrame
      title="Calendar"
      subtitle="Month, Week, and Agenda scheduling with standard iCalendar (.ics) export"
      actions={
        <>
          <Button variant="outline" size="sm" onClick={handleExportAllIcs}>
            <Download className="size-4" />
            Export .ics
          </Button>
          <Button size="sm" onClick={() => openAddEvent(cursorIso)}>
            <Plus className="size-4" />
            Add Event
          </Button>
        </>
      }
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setCursorIso(today)}>
            Today
          </Button>
          <div className="flex items-center">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Previous"
              onClick={() => handleNavigate(-1)}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Next"
              onClick={() => handleNavigate(1)}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
          <h2 className="text-base font-semibold">{periodTitle}</h2>
        </div>

        <div className="flex items-center gap-1 rounded-lg border bg-muted/40 p-1">
          {(
            [
              { id: 'month', label: 'Month', icon: CalendarIcon },
              { id: 'week', label: 'Week', icon: Clock },
              { id: 'agenda', label: 'Agenda', icon: List },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              variant={view === id ? 'default' : 'ghost'}
              size="xs"
              onClick={() => setView(id)}
            >
              <Icon className="size-3.5" />
              {label}
            </Button>
          ))}
        </div>
      </div>

      {/* Month View */}
      {view === 'month' && (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="grid grid-cols-7 border-b bg-muted/30">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="px-2 py-2 text-center text-xs font-semibold text-muted-foreground"
              >
                {day}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y">
            {monthCells.map((cell) => {
              const dayEvents = eventsByDate.get(cell.iso) ?? []
              const isToday = cell.iso === today
              return (
                <div
                  key={cell.iso}
                  role="button"
                  tabIndex={0}
                  onClick={() => openAddEvent(cell.iso)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      openAddEvent(cell.iso)
                    }
                  }}
                  className={cn(
                    'flex min-h-[104px] cursor-pointer flex-col gap-1 p-1.5 transition-colors hover:bg-muted/30',
                    !cell.inCurrentMonth && 'bg-muted/15 text-muted-foreground',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        'inline-flex size-6 items-center justify-center rounded-full text-xs font-medium',
                        isToday && 'bg-primary text-primary-foreground font-semibold',
                      )}
                    >
                      {cell.date.getDate()}
                    </span>
                    {dayEvents.length > 0 && (
                      <span className="text-[10px] text-muted-foreground">
                        {dayEvents.length}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col gap-1">
                    {dayEvents.slice(0, 3).map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={(e) => openEditEvent(ev, e)}
                        className={cn(
                          'truncate rounded border px-1.5 py-0.5 text-left text-[11px] font-medium transition-opacity hover:opacity-85',
                          COLOR_STYLES[ev.color].pill,
                        )}
                        title={`${ev.startTime} ${ev.title}`}
                      >
                        <span className="mr-1 opacity-75">{ev.startTime}</span>
                        {ev.title}
                      </button>
                    ))}
                    {dayEvents.length > 3 && (
                      <span className="px-1 text-[10px] font-medium text-muted-foreground">
                        +{dayEvents.length - 3} more
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Week View */}
      {view === 'week' && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-[72px_repeat(7,1fr)] border-b bg-muted/30">
              <div className="p-2 text-xs text-muted-foreground" />
              {weekDays.map((day) => {
                const isToday = day.iso === today
                return (
                  <div key={day.iso} className="border-l p-2 text-center">
                    <p className="text-[11px] font-medium text-muted-foreground">
                      {WEEKDAYS[day.date.getDay()]}
                    </p>
                    <p
                      className={cn(
                        'mx-auto mt-0.5 inline-flex size-7 items-center justify-center rounded-full text-sm font-semibold',
                        isToday && 'bg-primary text-primary-foreground',
                      )}
                    >
                      {day.date.getDate()}
                    </p>
                  </div>
                )
              })}
            </div>

            <div className="max-h-[540px] divide-y overflow-y-auto">
              {WEEK_HOURS.map((hour) => (
                <div key={hour} className="grid min-h-[56px] grid-cols-[72px_repeat(7,1fr)]">
                  <div className="px-2 py-1.5 text-right text-[11px] text-muted-foreground">
                    {hourLabel(hour)}
                  </div>
                  {weekDays.map((day) => {
                    const slotEvents = (eventsByDate.get(day.iso) ?? []).filter((ev) => {
                      const evHour = Number(ev.startTime.split(':')[0] ?? 9)
                      return evHour === hour
                    })
                    return (
                      <div
                        key={day.iso}
                        role="button"
                        tabIndex={0}
                        onClick={() => openAddEvent(day.iso, hour)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            openAddEvent(day.iso, hour)
                          }
                        }}
                        className="flex cursor-pointer flex-col gap-1 border-l p-1 transition-colors hover:bg-muted/30"
                      >
                        {slotEvents.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={(e) => openEditEvent(ev, e)}
                            className={cn(
                              'rounded border px-1.5 py-1 text-left text-[11px] leading-tight font-medium',
                              COLOR_STYLES[ev.color].pill,
                            )}
                          >
                            <div className="truncate">{ev.title}</div>
                            <div className="truncate text-[10px] opacity-75">
                              {ev.startTime}–{ev.endTime}
                            </div>
                          </button>
                        ))}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Agenda View */}
      {view === 'agenda' && (
        <div className="space-y-4">
          {agendaGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border bg-card py-16 text-center text-muted-foreground">
              <CalendarIcon className="mb-2 size-9 opacity-40" />
              <p className="text-sm font-medium text-foreground">No scheduled events</p>
              <Button className="mt-3" size="sm" onClick={() => openAddEvent(today)}>
                <Plus className="size-4" />
                Schedule an Event
              </Button>
            </div>
          ) : (
            agendaGroups.map((group) => {
              const d = parseIsoDate(group.date)
              const isToday = group.date === today
              return (
                <div key={group.date} className="overflow-hidden rounded-xl border bg-card">
                  <div className="flex items-center justify-between border-b bg-muted/25 px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">
                        {d.toLocaleDateString([], {
                          weekday: 'long',
                          month: 'long',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                      {isToday && <StatusPill label="Today" tone="info" />}
                    </div>
                    <Button variant="ghost" size="xs" onClick={() => openAddEvent(group.date)}>
                      <Plus className="size-3" />
                      Add
                    </Button>
                  </div>
                  <div className="divide-y">
                    {group.items.map((ev) => (
                      <div
                        key={ev.id}
                        className={cn(
                          'flex flex-wrap items-start justify-between gap-3 border-l-4 p-4 transition-colors hover:bg-muted/25',
                          COLOR_STYLES[ev.color].border,
                        )}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs text-muted-foreground">
                              {ev.startTime} – {ev.endTime}
                            </span>
                            <h3 className="text-sm font-semibold">{ev.title}</h3>
                          </div>
                          {ev.location && (
                            <p className="flex items-center gap-1 text-xs text-muted-foreground">
                              <MapPin className="size-3" />
                              {ev.location}
                            </p>
                          )}
                          {ev.description && (
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              {ev.description}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => handleExportSingleIcs(ev)}
                          >
                            <Download className="size-3" />
                            .ics
                          </Button>
                          <Button variant="outline" size="xs" onClick={() => openEditEvent(ev)}>
                            Edit
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}

      {/* Add / Edit Event Modal */}
      <ModalSheet
        open={modalOpen}
        title={editingId ? 'Edit Event' : 'New Calendar Event'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSaveEvent} className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="ev-title">Event Title</Label>
            <Input
              id="ev-title"
              value={draft.title}
              onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
              placeholder="Sprint Planning"
              autoFocus
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="ev-date">Date</Label>
              <Input
                id="ev-date"
                type="date"
                value={draft.date}
                onChange={(e) => setDraft((p) => ({ ...p, date: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-start">Start</Label>
              <Input
                id="ev-start"
                type="time"
                value={draft.startTime}
                onChange={(e) => setDraft((p) => ({ ...p, startTime: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-end">End</Label>
              <Input
                id="ev-end"
                type="time"
                value={draft.endTime}
                onChange={(e) => setDraft((p) => ({ ...p, endTime: e.target.value }))}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Color</Label>
            <div className="flex flex-wrap items-center gap-2">
              {COLOR_KEYS.map((colorKey) => (
                <button
                  key={colorKey}
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, color: colorKey }))}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all',
                    draft.color === colorKey
                      ? 'border-foreground ring-2 ring-ring/40'
                      : 'border-border hover:bg-muted',
                  )}
                >
                  <span className={cn('size-2.5 rounded-full', COLOR_STYLES[colorKey].dot)} />
                  {COLOR_STYLES[colorKey].label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ev-location">Location (optional)</Label>
            <Input
              id="ev-location"
              value={draft.location}
              onChange={(e) => setDraft((p) => ({ ...p, location: e.target.value }))}
              placeholder="Meeting link or room"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ev-desc">Description (optional)</Label>
            <textarea
              id="ev-desc"
              rows={3}
              value={draft.description}
              onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
              placeholder="Agenda, links, or notes..."
              className="w-full resize-y rounded-lg border bg-background p-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex items-center gap-1.5">
              {editingId && (
                <>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => handleDeleteEvent(editingId)}
                  >
                    <Trash2 className="size-3.5" />
                    Delete
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      handleExportSingleIcs({
                        id: editingId,
                        ...draft,
                      })
                    }
                  >
                    <Download className="size-3.5" />
                    .ics
                  </Button>
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">{editingId ? 'Save Changes' : 'Add Event'}</Button>
            </div>
          </div>
        </form>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
