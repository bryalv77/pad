import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CalendarRange,
  FolderPlus,
  Kanban,
  List,
  Plus,
  Search,
  Trash2,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { WorkspaceFrame, MetricTile, StatusPill, ModalSheet } from '@/apps/_shared/app-shell'
import { todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

type BoardStatus = 'Backlog' | 'In Progress' | 'Review' | 'Done'
type TaskPriority = 'Low' | 'Medium' | 'High' | 'Critical'
type ProjectView = 'board' | 'list' | 'timeline'

interface ProjectTask {
  id: string
  projectId: string
  title: string
  description: string
  status: BoardStatus
  priority: TaskPriority
  assignee: string
  startDate: string
  dueDate: string
  points: number
}

interface Project {
  id: string
  name: string
  description: string
}

interface ProjectsWorkspaceState {
  projects: Project[]
  tasks: ProjectTask[]
}

const STATUSES: readonly BoardStatus[] = ['Backlog', 'In Progress', 'Review', 'Done']

const STATUS_TONE: Record<BoardStatus, 'neutral' | 'info' | 'warning' | 'success'> = {
  Backlog: 'neutral',
  'In Progress': 'info',
  Review: 'warning',
  Done: 'success',
}

const PRIORITY_TONE: Record<TaskPriority, 'neutral' | 'info' | 'warning' | 'danger'> = {
  Low: 'neutral',
  Medium: 'info',
  High: 'warning',
  Critical: 'danger',
}

function addDays(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00`)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

function daysBetween(startIso: string, endIso: string): number {
  const a = new Date(`${startIso}T00:00:00`).getTime()
  const b = new Date(`${endIso}T00:00:00`).getTime()
  return Math.round((b - a) / 86400000)
}

const TODAY = todayIso()

const INITIAL_STATE: ProjectsWorkspaceState = {
  projects: [
    {
      id: 'prj_web',
      name: 'Pad Suite v2 Release',
      description: 'Core productivity apps, polish, and performance pass',
    },
    {
      id: 'prj_mobile',
      name: 'Mobile Companion',
      description: 'Offline sync and quick capture workflows',
    },
  ],
  tasks: [
    {
      id: 'pt_1',
      projectId: 'prj_web',
      title: 'Design unified workspace header',
      description: 'Align action buttons and responsive breakpoints across apps.',
      status: 'Done',
      priority: 'High',
      assignee: 'Elena R.',
      startDate: addDays(TODAY, -6),
      dueDate: addDays(TODAY, -2),
      points: 3,
    },
    {
      id: 'pt_2',
      projectId: 'prj_web',
      title: 'Implement real-time autosave indicator',
      description: 'Display subtle sync status badge next to document title.',
      status: 'Review',
      priority: 'Medium',
      assignee: 'Marcus T.',
      startDate: addDays(TODAY, -3),
      dueDate: addDays(TODAY, 1),
      points: 5,
    },
    {
      id: 'pt_3',
      projectId: 'prj_web',
      title: 'Build keyboard shortcut navigation',
      description: 'Allow quick switching between views and opening task modal.',
      status: 'In Progress',
      priority: 'High',
      assignee: 'Sofia K.',
      startDate: addDays(TODAY, -1),
      dueDate: addDays(TODAY, 4),
      points: 8,
    },
    {
      id: 'pt_4',
      projectId: 'prj_web',
      title: 'Export workspace bundle as ZIP',
      description: 'Let teams download Markdown and CSV exports in one click.',
      status: 'Backlog',
      priority: 'Low',
      assignee: 'Devon P.',
      startDate: addDays(TODAY, 3),
      dueDate: addDays(TODAY, 9),
      points: 5,
    },
    {
      id: 'pt_5',
      projectId: 'prj_mobile',
      title: 'Offline queue conflict resolution',
      description: 'Use last-write-wins with clear merge notifications.',
      status: 'In Progress',
      priority: 'Critical',
      assignee: 'Marcus T.',
      startDate: TODAY,
      dueDate: addDays(TODAY, 6),
      points: 8,
    },
  ],
}

interface TaskFormState {
  id: string | null
  title: string
  description: string
  status: BoardStatus
  priority: TaskPriority
  assignee: string
  startDate: string
  dueDate: string
  points: number
}

function emptyTaskForm(status: BoardStatus = 'Backlog'): TaskFormState {
  const start = todayIso()
  return {
    id: null,
    title: '',
    description: '',
    status,
    priority: 'Medium',
    assignee: '',
    startDate: start,
    dueDate: addDays(start, 4),
    points: 3,
  }
}

export default function ProjectsApp() {
  const [state, setState] = useAppState<ProjectsWorkspaceState>('projects', 'workspace', INITIAL_STATE)
  const [activeProjectId, setActiveProjectId] = useState<string>(() => state.projects[0]?.id ?? '')
  const [view, setView] = useState<ProjectView>('board')
  const [search, setSearch] = useState('')
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all')

  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [form, setForm] = useState<TaskFormState>(() => emptyTaskForm())

  const [projectModalOpen, setProjectModalOpen] = useState(false)
  const [newProjName, setNewProjName] = useState('')
  const [newProjDesc, setNewProjDesc] = useState('')

  const activeProject = useMemo(() => {
    return state.projects.find((p) => p.id === activeProjectId) ?? state.projects[0] ?? null
  }, [state.projects, activeProjectId])

  const projectTasks = useMemo(() => {
    if (!activeProject) return []
    const q = search.trim().toLowerCase()
    return state.tasks.filter((t) => {
      if (t.projectId !== activeProject.id) return false
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false
      if (!q) return true
      return (
        t.title.toLowerCase().includes(q) ||
        t.assignee.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      )
    })
  }, [state.tasks, activeProject, search, priorityFilter])

  const kpis = useMemo(() => {
    const allForProject = activeProject
      ? state.tasks.filter((t) => t.projectId === activeProject.id)
      : []
    const done = allForProject.filter((t) => t.status === 'Done')
    const inProgress = allForProject.filter(
      (t) => t.status === 'In Progress' || t.status === 'Review',
    )
    const totalPts = allForProject.reduce((s, t) => s + t.points, 0)
    const donePts = done.reduce((s, t) => s + t.points, 0)
    const pct = totalPts > 0 ? Math.round((donePts / totalPts) * 100) : 0
    return {
      total: allForProject.length,
      done: done.length,
      inProgress: inProgress.length,
      totalPts,
      donePts,
      pct,
    }
  }, [state.tasks, activeProject])

  const timelineWindow = useMemo(() => {
    const base = todayIso()
    if (projectTasks.length === 0) {
      return { start: addDays(base, -2), totalDays: 14 }
    }
    let minDate = projectTasks[0].startDate || base
    let maxDate = projectTasks[0].dueDate || addDays(base, 7)
    for (const t of projectTasks) {
      if (t.startDate && t.startDate < minDate) minDate = t.startDate
      if (t.dueDate && t.dueDate > maxDate) maxDate = t.dueDate
    }
    const start = addDays(minDate, -1)
    const span = Math.max(10, daysBetween(start, maxDate) + 2)
    return { start, totalDays: Math.min(span, 45) }
  }, [projectTasks])

  const openCreateTask = (status: BoardStatus = 'Backlog') => {
    setForm(emptyTaskForm(status))
    setTaskModalOpen(true)
  }

  const openEditTask = (task: ProjectTask) => {
    setForm({
      id: task.id,
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      assignee: task.assignee,
      startDate: task.startDate,
      dueDate: task.dueDate,
      points: task.points,
    })
    setTaskModalOpen(true)
  }

  const saveTask = () => {
    if (!activeProject || !form.title.trim()) return
    const safeDue = form.dueDate >= form.startDate ? form.dueDate : form.startDate
    if (form.id) {
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === form.id
            ? {
                ...t,
                title: form.title.trim(),
                description: form.description.trim(),
                status: form.status,
                priority: form.priority,
                assignee: form.assignee.trim() || 'Unassigned',
                startDate: form.startDate,
                dueDate: safeDue,
                points: form.points,
              }
            : t,
        ),
      }))
      toast.success('Task updated')
    } else {
      const next: ProjectTask = {
        id: uid('pt'),
        projectId: activeProject.id,
        title: form.title.trim(),
        description: form.description.trim(),
        status: form.status,
        priority: form.priority,
        assignee: form.assignee.trim() || 'Unassigned',
        startDate: form.startDate,
        dueDate: safeDue,
        points: form.points,
      }
      setState((prev) => ({ ...prev, tasks: [...prev.tasks, next] }))
      toast.success('Task created')
    }
    setTaskModalOpen(false)
  }

  const moveTask = (taskId: string, status: BoardStatus) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, status } : t)),
    }))
  }

  const stepTaskStatus = (task: ProjectTask, delta: -1 | 1) => {
    const idx = STATUSES.indexOf(task.status)
    const nextIdx = idx + delta
    if (nextIdx >= 0 && nextIdx < STATUSES.length) {
      moveTask(task.id, STATUSES[nextIdx])
    }
  }

  const deleteTask = (taskId: string) => {
    setState((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) }))
    setTaskModalOpen(false)
    toast.success('Task deleted')
  }

  const createProject = () => {
    const name = newProjName.trim()
    if (!name) return
    const proj: Project = {
      id: uid('prj'),
      name,
      description: newProjDesc.trim() || 'Project workspace',
    }
    setState((prev) => ({ ...prev, projects: [...prev.projects, proj] }))
    setActiveProjectId(proj.id)
    setNewProjName('')
    setNewProjDesc('')
    setProjectModalOpen(false)
    toast.success(`Project "${name}" created`)
  }

  return (
    <WorkspaceFrame
      title="Projects"
      subtitle={activeProject?.description ?? 'Plan and deliver work across Board, List, and Timeline views'}
      actions={
        <>
          <select
            aria-label="Switch project"
            value={activeProject?.id ?? ''}
            onChange={(e) => setActiveProjectId(e.target.value)}
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-sm font-medium outline-none"
          >
            {state.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={() => setProjectModalOpen(true)}>
            <FolderPlus className="size-4" />
            New Project
          </Button>
          <Button size="sm" onClick={() => openCreateTask('Backlog')}>
            <Plus className="size-4" />
            New Task
          </Button>
        </>
      }
    >
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricTile label="Total Tasks" value={kpis.total} sub={`${kpis.inProgress} active`} />
        <MetricTile label="Completed" value={kpis.done} tone="positive" sub="In Done lane" />
        <MetricTile
          label="Story Points"
          value={`${kpis.donePts} / ${kpis.totalPts}`}
          sub="Delivered vs scoped"
        />
        <MetricTile
          label="Sprint Progress"
          value={`${kpis.pct}%`}
          tone={kpis.pct >= 70 ? 'positive' : 'default'}
          sub="Weighted by points"
        />
      </div>

      {/* View Switcher & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border bg-card p-0.5">
          {(
            [
              { id: 'board', label: 'Board', icon: Kanban },
              { id: 'list', label: 'List', icon: List },
              { id: 'timeline', label: 'Timeline', icon: CalendarRange },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                view === id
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
          <div className="relative w-52">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks or assignee..."
              className="pl-8"
            />
          </div>
          <select
            aria-label="Filter priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'all')}
            className="h-8 rounded-lg border border-input bg-background px-2 text-xs font-medium outline-none"
          >
            <option value="all">All Priorities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>
      </div>

      {/* Board View */}
      {view === 'board' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {STATUSES.map((status) => {
            const lane = projectTasks.filter((t) => t.status === status)
            const lanePoints = lane.reduce((s, t) => s + t.points, 0)
            const statusIdx = STATUSES.indexOf(status)
            return (
              <div key={status} className="flex flex-col gap-3 rounded-xl border bg-muted/25 p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <StatusPill label={status} tone={STATUS_TONE[status]} />
                    <span className="text-xs font-medium text-muted-foreground">{lane.length}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{lanePoints} pts</span>
                </div>

                <div className="space-y-2.5">
                  {lane.map((task) => (
                    <div
                      key={task.id}
                      className="rounded-lg border bg-card p-3 shadow-xs transition-shadow hover:shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openEditTask(task)}
                          className="text-left text-sm font-medium hover:underline"
                        >
                          {task.title}
                        </button>
                        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold">
                          {task.points}pt
                        </span>
                      </div>

                      {task.description && (
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                          {task.description}
                        </p>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <StatusPill label={task.priority} tone={PRIORITY_TONE[task.priority]} />
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <User className="size-3" />
                          {task.assignee}
                        </span>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between border-t pt-2 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="size-3" />
                          {task.dueDate}
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            disabled={statusIdx === 0}
                            onClick={() => stepTaskStatus(task, -1)}
                            aria-label="Move left"
                          >
                            <ArrowLeft className="size-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            disabled={statusIdx === STATUSES.length - 1}
                            onClick={() => stepTaskStatus(task, 1)}
                            aria-label="Move right"
                          >
                            <ArrowRight className="size-3" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <Button
                  variant="ghost"
                  size="xs"
                  className="justify-start"
                  onClick={() => openCreateTask(status)}
                >
                  <Plus className="size-3.5" />
                  Add Task
                </Button>
              </div>
            )
          })}
        </div>
      )}

      {/* List View */}
      {view === 'list' && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-xs font-medium text-muted-foreground">
                <th className="px-4 py-2.5">Task</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Priority</th>
                <th className="px-3 py-2.5">Assignee</th>
                <th className="px-3 py-2.5">Due Date</th>
                <th className="px-3 py-2.5 text-right">Points</th>
                <th className="w-12 px-2 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {projectTasks.map((task) => (
                <tr key={task.id} className="hover:bg-muted/20">
                  <td className="px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => openEditTask(task)}
                      className="text-left font-medium hover:underline"
                    >
                      {task.title}
                    </button>
                  </td>
                  <td className="px-3 py-2.5">
                    <select
                      aria-label="Task status"
                      value={task.status}
                      onChange={(e) => moveTask(task.id, e.target.value as BoardStatus)}
                      className="h-7 rounded-md border border-input bg-background px-2 text-xs font-medium"
                    >
                      {STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusPill label={task.priority} tone={PRIORITY_TONE[task.priority]} />
                  </td>
                  <td className="px-3 py-2.5 text-xs text-muted-foreground">{task.assignee}</td>
                  <td className="px-3 py-2.5 text-xs tabular-nums">{task.dueDate}</td>
                  <td className="px-3 py-2.5 text-right text-xs font-semibold">{task.points}</td>
                  <td className="px-2 py-2.5 text-right">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => deleteTask(task.id)}
                      aria-label="Delete task"
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
              {projectTasks.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                    No tasks match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Timeline / Schedule View */}
      {view === 'timeline' && (
        <div className="overflow-x-auto rounded-xl border bg-card p-4">
          <div className="min-w-[680px]">
            <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Schedule window: {timelineWindow.start} →{' '}
                {addDays(timelineWindow.start, timelineWindow.totalDays - 1)}
              </span>
              <span>Click any bar to edit schedule</span>
            </div>

            {/* Day header */}
            <div className="grid grid-cols-[200px_1fr] gap-3 border-b pb-2 text-[11px] text-muted-foreground">
              <div className="font-medium">Task</div>
              <div
                className="grid"
                style={{ gridTemplateColumns: `repeat(${timelineWindow.totalDays}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: timelineWindow.totalDays }).map((_, i) => {
                  const dateStr = addDays(timelineWindow.start, i)
                  const isToday = dateStr === todayIso()
                  return (
                    <div
                      key={dateStr}
                      className={cn(
                        'truncate text-center',
                        isToday && 'rounded bg-primary/15 font-semibold text-primary',
                      )}
                    >
                      {dateStr.slice(8)}
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="divide-y">
              {projectTasks.map((task) => {
                const startOffset = Math.max(
                  0,
                  daysBetween(timelineWindow.start, task.startDate || task.dueDate),
                )
                const duration = Math.max(
                  1,
                  daysBetween(task.startDate || task.dueDate, task.dueDate) + 1,
                )
                const leftPct = (startOffset / timelineWindow.totalDays) * 100
                const widthPct = Math.min(
                  100 - leftPct,
                  (duration / timelineWindow.totalDays) * 100,
                )
                const barTone =
                  task.status === 'Done'
                    ? 'bg-emerald-500/80 text-white'
                    : task.status === 'Review'
                      ? 'bg-amber-500/85 text-white'
                      : task.status === 'In Progress'
                        ? 'bg-blue-500/85 text-white'
                        : 'bg-muted-foreground/40 text-foreground'

                return (
                  <div
                    key={task.id}
                    className="grid grid-cols-[200px_1fr] items-center gap-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => openEditTask(task)}
                        className="truncate text-left text-xs font-medium hover:underline"
                      >
                        {task.title}
                      </button>
                      <p className="text-[11px] text-muted-foreground">
                        {task.assignee} · {task.status}
                      </p>
                    </div>
                    <div className="relative h-7 rounded bg-muted/40">
                      <button
                        type="button"
                        onClick={() => openEditTask(task)}
                        style={{ left: `${leftPct}%`, width: `${Math.max(widthPct, 6)}%` }}
                        className={cn(
                          'absolute top-1 bottom-1 flex items-center truncate rounded px-2 text-[11px] font-medium shadow-xs transition-opacity hover:opacity-90',
                          barTone,
                        )}
                      >
                        {task.points}pt · {task.dueDate.slice(5)}
                      </button>
                    </div>
                  </div>
                )
              })}
              {projectTasks.length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No scheduled tasks in this project.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Task Modal */}
      <ModalSheet
        open={taskModalOpen}
        title={form.id ? 'Edit Task' : 'Create Task'}
        onClose={() => setTaskModalOpen(false)}
      >
        <div className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="pt-title">Title</Label>
            <Input
              id="pt-title"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g. Implement SSO login flow"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pt-desc">Description</Label>
            <textarea
              id="pt-desc"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              rows={3}
              placeholder="Acceptance criteria and notes..."
              className="w-full rounded-lg border border-input bg-transparent p-2.5 text-sm outline-none focus-visible:border-ring"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pt-status">Status</Label>
              <select
                id="pt-status"
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as BoardStatus }))}
                className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pt-priority">Priority</Label>
              <select
                id="pt-priority"
                value={form.priority}
                onChange={(e) =>
                  setForm((f) => ({ ...f, priority: e.target.value as TaskPriority }))
                }
                className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pt-assignee">Assignee</Label>
              <Input
                id="pt-assignee"
                value={form.assignee}
                onChange={(e) => setForm((f) => ({ ...f, assignee: e.target.value }))}
                placeholder="e.g. Elena R."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pt-points">Story Points</Label>
              <select
                id="pt-points"
                value={form.points}
                onChange={(e) => setForm((f) => ({ ...f, points: Number(e.target.value) }))}
                className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm"
              >
                {[1, 2, 3, 5, 8, 13].map((pts) => (
                  <option key={pts} value={pts}>
                    {pts} pts
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pt-start">Start Date</Label>
              <Input
                id="pt-start"
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pt-due">Due Date</Label>
              <Input
                id="pt-due"
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2">
            {form.id ? (
              <Button variant="destructive" size="sm" onClick={() => deleteTask(form.id!)}>
                <Trash2 className="size-4" />
                Delete
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setTaskModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={saveTask} disabled={!form.title.trim()}>
                {form.id ? 'Save Changes' : 'Create Task'}
              </Button>
            </div>
          </div>
        </div>
      </ModalSheet>

      {/* New Project Modal */}
      <ModalSheet
        open={projectModalOpen}
        title="New Project"
        onClose={() => setProjectModalOpen(false)}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="prj-name">Project Name</Label>
            <Input
              id="prj-name"
              value={newProjName}
              onChange={(e) => setNewProjName(e.target.value)}
              placeholder="e.g. Growth Experiments"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prj-desc">Description</Label>
            <Input
              id="prj-desc"
              value={newProjDesc}
              onChange={(e) => setNewProjDesc(e.target.value)}
              placeholder="Short summary of goals..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setProjectModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={createProject} disabled={!newProjName.trim()}>
              Create Project
            </Button>
          </div>
        </div>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
