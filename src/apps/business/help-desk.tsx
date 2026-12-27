import { MessageSquare, Plus, Search, Send, Sparkles, User } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MetricTile, ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

type TicketStatus = 'Open' | 'Pending' | 'Resolved' | 'Closed'
type TicketPriority = 'Low' | 'Normal' | 'High' | 'Urgent'

interface TicketMessage {
  id: string
  author: string
  role: 'customer' | 'agent'
  body: string
  timestamp: string
}

interface Ticket {
  id: string
  number: string
  subject: string
  customerName: string
  customerEmail: string
  company: string
  plan: string
  status: TicketStatus
  priority: TicketPriority
  updatedAt: string
  messages: TicketMessage[]
}

const STATUSES: readonly TicketStatus[] = ['Open', 'Pending', 'Resolved', 'Closed']
const PRIORITIES: readonly TicketPriority[] = ['Low', 'Normal', 'High', 'Urgent']

const MACROS: readonly { label: string; text: string }[] = [
  {
    label: 'Greeting & Triage',
    text: 'Hi there — thanks for reaching out! I am looking into this right now and will follow up with an update shortly.',
  },
  {
    label: 'Request Logs',
    text: 'Could you share a screenshot of the error or your browser console logs so our engineering team can reproduce this quickly?',
  },
  {
    label: 'Billing Credit',
    text: 'I have applied a courtesy credit to your workspace billing account. It will automatically reflect on your next statement.',
  },
  {
    label: 'Resolution Follow-Up',
    text: 'This issue should now be resolved on your account. Please refresh your session and let us know if anything else comes up!',
  },
]

const INITIAL_TICKETS: Ticket[] = [
  {
    id: 'tk_1',
    number: 'HD-401',
    subject: 'SSO SAML login redirects back to sign-in',
    customerName: 'Hannah Park',
    customerEmail: 'hannah@northwindlabs.io',
    company: 'Northwind Labs',
    plan: 'Enterprise',
    status: 'Open',
    priority: 'Urgent',
    updatedAt: '10m ago',
    messages: [
      {
        id: 'm_1',
        author: 'Hannah Park',
        role: 'customer',
        body: 'After updating our Okta certificate this morning, team members get redirected back to the login screen with no error toast.',
        timestamp: '09:14',
      },
      {
        id: 'm_2',
        author: 'Support Agent',
        role: 'agent',
        body: 'Hi Hannah, I see the SAML assertion failing on thumbprint mismatch. Can you confirm the new SHA-256 fingerprint uploaded in Admin > SSO?',
        timestamp: '09:22',
      },
    ],
  },
  {
    id: 'tk_2',
    number: 'HD-402',
    subject: 'Exported CSV missing UTF-8 BOM in Excel',
    customerName: 'David Morales',
    customerEmail: 'dmorales@meridianlog.com',
    company: 'Meridian Logistics',
    plan: 'Growth',
    status: 'Pending',
    priority: 'Normal',
    updatedAt: '1h ago',
    messages: [
      {
        id: 'm_3',
        author: 'David Morales',
        role: 'customer',
        body: 'Accented characters in customer names show up garbled when opening our monthly invoice CSV directly in Excel.',
        timestamp: 'Yesterday',
      },
    ],
  },
  {
    id: 'tk_3',
    number: 'HD-403',
    subject: 'Need invoice copy for Q1 audit',
    customerName: 'Priya Nair',
    customerEmail: 'finance@harborhealth.org',
    company: 'Harbor Health Co.',
    plan: 'Enterprise',
    status: 'Open',
    priority: 'High',
    updatedAt: '2h ago',
    messages: [
      {
        id: 'm_4',
        author: 'Priya Nair',
        role: 'customer',
        body: 'Could you resend PDF receipts for January and February with our updated VAT tax ID included?',
        timestamp: '08:05',
      },
    ],
  },
  {
    id: 'tk_4',
    number: 'HD-404',
    subject: 'How to add read-only workspace observers?',
    customerName: 'Liam Brooks',
    customerEmail: 'liam@solsticecommerce.co',
    company: 'Solstice Commerce',
    plan: 'Starter',
    status: 'Resolved',
    priority: 'Low',
    updatedAt: '1d ago',
    messages: [
      {
        id: 'm_5',
        author: 'Liam Brooks',
        role: 'customer',
        body: 'We want external auditors to view reports without editing records.',
        timestamp: 'Yesterday',
      },
      {
        id: 'm_6',
        author: 'Support Agent',
        role: 'agent',
        body: 'You can invite them under Settings → Members with the "Viewer" role. Viewer seats are free on all plans.',
        timestamp: 'Yesterday',
      },
    ],
  },
]

function statusTone(status: TicketStatus): 'info' | 'warning' | 'success' | 'neutral' {
  switch (status) {
    case 'Open':
      return 'info'
    case 'Pending':
      return 'warning'
    case 'Resolved':
      return 'success'
    case 'Closed':
      return 'neutral'
  }
}

