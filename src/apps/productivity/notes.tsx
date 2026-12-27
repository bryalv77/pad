import { useMemo, useState } from 'react'
import {
  CheckSquare,
  Copy,
  Download,
  Edit3,
  Eye,
  Folder,
  FolderPlus,
  Pin,
  PinOff,
  Plus,
  Search,
  Square,
  Tag,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { WorkspaceFrame, MetricTile, StatusPill, ModalSheet } from '@/apps/_shared/app-shell'
import { downloadTextFile, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

interface ChecklistItem {
  id: string
  text: string
  done: boolean
}

interface Notebook {
  id: string
  name: string
  color: string
}

interface NoteItem {
  id: string
  notebookId: string
  title: string
  content: string
  tags: string[]
  checklist: ChecklistItem[]
  pinned: boolean
  updatedAt: string
}

interface NotesWorkspaceState {
  notebooks: Notebook[]
  notes: NoteItem[]
}

type NotebookFilter = 'all' | 'pinned' | string

const NOTEBOOK_COLORS = [
  'bg-blue-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-violet-500',
  'bg-rose-500',
  'bg-cyan-500',
] as const

const INITIAL_STATE: NotesWorkspaceState = {
  notebooks: [
    { id: 'nb_work', name: 'Work', color: 'bg-blue-500' },
    { id: 'nb_personal', name: 'Personal', color: 'bg-emerald-500' },
    { id: 'nb_ideas', name: 'Ideas', color: 'bg-amber-500' },
  ],
  notes: [
    {
      id: 'note_1',
      notebookId: 'nb_work',
      title: 'Q3 Product Launch Brief',
      content:
        '## Launch Goals\nShip the redesigned workspace suite with zero regressions and sub-second initial load.\n\n## Key Milestones\n- Finalize onboarding walkthrough copy\n- Review accessibility audit findings\n- Coordinate release notes with marketing\n\n> Keep the rollout incremental: internal dogfooding first, then 25% of beta users.',
      tags: ['launch', 'product', 'q3'],
      checklist: [
        { id: 'chk_1', text: 'Verify mobile responsive layouts', done: true },
        { id: 'chk_2', text: 'Record 90-second demo clip', done: false },
        { id: 'chk_3', text: 'Publish changelog announcement', done: false },
      ],
      pinned: true,
      updatedAt: todayIso(),
    },
    {
      id: 'note_2',
      notebookId: 'nb_ideas',
      title: 'Keyboard Shortcut Patterns',
      content:
        '## Command Palette Ideas\n- `Cmd+K` to jump across notes and notebooks\n- `Cmd+Shift+P` to toggle pin status\n- Support fuzzy matching on tags and headings\n\n### Inspiration\nKeep shortcuts discoverable through subtle hints in tooltips rather than dense modals.',
      tags: ['ux', 'shortcuts'],
      checklist: [
        { id: 'chk_4', text: 'Audit conflicting browser defaults', done: true },
        { id: 'chk_5', text: 'Draft shortcut cheat sheet', done: false },
      ],
      pinned: false,
      updatedAt: todayIso(),
    },
    {
      id: 'note_3',
      notebookId: 'nb_personal',
      title: 'Weekend Reading List',
      content:
        '## Articles & Books\n- Designing Data-Intensive Applications (Ch. 7)\n- Local-First Software essay\n- Practical Typography notes\n\nTake brief margin summaries for each chapter.',
      tags: ['reading', 'learning'],
      checklist: [
        { id: 'chk_6', text: 'Finish chapter 7 summary', done: false },
      ],
      pinned: false,
      updatedAt: todayIso(),
    },
  ],
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={idx} className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
          {part.slice(1, -1)}
        </code>
      )
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>
    }
    return <span key={idx}>{part}</span>
  })
}

