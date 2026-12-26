import {
  ArrowDown,
  ArrowUp,
  BarChart2,
  Calendar,
  Check,
  Clock,
  Download,
  Eye,
  EyeOff,
  History,
  Layers,
  Link2,
  MessageSquare,
  Pause,
  Play,
  Plus,
  Presentation,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Vote,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { boardUid } from '@/lib/whiteboard/model'
import { resolveUrlEmbed } from '@/lib/whiteboard/providers'
import {
  COMPONENT_BLOCKS,
  searchTemplates,
  STICKERS,
  TEMPLATE_CATEGORIES,
  type ComponentBlockDef,
  type TemplateCategory,
  type TemplateDef,
} from '@/lib/whiteboard/templates'
import {
  NOTE_COLORS,
  type BoardComment,
  type BoardItem,
  type BoardPoll,
  type TaskPriority,
  type TaskStatus,
  type WhiteboardData,
} from '@/lib/whiteboard/types'

export type SidePanelKind = 'none' | 'find' | 'frames' | 'tasks' | 'comments' | 'facilitation'
export type ModalKind = 'none' | 'templates' | 'components' | 'stickers' | 'command' | 'export' | 'bulk' | 'link'

export interface BoardCheckpoint {
  id: string
  name: string
  savedAt: number
  board: WhiteboardData
}

export interface CommandAction {
  id: string
  label: string
  category: string
  shortcut?: string
  run: () => void
}

/* ─────────────────────────── SIDE PANELS ─────────────────────────── */

export function FindPanel({
  board,
  query,
  typeFilter,
  onQueryChange,
  onTypeFilterChange,
  onFocusItem,
  onClose,
}: {
  board: WhiteboardData
  query: string
  typeFilter: string
  onQueryChange: (q: string) => void
  onTypeFilterChange: (t: string) => void
  onFocusItem: (item: BoardItem) => void
  onClose: () => void
}) {
  const q = query.trim().toLowerCase()
  const matches = useMemo(() => {
    return board.items.filter((it) => {
      if (typeFilter && it.type !== typeFilter) return false
      if (!q) return Boolean(it.text?.trim() || it.url || it.cells?.length)
      const inText = (it.text ?? '').toLowerCase().includes(q)
      const inUrl = (it.url ?? '').toLowerCase().includes(q)
      const inCells = (it.cells ?? []).some((r) => r.some((c) => c.toLowerCase().includes(q)))
      const inAssignee = (it.task?.assignee ?? '').toLowerCase().includes(q)
      return inText || inUrl || inCells || inAssignee
    })
  }, [board.items, q, typeFilter])

  return (
    <aside aria-label="Find on board" className="flex w-72 shrink-0 flex-col border-l bg-card">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <Search className="size-3.5" /> Find on board ({matches.length})
        </span>
        <button type="button" aria-label="Close panel" onClick={onClose} className="rounded p-1 hover:bg-muted">
          <X className="size-3.5" />
        </button>
      </div>
      <div className="space-y-2 border-b p-2.5">
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search text, URLs, tables, assignees..."
          aria-label="Find on board input"
          className="h-8 w-full rounded-md border bg-background px-2.5 text-xs outline-none focus:border-ring"
        />
        <select
          aria-label="Filter object type"
          value={typeFilter}
          onChange={(e) => onTypeFilterChange(e.target.value)}
          className="h-7 w-full rounded-md border bg-background px-2 text-xs"
        >
          <option value="">All types</option>
          <option value="note">Sticky notes</option>
          <option value="text">Text</option>
          <option value="rect">Rectangles</option>
          <option value="shape">Library shapes</option>
          <option value="frame">Frames</option>
          <option value="mind">Mind map nodes</option>
          <option value="table">Tables</option>
          <option value="link">Links</option>
          <option value="embed">Embeds</option>
        </select>
      </div>
      <div className="flex-1 divide-y overflow-y-auto">
        {matches.length === 0 ? (
          <p className="p-4 text-center text-xs text-muted-foreground">No matching objects.</p>
        ) : (
          matches.map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={() => onFocusItem(it)}
              className="flex w-full flex-col gap-0.5 px-3 py-2 text-left hover:bg-muted/70"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{it.type}</span>
              <span className="line-clamp-2 text-xs">{it.text || it.url || 'Table / Object'}</span>
            </button>
          ))
        )}
      </div>
    </aside>
  )
}

