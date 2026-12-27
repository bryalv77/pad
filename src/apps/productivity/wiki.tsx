import { useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Code2,
  Download,
  FilePlus,
  FileText,
  Heading2,
  Minus,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  Type,
} from 'lucide-react'
import { toast } from 'sonner'
import { WorkspaceFrame, StatusPill } from '@/apps/_shared/app-shell'
import { downloadTextFile, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

type BlockType = 'heading' | 'paragraph' | 'callout' | 'code' | 'checklist' | 'divider'
type TemplateId = 'meeting' | 'spec' | 'runbook'

interface WikiBlock {
  id: string
  type: BlockType
  text: string
  checked?: boolean
  language?: string
}

interface WikiPage {
  id: string
  parentId: string | null
  title: string
  icon: string
  blocks: WikiBlock[]
  updatedAt: string
}

interface WikiWorkspaceState {
  pages: WikiPage[]
}

const EMOJI_CHOICES = [
  '📘',
  '📄',
  '🚀',
  '⚙️',
  '🧪',
  '🧭',
  '📋',
  '🔥',
  '💡',
  '🛡️',
  '📊',
  '🧩',
  '🗂️',
  '✅',
  '📝',
  '🌐',
] as const

const INITIAL_STATE: WikiWorkspaceState = {
  pages: [
    {
      id: 'pg_handbook',
      parentId: null,
      title: 'Team Handbook',
      icon: '📘',
      updatedAt: todayIso(),
      blocks: [
        { id: 'b_1', type: 'heading', text: 'Welcome to the Workspace' },
        {
          id: 'b_2',
          type: 'paragraph',
          text: 'This wiki is our single source of truth for engineering specs, operational runbooks, and team rituals.',
        },
        {
          id: 'b_3',
          type: 'callout',
          text: 'Tip: Use child pages in the sidebar to nest guides cleanly and export any page to Markdown.',
        },
        { id: 'b_4', type: 'divider', text: '' },
        { id: 'b_5', type: 'heading', text: 'Core Principles' },
        { id: 'b_6', type: 'checklist', text: 'Write decisions down asynchronously', checked: true },
        { id: 'b_7', type: 'checklist', text: 'Keep specs updated after every ship', checked: false },
      ],
    },
    {
      id: 'pg_onboarding',
      parentId: 'pg_handbook',
      title: 'New Hire Onboarding',
      icon: '✅',
      updatedAt: todayIso(),
      blocks: [
        { id: 'b_8', type: 'heading', text: 'First Week Checklist' },
        { id: 'b_9', type: 'checklist', text: 'Configure local development environment', checked: true },
        { id: 'b_10', type: 'checklist', text: 'Ship your first small PR to production', checked: false },
        { id: 'b_11', type: 'checklist', text: 'Shadow an on-call triage session', checked: false },
      ],
    },
    {
      id: 'pg_eng',
      parentId: null,
      title: 'Engineering',
      icon: '⚙️',
      updatedAt: todayIso(),
      blocks: [
        { id: 'b_12', type: 'heading', text: 'Architecture Overview' },
        {
          id: 'b_13',
          type: 'paragraph',
          text: 'All frontend modules run on React 19 + TypeScript strict mode with local-first state persistence.',
        },
      ],
    },
    {
      id: 'pg_api',
      parentId: 'pg_eng',
      title: 'Workspace Sync Spec',
      icon: '🧩',
      updatedAt: todayIso(),
      blocks: [
        { id: 'b_14', type: 'heading', text: 'State Persistence Contract' },
        {
          id: 'b_15',
          type: 'callout',
          text: 'Reads hydrate immediately from localStorage for 0ms render, then reconcile with remote storage.',
        },
        {
          id: 'b_16',
          type: 'code',
          language: 'ts',
          text: "const [state, setState] = useAppState('wiki', 'workspace', INITIAL_STATE)",
        },
      ],
    },
    {
      id: 'pg_runbook',
      parentId: 'pg_eng',
      title: 'Incident Runbook',
      icon: '🛡️',
      updatedAt: todayIso(),
      blocks: [
        { id: 'b_17', type: 'heading', text: 'Severity Response Steps' },
        { id: 'b_18', type: 'checklist', text: 'Acknowledge alert and declare incident commander', checked: false },
        { id: 'b_19', type: 'checklist', text: 'Check error budget and recent deployments', checked: false },
        {
          id: 'b_20',
          type: 'code',
          language: 'bash',
          text: 'pnpm run build && pnpm run test',
        },
      ],
    },
  ],
}

function buildTemplateBlocks(template: TemplateId): { icon: string; blocks: WikiBlock[] } {
  switch (template) {
    case 'meeting':
      return {
        icon: '📝',
        blocks: [
          { id: uid('blk'), type: 'heading', text: 'Meeting Context' },
          { id: uid('blk'), type: 'paragraph', text: `Date: ${todayIso()} · Attendees: ` },
          { id: uid('blk'), type: 'callout', text: 'Goal: Align on priorities and capture clear owners.' },
          { id: uid('blk'), type: 'heading', text: 'Discussion Notes' },
          { id: uid('blk'), type: 'paragraph', text: 'Key takeaways and open questions...' },
          { id: uid('blk'), type: 'divider', text: '' },
          { id: uid('blk'), type: 'heading', text: 'Action Items' },
          { id: uid('blk'), type: 'checklist', text: 'Follow up with design on open mockups', checked: false },
          { id: uid('blk'), type: 'checklist', text: 'Share summary in team channel', checked: false },
        ],
      }
    case 'spec':
      return {
        icon: '🧩',
        blocks: [
          { id: uid('blk'), type: 'heading', text: 'Problem Statement' },
          { id: uid('blk'), type: 'paragraph', text: 'Describe the user problem and why solving it matters now.' },
          { id: uid('blk'), type: 'callout', text: 'Success Metric: Define measurable outcome before implementation.' },
          { id: uid('blk'), type: 'heading', text: 'Proposed Design' },
          { id: uid('blk'), type: 'code', language: 'ts', text: '// Interface or API contract here\ninterface ExampleSpec {\n  id: string\n}' },
          { id: uid('blk'), type: 'divider', text: '' },
          { id: uid('blk'), type: 'heading', text: 'Rollout Checklist' },
          { id: uid('blk'), type: 'checklist', text: 'Unit and integration tests added', checked: false },
          { id: uid('blk'), type: 'checklist', text: 'Feature flag & telemetry verified', checked: false },
        ],
      }
    case 'runbook':
      return {
        icon: '🛡️',
        blocks: [
          { id: uid('blk'), type: 'callout', text: 'On-call Guide: Follow steps in order and log timestamps in the incident channel.' },
          { id: uid('blk'), type: 'heading', text: '1. Triage & Verification' },
          { id: uid('blk'), type: 'checklist', text: 'Confirm blast radius and affected customers', checked: false },
          { id: uid('blk'), type: 'checklist', text: 'Inspect latest deploys and service health logs', checked: false },
          { id: uid('blk'), type: 'heading', text: '2. Mitigation Commands' },
          { id: uid('blk'), type: 'code', language: 'bash', text: '# Roll back or inspect active workers\nwrangler deployments list' },
          { id: uid('blk'), type: 'divider', text: '' },
          { id: uid('blk'), type: 'heading', text: '3. Post-Incident Follow-Up' },
          { id: uid('blk'), type: 'paragraph', text: 'Schedule blameless postmortem within 48 hours.' },
        ],
      }
  }
}

function pageToMarkdown(page: WikiPage): string {
  const lines: string[] = [`# ${page.icon} ${page.title || 'Untitled Page'}`, '']
  for (const blk of page.blocks) {
    switch (blk.type) {
      case 'heading':
        lines.push(`## ${blk.text}`, '')
        break
      case 'paragraph':
        lines.push(blk.text, '')
        break
      case 'callout':
        lines.push(`> ${blk.text}`, '')
        break
      case 'code':
        lines.push(`\`\`\`${blk.language ?? ''}`, blk.text, '```', '')
        break
      case 'checklist':
        lines.push(`- [${blk.checked ? 'x' : ' '}] ${blk.text}`)
        break
      case 'divider':
        lines.push('---', '')
        break
    }
  }
  return lines.join('\n')
}

export default function WikiApp() {
  const [state, setState] = useAppState<WikiWorkspaceState>('wiki', 'workspace', INITIAL_STATE)
  const [selectedPageId, setSelectedPageId] = useState<string>(() => state.pages[0]?.id ?? '')
  const [search, setSearch] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [iconPickerOpen, setIconPickerOpen] = useState(false)

  const pageMap = useMemo(() => new Map(state.pages.map((p) => [p.id, p])), [state.pages])

  const activePage = useMemo(() => {
    return state.pages.find((p) => p.id === selectedPageId) ?? state.pages[0] ?? null
  }, [state.pages, selectedPageId])

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return null
    return state.pages.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.blocks.some((b) => b.text.toLowerCase().includes(q)),
    )
  }, [state.pages, search])

  const breadcrumbs = useMemo(() => {
    const trail: WikiPage[] = []
    let cursor: WikiPage | undefined = activePage ?? undefined
    const seen = new Set<string>()
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id)
      trail.unshift(cursor)
      cursor = cursor.parentId ? pageMap.get(cursor.parentId) : undefined
    }
    return trail
  }, [activePage, pageMap])

  const updatePage = (id: string, updater: (page: WikiPage) => WikiPage) => {
    setState((prev) => ({
      pages: prev.pages.map((p) => (p.id === id ? { ...updater(p), updatedAt: todayIso() } : p)),
    }))
  }

  const createPage = (parentId: string | null, template?: TemplateId) => {
    const tpl = template ? buildTemplateBlocks(template) : null
    const defaultTitle =
      template === 'meeting'
        ? 'Meeting Notes'
        : template === 'spec'
          ? 'Technical Spec'
          : template === 'runbook'
            ? 'Operations Runbook'
            : 'Untitled Page'
    const newPage: WikiPage = {
      id: uid('pg'),
      parentId,
      title: defaultTitle,
      icon: tpl?.icon ?? '📄',
      updatedAt: todayIso(),
      blocks: tpl?.blocks ?? [
        { id: uid('blk'), type: 'heading', text: 'Overview' },
        { id: uid('blk'), type: 'paragraph', text: '' },
      ],
    }
    setState((prev) => ({ pages: [...prev.pages, newPage] }))
    if (parentId) {
      setCollapsed((prev) => ({ ...prev, [parentId]: false }))
    }
    setSelectedPageId(newPage.id)
    setIconPickerOpen(false)
    toast.success(`Created "${defaultTitle}"`)
  }

  const applyTemplateToCurrent = (template: TemplateId) => {
    if (!activePage) return
    const tpl = buildTemplateBlocks(template)
    updatePage(activePage.id, (p) => ({
      ...p,
      icon: tpl.icon,
      blocks: [...p.blocks, ...tpl.blocks],
    }))
    toast.success('Template blocks inserted')
  }

  const deletePage = (id: string) => {
    if (state.pages.length <= 1) {
      toast.error('At least one wiki page must remain')
      return
    }
    // Collect page + all descendants
    const toRemove = new Set<string>([id])
    let added = true
    while (added) {
      added = false
      for (const p of state.pages) {
        if (p.parentId && toRemove.has(p.parentId) && !toRemove.has(p.id)) {
          toRemove.add(p.id)
          added = true
        }
      }
    }
    const remaining = state.pages.filter((p) => !toRemove.has(p.id))
    if (remaining.length === 0) {
      toast.error('Cannot delete the last remaining root tree')
      return
    }
    setState({ pages: remaining })
    if (toRemove.has(selectedPageId)) {
      setSelectedPageId(remaining[0].id)
    }
    toast.success(`Deleted ${toRemove.size} ${toRemove.size === 1 ? 'page' : 'pages'}`)
  }

  const addBlock = (type: BlockType) => {
    if (!activePage) return
    const next: WikiBlock = {
      id: uid('blk'),
      type,
      text: '',
      checked: type === 'checklist' ? false : undefined,
      language: type === 'code' ? 'ts' : undefined,
    }
    updatePage(activePage.id, (p) => ({ ...p, blocks: [...p.blocks, next] }))
  }

  const updateBlock = (blockId: string, patch: Partial<WikiBlock>) => {
    if (!activePage) return
    updatePage(activePage.id, (p) => ({
      ...p,
      blocks: p.blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
    }))
  }

  const moveBlock = (index: number, delta: -1 | 1) => {
    if (!activePage) return
    const target = index + delta
    if (target < 0 || target >= activePage.blocks.length) return
    updatePage(activePage.id, (p) => {
      const next = [...p.blocks]
      const [moved] = next.splice(index, 1)
      next.splice(target, 0, moved)
      return { ...p, blocks: next }
    })
  }

  const deleteBlock = (blockId: string) => {
    if (!activePage) return
    updatePage(activePage.id, (p) => ({
      ...p,
      blocks: p.blocks.filter((b) => b.id !== blockId),
    }))
  }

  const exportCurrentMarkdown = () => {
    if (!activePage) return
    const slug = (activePage.title || 'wiki-page')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    downloadTextFile(
      `${slug || 'wiki-page'}.md`,
      pageToMarkdown(activePage),
      'text/markdown;charset=utf-8',
    )
    toast.success('Exported page as Markdown')
  }

  const renderTree = (parentId: string | null, depth: number): React.ReactNode => {
    const children = state.pages.filter((p) => p.parentId === parentId)
    if (children.length === 0) return null
    return children.map((page) => {
      const hasChildren = state.pages.some((p) => p.parentId === page.id)
      const isCollapsed = Boolean(collapsed[page.id])
      const isSelected = activePage?.id === page.id
      return (
        <div key={page.id}>
          <div
            style={{ paddingLeft: `${depth * 14 + 6}px` }}
            className={cn(
              'group flex items-center gap-1 rounded-lg py-1.5 pr-1.5 text-sm transition-colors',
              isSelected ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
            )}
          >
            <button
              type="button"
              onClick={() => setCollapsed((c) => ({ ...c, [page.id]: !c[page.id] }))}
              aria-label={isCollapsed ? 'Expand page' : 'Collapse page'}
              className={cn('shrink-0 p-0.5', !hasChildren && 'invisible')}
            >
              {isCollapsed ? (
                <ChevronRight className="size-3.5" />
              ) : (
                <ChevronDown className="size-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedPageId(page.id)
                setIconPickerOpen(false)
              }}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
            >
              <span className="shrink-0">{page.icon}</span>
              <span className="truncate">{page.title || 'Untitled'}</span>
            </button>
            <button
              type="button"
              onClick={() => createPage(page.id)}
              title="Add child page"
              aria-label={`Add subpage under ${page.title}`}
              className="hidden shrink-0 rounded p-0.5 opacity-75 hover:opacity-100 group-hover:inline-flex"
            >
              <Plus className="size-3.5" />
            </button>
          </div>
          {hasChildren && !isCollapsed && renderTree(page.id, depth + 1)}
        </div>
      )
    })
  }

  return (
    <WorkspaceFrame
      title="Wiki"
      subtitle="Nested team knowledge base with structured blocks and templates"
      actions={
        <>
          <Button variant="outline" size="sm" onClick={() => createPage(null, 'meeting')}>
            <Sparkles className="size-4" />
            Meeting Note
          </Button>
          <Button variant="outline" size="sm" onClick={() => createPage(null, 'spec')}>
            <FileText className="size-4" />
            New Spec
          </Button>
          <Button size="sm" onClick={() => createPage(null)}>
            <FilePlus className="size-4" />
            New Page
          </Button>
        </>
      }
    >
      <div className="grid min-h-[620px] grid-cols-1 gap-4 lg:grid-cols-[270px_1fr]">
        {/* Page Tree Sidebar */}
        <aside className="flex flex-col gap-3 rounded-xl border bg-card p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Instant page search..."
              className="pl-8"
            />
          </div>

          <div className="flex-1 space-y-0.5 overflow-y-auto">
            {searchResults ? (
              searchResults.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">No matching pages.</p>
              ) : (
                searchResults.map((page) => (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => setSelectedPageId(page.id)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm',
                      activePage?.id === page.id
                        ? 'bg-primary text-primary-foreground'
                        : 'hover:bg-muted',
                    )}
                  >
                    <span>{page.icon}</span>
                    <span className="truncate">{page.title || 'Untitled'}</span>
                  </button>
                ))
              )
            ) : (
              renderTree(null, 0)
            )}
          </div>

          <div className="border-t pt-2.5">
            <p className="mb-1.5 px-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              Quick Templates
            </p>
            <div className="grid grid-cols-3 gap-1">
              <Button variant="outline" size="xs" onClick={() => createPage(activePage?.id ?? null, 'meeting')}>
                Meeting
              </Button>
              <Button variant="outline" size="xs" onClick={() => createPage(activePage?.id ?? null, 'spec')}>
                Spec
              </Button>
              <Button variant="outline" size="xs" onClick={() => createPage(activePage?.id ?? null, 'runbook')}>
                Runbook
              </Button>
            </div>
          </div>
        </aside>

        {/* Structured Block Editor */}
        <section className="flex flex-col rounded-xl border bg-card">
          {!activePage ? (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
              Select a page to edit.
            </div>
          ) : (
            <>
              {/* Breadcrumbs & Page Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
                <nav className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                  {breadcrumbs.map((crumb, idx) => (
                    <span key={crumb.id} className="inline-flex items-center gap-1">
                      {idx > 0 && <span>/</span>}
                      <button
                        type="button"
                        onClick={() => setSelectedPageId(crumb.id)}
                        className={cn(
                          'rounded px-1 py-0.5 hover:bg-muted hover:text-foreground',
                          idx === breadcrumbs.length - 1 && 'font-medium text-foreground',
                        )}
                      >
                        {crumb.icon} {crumb.title || 'Untitled'}
                      </button>
                    </span>
                  ))}
                </nav>
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusPill label={`${activePage.blocks.length} blocks`} />
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => createPage(activePage.id)}
                  >
                    <Plus className="size-3.5" />
                    Subpage
                  </Button>
                  <Button variant="outline" size="xs" onClick={exportCurrentMarkdown}>
                    <Download className="size-3.5" />
                    Markdown
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => deletePage(activePage.id)}
                    aria-label="Delete page"
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>

              {/* Page Header & Blocks */}
              <div className="flex-1 space-y-5 p-5 sm:p-6">
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setIconPickerOpen((o) => !o)}
                      title="Change page icon"
                      className="flex size-11 shrink-0 items-center justify-center rounded-xl border bg-muted/40 text-2xl transition-colors hover:bg-muted"
                    >
                      {activePage.icon}
                    </button>
                    <input
                      type="text"
                      value={activePage.title}
                      onChange={(e) =>
                        updatePage(activePage.id, (p) => ({ ...p, title: e.target.value }))
                      }
                      placeholder="Page title..."
                      className="w-full bg-transparent text-2xl font-bold tracking-tight outline-none placeholder:text-muted-foreground/50"
                    />
                  </div>

                  {iconPickerOpen && (
                    <div className="flex flex-wrap gap-1.5 rounded-lg border bg-muted/30 p-2">
                      {EMOJI_CHOICES.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            updatePage(activePage.id, (p) => ({ ...p, icon: emoji }))
                            setIconPickerOpen(false)
                          }}
                          className={cn(
                            'flex size-8 items-center justify-center rounded-md text-lg hover:bg-muted',
                            activePage.icon === emoji && 'bg-primary/15 ring-1 ring-primary',
                          )}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>Updated {activePage.updatedAt}</span>
                    <span>·</span>
                    <span>Insert template:</span>
                    <button
                      type="button"
                      onClick={() => applyTemplateToCurrent('meeting')}
                      className="text-primary hover:underline"
                    >
                      Meeting Notes
                    </button>
                    <button
                      type="button"
                      onClick={() => applyTemplateToCurrent('spec')}
                      className="text-primary hover:underline"
                    >
                      Spec
                    </button>
                    <button
                      type="button"
                      onClick={() => applyTemplateToCurrent('runbook')}
                      className="text-primary hover:underline"
                    >
                      Runbook
                    </button>
                  </div>
                </div>

                {/* Block Stack */}
                <div className="space-y-2.5">
                  {activePage.blocks.map((block, index) => (
                    <div
                      key={block.id}
                      className="group relative flex items-start gap-2 rounded-lg border border-transparent p-1.5 transition-colors hover:border-border hover:bg-muted/20"
                    >
                      <div className="flex shrink-0 flex-col gap-0.5 pt-1 opacity-40 transition-opacity group-hover:opacity-100">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => moveBlock(index, -1)}
                          aria-label="Move block up"
                          className="rounded p-0.5 hover:bg-muted disabled:opacity-30"
                        >
                          <ArrowUp className="size-3" />
                        </button>
                        <button
                          type="button"
                          disabled={index === activePage.blocks.length - 1}
                          onClick={() => moveBlock(index, 1)}
                          aria-label="Move block down"
                          className="rounded p-0.5 hover:bg-muted disabled:opacity-30"
                        >
                          <ArrowDown className="size-3" />
                        </button>
                      </div>

                      <div className="min-w-0 flex-1">
                        {block.type === 'heading' && (
                          <input
                            type="text"
                            value={block.text}
                            onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                            placeholder="Section heading..."
                            className="w-full bg-transparent text-lg font-semibold tracking-tight outline-none placeholder:text-muted-foreground/50"
                          />
                        )}

                        {block.type === 'paragraph' && (
                          <textarea
                            value={block.text}
                            onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                            rows={Math.max(2, block.text.split('\n').length)}
                            placeholder="Write paragraph text..."
                            className="w-full resize-y bg-transparent text-sm leading-relaxed outline-none placeholder:text-muted-foreground/50"
                          />
                        )}

                        {block.type === 'callout' && (
                          <div className="flex items-start gap-2.5 rounded-lg border border-blue-500/30 bg-blue-500/10 p-3">
                            <AlertCircle className="mt-0.5 size-4 shrink-0 text-blue-600 dark:text-blue-400" />
                            <textarea
                              value={block.text}
                              onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                              rows={2}
                              placeholder="Callout note..."
                              className="w-full resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
                            />
                          </div>
                        )}

                        {block.type === 'code' && (
                          <div className="rounded-lg border bg-muted/60 p-3">
                            <div className="mb-1.5 flex items-center justify-between">
                              <input
                                type="text"
                                value={block.language ?? ''}
                                onChange={(e) => updateBlock(block.id, { language: e.target.value })}
                                placeholder="lang"
                                className="w-20 bg-transparent font-mono text-[11px] text-muted-foreground uppercase outline-none"
                              />
                            </div>
                            <textarea
                              value={block.text}
                              onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                              rows={Math.max(2, block.text.split('\n').length)}
                              placeholder="// Paste code snippet..."
                              className="w-full resize-y bg-transparent font-mono text-xs leading-relaxed outline-none"
                            />
                          </div>
                        )}

                        {block.type === 'checklist' && (
                          <div className="flex items-center gap-2 py-0.5">
                            <button
                              type="button"
                              onClick={() => updateBlock(block.id, { checked: !block.checked })}
                              aria-label={block.checked ? 'Uncheck item' : 'Check item'}
                              className="shrink-0 text-muted-foreground hover:text-primary"
                            >
                              {block.checked ? (
                                <CheckSquare className="size-4 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Square className="size-4" />
                              )}
                            </button>
                            <input
                              type="text"
                              value={block.text}
                              onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                              placeholder="Checklist item..."
                              className={cn(
                                'w-full bg-transparent text-sm outline-none',
                                block.checked && 'text-muted-foreground line-through',
                              )}
                            />
                          </div>
                        )}

                        {block.type === 'divider' && <hr className="my-2 border-border" />}
                      </div>

                      <button
                        type="button"
                        onClick={() => deleteBlock(block.id)}
                        aria-label="Delete block"
                        className="shrink-0 rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Add Block Palette */}
                <div className="flex flex-wrap items-center gap-1.5 border-t pt-4">
                  <span className="mr-1 text-xs font-medium text-muted-foreground">Add block:</span>
                  {(
                    [
                      { type: 'heading', label: 'Heading', icon: Heading2 },
                      { type: 'paragraph', label: 'Paragraph', icon: Type },
                      { type: 'callout', label: 'Callout', icon: AlertCircle },
                      { type: 'code', label: 'Code', icon: Code2 },
                      { type: 'checklist', label: 'Checklist', icon: CheckSquare },
                      { type: 'divider', label: 'Divider', icon: Minus },
                    ] as const
                  ).map(({ type, label, icon: Icon }) => (
                    <Button key={type} variant="outline" size="xs" onClick={() => addBlock(type)}>
                      <Icon className="size-3.5" />
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </WorkspaceFrame>
  )
}