function MarkdownPreview({ content }: { content: string }) {
  const lines = content.split('\n')
  return (
    <div className="space-y-2 text-sm leading-relaxed text-foreground">
      {lines.map((line, i) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={i} className="h-2" />
        if (trimmed.startsWith('### ')) {
          return (
            <h3 key={i} className="pt-2 text-base font-semibold">
              {renderInlineMarkdown(trimmed.slice(4))}
            </h3>
          )
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h2 key={i} className="pt-2 text-lg font-semibold tracking-tight">
              {renderInlineMarkdown(trimmed.slice(3))}
            </h2>
          )
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h1 key={i} className="pt-2 text-xl font-bold tracking-tight">
              {renderInlineMarkdown(trimmed.slice(2))}
            </h1>
          )
        }
        if (trimmed.startsWith('> ')) {
          return (
            <blockquote key={i} className="border-l-2 border-primary/50 pl-3 text-muted-foreground italic">
              {renderInlineMarkdown(trimmed.slice(2))}
            </blockquote>
          )
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={i} className="flex gap-2 pl-2">
              <span className="text-muted-foreground">•</span>
              <span>{renderInlineMarkdown(trimmed.slice(2))}</span>
            </div>
          )
        }
        return <p key={i}>{renderInlineMarkdown(line)}</p>
      })}
    </div>
  )
}