export function FramesPanel({
  board,
  onFocusFrame,
  onAddNextSlide,
  onMoveFrameOrder,
  onToggleStaged,
  onStartPresentation,
  onClose,
}: {
  board: WhiteboardData
  onFocusFrame: (frame: BoardItem) => void
  onAddNextSlide: () => void
  onMoveFrameOrder: (frameId: string, dir: -1 | 1) => void
  onToggleStaged: (frameId: string) => void
  onStartPresentation: (startIndex?: number) => void
  onClose: () => void
}) {
  const frames = useMemo(() => board.items.filter((i) => i.type === 'frame'), [board.items])
  const childCount = (fid: string) => board.items.filter((i) => i.parentId === fid).length

  return (
    <aside aria-label="Frames and presentation" className="flex w-72 shrink-0 flex-col border-l bg-card">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <Layers className="size-3.5" /> Frames ({frames.length})
        </span>
        <button type="button" aria-label="Close panel" onClick={onClose} className="rounded p-1 hover:bg-muted">
          <X className="size-3.5" />
        </button>
      </div>
      <div className="flex gap-1.5 border-b p-2.5">
        <button
          type="button"
          onClick={onAddNextSlide}
          className="flex flex-1 items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium hover:bg-muted"
        >
          <Plus className="size-3.5" /> Add frame
        </button>
        <button
          type="button"
          disabled={frames.length === 0}
          onClick={() => onStartPresentation(0)}
          className="flex flex-1 items-center justify-center gap-1 rounded-md bg-primary px-2 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
        >
          <Presentation className="size-3.5" /> Present
        </button>
      </div>
      <div className="flex-1 divide-y overflow-y-auto">
        {frames.length === 0 ? (
          <p className="p-4 text-center text-xs text-muted-foreground">
            Add frames to organize slides, Kanban columns, or workshop agenda steps.
          </p>
        ) : (
          frames.map((frame, idx) => (
            <div key={frame.id} className={`flex items-center gap-1.5 px-2.5 py-2 hover:bg-muted/50 ${frame.parentId ? 'pl-6' : ''}`}>
              <button type="button" onClick={() => onFocusFrame(frame)} className="min-w-0 flex-1 text-left">
                <div className="truncate text-xs font-medium">
                  {idx + 1}. {frame.text || `Frame ${idx + 1}`}
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {childCount(frame.id)} items {frame.agendaMinutes ? `· ${frame.agendaMinutes}m` : ''} {frame.staged ? '· Staged' : ''}
                </div>
              </button>
              <button
                type="button"
                title={frame.staged ? 'Reveal frame' : 'Stage (hide) frame'}
                onClick={() => onToggleStaged(frame.id)}
                className="rounded p-1 hover:bg-muted"
              >
                {frame.staged ? <EyeOff className="size-3.5 text-amber-600" /> : <Eye className="size-3.5" />}
              </button>
              <button type="button" title="Move up" disabled={idx === 0} onClick={() => onMoveFrameOrder(frame.id, -1)} className="rounded p-1 hover:bg-muted disabled:opacity-30">
                <ArrowUp className="size-3" />
              </button>
              <button type="button" title="Move down" disabled={idx === frames.length - 1} onClick={() => onMoveFrameOrder(frame.id, 1)} className="rounded p-1 hover:bg-muted disabled:opacity-30">
                <ArrowDown className="size-3" />
              </button>
            </div>
          ))
        )}
      </div>
    </aside>
  )
}

