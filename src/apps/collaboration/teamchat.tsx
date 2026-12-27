import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Download,
  Hash,
  MessageSquare,
  Plus,
  Search,
  Send,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadTextFile, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState, workspaceHeaders } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

type ChannelKind = 'channel' | 'dm'
type ReactionEmoji = '👍' | '🚀' | '❤️' | '👀'

const REACTION_OPTIONS: readonly ReactionEmoji[] = ['👍', '🚀', '❤️', '👀']

interface Channel {
  id: string
  name: string
  kind: ChannelKind
  topic: string
}

interface ThreadReply {
  id: string
  author: string
  text: string
  createdAt: string
}

interface ChatMessage {
  id: string
  channelId: string
  author: string
  text: string
  createdAt: string
  reactions: Record<string, string[]>
  replies: ThreadReply[]
}

interface TeamchatState {
  currentUser: string
  channels: Channel[]
  messages: ChatMessage[]
}

interface RemoteRoomEvent {
  id: number
  type: string
  payload: {
    clientId?: string
    author?: string
    text?: string
    createdAt?: string
    parentId?: string
    emoji?: string
  }
  createdAt: number
}

interface RemoteRoomResponse {
  events?: RemoteRoomEvent[]
}

const NOW = Date.now()
const minsAgo = (m: number) => new Date(NOW - m * 60_000).toISOString()

const INITIAL_STATE: TeamchatState = {
  currentUser: 'You',
  channels: [
    { id: 'general', name: 'general', kind: 'channel', topic: 'Company-wide announcements and daily updates' },
    { id: 'product', name: 'product', kind: 'channel', topic: 'Roadmap discussions, specs, and design critiques' },
    { id: 'engineering', name: 'engineering', kind: 'channel', topic: 'Architecture, releases, and incident reviews' },
    { id: 'random', name: 'random', kind: 'channel', topic: 'Coffee chats, links, and team wins' },
    { id: 'dm-maya', name: 'Maya Lin', kind: 'dm', topic: 'Product Designer' },
    { id: 'dm-devon', name: 'Devon Brooks', kind: 'dm', topic: 'Staff Engineer' },
  ],
  messages: [
    {
      id: 'tc_1',
      channelId: 'general',
      author: 'Maya Lin',
      text: 'Morning team! The native collaboration apps are rolling out today — drop any feedback in #product.',
      createdAt: minsAgo(95),
      reactions: { '🚀': ['Devon Brooks', 'You'], '👍': ['Elena Vance'] },
      replies: [
        {
          id: 'tcr_1',
          author: 'Devon Brooks',
          text: 'Tested Meetings and Teamchat sync locally — super snappy!',
          createdAt: minsAgo(88),
        },
      ],
    },
    {
      id: 'tc_2',
      channelId: 'general',
      author: 'Elena Vance',
      text: 'Reminder: quarterly planning slides are due Thursday at 3 PM.',
      createdAt: minsAgo(42),
      reactions: { '👀': ['Maya Lin'] },
      replies: [],
    },
    {
      id: 'tc_3',
      channelId: 'product',
      author: 'Maya Lin',
      text: 'Updated the mobile navigation spacing tokens. Ready for final sign-off before Friday release.',
      createdAt: minsAgo(64),
      reactions: { '❤️': ['You'] },
      replies: [],
    },
    {
      id: 'tc_4',
      channelId: 'engineering',
      author: 'Devon Brooks',
      text: 'Zero-downtime migration completed in 1.4s. Latency p95 dropped by 18%.',
      createdAt: minsAgo(30),
      reactions: { '🚀': ['Maya Lin', 'Elena Vance'], '👍': ['You'] },
      replies: [],
    },
    {
      id: 'tc_5',
      channelId: 'random',
      author: 'Elena Vance',
      text: 'Anyone have recommendations for pour-over coffee beans this month?',
      createdAt: minsAgo(15),
      reactions: { '❤️': ['Devon Brooks'] },
      replies: [],
    },
    {
      id: 'tc_6',
      channelId: 'dm-maya',
      author: 'Maya Lin',
      text: 'Hey! Do you have 5 mins later to walk through the new calendar agenda layout?',
      createdAt: minsAgo(20),
      reactions: {},
      replies: [],
    },
  ],
}