function noteToMarkdown(note: NoteItem, notebookName: string): string {
  const lines: string[] = [
    `# ${note.title || 'Untitled Note'}`,
    '',
    `- Notebook: ${notebookName}`,
    `- Updated: ${note.updatedAt}`,
  ]
  if (note.tags.length > 0) {
    lines.push(`- Tags: ${note.tags.map((t) => `#${t}`).join(' ')}`)
  }
  lines.push('', note.content)
  if (note.checklist.length > 0) {
    lines.push('', '## Checklist')
    for (const item of note.checklist) {
      lines.push(`- [${item.done ? 'x' : ' '}] ${item.text}`)
    }
  }
  return lines.join('\n')
}

export default function NotesApp() {
  const [state, setState] = useAppState<NotesWorkspaceState>('notes', 'workspace', INITIAL_STATE)
  const [notebookFilter, setNotebookFilter] = useState<NotebookFilter>('all')
  const [selectedTag, setSelectedTag] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [selectedNoteId, setSelectedNoteId] = useState<string>(() => state.notes[0]?.id ?? '')
  const [editorMode, setEditorMode] = useState<'edit' | 'preview'>('edit')
  const [tagDraft, setTagDraft] = useState('')
  const [checklistDraft, setChecklistDraft] = useState('')
  const [notebookModalOpen, setNotebookModalOpen] = useState(false)
  const [newNotebookName, setNewNotebookName] = useState('')
  const [newNotebookColor, setNewNotebookColor] = useState<string>(NOTEBOOK_COLORS[0])

  const allTags = useMemo(() => {
    const counts = new Map<string, number>()
    for (const note of state.notes) {
      for (const tag of note.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1)
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [state.notes])

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.notes
      .filter((note) => {
        if (notebookFilter === 'pinned' && !note.pinned) return false
        if (notebookFilter !== 'all' && notebookFilter !== 'pinned' && note.notebookId !== notebookFilter) {
          return false
        }
        if (selectedTag && !note.tags.includes(selectedTag)) return false
        if (!q) return true
        const inTitle = note.title.toLowerCase().includes(q)
        const inContent = note.content.toLowerCase().includes(q)
        const inTags = note.tags.some((t) => t.toLowerCase().includes(q))
        const inChecklist = note.checklist.some((c) => c.text.toLowerCase().includes(q))
        return inTitle || inContent || inTags || inChecklist
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
        return b.updatedAt.localeCompare(a.updatedAt)
      })
  }, [state.notes, notebookFilter, selectedTag, search])

  const activeNote = useMemo(() => {
    return (
      state.notes.find((n) => n.id === selectedNoteId) ??
      filteredNotes[0] ??
      state.notes[0] ??
      null
    )
  }, [state.notes, selectedNoteId, filteredNotes])

  const notebookMap = useMemo(() => {
    return new Map(state.notebooks.map((nb) => [nb.id, nb]))
  }, [state.notebooks])

  const stats = useMemo(() => {
    const pinnedCount = state.notes.filter((n) => n.pinned).length
    const totalChecks = state.notes.reduce((sum, n) => sum + n.checklist.length, 0)
    const doneChecks = state.notes.reduce(
      (sum, n) => sum + n.checklist.filter((c) => c.done).length,
      0,
    )
    return { pinnedCount, totalChecks, doneChecks }
  }, [state.notes])

  const updateNote = (id: string, updater: (note: NoteItem) => NoteItem) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) => (n.id === id ? { ...updater(n), updatedAt: todayIso() } : n)),
    }))
  }

  const createNote = () => {
    const targetNotebook =
      notebookFilter !== 'all' && notebookFilter !== 'pinned'
        ? notebookFilter
        : state.notebooks[0]?.id ?? 'nb_work'
    const newNote: NoteItem = {
      id: uid('note'),
      notebookId: targetNotebook,
      title: 'Untitled Note',
      content: '',
      tags: selectedTag ? [selectedTag] : [],
      checklist: [],
      pinned: notebookFilter === 'pinned',
      updatedAt: todayIso(),
    }
    setState((prev) => ({ ...prev, notes: [newNote, ...prev.notes] }))
    setSelectedNoteId(newNote.id)
    setEditorMode('edit')
    toast.success('Created new note')
  }

  const duplicateNote = (note: NoteItem) => {
    const copy: NoteItem = {
      ...note,
      id: uid('note'),
      title: `${note.title || 'Untitled'} (Copy)`,
      pinned: false,
      checklist: note.checklist.map((c) => ({ ...c, id: uid('chk') })),
      updatedAt: todayIso(),
    }
    setState((prev) => ({ ...prev, notes: [copy, ...prev.notes] }))
    setSelectedNoteId(copy.id)
    toast.success('Note duplicated')
  }

  const deleteNote = (id: string) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== id),
    }))
    if (selectedNoteId === id) {
      const next = state.notes.find((n) => n.id !== id)
      setSelectedNoteId(next?.id ?? '')
    }
    toast.success('Note deleted')
  }

  const exportNote = (note: NoteItem) => {
    const nbName = notebookMap.get(note.notebookId)?.name ?? 'General'
    const slug = (note.title || 'note')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    downloadTextFile(`${slug || 'note'}.md`, noteToMarkdown(note, nbName), 'text/markdown;charset=utf-8')
    toast.success('Exported Markdown file')
  }

  const addTag = () => {
    if (!activeNote) return
    const clean = tagDraft.trim().toLowerCase().replace(/^#/, '')
    if (!clean) return
    if (!activeNote.tags.includes(clean)) {
      updateNote(activeNote.id, (n) => ({ ...n, tags: [...n.tags, clean] }))
    }
    setTagDraft('')
  }

  const removeTag = (tag: string) => {
    if (!activeNote) return
    updateNote(activeNote.id, (n) => ({ ...n, tags: n.tags.filter((t) => t !== tag) }))
  }

  const addChecklistItem = () => {
    if (!activeNote) return
    const text = checklistDraft.trim()
    if (!text) return
    updateNote(activeNote.id, (n) => ({
      ...n,
      checklist: [...n.checklist, { id: uid('chk'), text, done: false }],
    }))
    setChecklistDraft('')
  }

  const toggleChecklistItem = (itemId: string) => {
    if (!activeNote) return
    updateNote(activeNote.id, (n) => ({
      ...n,
      checklist: n.checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c)),
    }))
  }

  const deleteChecklistItem = (itemId: string) => {
    if (!activeNote) return
    updateNote(activeNote.id, (n) => ({
      ...n,
      checklist: n.checklist.filter((c) => c.id !== itemId),
    }))
  }

  const createNotebook = () => {
    const name = newNotebookName.trim()
    if (!name) return
    const nb: Notebook = { id: uid('nb'), name, color: newNotebookColor }
    setState((prev) => ({ ...prev, notebooks: [...prev.notebooks, nb] }))
    setNotebookFilter(nb.id)
    setNewNotebookName('')
    setNotebookModalOpen(false)
    toast.success(`Notebook "${name}" added`)
  }

  const deleteNotebook = (nbId: string) => {
    if (state.notebooks.length <= 1) {
      toast.error('At least one notebook is required')
      return
    }
    const fallbackId = state.notebooks.find((n) => n.id !== nbId)?.id ?? ''
    setState((prev) => ({
      notebooks: prev.notebooks.filter((n) => n.id !== nbId),
      notes: prev.notes.map((n) => (n.notebookId === nbId ? { ...n, notebookId: fallbackId } : n)),
    }))
    if (notebookFilter === nbId) setNotebookFilter('all')
    toast.success('Notebook removed; notes moved')
  }

  const wordCount = activeNote
    ? activeNote.content.trim().split(/\s+/).filter(Boolean).length
    : 0

  return (
    <WorkspaceFrame
      title="Notes"
      subtitle="Organize ideas, Markdown notes, tags, and checklists across notebooks"
      actions={
        <>
          <Button variant="outline" size="sm" onClick={() => setNotebookModalOpen(true)}>
            <FolderPlus className="size-4" />
            New Notebook
          </Button>
          <Button size="sm" onClick={createNote}>
            <Plus className="size-4" />
            New Note
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricTile label="Total Notes" value={state.notes.length} sub={`${state.notebooks.length} notebooks`} />
        <MetricTile label="Pinned" value={stats.pinnedCount} tone="positive" sub="Quick access" />
        <MetricTile label="Tags" value={allTags.length} sub="Topic filters" />
        <MetricTile
          label="Checklist Progress"
          value={`${stats.doneChecks}/${stats.totalChecks}`}
          sub={
            stats.totalChecks > 0
              ? `${Math.round((stats.doneChecks / stats.totalChecks) * 100)}% completed`
              : 'No checklist items'
          }
        />
      </div>

      <div className="grid min-h-[580px] grid-cols-1 gap-4 lg:grid-cols-[220px_280px_1fr]">
        {/* Notebooks & Tags Sidebar */}
        <aside className="flex flex-col gap-4 rounded-xl border bg-card p-3">
          <div>
            <p className="mb-2 px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Views
            </p>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setNotebookFilter('all')}
                className={cn(
                  'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition-colors',
                  notebookFilter === 'all' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                )}
              >
                <span className="flex items-center gap-2">
                  <Folder className="size-4" />
                  All Notes
                </span>
                <span className="text-xs opacity-75">{state.notes.length}</span>
              </button>
              <button
                type="button"
                onClick={() => setNotebookFilter('pinned')}
                className={cn(
                  'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition-colors',
                  notebookFilter === 'pinned' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                )}
              >
                <span className="flex items-center gap-2">
                  <Pin className="size-4" />
                  Pinned
                </span>
                <span className="text-xs opacity-75">{stats.pinnedCount}</span>
              </button>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between px-2">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Notebooks
              </p>
              <button
                type="button"
                onClick={() => setNotebookModalOpen(true)}
                className="text-xs text-muted-foreground hover:text-foreground"
                aria-label="Add notebook"
              >
                <Plus className="size-3.5" />
              </button>
            </div>
            <div className="space-y-1">
              {state.notebooks.map((nb) => {
                const count = state.notes.filter((n) => n.notebookId === nb.id).length
                const active = notebookFilter === nb.id
                return (
                  <div
                    key={nb.id}
                    className={cn(
                      'group flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition-colors',
                      active ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setNotebookFilter(nb.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span className={cn('size-2.5 shrink-0 rounded-full', nb.color)} />
                      <span className="truncate">{nb.name}</span>
                    </button>
                    <div className="flex items-center gap-1">
                      <span className="text-xs opacity-75">{count}</span>
                      {state.notebooks.length > 1 && (
                        <button
                          type="button"
                          onClick={() => deleteNotebook(nb.id)}
                          className="hidden rounded p-0.5 opacity-70 hover:opacity-100 group-hover:inline-flex"
                          aria-label={`Delete ${nb.name}`}
                        >
                          <Trash2 className="size-3" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="border-t pt-3">
            <div className="mb-2 flex items-center justify-between px-2">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Tags
              </p>
              {selectedTag && (
                <button
                  type="button"
                  onClick={() => setSelectedTag(null)}
                  className="text-xs text-primary hover:underline"
                >
                  Clear
                </button>
              )}
            </div>
            {allTags.length === 0 ? (
              <p className="px-2 text-xs text-muted-foreground">No tags yet</p>
            ) : (
              <div className="flex flex-wrap gap-1.5 px-1">
                {allTags.map(([tag, count]) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag((cur) => (cur === tag ? null : tag))}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors',
                      selectedTag === tag
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground',
                    )}
                  >
                    #{tag}
                    <span className="opacity-70">{count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Note List Column */}
        <section className="flex flex-col gap-3 rounded-xl border bg-card p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes, tags, tasks..."
              className="pl-8"
            />
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
            {filteredNotes.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-10 text-center">
                <p className="text-sm font-medium">No matching notes</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Try clearing filters or create a fresh note.
                </p>
                <Button size="xs" variant="outline" className="mt-3" onClick={createNote}>
                  <Plus className="size-3" />
                  Create Note
                </Button>
              </div>
            ) : (
              filteredNotes.map((note) => {
                const isSelected = activeNote?.id === note.id
                const nb = notebookMap.get(note.notebookId)
                const doneCount = note.checklist.filter((c) => c.done).length
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => setSelectedNoteId(note.id)}
                    className={cn(
                      'w-full rounded-lg border p-3 text-left transition-colors',
                      isSelected
                        ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                        : 'border-border/70 hover:bg-muted/50',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-1 text-sm font-medium">
                        {note.title || 'Untitled Note'}
                      </p>
                      {note.pinned && <Pin className="size-3.5 shrink-0 text-amber-500" />}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {note.content.replace(/[#>*`-]/g, '').trim() || 'Empty note...'}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        {nb && <span className={cn('size-2 rounded-full', nb.color)} />}
                        {nb?.name ?? 'Notebook'}
                      </span>
                      <div className="flex items-center gap-2">
                        {note.checklist.length > 0 && (
                          <span>
                            {doneCount}/{note.checklist.length} tasks
                          </span>
                        )}
                        <span>{note.updatedAt}</span>
                      </div>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </section>

        {/* Rich Note Editor */}
        <section className="flex flex-col rounded-xl border bg-card">
          {!activeNote ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <p className="text-sm font-medium text-muted-foreground">Select or create a note to start writing.</p>
              <Button size="sm" onClick={createNote}>
                <Plus className="size-4" />
                New Note
              </Button>
            </div>
          ) : (
            <>
              {/* Editor Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Select notebook"
                    value={activeNote.notebookId}
                    onChange={(e) =>
                      updateNote(activeNote.id, (n) => ({ ...n, notebookId: e.target.value }))
                    }
                    className="h-8 rounded-lg border border-input bg-background px-2 text-xs font-medium outline-none focus-visible:border-ring"
                  >
                    {state.notebooks.map((nb) => (
                      <option key={nb.id} value={nb.id}>
                        {nb.name}
                      </option>
                    ))}
                  </select>
                  {activeNote.pinned && <StatusPill label="Pinned" tone="warning" />}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex rounded-lg border p-0.5">
                    <button
                      type="button"
                      onClick={() => setEditorMode('edit')}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium',
                        editorMode === 'edit' ? 'bg-muted text-foreground' : 'text-muted-foreground',
                      )}
                    >
                      <Edit3 className="size-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorMode('preview')}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium',
                        editorMode === 'preview' ? 'bg-muted text-foreground' : 'text-muted-foreground',
                      )}
                    >
                      <Eye className="size-3" />
                      Preview
                    </button>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title={activeNote.pinned ? 'Unpin note' : 'Pin note'}
                    onClick={() =>
                      updateNote(activeNote.id, (n) => ({ ...n, pinned: !n.pinned }))
                    }
                  >
                    {activeNote.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="Duplicate note"
                    onClick={() => duplicateNote(activeNote)}
                  >
                    <Copy className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="Export Markdown"
                    onClick={() => exportNote(activeNote)}
                  >
                    <Download className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="Delete note"
                    className="text-destructive hover:text-destructive"
                    onClick={() => deleteNote(activeNote.id)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>

              {/* Editor Body */}
              <div className="flex flex-1 flex-col gap-4 p-4">
                <input
                  type="text"
                  value={activeNote.title}
                  onChange={(e) =>
                    updateNote(activeNote.id, (n) => ({ ...n, title: e.target.value }))
                  }
                  placeholder="Note title..."
                  className="w-full bg-transparent text-xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground/60"
                />

                {/* Tags bar */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag className="size-3.5 text-muted-foreground" />
                  {activeNote.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full border bg-muted/60 px-2 py-0.5 text-xs"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => removeTag(tag)}
                        aria-label={`Remove tag ${tag}`}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        addTag()
                      }
                    }}
                    placeholder="+ add tag"
                    className="h-6 w-24 rounded-md bg-transparent px-1.5 text-xs outline-none placeholder:text-muted-foreground focus:bg-muted/50"
                  />
                </div>

                {/* Content Area */}
                {editorMode === 'edit' ? (
                  <textarea
                    value={activeNote.content}
                    onChange={(e) =>
                      updateNote(activeNote.id, (n) => ({ ...n, content: e.target.value }))
                    }
                    placeholder="Write in Markdown or plain text... (supports # Headings, - lists, **bold**, `code`, > quotes)"
                    className="min-h-[240px] flex-1 resize-y rounded-lg border border-input bg-transparent p-3 font-mono text-sm leading-relaxed outline-none focus-visible:border-ring"
                  />
                ) : (
                  <div className="min-h-[240px] flex-1 rounded-lg border bg-muted/20 p-4">
                    {activeNote.content.trim() ? (
                      <MarkdownPreview content={activeNote.content} />
                    ) : (
                      <p className="text-sm text-muted-foreground italic">Nothing written yet.</p>
                    )}
                  </div>
                )}

                {/* Checklist Section */}
                <div className="rounded-lg border bg-muted/20 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      Checklist ({activeNote.checklist.filter((c) => c.done).length}/
                      {activeNote.checklist.length})
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    {activeNote.checklist.map((item) => (
                      <div key={item.id} className="group flex items-center gap-2 text-sm">
                        <button
                          type="button"
                          onClick={() => toggleChecklistItem(item.id)}
                          className="text-muted-foreground hover:text-primary"
                          aria-label={item.done ? 'Mark incomplete' : 'Mark complete'}
                        >
                          {item.done ? (
                            <CheckSquare className="size-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Square className="size-4" />
                          )}
                        </button>
                        <span
                          className={cn(
                            'flex-1',
                            item.done && 'text-muted-foreground line-through',
                          )}
                        >
                          {item.text}
                        </span>
                        <button
                          type="button"
                          onClick={() => deleteChecklistItem(item.id)}
                          className="opacity-0 transition-opacity group-hover:opacity-100 text-muted-foreground hover:text-destructive"
                          aria-label="Delete checklist item"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    <Input
                      value={checklistDraft}
                      onChange={(e) => setChecklistDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          addChecklistItem()
                        }
                      }}
                      placeholder="Add checklist item..."
                      className="h-7 text-xs"
                    />
                    <Button size="xs" variant="secondary" onClick={addChecklistItem}>
                      Add
                    </Button>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between border-t px-4 py-2 text-xs text-muted-foreground">
                <span>
                  {wordCount} {wordCount === 1 ? 'word' : 'words'} · {activeNote.content.length} chars
                </span>
                <span>Updated {activeNote.updatedAt}</span>
              </div>
            </>
          )}
        </section>
      </div>

      <ModalSheet
        open={notebookModalOpen}
        title="New Notebook"
        onClose={() => setNotebookModalOpen(false)}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="nb-name">Notebook Name</Label>
            <Input
              id="nb-name"
              value={newNotebookName}
              onChange={(e) => setNewNotebookName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') createNotebook()
              }}
              placeholder="e.g. Architecture, Client Calls..."
            />
          </div>
          <div className="space-y-1.5">
            <Label>Color Accent</Label>
            <div className="flex gap-2">
              {NOTEBOOK_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setNewNotebookColor(color)}
                  className={cn(
                    'size-7 rounded-full transition-transform',
                    color,
                    newNotebookColor === color && 'scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-background',
                  )}
                  aria-label={`Select color ${color}`}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setNotebookModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={createNotebook} disabled={!newNotebookName.trim()}>
              Create Notebook
            </Button>
          </div>
        </div>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
