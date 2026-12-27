import { useMemo, useState } from 'react'
import {
  Archive,
  Download,
  FileEdit,
  Inbox,
  Mail,
  MailOpen,
  PenSquare,
  Reply,
  RotateCcw,
  Search,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadTextFile, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

type StoredFolder = 'inbox' | 'sent' | 'drafts' | 'archive' | 'trash'
type ViewFolder = StoredFolder | 'starred'

interface EmailReply {
  id: string
  from: string
  fromEmail: string
  body: string
  sentAt: string
}

interface EmailMessage {
  id: string
  folder: StoredFolder
  from: string
  fromEmail: string
  to: string
  cc: string
  subject: string
  body: string
  timestamp: string
  read: boolean
  starred: boolean
  labels: string[]
  replies: EmailReply[]
}

interface ComposeForm {
  draftId: string | null
  to: string
  cc: string
  subject: string
  body: string
}

const EMPTY_COMPOSE: ComposeForm = {
  draftId: null,
  to: '',
  cc: '',
  subject: '',
  body: '',
}

const NOW = Date.now()
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString()

const INITIAL_EMAILS: EmailMessage[] = [
  {
    id: 'em_1',
    folder: 'inbox',
    from: 'Maya Lin',
    fromEmail: 'maya@northstar.studio',
    to: 'you@pad.workspace',
    cc: 'design@northstar.studio',
    subject: 'Q2 Product Launch Checklist & Final Assets',
    body: 'Hi there,\n\nI uploaded the final launch graphics and updated the hero copy. Could you review the release notes before 4 PM today so we can lock everything in for Monday?\n\nBest,\nMaya',
    timestamp: hoursAgo(1.5),
    read: false,
    starred: true,
    labels: ['Launch', 'Design'],
    replies: [
      {
        id: 'emr_1',
        from: 'Devon Brooks',
        fromEmail: 'devon@northstar.studio',
        body: 'Staging build is green with the new assets. Ready whenever you give the thumbs up.',
        sentAt: hoursAgo(0.8),
      },
    ],
  },
  {
    id: 'em_2',
    folder: 'inbox',
    from: 'Claire Bennett',
    fromEmail: 'claire@acme-ventures.io',
    to: 'you@pad.workspace',
    cc: '',
    subject: 'Enterprise Pilot Feedback & Renewal Terms',
    body: 'Hello,\n\nOur team has been using the workspace suite for three weeks and adoption is at 94%. We would love to expand from 25 seats to 60 seats next quarter.\n\nCan we send over the updated agreement for signature this week?\n\nWarm regards,\nClaire',
    timestamp: hoursAgo(4),
    read: false,
    starred: true,
    labels: ['Client'],
    replies: [],
  },
  {
    id: 'em_3',
    folder: 'inbox',
    from: 'Stripe Billing',
    fromEmail: 'receipts@stripe.com',
    to: 'you@pad.workspace',
    cc: '',
    subject: 'Receipt for Cloud Infrastructure — $148.00',
    body: 'Your monthly invoice #INV-2026-0842 has been paid automatically. You can download a PDF receipt from your billing dashboard at any time.',
    timestamp: hoursAgo(18),
    read: true,
    starred: false,
    labels: ['Finance'],
    replies: [],
  },
  {
    id: 'em_4',
    folder: 'sent',
    from: 'You',
    fromEmail: 'you@pad.workspace',
    to: 'devon@northstar.studio',
    cc: '',
    subject: 'Re: API rate-limit telemetry',
    body: 'Thanks Devon! The new metrics dashboard looks super clear. Let us keep the alert threshold at 80% for now.',
    timestamp: hoursAgo(9),
    read: true,
    starred: false,
    labels: ['Engineering'],
    replies: [],
  },
  {
    id: 'em_5',
    folder: 'drafts',
    from: 'You',
    fromEmail: 'you@pad.workspace',
    to: 'team@northstar.studio',
    cc: '',
    subject: 'Monthly All-Hands Agenda (Draft)',
    body: 'Hey everyone,\n\nHere is what we will cover this Friday:\n1. Customer milestones\n2. Upcoming collaboration suite roadmap\n3. Open Q&A\n',
    timestamp: hoursAgo(6),
    read: true,
    starred: false,
    labels: ['Internal'],
    replies: [],
  },
  {
    id: 'em_6',
    folder: 'archive',
    from: 'Jordan Patel',
    fromEmail: 'jordan@brightlabs.co',
    to: 'you@pad.workspace',
    cc: '',
    subject: 'Signed NDA — BrightLabs Partnership',
    body: 'Attached is our countersigned NDA. Looking forward to kicking off discovery next Tuesday.',
    timestamp: hoursAgo(72),
    read: true,
    starred: false,
    labels: ['Legal'],
    replies: [],
  },
]

const FOLDER_META: ReadonlyArray<{
  id: ViewFolder
  label: string
  icon: typeof Inbox
}> = [
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'starred', label: 'Starred', icon: Star },
  { id: 'sent', label: 'Sent', icon: Send },
  { id: 'drafts', label: 'Drafts', icon: FileEdit },
  { id: 'archive', label: 'Archive', icon: Archive },
  { id: 'trash', label: 'Trash', icon: Trash2 },
]

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso)
    const sameDay = d.toDateString() === new Date().toDateString()
    return sameDay
      ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString([], { month: 'short', day: 'numeric' })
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