function slugifyChannel(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
}

function roomSlugFor(channelId: string): string {
  const clean = slugifyChannel(channelId)
  return clean.length >= 3 ? `ch-${clean}` : `ch-${clean}-room`
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

export default function TeamchatApp() {
  const [state, setState] = useAppState<TeamchatState>('teamchat', 'workspace', INITIAL_STATE)
  const [activeChannelId, setActiveChannelId] = useState<string>('general')
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [composerText, setComposerText] = useState('')
  const [replyText, setReplyText] = useState('')
  const [syncState, setSyncState] = useState<'synced' | 'local'>('local')

  // Create channel / DM modal
  const [createModalKind, setCreateModalKind] = useState<ChannelKind | null>(null)
  const [newName, setNewName] = useState('')
  const [newTopic, setNewTopic] = useState('')

  const lastEventIdRef = useRef<Record<string, number>>({})
  const bottomRef = useRef<HTMLDivElement | null>(null)

  const activeChannel =
    state.channels.find((c) => c.id === activeChannelId) ?? state.channels[0] ?? null

  const channelsList = useMemo(
    () => state.channels.filter((c) => c.kind === 'channel'),
    [state.channels],
  )
  const dmList = useMemo(
    () => state.channels.filter((c) => c.kind === 'dm'),
    [state.channels],
  )

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const visibleMessages = useMemo(() => {
    const inChannel = state.messages.filter((m) => m.channelId === activeChannel?.id)
    if (!normalizedQuery) return inChannel
    return state.messages.filter(
      (m) =>
        m.text.toLowerCase().includes(normalizedQuery) ||
        m.author.toLowerCase().includes(normalizedQuery) ||
        m.replies.some(
          (r) =>
            r.text.toLowerCase().includes(normalizedQuery) ||
            r.author.toLowerCase().includes(normalizedQuery),
        ),
    )
  }, [state.messages, activeChannel?.id, normalizedQuery])

  const activeThreadMessage = useMemo(
    () => (activeThreadId ? state.messages.find((m) => m.id === activeThreadId) ?? null : null),
    [state.messages, activeThreadId],
  )

  const channelNameById = useMemo(() => {
    const map = new Map<string, Channel>()
    for (const c of state.channels) map.set(c.id, c)
    return map
  }, [state.channels])

  // Optional room sync for the active channel
  useEffect(() => {
    if (!activeChannel) return
    let cancelled = false
    const channelId = activeChannel.id
    const roomKey = roomSlugFor(channelId)

    const poll = async () => {
      const since = lastEventIdRef.current[channelId] ?? 0
      try {
        const res = await fetch(
          `/api/workspace/rooms/teamchat/${encodeURIComponent(roomKey)}?since=${since}`,
          { credentials: 'include', headers: workspaceHeaders() },
        )
        if (!res.ok) {
          if (!cancelled) setSyncState('local')
          return
        }
        const data = (await res.json()) as RemoteRoomResponse
        if (cancelled) return
        setSyncState('synced')

        const events = data.events ?? []
        if (events.length === 0) return

        lastEventIdRef.current[channelId] = events.reduce(
          (max, ev) => Math.max(max, ev.id),
          since,
        )

        setState((prev) => {
          let nextMessages = [...prev.messages]
          let changed = false

          for (const ev of events) {
            if (ev.type === 'message' && typeof ev.payload?.text === 'string') {
              const id = ev.payload.clientId ?? `rem_${ev.id}`
              if (!nextMessages.some((m) => m.id === id)) {
                nextMessages.push({
                  id,
                  channelId,
                  author: ev.payload.author ?? 'Teammate',
                  text: ev.payload.text,
                  createdAt: ev.payload.createdAt ?? new Date(ev.createdAt).toISOString(),
                  reactions: {},
                  replies: [],
                })
                changed = true
              }
            } else if (
              ev.type === 'reply' &&
              typeof ev.payload?.parentId === 'string' &&
              typeof ev.payload?.text === 'string'
            ) {
              const replyId = ev.payload.clientId ?? `remr_${ev.id}`
              const parentId = ev.payload.parentId
              nextMessages = nextMessages.map((m) => {
                if (m.id !== parentId || m.replies.some((r) => r.id === replyId)) return m
                changed = true
                return {
                  ...m,
                  replies: [
                    ...m.replies,
                    {
                      id: replyId,
                      author: ev.payload.author ?? 'Teammate',
                      text: ev.payload.text ?? '',
                      createdAt: ev.payload.createdAt ?? new Date(ev.createdAt).toISOString(),
                    },
                  ],
                }
              })
            }
          }

          return changed ? { ...prev, messages: nextMessages } : prev
        })
      } catch {
        if (!cancelled) setSyncState('local')
      }
    }

    void poll()
    const timer = setInterval(() => {
      void poll()
    }, 5000)

    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [activeChannel, setState])

  const pushRoomEvent = useCallback(
    async (channelId: string, type: string, payload: Record<string, unknown>) => {
      try {
        const res = await fetch(
          `/api/workspace/rooms/teamchat/${encodeURIComponent(roomSlugFor(channelId))}/events`,
          {
            method: 'POST',
            credentials: 'include',
            headers: workspaceHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ type, payload }),
          },
        )
        if (res.ok) setSyncState('synced')
      } catch {
        setSyncState('local')
      }
    },
    [],
  )

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!activeChannel) return
    const text = composerText.trim()
    if (!text) return

    const msg: ChatMessage = {
      id: uid('tc'),
      channelId: activeChannel.id,
      author: state.currentUser.trim() || 'You',
      text,
      createdAt: new Date().toISOString(),
      reactions: {},
      replies: [],
    }

    setComposerText('')
    setState((prev) => ({ ...prev, messages: [...prev.messages, msg] }))
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 40)

    await pushRoomEvent(activeChannel.id, 'message', {
      clientId: msg.id,
      author: msg.author,
      text: msg.text,
      createdAt: msg.createdAt,
    })
  }

  const handleSendReply = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!activeThreadMessage) return
    const text = replyText.trim()
    if (!text) return

    const reply: ThreadReply = {
      id: uid('tcr'),
      author: state.currentUser.trim() || 'You',
      text,
      createdAt: new Date().toISOString(),
    }

    setReplyText('')
    setState((prev) => ({
      ...prev,
      messages: prev.messages.map((m) =>
        m.id === activeThreadMessage.id ? { ...m, replies: [...m.replies, reply] } : m,
      ),
    }))

    await pushRoomEvent(activeThreadMessage.channelId, 'reply', {
      clientId: reply.id,
      parentId: activeThreadMessage.id,
      author: reply.author,
      text: reply.text,
      createdAt: reply.createdAt,
    })
  }

  const handleToggleReaction = (messageId: string, emoji: ReactionEmoji) => {
    const actor = state.currentUser.trim() || 'You'
    setState((prev) => ({
      ...prev,
      messages: prev.messages.map((m) => {
        if (m.id !== messageId) return m
        const existing = m.reactions[emoji] ?? []
        const hasReacted = existing.includes(actor)
        const nextList = hasReacted
          ? existing.filter((u) => u !== actor)
          : [...existing, actor]
        const nextReactions = { ...m.reactions }
        if (nextList.length === 0) {
          delete nextReactions[emoji]
        } else {
          nextReactions[emoji] = nextList
        }
        return { ...m, reactions: nextReactions }
      }),
    }))
  }

  const handleDeleteMessage = (messageId: string) => {
    setState((prev) => ({
      ...prev,
      messages: prev.messages.filter((m) => m.id !== messageId),
    }))
    if (activeThreadId === messageId) setActiveThreadId(null)
    toast('Message removed')
  }

  const handleCreateChannel = (e: React.FormEvent) => {
    e.preventDefault()
    if (!createModalKind) return
    const trimmed = newName.trim()
    if (!trimmed) {
      toast.error('Please enter a name')
      return
    }
    const id =
      createModalKind === 'channel' ? slugifyChannel(trimmed) : `dm-${slugifyChannel(trimmed)}`
    if (!id) {
      toast.error('Enter letters or numbers')
      return
    }
    if (state.channels.some((c) => c.id === id)) {
      toast.error('A channel or DM with that name already exists')
      return
    }

    const created: Channel = {
      id,
      name: createModalKind === 'channel' ? slugifyChannel(trimmed) : trimmed,
      kind: createModalKind,
      topic: newTopic.trim() || (createModalKind === 'channel' ? 'Team channel' : 'Direct message'),
    }

    setState((prev) => ({
      ...prev,
      channels: [...prev.channels, created],
    }))
    setActiveChannelId(created.id)
    setCreateModalKind(null)
    setNewName('')
    setNewTopic('')
    toast.success(
      createModalKind === 'channel' ? `Created #${created.name}` : `Started DM with ${created.name}`,
    )
  }

  const handleExportChannel = () => {
    if (!activeChannel) return
    const lines = state.messages
      .filter((m) => m.channelId === activeChannel.id)
      .map((m) => {
        const header = `[${m.createdAt}] ${m.author}: ${m.text}`
        const replies = m.replies.map((r) => `  ↳ [${r.createdAt}] ${r.author}: ${r.text}`)
        return [header, ...replies].join('\n')
      })
    downloadTextFile(
      `${activeChannel.name}-transcript.txt`,
      `# ${activeChannel.kind === 'channel' ? '#' : ''}${activeChannel.name}\n${activeChannel.topic}\n\n${lines.join('\n\n')}\n`,
    )
    toast.success('Transcript downloaded')
  }

  return (
    <WorkspaceFrame
      title="Teamchat"
      subtitle="Channels, direct messages, threads, and reactions with instant room sync"
      actions={
        <>
          <StatusPill
            label={syncState === 'synced' ? 'Room Synced' : 'Local Workspace'}
            tone={syncState === 'synced' ? 'success' : 'neutral'}
          />
          <div className="relative w-52 sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search all messages..."
              className="pl-8"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <Button size="sm" onClick={() => setCreateModalKind('channel')}>
            <Plus className="size-4" />
            New Channel
          </Button>
        </>
      }
    >
      <div className="grid min-h-[580px] flex-1 overflow-hidden rounded-xl border bg-card lg:grid-cols-12">
        {/* Left Sidebar */}
        <aside className="flex flex-col border-b bg-muted/20 lg:col-span-3 lg:border-r lg:border-b-0">
          <div className="flex-1 space-y-5 overflow-y-auto p-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between px-2">
                <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Channels
                </span>
                <button
                  type="button"
                  onClick={() => setCreateModalKind('channel')}
                  className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  title="Create channel"
                >
                  <Plus className="size-3.5" />
                </button>
              </div>
              <div className="space-y-0.5">
                {channelsList.map((ch) => {
                  const count = state.messages.filter((m) => m.channelId === ch.id).length
                  const active = activeChannel?.id === ch.id && !normalizedQuery
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setActiveChannelId(ch.id)
                        setSearchQuery('')
                        setActiveThreadId(null)
                      }}
                      className={cn(
                        'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors',
                        active
                          ? 'bg-primary text-primary-foreground font-medium'
                          : 'text-foreground/80 hover:bg-muted',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5 truncate">
                        <Hash className="size-3.5 shrink-0 opacity-75" />
                        <span className="truncate">{ch.name}</span>
                      </span>
                      <span
                        className={cn(
                          'text-xs',
                          active ? 'text-primary-foreground/80' : 'text-muted-foreground',
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between px-2">
                <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Direct Messages
                </span>
                <button
                  type="button"
                  onClick={() => setCreateModalKind('dm')}
                  className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  title="New direct message"
                >
                  <Plus className="size-3.5" />
                </button>
              </div>
              <div className="space-y-0.5">
                {dmList.map((dm) => {
                  const active = activeChannel?.id === dm.id && !normalizedQuery
                  return (
                    <button
                      key={dm.id}
                      type="button"
                      onClick={() => {
                        setActiveChannelId(dm.id)
                        setSearchQuery('')
                        setActiveThreadId(null)
                      }}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors',
                        active
                          ? 'bg-primary text-primary-foreground font-medium'
                          : 'text-foreground/80 hover:bg-muted',
                      )}
                    >
                      <span className="relative flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-foreground">
                        {initials(dm.name)}
                        <span className="absolute -right-0.5 -bottom-0.5 size-2 rounded-full bg-emerald-500 ring-1 ring-card" />
                      </span>
                      <span className="truncate">{dm.name}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Current User Identity */}
          <div className="border-t p-3">
            <Label htmlFor="tc-display-name" className="mb-1 text-xs text-muted-foreground">
              Posting as
            </Label>
            <Input
              id="tc-display-name"
              value={state.currentUser}
              onChange={(e) => setState((prev) => ({ ...prev, currentUser: e.target.value }))}
              placeholder="Your display name"
              className="h-7 text-xs"
            />
          </div>
        </aside>

        {/* Center Message Feed */}
        <section
          className={cn(
            'flex min-h-[420px] flex-col',
            activeThreadMessage ? 'lg:col-span-5' : 'lg:col-span-9',
          )}
        >
          {/* Channel Header */}
          <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
            <div className="min-w-0">
              {normalizedQuery ? (
                <>
                  <h2 className="truncate text-sm font-semibold">
                    Search results for &ldquo;{searchQuery}&rdquo;
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {visibleMessages.length} matching message{visibleMessages.length === 1 ? '' : 's'}
                  </p>
                </>
              ) : activeChannel ? (
                <>
                  <h2 className="flex items-center gap-1.5 truncate text-sm font-semibold">
                    {activeChannel.kind === 'channel' ? (
                      <Hash className="size-4 text-muted-foreground" />
                    ) : (
                      <User className="size-4 text-muted-foreground" />
                    )}
                    {activeChannel.name}
                  </h2>
                  <p className="truncate text-xs text-muted-foreground">{activeChannel.topic}</p>
                </>
              ) : null}
            </div>
            {!normalizedQuery && activeChannel && (
              <Button variant="ghost" size="sm" onClick={handleExportChannel}>
                <Download className="size-3.5" />
                Export
              </Button>
            )}
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {visibleMessages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-12 text-center text-sm text-muted-foreground">
                <MessageSquare className="mb-2 size-8 opacity-40" />
                {normalizedQuery
                  ? 'No messages matched your search.'
                  : 'No messages in this channel yet. Say hello!'}
              </div>
            ) : (
              visibleMessages.map((msg) => {
                const originChannel = channelNameById.get(msg.channelId)
                const actor = state.currentUser.trim() || 'You'
                return (
                  <div
                    key={msg.id}
                    className={cn(
                      'group rounded-xl border border-transparent p-2.5 transition-colors hover:border-border hover:bg-muted/30',
                      activeThreadId === msg.id && 'border-primary/30 bg-primary/5',
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">
                        {initials(msg.author)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-sm font-semibold">{msg.author}</span>
                          <span className="text-xs text-muted-foreground">
                            {formatTime(msg.createdAt)}
                          </span>
                          {normalizedQuery && originChannel && (
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                              {originChannel.kind === 'channel'
                                ? `#${originChannel.name}`
                                : originChannel.name}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed">
                          {msg.text}
                        </p>

                        {/* Reactions + Thread trigger */}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {REACTION_OPTIONS.map((emoji) => {
                            const users = msg.reactions[emoji] ?? []
                            if (users.length === 0) return null
                            const active = users.includes(actor)
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => handleToggleReaction(msg.id, emoji)}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors',
                                  active
                                    ? 'border-primary/40 bg-primary/10 text-primary'
                                    : 'border-border bg-background hover:bg-muted',
                                )}
                              >
                                <span>{emoji}</span>
                                <span>{users.length}</span>
                              </button>
                            )
                          })}

                          {msg.replies.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setActiveThreadId(msg.id)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/10"
                            >
                              <MessageSquare className="size-3" />
                              {msg.replies.length}{' '}
                              {msg.replies.length === 1 ? 'reply' : 'replies'}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Quick Action Strip */}
                      <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                        {REACTION_OPTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleToggleReaction(msg.id, emoji)}
                            className="rounded px-1.5 py-1 text-xs hover:bg-muted"
                            title={`React ${emoji}`}
                          >
                            {emoji}
                          </button>
                        ))}
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          title="Reply in thread"
                          onClick={() => setActiveThreadId(msg.id)}
                        >
                          <MessageSquare className="size-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          title="Delete message"
                          onClick={() => handleDeleteMessage(msg.id)}
                        >
                          <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Composer */}
          {!normalizedQuery && activeChannel && (
            <form onSubmit={(e) => void handleSendMessage(e)} className="border-t p-3">
              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      void handleSendMessage()
                    }
                  }}
                  placeholder={`Message ${activeChannel.kind === 'channel' ? `#${activeChannel.name}` : activeChannel.name}... (Enter to send)`}
                  className="flex-1 resize-none rounded-lg border bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                />
                <Button type="submit" disabled={!composerText.trim()}>
                  <Send className="size-4" />
                  Send
                </Button>
              </div>
            </form>
          )}
        </section>

        {/* Thread Replies Drawer */}
        {activeThreadMessage && (
          <aside className="flex flex-col border-t bg-muted/10 lg:col-span-4 lg:border-t-0 lg:border-l">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold">Thread</h3>
                <p className="text-xs text-muted-foreground">
                  {activeThreadMessage.replies.length}{' '}
                  {activeThreadMessage.replies.length === 1 ? 'reply' : 'replies'}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Close thread"
                onClick={() => setActiveThreadId(null)}
              >
                <X className="size-4" />
              </Button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {/* Parent message */}
              <div className="rounded-lg border bg-card p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold">{activeThreadMessage.author}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatTime(activeThreadMessage.createdAt)}
                  </span>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-sm">{activeThreadMessage.text}</p>
              </div>

              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                <span>Replies</span>
                <span className="h-px flex-1 bg-border" />
              </div>

              {activeThreadMessage.replies.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No replies yet. Start the thread below.
                </p>
              ) : (
                activeThreadMessage.replies.map((reply) => (
                  <div key={reply.id} className="flex items-start gap-2.5">
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-[11px] font-semibold">
                      {initials(reply.author)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="text-xs font-semibold">{reply.author}</span>
                        <span className="text-[11px] text-muted-foreground">
                          {formatTime(reply.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap text-sm">{reply.text}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={(e) => void handleSendReply(e)} className="flex items-center gap-2 border-t p-3">
              <Input
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Reply in thread..."
              />
              <Button type="submit" size="icon" disabled={!replyText.trim()} aria-label="Send reply">
                <Send className="size-4" />
              </Button>
            </form>
          </aside>
        )}
      </div>

      {/* Create Channel / DM Modal */}
      <ModalSheet
        open={createModalKind !== null}
        title={createModalKind === 'dm' ? 'Start Direct Message' : 'Create a Channel'}
        onClose={() => {
          setCreateModalKind(null)
          setNewName('')
          setNewTopic('')
        }}
      >
        <form onSubmit={handleCreateChannel} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="new-channel-name">
              {createModalKind === 'dm' ? 'Person Name' : 'Channel Name'}
            </Label>
            <Input
              id="new-channel-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={createModalKind === 'dm' ? 'e.g. Jordan Patel' : 'e.g. design-ops'}
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-channel-topic">
              {createModalKind === 'dm' ? 'Role / Note (optional)' : 'Topic (optional)'}
            </Label>
            <Input
              id="new-channel-topic"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder={
                createModalKind === 'dm'
                  ? 'e.g. Frontend Lead'
                  : 'What is this channel about?'
              }
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateModalKind(null)}>
              Cancel
            </Button>
            <Button type="submit">
              {createModalKind === 'dm' ? 'Start DM' : 'Create Channel'}
            </Button>
          </div>
        </form>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