export function TasksPanel({
  board,
  selectedItems,
  onUpdateItemTask,
  onToggleStatusSync,
  onFocusItem,
  onPlaceTimeline,
  onExportCsv,
  onClose,
}: {
  board: WhiteboardData
  selectedItems: BoardItem[]
  onUpdateItemTask: (itemId: string, patch: Partial<NonNullable<BoardItem['task']>>) => void
  onToggleStatusSync: () => void
  onFocusItem: (item: BoardItem) => void
  onPlaceTimeline: () => void
  onExportCsv: () => void
  onClose: () => void
}) {
  const [tab, setTab] = useState<'list' | 'timeline'>('list')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const tasks = useMemo(() => board.items.filter((i) => i.task), [board.items])
  const filtered = tasks.filter((t) => !statusFilter || t.task?.status === statusFilter)

  const counts = {
    todo: tasks.filter((t) => t.task?.status === 'todo').length,
    in_progress: tasks.filter((t) => t.task?.status === 'in_progress').length,
    blocked: tasks.filter((t) => t.task?.status === 'blocked').length,
    done: tasks.filter((t) => t.task?.status === 'done').length,
  }

  const editingTaskItem = selectedItems.length === 1 && selectedItems[0].task ? selectedItems[0] : null
  const datedTasks = tasks.filter((t) => t.task?.startDate || t.task?.dueDate)

  return (
    <aside aria-label="Tasks and timeline" className="flex w-80 shrink-0 flex-col border-l bg-card">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <Calendar className="size-3.5" /> Tasks ({tasks.length})
        </span>
        <button type="button" aria-label="Close panel" onClick={onClose} className="rounded p-1 hover:bg-muted">
          <X className="size-3.5" />
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-4 gap-1 border-b p-2 text-center text-[10px]">
        <div className="rounded bg-muted/70 p-1"><div className="font-bold text-xs">{counts.todo}</div>To do</div>
        <div className="rounded bg-blue-500/10 p-1 text-blue-700 dark:text-blue-300"><div className="font-bold text-xs">{counts.in_progress}</div>Doing</div>
        <div className="rounded bg-red-500/10 p-1 text-red-700 dark:text-red-300"><div className="font-bold text-xs">{counts.blocked}</div>Blocked</div>
        <div className="rounded bg-green-500/10 p-1 text-green-700 dark:text-green-300"><div className="font-bold text-xs">{counts.done}</div>Done</div>
      </div>

      {/* Tabs + Kanban sync */}
      <div className="flex items-center justify-between border-b px-2.5 py-1.5 text-xs">
        <div className="flex gap-1">
          <button type="button" onClick={() => setTab('list')} className={`rounded px-2 py-1 ${tab === 'list' ? 'bg-muted font-medium' : 'hover:bg-muted/60'}`}>List</button>
          <button type="button" onClick={() => setTab('timeline')} className={`rounded px-2 py-1 ${tab === 'timeline' ? 'bg-muted font-medium' : 'hover:bg-muted/60'}`}>Timeline</button>
        </div>
        <label className="flex cursor-pointer items-center gap-1 text-[11px]">
          <input type="checkbox" checked={Boolean(board.planning?.statusSync)} onChange={onToggleStatusSync} />
          Kanban sync
        </label>
      </div>

      {/* Selected task quick editor */}
      {editingTaskItem && editingTaskItem.task && (
        <div className="space-y-1.5 border-b bg-muted/30 p-2.5 text-xs">
          <div className="font-medium truncate">Selected: {editingTaskItem.text || 'Task'}</div>
          <div className="grid grid-cols-2 gap-1.5">
            <select
              aria-label="Task status"
              value={editingTaskItem.task.status}
              onChange={(e) => onUpdateItemTask(editingTaskItem.id, { status: e.target.value as TaskStatus })}
              className="h-7 rounded border bg-background px-1.5 text-xs"
            >
              <option value="todo">To do</option>
              <option value="in_progress">In progress</option>
              <option value="blocked">Blocked</option>
              <option value="done">Done</option>
            </select>
            <select
              aria-label="Task priority"
              value={editingTaskItem.task.priority ?? 'medium'}
              onChange={(e) => onUpdateItemTask(editingTaskItem.id, { priority: e.target.value as TaskPriority })}
              className="h-7 rounded border bg-background px-1.5 text-xs"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <input
            value={editingTaskItem.task.assignee ?? ''}
            onChange={(e) => onUpdateItemTask(editingTaskItem.id, { assignee: e.target.value })}
            placeholder="Assignee"
            className="h-7 w-full rounded border bg-background px-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="date"
              aria-label="Start date"
              value={editingTaskItem.task.startDate ?? ''}
              onChange={(e) => onUpdateItemTask(editingTaskItem.id, { startDate: e.target.value || undefined })}
              className="h-7 rounded border bg-background px-1.5 text-[11px]"
            />
            <input
              type="date"
              aria-label="Due date"
              value={editingTaskItem.task.dueDate ?? ''}
              onChange={(e) => onUpdateItemTask(editingTaskItem.id, { dueDate: e.target.value || undefined })}
              className="h-7 rounded border bg-background px-1.5 text-[11px]"
            />
          </div>
        </div>
      )}

      {tab === 'list' ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center gap-1.5 border-b p-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-7 flex-1 rounded border bg-background px-1.5 text-xs"
            >
              <option value="">All statuses</option>
              <option value="todo">To do</option>
              <option value="in_progress">In progress</option>
              <option value="blocked">Blocked</option>
              <option value="done">Done</option>
            </select>
            <button type="button" onClick={onExportCsv} className="rounded border px-2 py-1 text-xs hover:bg-muted">
              CSV
            </button>
          </div>
          <div className="flex-1 divide-y overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">
                Select any sticky note or shape and click the checklist icon to turn it into a task.
              </p>
            ) : (
              filtered.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onFocusItem(t)}
                  className="flex w-full flex-col gap-0.5 px-3 py-2 text-left hover:bg-muted/60"
                >
                  <span className="line-clamp-1 text-xs font-medium">{t.text || 'Untitled task'}</span>
                  <span className="text-[10px] text-muted-foreground">
                    {t.task?.status.replace('_', ' ')} {t.task?.assignee ? `· ${t.task.assignee}` : ''} {t.task?.dueDate ? `· Due ${t.task.dueDate}` : ''}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-2.5 text-xs">
          {datedTasks.length === 0 ? (
            <p className="py-6 text-center text-muted-foreground">Add start or due dates to tasks to view the Gantt timeline.</p>
          ) : (
            (() => {
              const times = datedTasks.flatMap((t) => [
                Date.parse(t.task?.startDate || t.task?.dueDate || ''),
                Date.parse(t.task?.dueDate || t.task?.startDate || ''),
              ]).filter(Number.isFinite)
              const minT = Math.min(...times)
              const maxT = Math.max(...times, minT + 86400_000)
              const span = Math.max(86400_000, maxT - minT)
              return (
                <>
                  <div className="space-y-2">
                    {datedTasks.map((t) => {
                      const s = Date.parse(t.task?.startDate || t.task?.dueDate || '')
                      const e = Math.max(s + 86400_000, Date.parse(t.task?.dueDate || t.task?.startDate || ''))
                      const leftPct = Math.max(0, ((s - minT) / span) * 100)
                      const widthPct = Math.max(12, Math.min(100 - leftPct, ((e - s) / span) * 100))
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => onFocusItem(t)}
                          className="block w-full text-left"
                        >
                          <div className="mb-0.5 truncate text-[11px] font-medium">{t.text || 'Task'}</div>
                          <div className="relative h-5 rounded bg-muted">
                            <div
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                              className={`absolute top-0.5 bottom-0.5 rounded px-1.5 text-[10px] leading-4 text-white truncate ${
                                t.task?.status === 'done'
                                  ? 'bg-green-600'
                                  : t.task?.status === 'blocked'
                                    ? 'bg-red-600'
                                    : t.task?.status === 'in_progress'
                                      ? 'bg-blue-600'
                                      : 'bg-slate-500'
                              }`}
                            >
                              {t.task?.assignee || t.task?.dueDate?.slice(5)}
                            </div>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={onPlaceTimeline}
                    className="mt-2 w-full rounded-md bg-primary py-1.5 text-xs font-medium text-primary-foreground"
                  >
                    Place on board as timeline
                  </button>
                </>
              )
            })()
          )}
        </div>
      )}
    </aside>
  )
}