export default function EmailApp() {
  const [emails, setEmails] = useAppState<EmailMessage[]>('email', 'mailbox', INITIAL_EMAILS)
  const [activeFolder, setActiveFolder] = useState<ViewFolder>('inbox')
  const [selectedId, setSelectedId] = useState<string | null>('em_1')
  const [searchQuery, setSearchQuery] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [quickReply, setQuickReply] = useState('')
  const [composeOpen, setComposeOpen] = useState(false)
  const [composeForm, setComposeForm] = useState<ComposeForm>(EMPTY_COMPOSE)

  const folderCounts = useMemo(() => {
    const counts: Record<ViewFolder, number> = {
      inbox: 0,
      starred: 0,
      sent: 0,
      drafts: 0,
      archive: 0,
      trash: 0,
    }
    for (const m of emails) {
      if (m.folder === 'inbox' && !m.read) counts.inbox += 1
      if (m.folder !== 'trash' && m.starred) counts.starred += 1
      if (m.folder === 'sent') counts.sent += 1
      if (m.folder === 'drafts') counts.drafts += 1
      if (m.folder === 'archive') counts.archive += 1
      if (m.folder === 'trash') counts.trash += 1
    }
    return counts
  }, [emails])

  const filteredEmails = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return emails
      .filter((m) => {
        if (activeFolder === 'starred') {
          if (!m.starred || m.folder === 'trash') return false
        } else if (m.folder !== activeFolder) {
          return false
        }
        if (unreadOnly && m.read) return false
        if (!q) return true
        return (
          m.subject.toLowerCase().includes(q) ||
          m.from.toLowerCase().includes(q) ||
          m.fromEmail.toLowerCase().includes(q) ||
          m.to.toLowerCase().includes(q) ||
          m.body.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
  }, [emails, activeFolder, searchQuery, unreadOnly])

  const selectedEmail = useMemo(
    () => emails.find((m) => m.id === selectedId) ?? null,
    [emails, selectedId],
  )

  const openComposeNew = () => {
    setComposeForm(EMPTY_COMPOSE)
    setComposeOpen(true)
  }

  const openDraftInCompose = (draft: EmailMessage) => {
    setComposeForm({
      draftId: draft.id,
      to: draft.to,
      cc: draft.cc,
      subject: draft.subject,
      body: draft.body,
    })
    setComposeOpen(true)
  }

  const handleSelectEmail = (email: EmailMessage) => {
    if (email.folder === 'drafts') {
      openDraftInCompose(email)
      return
    }
    setSelectedId(email.id)
    setQuickReply('')
    if (!email.read) {
      setEmails((prev) => prev.map((m) => (m.id === email.id ? { ...m, read: true } : m)))
    }
  }

  const toggleStar = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation()
    setEmails((prev) => prev.map((m) => (m.id === id ? { ...m, starred: !m.starred } : m)))
  }

  const toggleRead = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation()
    setEmails((prev) => prev.map((m) => (m.id === id ? { ...m, read: !m.read } : m)))
  }

  const moveToFolder = (id: string, folder: StoredFolder, e?: React.MouseEvent) => {
    e?.stopPropagation()
    setEmails((prev) => prev.map((m) => (m.id === id ? { ...m, folder } : m)))
    if (selectedId === id && activeFolder !== folder && activeFolder !== 'starred') {
      setSelectedId(null)
    }
    const labels: Record<StoredFolder, string> = {
      inbox: 'Moved to Inbox',
      sent: 'Moved to Sent',
      drafts: 'Moved to Drafts',
      archive: 'Archived',
      trash: 'Moved to Trash',
    }
    toast(labels[folder])
  }

  const deleteForever = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation()
    setEmails((prev) => prev.filter((m) => m.id !== id))
    if (selectedId === id) setSelectedId(null)
    toast('Deleted permanently')
  }

  const handleSendQuickReply = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedEmail) return
    const body = quickReply.trim()
    if (!body) return

    const reply: EmailReply = {
      id: uid('emr'),
      from: 'You',
      fromEmail: 'you@pad.workspace',
      body,
      sentAt: new Date().toISOString(),
    }

    setEmails((prev) =>
      prev.map((m) =>
        m.id === selectedEmail.id
          ? { ...m, timestamp: reply.sentAt, replies: [...m.replies, reply] }
          : m,
      ),
    )
    setQuickReply('')
    toast.success('Reply sent')
  }

  const handleSaveDraft = () => {
    const now = new Date().toISOString()
    if (composeForm.draftId) {
      setEmails((prev) =>
        prev.map((m) =>
          m.id === composeForm.draftId
            ? {
                ...m,
                to: composeForm.to.trim(),
                cc: composeForm.cc.trim(),
                subject: composeForm.subject.trim() || '(No subject)',
                body: composeForm.body,
                timestamp: now,
              }
            : m,
        ),
      )
    } else {
      const created: EmailMessage = {
        id: uid('em'),
        folder: 'drafts',
        from: 'You',
        fromEmail: 'you@pad.workspace',
        to: composeForm.to.trim(),
        cc: composeForm.cc.trim(),
        subject: composeForm.subject.trim() || '(No subject)',
        body: composeForm.body,
        timestamp: now,
        read: true,
        starred: false,
        labels: [],
        replies: [],
      }
      setEmails((prev) => [created, ...prev])
    }
    setComposeOpen(false)
    setComposeForm(EMPTY_COMPOSE)
    toast.success('Saved to Drafts')
  }

  const handleSendCompose = (e: React.FormEvent) => {
    e.preventDefault()
    if (!composeForm.to.trim()) {
      toast.error('Please enter at least one recipient')
      return
    }
    const now = new Date().toISOString()
    const sentMessage: EmailMessage = {
      id: composeForm.draftId ?? uid('em'),
      folder: 'sent',
      from: 'You',
      fromEmail: 'you@pad.workspace',
      to: composeForm.to.trim(),
      cc: composeForm.cc.trim(),
      subject: composeForm.subject.trim() || '(No subject)',
      body: composeForm.body.trim(),
      timestamp: now,
      read: true,
      starred: false,
      labels: [],
      replies: [],
    }

    setEmails((prev) => {
      const withoutDraft = composeForm.draftId
        ? prev.filter((m) => m.id !== composeForm.draftId)
        : prev
      return [sentMessage, ...withoutDraft]
    })
    setComposeOpen(false)
    setComposeForm(EMPTY_COMPOSE)
    setActiveFolder('sent')
    setSelectedId(sentMessage.id)
    toast.success(`Sent to ${sentMessage.to}`)
  }

  const handleExportThread = (email: EmailMessage) => {
    const blocks = [
      `Subject: ${email.subject}`,
      `From: ${email.from} <${email.fromEmail}>`,
      `To: ${email.to}`,
      email.cc ? `Cc: ${email.cc}` : '',
      `Date: ${email.timestamp}`,
      '',
      email.body,
      ...email.replies.map(
        (r) => `\n---\nFrom: ${r.from} <${r.fromEmail}>\nDate: ${r.sentAt}\n\n${r.body}`,
      ),
    ].filter((line) => line !== undefined)
    downloadTextFile(`${email.id}.eml`, blocks.join('\n'), 'message/rfc822;charset=utf-8')
    toast.success('Downloaded .eml thread')
  }

  return (
    <WorkspaceFrame
      title="Email"
      subtitle="Focused workspace inbox with threads, drafts, and quick replies"
      actions={
        <>
          <div className="relative w-56 sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search mail..."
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
          <Button onClick={openComposeNew}>
            <PenSquare className="size-4" />
            Compose
          </Button>
        </>
      }
    >
      <div className="grid min-h-[580px] flex-1 overflow-hidden rounded-xl border bg-card lg:grid-cols-12">
        {/* Folders Sidebar */}
        <aside className="flex flex-col gap-2 border-b bg-muted/20 p-3 lg:col-span-2 lg:border-r lg:border-b-0">
          {FOLDER_META.map(({ id, label, icon: Icon }) => {
            const active = activeFolder === id
            const badge = folderCounts[id]
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveFolder(id)
                  setSelectedId(null)
                }}
                className={cn(
                  'flex items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground font-medium'
                    : 'text-foreground/80 hover:bg-muted',
                )}
              >
                <span className="flex items-center gap-2 truncate">
                  <Icon className="size-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                {badge > 0 && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[11px] font-medium',
                      active ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {badge}
                  </span>
                )}
              </button>
            )
          })}
        </aside>

        {/* Message List */}
        <section className="flex flex-col border-b lg:col-span-4 lg:border-r lg:border-b-0">
          <div className="flex items-center justify-between border-b px-3 py-2.5">
            <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {activeFolder} ({filteredEmails.length})
            </span>
            <Button
              variant={unreadOnly ? 'secondary' : 'ghost'}
              size="xs"
              onClick={() => setUnreadOnly((v) => !v)}
            >
              Unread only
            </Button>
          </div>

          <div className="flex-1 divide-y overflow-y-auto">
            {filteredEmails.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-16 text-center text-sm text-muted-foreground">
                <Mail className="mb-2 size-8 opacity-40" />
                No messages in {activeFolder}
              </div>
            ) : (
              filteredEmails.map((email) => {
                const selected = selectedEmail?.id === email.id
                return (
                  <div
                    key={email.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectEmail(email)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        handleSelectEmail(email)
                      }
                    }}
                    className={cn(
                      'group cursor-pointer p-3 transition-colors hover:bg-muted/40',
                      selected && 'bg-primary/5',
                      !email.read && 'bg-muted/20',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        {!email.read && (
                          <span className="size-2 shrink-0 rounded-full bg-blue-500" title="Unread" />
                        )}
                        <span className={cn('truncate text-sm', !email.read && 'font-semibold')}>
                          {email.folder === 'sent' || email.folder === 'drafts'
                            ? `To: ${email.to || '(no recipient)'}`
                            : email.from}
                        </span>
                      </div>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {formatShortDate(email.timestamp)}
                      </span>
                    </div>

                    <p className={cn('mt-1 truncate text-sm', !email.read ? 'font-medium' : 'text-foreground/90')}>
                      {email.subject}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                      {email.body}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1">
                        {email.replies.length > 0 && (
                          <StatusPill label={`${email.replies.length + 1} msgs`} tone="info" />
                        )}
                        {email.labels.slice(0, 2).map((lbl) => (
                          <StatusPill key={lbl} label={lbl} />
                        ))}
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={(e) => toggleStar(email.id, e)}
                          className="rounded p-1 hover:bg-muted"
                          title={email.starred ? 'Remove star' : 'Star'}
                        >
                          <Star
                            className={cn(
                              'size-3.5',
                              email.starred
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-muted-foreground',
                            )}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => toggleRead(email.id, e)}
                          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                          title={email.read ? 'Mark unread' : 'Mark read'}
                        >
                          {email.read ? <Mail className="size-3.5" /> : <MailOpen className="size-3.5" />}
                        </button>
                        {email.folder !== 'archive' && email.folder !== 'trash' && (
                          <button
                            type="button"
                            onClick={(e) => moveToFolder(email.id, 'archive', e)}
                            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                            title="Archive"
                          >
                            <Archive className="size-3.5" />
                          </button>
                        )}
                        {email.folder !== 'trash' ? (
                          <button
                            type="button"
                            onClick={(e) => moveToFolder(email.id, 'trash', e)}
                            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                            title="Move to trash"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => deleteForever(email.id, e)}
                            className="rounded p-1 text-destructive hover:bg-destructive/10"
                            title="Delete permanently"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </section>

        {/* Thread Reading Pane */}
        <section className="flex flex-col lg:col-span-6">
          {!selectedEmail ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-muted-foreground">
              <MailOpen className="mb-3 size-10 opacity-35" />
              <p className="text-sm font-medium text-foreground">Select a conversation</p>
              <p className="mt-1 text-xs">
                Click any message to read the full thread, or click a Draft to keep editing.
              </p>
            </div>
          ) : (
            <>
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button variant="ghost" size="sm" onClick={() => toggleStar(selectedEmail.id)}>
                    <Star
                      className={cn(
                        'size-4',
                        selectedEmail.starred && 'fill-amber-400 text-amber-400',
                      )}
                    />
                    {selectedEmail.starred ? 'Starred' : 'Star'}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => toggleRead(selectedEmail.id)}>
                    {selectedEmail.read ? <Mail className="size-4" /> : <MailOpen className="size-4" />}
                    {selectedEmail.read ? 'Unread' : 'Read'}
                  </Button>
                  {selectedEmail.folder !== 'archive' && selectedEmail.folder !== 'trash' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => moveToFolder(selectedEmail.id, 'archive')}
                    >
                      <Archive className="size-4" />
                      Archive
                    </Button>
                  )}
                  {(selectedEmail.folder === 'archive' || selectedEmail.folder === 'trash') && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => moveToFolder(selectedEmail.id, 'inbox')}
                    >
                      <RotateCcw className="size-4" />
                      Move to Inbox
                    </Button>
                  )}
                  {selectedEmail.folder === 'trash' ? (
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => deleteForever(selectedEmail.id)}
                    >
                      <Trash2 className="size-4" />
                      Delete Forever
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => moveToFolder(selectedEmail.id, 'trash')}
                    >
                      <Trash2 className="size-4" />
                      Trash
                    </Button>
                  )}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleExportThread(selectedEmail)}
                >
                  <Download className="size-3.5" />
                  .eml
                </Button>
              </div>

              {/* Thread Content */}
              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                <div>
                  <h2 className="text-lg font-semibold leading-snug">{selectedEmail.subject}</h2>
                  {selectedEmail.labels.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {selectedEmail.labels.map((lbl) => (
                        <StatusPill key={lbl} label={lbl} tone="info" />
                      ))}
                    </div>
                  )}
                </div>

                {/* Primary Message */}
                <div className="rounded-xl border bg-background p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                        {initials(selectedEmail.from)}
                      </div>
                      <div>
                        <p className="text-sm font-semibold">
                          {selectedEmail.from}{' '}
                          <span className="font-normal text-muted-foreground">
                            &lt;{selectedEmail.fromEmail}&gt;
                          </span>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          To: {selectedEmail.to}
                          {selectedEmail.cc ? ` · Cc: ${selectedEmail.cc}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {new Date(selectedEmail.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-4 whitespace-pre-wrap text-sm leading-relaxed">
                    {selectedEmail.body}
                  </div>
                </div>

                {/* Replies */}
                {selectedEmail.replies.map((reply) => (
                  <div key={reply.id} className="rounded-xl border bg-muted/20 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">
                        {reply.from}{' '}
                        <span className="font-normal text-muted-foreground">
                          &lt;{reply.fromEmail}&gt;
                        </span>
                      </p>
                      <span className="text-xs text-muted-foreground">
                        {new Date(reply.sentAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">
                      {reply.body}
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Reply */}
              <form onSubmit={handleSendQuickReply} className="border-t bg-muted/10 p-4">
                <Label htmlFor="quick-reply" className="mb-1.5 text-xs text-muted-foreground">
                  <Reply className="size-3.5" />
                  Quick Reply to {selectedEmail.from}
                </Label>
                <div className="flex items-end gap-2">
                  <textarea
                    id="quick-reply"
                    rows={2}
                    value={quickReply}
                    onChange={(e) => setQuickReply(e.target.value)}
                    placeholder="Write your reply..."
                    className="flex-1 resize-none rounded-lg border bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  />
                  <Button type="submit" disabled={!quickReply.trim()}>
                    <Send className="size-4" />
                    Reply
                  </Button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>

      {/* Compose Modal */}
      <ModalSheet
        open={composeOpen}
        title={composeForm.draftId ? 'Edit Draft' : 'New Message'}
        onClose={() => setComposeOpen(false)}
      >
        <form onSubmit={handleSendCompose} className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="compose-to">To</Label>
            <Input
              id="compose-to"
              value={composeForm.to}
              onChange={(e) => setComposeForm((prev) => ({ ...prev, to: e.target.value }))}
              placeholder="recipient@company.com"
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="compose-cc">Cc (optional)</Label>
            <Input
              id="compose-cc"
              value={composeForm.cc}
              onChange={(e) => setComposeForm((prev) => ({ ...prev, cc: e.target.value }))}
              placeholder="teammate@company.com"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="compose-subject">Subject</Label>
            <Input
              id="compose-subject"
              value={composeForm.subject}
              onChange={(e) => setComposeForm((prev) => ({ ...prev, subject: e.target.value }))}
              placeholder="Subject line"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="compose-body">Message</Label>
            <textarea
              id="compose-body"
              rows={7}
              value={composeForm.body}
              onChange={(e) => setComposeForm((prev) => ({ ...prev, body: e.target.value }))}
              placeholder="Write your email..."
              className="w-full resize-y rounded-lg border bg-background p-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <Button type="button" variant="outline" onClick={handleSaveDraft}>
              Save Draft
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setComposeOpen(false)
                  setComposeForm(EMPTY_COMPOSE)
                }}
              >
                Discard
              </Button>
              <Button type="submit">
                <Send className="size-4" />
                Send
              </Button>
            </div>
          </div>
        </form>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