function priorityTone(priority: TicketPriority): 'neutral' | 'info' | 'warning' | 'danger' {
  switch (priority) {
    case 'Low':
      return 'neutral'
    case 'Normal':
      return 'info'
    case 'High':
      return 'warning'
    case 'Urgent':
      return 'danger'
  }
}

export default function HelpDeskApp() {
  const [tickets, setTickets] = useAppState<Ticket[]>('business-help-desk', 'tickets', INITIAL_TICKETS)
  const [selectedId, setSelectedId] = useState<string>(INITIAL_TICKETS[0]?.id ?? '')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all')
  const [priorityFilter, setPriorityFilter] = useState<'all' | TicketPriority>('all')
  const [replyDraft, setReplyDraft] = useState('')

  // New Ticket modal
  const [createOpen, setCreateOpen] = useState(false)
  const [subject, setSubject] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [company, setCompany] = useState('')
  const [priority, setPriority] = useState<TicketPriority>('Normal')
  const [body, setBody] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return tickets.filter((tk) => {
      if (statusFilter !== 'all' && tk.status !== statusFilter) return false
      if (priorityFilter !== 'all' && tk.priority !== priorityFilter) return false
      if (!q) return true
      return (
        tk.number.toLowerCase().includes(q) ||
        tk.subject.toLowerCase().includes(q) ||
        tk.customerName.toLowerCase().includes(q) ||
        tk.company.toLowerCase().includes(q)
      )
    })
  }, [priorityFilter, query, statusFilter, tickets])

  const activeTicket = useMemo(() => {
    return tickets.find((t) => t.id === selectedId) ?? filtered[0] ?? null
  }, [filtered, selectedId, tickets])

  const metrics = useMemo(() => {
    const open = tickets.filter((t) => t.status === 'Open').length
    const pending = tickets.filter((t) => t.status === 'Pending').length
    const urgent = tickets.filter((t) => (t.priority === 'Urgent' || t.priority === 'High') && t.status !== 'Resolved' && t.status !== 'Closed').length
    const resolved = tickets.filter((t) => t.status === 'Resolved' || t.status === 'Closed').length
    return { open, pending, urgent, resolved }
  }, [tickets])

  function updateTicket(id: string, patch: Partial<Ticket>) {
    setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: 'Just now' } : t)))
  }

  function sendReply(e: React.FormEvent) {
    e.preventDefault()
    if (!activeTicket || !replyDraft.trim()) return
    const msg: TicketMessage = {
      id: uid('msg'),
      author: 'Support Agent',
      role: 'agent',
      body: replyDraft.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }
    setTickets((prev) =>
      prev.map((t) =>
        t.id === activeTicket.id
          ? { ...t, messages: [...t.messages, msg], updatedAt: 'Just now' }
          : t,
      ),
    )
    setReplyDraft('')
    toast.success(`Reply sent on ${activeTicket.number}`)
  }

  function insertMacro(text: string) {
    setReplyDraft((prev) => (prev.trim() ? `${prev.trim()}\n\n${text}` : text))
  }

  function createTicket(e: React.FormEvent) {
    e.preventDefault()
    if (!subject.trim() || !customerName.trim()) {
      toast.error('Subject and customer name are required.')
      return
    }
    const created: Ticket = {
      id: uid('tk'),
      number: `HD-${401 + tickets.length}`,
      subject: subject.trim(),
      customerName: customerName.trim(),
      customerEmail: customerEmail.trim() || 'customer@example.com',
      company: company.trim() || 'Workspace Account',
      plan: 'Growth',
      status: 'Open',
      priority,
      updatedAt: 'Just now',
      messages: [
        {
          id: uid('msg'),
          author: customerName.trim(),
          role: 'customer',
          body: body.trim() || 'New support request created.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ],
    }
    setTickets((prev) => [created, ...prev])
    setSelectedId(created.id)
    setSubject('')
    setCustomerName('')
    setCustomerEmail('')
    setCompany('')
    setPriority('Normal')
    setBody('')
    setCreateOpen(false)
    toast.success(`Created ticket ${created.number}`)
  }

  return (
    <WorkspaceFrame
      title="Help Desk"
      subtitle="Shared support inbox with SLA priority filters and canned macros"
      actions={
        <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="size-3.5" /> New Ticket
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Open Queue" value={metrics.open} tone={metrics.open > 0 ? 'warning' : 'default'} />
        <MetricTile label="Pending Customer" value={metrics.pending} />
        <MetricTile
          label="High / Urgent Active"
          value={metrics.urgent}
          tone={metrics.urgent > 0 ? 'danger' : 'default'}
        />
        <MetricTile label="Resolved / Closed" value={metrics.resolved} tone="positive" />
      </div>

      <div className="grid min-h-[540px] gap-4 lg:grid-cols-12">
        {/* Left pane: Ticket List */}
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 lg:col-span-5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tickets, customers..."
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              size="xs"
              variant={statusFilter === 'all' ? 'default' : 'outline'}
              onClick={() => setStatusFilter('all')}
            >
              All ({tickets.length})
            </Button>
            {STATUSES.map((st) => (
              <Button
                key={st}
                type="button"
                size="xs"
                variant={statusFilter === st ? 'default' : 'outline'}
                onClick={() => setStatusFilter(st)}
              >
                {st}
              </Button>
            ))}
            <select
              aria-label="Priority filter"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'all' | TicketPriority)}
              className="ml-auto h-6 rounded-md border bg-background px-2 text-xs"
            >
              <option value="all">Any Priority</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="py-12 text-center text-xs text-muted-foreground">No tickets match these filters.</div>
            ) : (
              filtered.map((tk) => {
                const selected = activeTicket?.id === tk.id
                return (
                  <button
                    key={tk.id}
                    type="button"
                    onClick={() => setSelectedId(tk.id)}
                    className={`flex flex-col gap-1.5 rounded-lg border p-3 text-left transition-colors ${
                      selected ? 'border-primary bg-primary/5' : 'border-transparent hover:bg-muted/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-muted-foreground">{tk.number}</span>
                      <div className="flex items-center gap-1">
                        <StatusPill label={tk.priority} tone={priorityTone(tk.priority)} />
                        <StatusPill label={tk.status} tone={statusTone(tk.status)} />
                      </div>
                    </div>
                    <p className="line-clamp-1 text-sm font-medium">{tk.subject}</p>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="truncate">
                        {tk.customerName} · {tk.company}
                      </span>
                      <span className="shrink-0">{tk.updatedAt}</span>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Right pane: Ticket Detail + Composer */}
        <div className="flex flex-col rounded-xl border bg-card lg:col-span-7">
          {!activeTicket ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-10 text-sm text-muted-foreground">
              <MessageSquare className="size-8 opacity-40" />
              <p>Select a ticket from the inbox to view details.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b p-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">{activeTicket.number}</span>
                    <StatusPill label={activeTicket.plan} tone="neutral" />
                  </div>
                  <h2 className="mt-1 text-base font-semibold">{activeTicket.subject}</h2>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <User className="size-3" /> {activeTicket.customerName} ({activeTicket.customerEmail})
                    </span>
                    <span>{activeTicket.company}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Ticket priority"
                    value={activeTicket.priority}
                    onChange={(e) =>
                      updateTicket(activeTicket.id, { priority: e.target.value as TicketPriority })
                    }
                    className="h-8 rounded-md border bg-background px-2 text-xs"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        Priority: {p}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Ticket status"
                    value={activeTicket.status}
                    onChange={(e) => updateTicket(activeTicket.id, { status: e.target.value as TicketStatus })}
                    className="h-8 rounded-md border bg-background px-2 text-xs"
                  >
                    {STATUSES.map((st) => (
                      <option key={st} value={st}>
                        Status: {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
                {activeTicket.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col gap-1 rounded-xl border p-3 text-sm ${
                      msg.role === 'agent'
                        ? 'ml-6 border-primary/20 bg-primary/5'
                        : 'mr-6 bg-muted/40'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">
                        {msg.author}{' '}
                        <span className="font-normal text-muted-foreground">
                          ({msg.role === 'agent' ? 'Agent' : 'Customer'})
                        </span>
                      </span>
                      <span className="text-muted-foreground">{msg.timestamp}</span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm">{msg.body}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={sendReply} className="flex flex-col gap-2.5 border-t bg-muted/20 p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                    <Sparkles className="size-3" /> Macros:
                  </span>
                  {MACROS.map((m) => (
                    <Button
                      key={m.label}
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => insertMacro(m.text)}
                    >
                      {m.label}
                    </Button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder={`Reply to ${activeTicket.customerName}...`}
                  className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring"
                />
                <div className="flex items-center justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      updateTicket(activeTicket.id, { status: 'Resolved' })
                      toast.success(`Marked ${activeTicket.number} as Resolved`)
                    }}
                  >
                    Mark Resolved
                  </Button>
                  <Button type="submit" size="sm" disabled={!replyDraft.trim()}>
                    <Send className="size-3.5" /> Send Reply
                  </Button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>

      <ModalSheet open={createOpen} title="Create Support Ticket" onClose={() => setCreateOpen(false)}>
        <form className="flex flex-col gap-3" onSubmit={createTicket}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tk-subject">Subject</Label>
            <Input
              id="tk-subject"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Unable to export workspace data"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tk-name">Customer Name</Label>
              <Input
                id="tk-name"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Alex Rivera"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tk-email">Customer Email</Label>
              <Input
                id="tk-email"
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="alex@company.com"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tk-company">Company</Label>
              <Input
                id="tk-company"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Acme Inc."
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tk-prio">Priority</Label>
              <select
                id="tk-prio"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
                className="h-8 rounded-md border bg-background px-2.5 text-sm"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tk-body">Initial Message</Label>
            <textarea
              id="tk-body"
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Describe the customer's issue..."
              className="rounded-md border bg-background px-3 py-2 text-sm"
            />
          </div>
          <div className="mt-1 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Ticket</Button>
          </div>
        </form>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