export function CommentsPanel({
  comments,
  onAddComment,
  onReply,
  onToggleResolve,
  onDeleteComment,
  onFocusComment,
  onClose,
}: {
  comments: BoardComment[]
  onAddComment: (text: string, author: string) => void
  onReply: (commentId: string, text: string, author: string) => void
  onToggleResolve: (commentId: string) => void
  onDeleteComment: (commentId: string) => void
  onFocusComment: (comment: BoardComment) => void
  onClose: () => void
}) {
  const [author, setAuthor] = useState('Me')
  const [text, setText] = useState('')
  const [showResolved, setShowResolved] = useState(false)
  const [replyText, setReplyText] = useState<Record<string, string>>({})

  const visible = comments.filter((c) => showResolved || !c.resolved)

  return (
    <aside aria-label="Comments" className="flex w-76 shrink-0 flex-col border-l bg-card">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <MessageSquare className="size-3.5" /> Comments ({comments.filter((c) => !c.resolved).length})
        </span>
        <button type="button" aria-label="Close panel" onClick={onClose} className="rounded p-1 hover:bg-muted">
          <X className="size-3.5" />
        </button>
      </div>
      <div className="space-y-1.5 border-b p-2.5 text-xs">
        <div className="flex gap-1.5">
          <input
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Your name"
            className="h-7 w-24 rounded border bg-background px-2 text-xs"
          />
          <label className="ml-auto flex items-center gap-1 text-[11px] text-muted-foreground">
            <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} />
            Show resolved
          </label>
        </div>
        <div className="flex gap-1.5">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && text.trim()) {
                onAddComment(text.trim(), author.trim() || 'Guest')
                setText('')
              }
            }}
            placeholder="Pin a comment to current view..."
            className="h-8 flex-1 rounded border bg-background px-2 text-xs"
          />
          <button
            type="button"
            onClick={() => {
              if (!text.trim()) return
              onAddComment(text.trim(), author.trim() || 'Guest')
              setText('')
            }}
            className="rounded bg-primary px-2.5 text-xs font-medium text-primary-foreground"
          >
            Post
          </button>
        </div>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
        {visible.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">No comments yet. Right-click anywhere on the board to pin one.</p>
        ) : (
          visible.map((c) => (
            <div key={c.id} className={`rounded-lg border p-2 text-xs ${c.resolved ? 'opacity-60' : ''}`}>
              <div className="flex items-center justify-between gap-1">
                <button type="button" onClick={() => onFocusComment(c)} className="font-semibold hover:underline">
                  {c.author}
                </button>
                <div className="flex gap-1">
                  <button type="button" title={c.resolved ? 'Reopen' : 'Resolve'} onClick={() => onToggleResolve(c.id)} className="rounded p-1 hover:bg-muted">
                    <Check className="size-3 text-green-600" />
                  </button>
                  <button type="button" title="Delete" onClick={() => onDeleteComment(c.id)} className="rounded p-1 hover:bg-muted">
                    <Trash2 className="size-3 text-destructive" />
                  </button>
                </div>
              </div>
              <p className="mt-1 whitespace-pre-wrap">{c.text}</p>
              {(c.replies ?? []).map((rp) => (
                <div key={rp.id} className="mt-1.5 border-l-2 pl-2 text-[11px] text-muted-foreground">
                  <span className="font-medium text-foreground">{rp.author}: </span>
                  {rp.text}
                </div>
              ))}
              <div className="mt-2 flex gap-1">
                <input
                  value={replyText[c.id] ?? ''}
                  onChange={(e) => setReplyText((prev) => ({ ...prev, [c.id]: e.target.value }))}
                  placeholder="Reply..."
                  className="h-6 flex-1 rounded border bg-background px-1.5 text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const rt = (replyText[c.id] ?? '').trim()
                    if (!rt) return
                    onReply(c.id, rt, author.trim() || 'Guest')
                    setReplyText((prev) => ({ ...prev, [c.id]: '' }))
                  }}
                  className="rounded border px-1.5 text-[11px] hover:bg-muted"
                >
                  Reply
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  )
}

