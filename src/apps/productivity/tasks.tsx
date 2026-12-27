import { useMemo, useState } from 'react'
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Flag,
  FolderPlus,
  Inbox,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { WorkspaceFrame, MetricTile, StatusPill, ModalSheet } from '@/apps/_shared/app-shell'
import { todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

type Priority = 'P1' | 'P2' | 'P3' | 'P4'
type SmartView = 'inbox' | 'today' | 'upcoming' | 'completed'

interface Subtask {
  id: string
  title: string
  done: boolean
}

interface TaskProject {
  id: string
  name: string
  color: string
}

interface TaskItem {
  id: string
  title: string
  projectId: string
  priority: Priority
  dueDate: string
  completed: boolean
  subtasks: Subtask[]
}

interface TasksWorkspaceState {
  projects: TaskProject[]
  tasks: TaskItem[]
}

const PRIORITY_META: Record<
  Priority,
  { label: string; tone: 'danger' | 'warning' | 'info' | 'neutral'; ring: string }
> = {
  P1: { label: 'P1 Urgent', tone: 'danger', ring: 'text-destructive' },
  P2: { label: 'P2 High', tone: 'warning', ring: 'text-amber-500' },
  P3: { label: 'P3 Medium', tone: 'info', ring: 'text-blue-500' },
  P4: { label: 'P4 Low', tone: 'neutral', ring: 'text-muted-foreground' },
}

const PROJECT_COLORS = [
  'bg-blue-500',
  'bg-emerald-500',
  'bg-violet-500',
  'bg-amber-500',
  'bg-rose-500',
] as const

function offsetDaysIso(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

const INITIAL_STATE: TasksWorkspaceState = {
  projects: [
    { id: 'proj_launch', name: 'Product Launch', color: 'bg-blue-500' },
    { id: 'proj_ops', name: 'Operations', color: 'bg-violet-500' },
    { id: 'proj_personal', name: 'Personal', color: 'bg-emerald-500' },
  ],
  tasks: [
    {
      id: 't_1',
      title: 'Finalize onboarding email sequence',
      projectId: 'proj_launch',
      priority: 'P1',
      dueDate: todayIso(),
      completed: false,
      subtasks: [
        { id: 'st_1', title: 'Draft welcome message copy', done: true },
        { id: 'st_2', title: 'Test dark mode email rendering', done: false },
      ],
    },
    {
      id: 't_2',
      title: 'Review Q2 cloud infrastructure invoice',
      projectId: 'proj_ops',
      priority: 'P2',
      dueDate: todayIso(),
      completed: false,
      subtasks: [],
    },
    {
      id: 't_3',
      title: 'Prepare customer interview script',
      projectId: 'proj_launch',
      priority: 'P2',
      dueDate: offsetDaysIso(2),
      completed: false,
      subtasks: [
        { id: 'st_3', title: 'List top 5 workflow pain points', done: true },
        { id: 'st_4', title: 'Send calendar invites to 6 users', done: false },
      ],
    },
    {
      id: 't_4',
      title: 'Sort inbox receipts and expense notes',
      projectId: 'inbox',
      priority: 'P3',
      dueDate: offsetDaysIso(4),
      completed: false,
      subtasks: [],
    },
    {
      id: 't_5',
      title: 'Renew domain SSL certificate checklist',
      projectId: 'proj_ops',
      priority: 'P1',
      dueDate: offsetDaysIso(-1),
      completed: true,
      subtasks: [{ id: 'st_5', title: 'Confirm auto-renewal active', done: true }],
    },
  ],
}

export default function TasksApp() {
  const [state, setState] = useAppState<TasksWorkspaceState>('tasks', 'workspace', INITIAL_STATE)
  const [activeView, setActiveView] = useState<SmartView | string>('today')
  const [search, setSearch] = useState('')
  const [priorityFilter, setPriorityFilter] = useState<Priority | 'all'>('all')
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({ t_1: true })
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({})

  // Quick-add state
  const [quickTitle, setQuickTitle] = useState('')
  const [quickPriority, setQuickPriority] = useState<Priority>('P2')
  const [quickDueDate, setQuickDueDate] = useState(todayIso())
  const [quickProjectId, setQuickProjectId] = useState<string>('inbox')

  // New project modal
  const [projectModalOpen, setProjectModalOpen] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')
  const [newProjectColor, setNewProjectColor] = useState<string>(PROJECT_COLORS[0])

  const today = todayIso()

  const projectMap = useMemo(() => {
    return new Map(state.projects.map((p) => [p.id, p]))
  }, [state.projects])

  const counts = useMemo(() => {
    const active = state.tasks.filter((t) => !t.completed)
    const completed = state.tasks.filter((t) => t.completed)
    const inbox = active.filter((t) => t.projectId === 'inbox')
    const dueToday = active.filter((t) => t.dueDate && t.dueDate <= today)
    const upcoming = active.filter((t) => t.dueDate && t.dueDate > today)
    const rate =
      state.tasks.length > 0 ? Math.round((completed.length / state.tasks.length) * 100) : 0
    return {
      active: active.length,
      completed: completed.length,
      inbox: inbox.length,
      dueToday: dueToday.length,
      upcoming: upcoming.length,
      rate,
    }
  }, [state.tasks, today])

  const visibleTasks = useMemo(() => {
    const q = search.trim().toLowerCase()
    const priorityOrder: Record<Priority, number> = { P1: 1, P2: 2, P3: 3, P4: 4 }
    return state.tasks
      .filter((task) => {
        if (activeView === 'completed') {
          if (!task.completed) return false
        } else {
          if (task.completed) return false
          if (activeView === 'inbox' && task.projectId !== 'inbox') return false
          if (activeView === 'today' && (!task.dueDate || task.dueDate > today)) return false
          if (activeView === 'upcoming' && (!task.dueDate || task.dueDate <= today)) return false
          if (
            activeView !== 'inbox' &&
            activeView !== 'today' &&
            activeView !== 'upcoming' &&
            task.projectId !== activeView
          ) {
            return false
          }
        }
        if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false
        if (!q) return true
        return (
          task.title.toLowerCase().includes(q) ||
          task.subtasks.some((s) => s.title.toLowerCase().includes(q))
        )
      })
      .sort((a, b) => {
        const pDiff = priorityOrder[a.priority] - priorityOrder[b.priority]
        if (pDiff !== 0) return pDiff
        return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31')
      })
  }, [state.tasks, activeView, priorityFilter, search, today])

  const addTask = () => {
    const title = quickTitle.trim()
    if (!title) return
    const targetProject =
      activeView !== 'inbox' &&
      activeView !== 'today' &&
      activeView !== 'upcoming' &&
      activeView !== 'completed'
        ? activeView
        : quickProjectId
    const newTask: TaskItem = {
      id: uid('task'),
      title,
      projectId: targetProject,
      priority: quickPriority,
      dueDate: quickDueDate,
      completed: false,
      subtasks: [],
    }
    setState((prev) => ({ ...prev, tasks: [newTask, ...prev.tasks] }))
    setQuickTitle('')
    toast.success('Task added')
  }

  const toggleTask = (id: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)),
    }))
  }

  const deleteTask = (id: string) => {
    setState((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== id) }))
    toast.success('Task removed')
  }

  const addSubtask = (taskId: string) => {
    const text = (subtaskDrafts[taskId] ?? '').trim()
    if (!text) return
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? { ...t, subtasks: [...t.subtasks, { id: uid('st'), title: text, done: false }] }
          : t,
      ),
    }))
    setSubtaskDrafts((prev) => ({ ...prev, [taskId]: '' }))
    setExpandedIds((prev) => ({ ...prev, [taskId]: true }))
  }

  const toggleSubtask = (taskId: string, subtaskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((s) =>
                s.id === subtaskId ? { ...s, done: !s.done } : s,
              ),
            }
          : t,
      ),
    }))
  }

  const deleteSubtask = (taskId: string, subtaskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? { ...t, subtasks: t.subtasks.filter((s) => s.id !== subtaskId) }
          : t,
      ),
    }))
  }

  const createProject = () => {
    const name = newProjectName.trim()
    if (!name) return
    const proj: TaskProject = { id: uid('proj'), name, color: newProjectColor }
    setState((prev) => ({ ...prev, projects: [...prev.projects, proj] }))
    setActiveView(proj.id)
    setNewProjectName('')
    setProjectModalOpen(false)
    toast.success(`Project "${name}" created`)
  }

  const deleteProject = (projId: string) => {
    setState((prev) => ({
      projects: prev.projects.filter((p) => p.id !== projId),
      tasks: prev.tasks.map((t) => (t.projectId === projId ? { ...t, projectId: 'inbox' } : t)),
    }))
    if (activeView === projId) setActiveView('inbox')
    toast.success('Project removed; tasks moved to Inbox')
  }

  const viewTitle = useMemo(() => {
    if (activeView === 'inbox') return 'Inbox'
    if (activeView === 'today') return 'Today'
    if (activeView === 'upcoming') return 'Upcoming'
    if (activeView === 'completed') return 'Completed'
    return projectMap.get(activeView)?.name ?? 'Tasks'
  }, [activeView, projectMap])

  return (
    <WorkspaceFrame
      title="Tasks"
      subtitle="Smart views, priorities, due dates, and nested subtasks"
      actions={
        <Button variant="outline" size="sm" onClick={() => setProjectModalOpen(true)}>
          <FolderPlus className="size-4" />
          New Project
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricTile label="Active Tasks" value={counts.active} sub={`${counts.inbox} in Inbox`} />
        <MetricTile
          label="Due Today"
          value={counts.dueToday}
          tone={counts.dueToday > 0 ? 'warning' : 'positive'}
          sub="Includes overdue"
        />
        <MetricTile label="Completed" value={counts.completed} tone="positive" sub="Done items" />
        <MetricTile label="Completion Rate" value={`${counts.rate}%`} sub={`${state.tasks.length} total tasks`} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_1fr]">
        {/* Sidebar */}
        <aside className="flex flex-col gap-4 rounded-xl border bg-card p-3">
          <div>
            <p className="mb-2 px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Smart Views
            </p>
            <div className="space-y-1">
              {(
                [
                  { id: 'inbox', label: 'Inbox', icon: Inbox, count: counts.inbox },
                  { id: 'today', label: 'Today', icon: Calendar, count: counts.dueToday },
                  { id: 'upcoming', label: 'Upcoming', icon: CalendarClock, count: counts.upcoming },
                  { id: 'completed', label: 'Completed', icon: CheckCircle2, count: counts.completed },
                ] as const
              ).map(({ id, label, icon: Icon, count }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveView(id)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition-colors',
                    activeView === id ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="size-4" />
                    {label}
                  </span>
                  <span className="text-xs opacity-75">{count}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t pt-3">
            <div className="mb-2 flex items-center justify-between px-2">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Projects
              </p>
              <button
                type="button"
                onClick={() => setProjectModalOpen(true)}
                aria-label="Add project"
                className="text-muted-foreground hover:text-foreground"
              >
                <Plus className="size-3.5" />
              </button>
            </div>
            <div className="space-y-1">
              {state.projects.map((proj) => {
                const count = state.tasks.filter((t) => !t.completed && t.projectId === proj.id).length
                return (
                  <div
                    key={proj.id}
                    className={cn(
                      'group flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition-colors',
                      activeView === proj.id ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveView(proj.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span className={cn('size-2.5 shrink-0 rounded-full', proj.color)} />
                      <span className="truncate">{proj.name}</span>
                    </button>
                    <div className="flex items-center gap-1">
                      <span className="text-xs opacity-75">{count}</span>
                      <button
                        type="button"
                        onClick={() => deleteProject(proj.id)}
                        aria-label={`Delete ${proj.name}`}
                        className="hidden opacity-70 hover:opacity-100 group-hover:inline-flex"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </aside>

        {/* Main Task Panel */}
        <section className="flex flex-col gap-4 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold">{viewTitle}</h2>
              <StatusPill label={`${visibleTasks.length} tasks`} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-48">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tasks..."
                  className="pl-8"
                />
              </div>
              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as Priority | 'all')}
                className="h-8 rounded-lg border border-input bg-background px-2 text-xs font-medium outline-none"
              >
                <option value="all">All Priorities</option>
                <option value="P1">P1 Urgent</option>
                <option value="P2">P2 High</option>
                <option value="P3">P3 Medium</option>
                <option value="P4">P4 Low</option>
              </select>
            </div>
          </div>

          {/* Quick Add Bar */}
          <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3 sm:flex-row sm:items-center">
            <Input
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addTask()
              }}
              placeholder="Quick add a task... (press Enter)"
              className="flex-1 bg-background"
            />
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Task priority"
                value={quickPriority}
                onChange={(e) => setQuickPriority(e.target.value as Priority)}
                className="h-8 rounded-lg border border-input bg-background px-2 text-xs font-medium outline-none"
              >
                <option value="P1">P1</option>
                <option value="P2">P2</option>
                <option value="P3">P3</option>
                <option value="P4">P4</option>
              </select>
              <input
                type="date"
                aria-label="Due date"
                value={quickDueDate}
                onChange={(e) => setQuickDueDate(e.target.value)}
                className="h-8 rounded-lg border border-input bg-background px-2 text-xs outline-none"
              />
              <select
                aria-label="Project"
                value={quickProjectId}
                onChange={(e) => setQuickProjectId(e.target.value)}
                className="h-8 rounded-lg border border-input bg-background px-2 text-xs outline-none"
              >
                <option value="inbox">Inbox</option>
                {state.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <Button size="sm" onClick={addTask} disabled={!quickTitle.trim()}>
                <Plus className="size-4" />
                Add
              </Button>
            </div>
          </div>

          {/* Task List */}
          <div className="space-y-2">
            {visibleTasks.length === 0 ? (
              <div className="rounded-lg border border-dashed py-12 text-center">
                <p className="text-sm font-medium">All clear in {viewTitle}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Add a task above or switch to another smart view.
                </p>
              </div>
            ) : (
              visibleTasks.map((task) => {
                const isExpanded = Boolean(expandedIds[task.id])
                const proj = projectMap.get(task.projectId)
                const doneSubs = task.subtasks.filter((s) => s.done).length
                const isOverdue = !task.completed && Boolean(task.dueDate) && task.dueDate < today
                return (
                  <div key={task.id} className="rounded-lg border bg-background/60 p-3">
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleTask(task.id)}
                        aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                        className={cn('mt-0.5 shrink-0', PRIORITY_META[task.priority].ring)}
                      >
                        {task.completed ? (
                          <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Circle className="size-5" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              'text-sm font-medium',
                              task.completed && 'text-muted-foreground line-through',
                            )}
                          >
                            {task.title}
                          </span>
                          <StatusPill
                            label={task.priority}
                            tone={PRIORITY_META[task.priority].tone}
                          />
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className={cn('size-2 rounded-full', proj?.color ?? 'bg-muted-foreground')}
                            />
                            {proj?.name ?? 'Inbox'}
                          </span>
                          {task.dueDate && (
                            <span
                              className={cn(
                                'inline-flex items-center gap-1',
                                isOverdue && 'font-medium text-destructive',
                              )}
                            >
                              <Calendar className="size-3" />
                              {task.dueDate}
                              {isOverdue && ' (Overdue)'}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedIds((prev) => ({ ...prev, [task.id]: !prev[task.id] }))
                            }
                            className="inline-flex items-center gap-1 hover:text-foreground"
                          >
                            {isExpanded ? (
                              <ChevronDown className="size-3.5" />
                            ) : (
                              <ChevronRight className="size-3.5" />
                            )}
                            {task.subtasks.length > 0
                              ? `${doneSubs}/${task.subtasks.length} subtasks`
                              : 'Subtasks'}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <select
                          aria-label="Change priority"
                          value={task.priority}
                          onChange={(e) =>
                            setState((prev) => ({
                              ...prev,
                              tasks: prev.tasks.map((t) =>
                                t.id === task.id
                                  ? { ...t, priority: e.target.value as Priority }
                                  : t,
                              ),
                            }))
                          }
                          className="h-7 rounded border border-transparent bg-transparent px-1 text-xs text-muted-foreground hover:border-border"
                        >
                          <option value="P1">P1</option>
                          <option value="P2">P2</option>
                          <option value="P3">P3</option>
                          <option value="P4">P4</option>
                        </select>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => deleteTask(task.id)}
                          aria-label="Delete task"
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 ml-7 space-y-2 border-t pt-2.5">
                        {task.subtasks.map((sub) => (
                          <div key={sub.id} className="group flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => toggleSubtask(task.id, sub.id)}
                              className="text-muted-foreground hover:text-primary"
                              aria-label={sub.done ? 'Uncheck subtask' : 'Check subtask'}
                            >
                              {sub.done ? (
                                <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Circle className="size-4" />
                              )}
                            </button>
                            <span
                              className={cn(
                                'flex-1',
                                sub.done && 'text-muted-foreground line-through',
                              )}
                            >
                              {sub.title}
                            </span>
                            <button
                              type="button"
                              onClick={() => deleteSubtask(task.id, sub.id)}
                              className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"
                              aria-label="Delete subtask"
                            >
                              <Trash2 className="size-3" />
                            </button>
                          </div>
                        ))}
                        <div className="flex items-center gap-2 pt-1">
                          <Input
                            value={subtaskDrafts[task.id] ?? ''}
                            onChange={(e) =>
                              setSubtaskDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') addSubtask(task.id)
                            }}
                            placeholder="Add subtask..."
                            className="h-7 text-xs"
                          />
                          <Button size="xs" variant="secondary" onClick={() => addSubtask(task.id)}>
                            Add
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </section>
      </div>

      <ModalSheet
        open={projectModalOpen}
        title="New Project List"
        onClose={() => setProjectModalOpen(false)}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="task-proj-name">Project Name</Label>
            <Input
              id="task-proj-name"
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') createProject()
              }}
              placeholder="e.g. Marketing, Q4 Goals..."
            />
          </div>
          <div className="space-y-1.5">
            <Label>Color</Label>
            <div className="flex gap-2">
              {PROJECT_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setNewProjectColor(color)}
                  className={cn(
                    'size-7 rounded-full',
                    color,
                    newProjectColor === color &&
                      'ring-2 ring-foreground ring-offset-2 ring-offset-background',
                  )}
                  aria-label={`Select color ${color}`}
                />
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between pt-2">
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Flag className="size-3" /> Organize tasks by context
            </span>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setProjectModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={createProject} disabled={!newProjectName.trim()}>
                Create
              </Button>
            </div>
          </div>
        </div>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