export function FacilitationPanel({
  board,
  onUpdateTimer,
  onUpdateVoting,
  onSelectTopVoted,
  onAddPoll,
  onVotePoll,
  onTogglePollClosed,
  onTogglePrivateMode,
  onRevealAllNotes,
  onToggleShowAuthors,
  onClose,
}: {
  board: WhiteboardData
  onUpdateTimer: (timer: NonNullable<WhiteboardData['timer']>) => void
  onUpdateVoting: (voting: WhiteboardData['voting']) => void
  onSelectTopVoted: () => void
  onAddPoll: (poll: BoardPoll) => void
  onVotePoll: (pollId: string, optionId: string) => void
  onTogglePollClosed: (pollId: string) => void
  onTogglePrivateMode: () => void
  onRevealAllNotes: () => void
  onToggleShowAuthors: () => void
  onClose: () => void
}) {
  const [tab, setTab] = useState<'timer' | 'voting' | 'polls' | 'controls'>('timer')
  const [voteTitle, setVoteTitle] = useState(board.voting?.title || 'Prioritize top ideas')
  const [pollQ, setPollQ] = useState('')
  const [pollOpts, setPollOpts] = useState('Option A\nOption B\nOption C')

  const timer = board.timer ?? { durationSec: 300, remainingSec: 300, running: false, chime: true }
  const mins = String(Math.floor(timer.remainingSec / 60)).padStart(2, '0')
  const secs = String(timer.remainingSec % 60).padStart(2, '0')

  const rankedVotes = useMemo(() => {
    if (!board.voting) return []
    return Object.entries(board.voting.votes)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([id, count]) => ({ id, count, item: board.items.find((i) => i.id === id) }))
      .filter((x) => x.item)
  }, [board.items, board.voting])

  return (
    <aside aria-label="Workshop facilitation" className="flex w-80 shrink-0 flex-col border-l bg-card">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <Sparkles className="size-3.5" /> Facilitation
        </span>
        <button type="button" aria-label="Close panel" onClick={onClose} className="rounded p-1 hover:bg-muted">
          <X className="size-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-4 border-b text-[11px]">
        {([
          ['timer', 'Timer'],
          ['voting', 'Voting'],
          ['polls', 'Polls'],
          ['controls', 'Mode'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`py-2 font-medium ${tab === id ? 'border-b-2 border-primary text-primary' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {tab === 'timer' && (
          <div className="space-y-3">
            <div className="rounded-xl border bg-muted/40 py-5 text-center font-mono text-3xl font-bold tracking-tight" data-testid="workshop-timer">
              {mins}:{secs}
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateTimer({
                    ...timer,
                    running: !timer.running,
                    startedAt: !timer.running ? Date.now() : undefined,
                  })
                }
                className="flex flex-1 items-center justify-center gap-1 rounded-md bg-primary py-1.5 font-medium text-primary-foreground"
              >
                {timer.running ? <><Pause className="size-3.5" /> Pause</> : <><Play className="size-3.5" /> Start</>}
              </button>
              <button
                type="button"
                onClick={() => onUpdateTimer({ ...timer, remainingSec: timer.durationSec, running: false })}
                className="flex items-center gap-1 rounded-md border px-2.5 hover:bg-muted"
              >
                <RotateCcw className="size-3.5" /> Reset
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {[1, 3, 5, 10, 15].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdateTimer({ ...timer, durationSec: m * 60, remainingSec: m * 60, running: false })}
                  className="rounded border py-1 text-[11px] hover:bg-muted"
                >
                  {m}m
                </button>
              ))}
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => onUpdateTimer({ ...timer, durationSec: timer.durationSec + 60, remainingSec: timer.remainingSec + 60 })}
                className="flex-1 rounded border py-1 hover:bg-muted"
              >
                +1 min
              </button>
              <button
                type="button"
                onClick={() => onUpdateTimer({ ...timer, durationSec: timer.durationSec + 300, remainingSec: timer.remainingSec + 300 })}
                className="flex-1 rounded border py-1 hover:bg-muted"
              >
                +5 min
              </button>
            </div>
          </div>
        )}

        {tab === 'voting' && (
          <div className="space-y-3">
            <input
              value={voteTitle}
              onChange={(e) => setVoteTitle(e.target.value)}
              placeholder="Voting topic"
              className="h-8 w-full rounded border bg-background px-2 text-xs"
            />
            {!board.voting?.active ? (
              <button
                type="button"
                onClick={() =>
                  onUpdateVoting({
                    active: true,
                    revealed: false,
                    title: voteTitle || 'Dot vote',
                    votesPerPerson: 3,
                    anonymous: true,
                    votes: {},
                  })
                }
                className="flex w-full items-center justify-center gap-1.5 rounded-md bg-primary py-2 font-medium text-primary-foreground"
              >
                <Vote className="size-3.5" /> Start dot voting
              </button>
            ) : (
              <div className="space-y-2">
                <p className="rounded bg-blue-500/10 p-2 text-[11px] text-blue-700 dark:text-blue-300">
                  Voting active: select any board object and click <strong>Vote</strong> on its toolbar.
                </p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateVoting({ ...board.voting!, active: false, revealed: true })}
                    className="flex-1 rounded-md bg-primary py-1.5 font-medium text-primary-foreground"
                  >
                    End & Reveal
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateVoting(undefined)}
                    className="rounded-md border px-2.5 py-1.5 hover:bg-muted"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {board.voting?.revealed && rankedVotes.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Ranked results</span>
                  <button type="button" onClick={onSelectTopVoted} className="text-[11px] text-primary hover:underline">
                    Select top
                  </button>
                </div>
                {rankedVotes.map((r, idx) => (
                  <div key={r.id} className="flex items-center justify-between rounded border px-2 py-1">
                    <span className="truncate">{idx + 1}. {r.item?.text || r.item?.type}</span>
                    <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 font-semibold text-primary">{r.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'polls' && (
          <div className="space-y-3">
            <div className="space-y-1.5 rounded-lg border p-2">
              <input
                value={pollQ}
                onChange={(e) => setPollQ(e.target.value)}
                placeholder="Poll question..."
                className="h-7 w-full rounded border bg-background px-2 text-xs"
              />
              <textarea
                rows={3}
                value={pollOpts}
                onChange={(e) => setPollOpts(e.target.value)}
                placeholder="One option per line"
                className="w-full rounded border bg-background p-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const opts = pollOpts.split('\n').map((s) => s.trim()).filter(Boolean)
                  if (!pollQ.trim() || opts.length < 2) return
                  onAddPoll({
                    id: boardUid(),
                    question: pollQ.trim(),
                    multiple: false,
                    anonymous: true,
                    closed: false,
                    options: opts.map((label) => ({ id: boardUid(), label, votes: 0 })),
                  })
                  setPollQ('')
                }}
                className="flex w-full items-center justify-center gap-1 rounded bg-primary py-1.5 font-medium text-primary-foreground"
              >
                <BarChart2 className="size-3.5" /> Create poll
              </button>
            </div>

            {(board.polls ?? []).map((poll) => {
              const total = poll.options.reduce((a, o) => a + o.votes, 0)
              return (
                <div key={poll.id} className="space-y-1.5 rounded-lg border p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{poll.question}</span>
                    <button type="button" onClick={() => onTogglePollClosed(poll.id)} className="text-[10px] text-primary hover:underline">
                      {poll.closed ? 'Reopen' : 'Close'}
                    </button>
                  </div>
                  {poll.options.map((opt) => {
                    const pct = total ? Math.round((opt.votes / total) * 100) : 0
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={poll.closed}
                        onClick={() => onVotePoll(poll.id, opt.id)}
                        className="relative block w-full overflow-hidden rounded border px-2 py-1.5 text-left hover:bg-muted/40 disabled:cursor-default"
                      >
                        <div style={{ width: `${pct}%` }} className="absolute inset-y-0 left-0 bg-primary/15" />
                        <div className="relative flex justify-between">
                          <span>{opt.label}</span>
                          <span className="font-mono text-[11px]">{opt.votes} ({pct}%)</span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </div>
        )}

        {tab === 'controls' && (
          <div className="space-y-3">
            <label className="flex items-start gap-2 rounded-lg border p-2.5">
              <input type="checkbox" checked={Boolean(board.privateMode)} onChange={onTogglePrivateMode} className="mt-0.5" />
              <div>
                <div className="font-medium">Private brainstorming mode</div>
                <div className="text-[11px] text-muted-foreground">New sticky notes stay masked until you reveal them all together.</div>
              </div>
            </label>
            {board.items.some((i) => i.hidden) && (
              <button type="button" onClick={onRevealAllNotes} className="w-full rounded-md bg-primary py-1.5 font-medium text-primary-foreground">
                Reveal all hidden notes
              </button>
            )}
            <label className="flex items-start gap-2 rounded-lg border p-2.5">
              <input type="checkbox" checked={Boolean(board.showAuthors)} onChange={onToggleShowAuthors} className="mt-0.5" />
              <div>
                <div className="font-medium">Show sticky note authors</div>
                <div className="text-[11px] text-muted-foreground">Display contributor labels on sticky notes.</div>
              </div>
            </label>
          </div>
        )}
      </div>
    </aside>
  )
}

/* ─────────────────────────── MODALS ─────────────────────────── */

export function LibraryModal({
  initialTab,
  onInsertTemplate,
  onInsertComponent,
  onInsertSticker,
  onClose,
}: {
  initialTab: 'templates' | 'components' | 'stickers'
  onInsertTemplate: (tpl: TemplateDef) => void
  onInsertComponent: (comp: ComponentBlockDef) => void
  onInsertSticker: (emoji: string, label: string) => void
  onClose: () => void
}) {
  const [tab, setTab] = useState(initialTab)
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState<TemplateCategory | ''>('')

  const templates = searchTemplates(query, cat)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Template and content library"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl"
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div className="flex gap-2">
            {([
              ['templates', 'Templates'],
              ['components', 'Components'],
              ['stickers', 'Stickers'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === id ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <button type="button" aria-label="Close library" onClick={onClose} className="rounded p-1 hover:bg-muted">
            <X className="size-4" />
          </button>
        </div>

        {tab === 'templates' && (
          <div className="flex flex-1 flex-col overflow-hidden p-4">
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search templates (Kanban, SWOT, Architecture, BPMN, Mind Map, Retro...)"
              aria-label="Search templates"
              className="mb-3 h-9 w-full rounded-lg border bg-background px-3 text-sm outline-none focus:border-ring"
            />
            <div className="mb-3 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCat('')}
                className={`rounded-full px-2.5 py-1 text-xs ${cat === '' ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/80'}`}
              >
                All
              </button>
              {TEMPLATE_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCat(c.id)}
                  className={`rounded-full px-2.5 py-1 text-xs ${cat === c.id ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/80'}`}
                >
                  {c.name}
                </button>
              ))}
            </div>
            <div className="grid flex-1 grid-cols-1 gap-2.5 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onInsertTemplate(tpl)
                    onClose()
                  }}
                  className="flex flex-col items-start rounded-xl border p-3 text-left transition-colors hover:border-primary hover:bg-muted/40"
                >
                  <span className="mb-1 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                    {tpl.category}
                  </span>
                  <span className="text-sm font-semibold">{tpl.name}</span>
                  <span className="mt-1 line-clamp-2 text-xs text-muted-foreground">{tpl.description}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'components' && (
          <div className="grid flex-1 grid-cols-1 gap-2.5 overflow-y-auto p-4 sm:grid-cols-2">
            {COMPONENT_BLOCKS.map((comp) => (
              <button
                key={comp.id}
                type="button"
                onClick={() => {
                  onInsertComponent(comp)
                  onClose()
                }}
                className="flex flex-col items-start rounded-xl border p-3.5 text-left hover:border-primary hover:bg-muted/40"
              >
                <span className="text-[10px] font-semibold uppercase text-muted-foreground">{comp.category}</span>
                <span className="mt-0.5 text-sm font-semibold">{comp.name}</span>
              </button>
            ))}
          </div>
        )}

        {tab === 'stickers' && (
          <div className="grid flex-1 grid-cols-4 gap-2.5 overflow-y-auto p-4 sm:grid-cols-6">
            {STICKERS.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  onInsertSticker(st.emoji, st.label)
                  onClose()
                }}
                className="flex flex-col items-center gap-1 rounded-xl border p-3 hover:border-primary hover:bg-muted/40"
              >
                <span className="text-3xl">{st.emoji}</span>
                <span className="text-xs text-muted-foreground">{st.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export function CommandPaletteModal({
  actions,
  onClose,
}: {
  actions: CommandAction[]
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [idx, setIdx] = useState(0)
  const q = query.trim().toLowerCase()
  const filtered = actions.filter((a) => !q || a.label.toLowerCase().includes(q) || a.category.toLowerCase().includes(q))
  const safeIdx = Math.min(idx, Math.max(0, filtered.length - 1))

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 pt-20 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Command palette"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-2xl border bg-card shadow-2xl"
      >
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => { setQuery(e.target.value); setIdx(0) }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose()
            else if (e.key === 'ArrowDown') {
              e.preventDefault()
              setIdx((n) => Math.min(filtered.length - 1, n + 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setIdx((n) => Math.max(0, n - 1))
            } else if (e.key === 'Enter' && filtered[safeIdx]) {
              e.preventDefault()
              filtered[safeIdx].run()
              onClose()
            }
          }}
          placeholder="Type a command or frame name..."
          aria-label="Search commands"
          className="h-12 w-full border-b bg-transparent px-4 text-sm outline-none"
        />
        <div className="max-h-80 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <p className="p-4 text-center text-xs text-muted-foreground">No matching commands.</p>
          ) : (
            filtered.map((a, i) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  a.run()
                  onClose()
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs ${
                  i === safeIdx ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'
                }`}
              >
                <div>
                  <span className="font-medium">{a.label}</span>
                  <span className={`ml-2 text-[10px] ${i === safeIdx ? 'opacity-80' : 'text-muted-foreground'}`}>{a.category}</span>
                </div>
                {a.shortcut && <kbd className="rounded border px-1.5 py-0.5 font-mono text-[10px]">{a.shortcut}</kbd>}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

export function ExportAndHistoryModal({
  checkpoints,
  onExportPng,
  onExportJpeg,
  onExportSvg,
  onExportJson,
  onExportCsv,
  onImportJson,
  onSaveCheckpoint,
  onRestoreCheckpoint,
  onDeleteCheckpoint,
  onClose,
}: {
  checkpoints: BoardCheckpoint[]
  onExportPng: () => void
  onExportJpeg: () => void
  onExportSvg: () => void
  onExportJson: () => void
  onExportCsv: () => void
  onImportJson: (file: File) => void
  onSaveCheckpoint: (name: string) => void
  onRestoreCheckpoint: (cp: BoardCheckpoint) => void
  onDeleteCheckpoint: (id: string) => void
  onClose: () => void
}) {
  const [tab, setTab] = useState<'export' | 'history'>('export')
  const [cpName, setCpName] = useState('')

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Export and version history"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border bg-card shadow-2xl"
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setTab('export')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === 'export' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
            >
              <Download className="size-3.5" /> Export / Import
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === 'history' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
            >
              <History className="size-3.5" /> Versions ({checkpoints.length})
            </button>
          </div>
          <button type="button" aria-label="Close modal" onClick={onClose} className="rounded p-1 hover:bg-muted">
            <X className="size-4" />
          </button>
        </div>

        {tab === 'export' ? (
          <div className="space-y-2 p-4 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={onExportPng} className="rounded-lg border p-3 text-left hover:border-primary hover:bg-muted/40">
                <div className="font-semibold">PNG Image</div>
                <div className="text-[11px] text-muted-foreground">High-DPI raster export</div>
              </button>
              <button type="button" onClick={onExportJpeg} className="rounded-lg border p-3 text-left hover:border-primary hover:bg-muted/40">
                <div className="font-semibold">JPEG Image</div>
                <div className="text-[11px] text-muted-foreground">Compact photo export</div>
              </button>
              <button type="button" onClick={onExportSvg} className="rounded-lg border p-3 text-left hover:border-primary hover:bg-muted/40">
                <div className="font-semibold">SVG Vector</div>
                <div className="text-[11px] text-muted-foreground">Crisp infinite vector</div>
              </button>
              <button type="button" onClick={onExportCsv} className="rounded-lg border p-3 text-left hover:border-primary hover:bg-muted/40">
                <div className="font-semibold">CSV Objects & Tasks</div>
                <div className="text-[11px] text-muted-foreground">Spreadsheet-ready list</div>
              </button>
              <button type="button" onClick={onExportJson} className="rounded-lg border p-3 text-left hover:border-primary hover:bg-muted/40">
                <div className="font-semibold">Whiteboard JSON</div>
                <div className="text-[11px] text-muted-foreground">Full editable backup</div>
              </button>
              <button type="button" onClick={() => window.print()} className="rounded-lg border p-3 text-left hover:border-primary hover:bg-muted/40">
                <div className="flex items-center gap-1 font-semibold"><Printer className="size-3.5" /> Print / PDF</div>
                <div className="text-[11px] text-muted-foreground">Browser PDF output</div>
              </button>
            </div>
            <label className="mt-2 flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed py-2.5 font-medium hover:bg-muted/50">
              <Upload className="size-3.5" /> Import .json backup
              <input
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) {
                    onImportJson(f)
                    onClose()
                  }
                }}
              />
            </label>
          </div>
        ) : (
          <div className="space-y-3 p-4 text-xs">
            <div className="flex gap-1.5">
              <input
                value={cpName}
                onChange={(e) => setCpName(e.target.value)}
                placeholder="Checkpoint name (e.g. Before workshop)"
                className="h-8 flex-1 rounded-md border bg-background px-2.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  onSaveCheckpoint(cpName.trim() || `Checkpoint ${checkpoints.length + 1}`)
                  setCpName('')
                }}
                className="rounded-md bg-primary px-3 font-medium text-primary-foreground"
              >
                Save
              </button>
            </div>
            <div className="max-h-60 divide-y overflow-y-auto rounded-lg border">
              {checkpoints.length === 0 ? (
                <p className="p-4 text-center text-muted-foreground">No checkpoints saved on this device yet.</p>
              ) : (
                checkpoints.map((cp) => (
                  <div key={cp.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div>
                      <div className="font-medium">{cp.name}</div>
                      <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                        <Clock className="size-3" /> {new Date(cp.savedAt).toLocaleString()} · {cp.board.items.length} items
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => { onRestoreCheckpoint(cp); onClose() }}
                        className="rounded border px-2 py-1 text-[11px] hover:bg-muted"
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCheckpoint(cp.id)}
                        className="rounded p-1 text-destructive hover:bg-muted"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export function BulkNotesModal({
  onCreate,
  onClose,
}: {
  onCreate: (lines: string[], color: string, columns: number) => void
  onClose: () => void
}) {
  const [text, setText] = useState('')
  const [color, setColor] = useState<string>(NOTE_COLORS[0])
  const [cols, setCols] = useState(4)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Create bulk sticky notes"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-3 rounded-2xl border bg-card p-4 shadow-2xl text-xs"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Bulk create sticky notes</h2>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-muted"><X className="size-4" /></button>
        </div>
        <textarea
          autoFocus
          rows={6}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'One idea per line...\nImprove onboarding\nAdd templates\nExport vector SVG'}
          className="w-full rounded-lg border bg-background p-2.5 text-xs outline-none focus:border-ring"
        />
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1.5">
            {NOTE_COLORS.slice(0, 6).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`size-6 rounded-md border ${color === c ? 'ring-2 ring-primary ring-offset-1' : ''}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <label className="flex items-center gap-1.5">
            Columns:
            <select value={cols} onChange={(e) => setCols(Number(e.target.value))} className="h-7 rounded border bg-background px-1.5">
              {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-md border px-3 py-1.5 hover:bg-muted">Cancel</button>
          <button
            type="button"
            onClick={() => {
              const lines = text.split('\n').map((s) => s.trim()).filter(Boolean)
              if (lines.length) onCreate(lines, color, cols)
              onClose()
            }}
            className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground"
          >
            Create notes
          </button>
        </div>
      </div>
    </div>
  )
}

export function LinkEmbedModal({
  onInsert,
  onClose,
}: {
  onInsert: (mode: 'link' | 'embed', url: string, title: string, provider: string) => void
  onClose: () => void
}) {
  const [url, setUrl] = useState('')
  const [title, setTitle] = useState('')
  const resolved = resolveUrlEmbed(url)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Insert link or embed"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-3 rounded-2xl border bg-card p-4 shadow-2xl text-xs"
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold"><Link2 className="size-4" /> Link or Embed</h2>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-muted"><X className="size-4" /></button>
        </div>
        <input
          autoFocus
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://youtube.com/..., Figma, Google Docs, Miro, or any HTTPS link"
          className="h-9 w-full rounded-lg border bg-background px-3 text-xs outline-none focus:border-ring"
        />
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={resolved ? `Title (default: ${resolved.title})` : 'Optional custom title'}
          className="h-8 w-full rounded-lg border bg-background px-3 text-xs outline-none focus:border-ring"
        />
        {resolved && (
          <div className="rounded-lg bg-muted/60 px-3 py-2 text-[11px]">
            Detected: <strong>{resolved.provider}</strong> {resolved.canEmbed ? '(supports live embed)' : '(link card)'}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-md border px-3 py-1.5 hover:bg-muted">Cancel</button>
          <button
            type="button"
            disabled={!resolved}
            onClick={() => {
              if (!resolved) return
              onInsert('link', resolved.canonicalUrl, title.trim() || resolved.title, resolved.provider)
              onClose()
            }}
            className="rounded-md border px-3 py-1.5 font-medium hover:bg-muted disabled:opacity-40"
          >
            Add Link Card
          </button>
          {resolved?.canEmbed && (
            <button
              type="button"
              onClick={() => {
                onInsert('embed', resolved.canonicalUrl, title.trim() || resolved.title, resolved.provider)
                onClose()
              }}
              className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground"
            >
              Add Live Embed
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
