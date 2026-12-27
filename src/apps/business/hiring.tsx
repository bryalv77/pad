import { Briefcase, Download, Kanban, Plus, Search, Star, Table2, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { MetricTile, ModalSheet, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadCsv, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

type Stage = 'Applied' | 'Phone Screen' | 'Interview' | 'Offer' | 'Hired' | 'Rejected'

interface JobRequisition {
  id: string
  title: string
  department: string
  location: string
  openings: number
}

interface Candidate {
  id: string
  name: string
  email: string
  reqId: string
  stage: Stage
  rating: number
  source: string
  appliedDate: string
  notes: string
}

const STAGES: readonly Stage[] = ['Applied', 'Phone Screen', 'Interview', 'Offer', 'Hired', 'Rejected']

const INITIAL_REQS: JobRequisition[] = [
  { id: 'req_1', title: 'Senior Frontend Engineer', department: 'Engineering', location: 'Remote (US)', openings: 2 },
  { id: 'req_2', title: 'Staff Product Designer', department: 'Design', location: 'San Francisco / Hybrid', openings: 1 },
  { id: 'req_3', title: 'Account Executive', department: 'Sales', location: 'New York', openings: 2 },
]

const INITIAL_CANDIDATES: Candidate[] = [
  {
    id: 'cand_1',
    name: 'Maya Lin',
    email: 'maya.lin@devmail.io',
    reqId: 'req_1',
    stage: 'Offer',
    rating: 5,
    source: 'Referral',
    appliedDate: '2026-02-02',
    notes: 'Outstanding React architecture interview; references verified.',
  },
  {
    id: 'cand_2',
    name: 'Carlos Mendoza',
    email: 'cmendoza@example.com',
    reqId: 'req_1',
    stage: 'Interview',
    rating: 4,
    source: 'LinkedIn',
    appliedDate: '2026-02-11',
    notes: 'Strong TypeScript fundamentals; panel scheduled Thursday.',
  },
  {
    id: 'cand_3',
    name: 'Sora Takahashi',
    email: 'sora@designcraft.co',
    reqId: 'req_2',
    stage: 'Interview',
    rating: 5,
    source: 'Portfolio Inbound',
    appliedDate: '2026-02-08',
    notes: 'Deep systems thinking and polished interaction prototypes.',
  },
  {
    id: 'cand_4',
    name: 'Jordan Ellis',
    email: 'jordan.ellis@salespro.net',
    reqId: 'req_3',
    stage: 'Phone Screen',
    rating: 3,
    source: 'Recruiter',
    appliedDate: '2026-02-19',
    notes: 'Mid-market SaaS background; quota attainment 118%.',
  },
  {
    id: 'cand_5',
    name: 'Amara Okafor',
    email: 'amara.o@example.org',
    reqId: 'req_3',
    stage: 'Hired',
    rating: 5,
    source: 'Referral',
    appliedDate: '2026-01-18',
    notes: 'Signed offer; starting March 9.',
  },
  {
    id: 'cand_6',
    name: 'Noah Grant',
    email: 'ngrant@mail.com',
    reqId: 'req_1',
    stage: 'Applied',
    rating: 3,
    source: 'Careers Page',
    appliedDate: '2026-02-25',
    notes: '5 years full-stack experience.',
  },
]

function stageTone(stage: Stage): 'neutral' | 'info' | 'warning' | 'success' | 'danger' {
  switch (stage) {
    case 'Applied':
      return 'neutral'
    case 'Phone Screen':
      return 'info'
    case 'Interview':
    case 'Offer':
      return 'warning'
    case 'Hired':
      return 'success'
    case 'Rejected':
      return 'danger'
  }
}

function StarRating({
  value,
  onChange,
}: {
  value: number
  onChange: (next: number) => void
}) {
  return (
    <div className="inline-flex items-center gap-0.5" role="group" aria-label="Scorecard rating">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          onClick={() => onChange(star)}
          aria-label={`Rate ${star} of 5`}
          className="rounded p-0.5 transition-transform hover:scale-110"
        >
          <Star
            className={`size-3.5 ${
              star <= value ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40'
            }`}
          />
        </button>
      ))}
    </div>
  )
}

export default function HiringApp() {
  const [reqs, setReqs] = useAppState<JobRequisition[]>('business-hiring', 'reqs', INITIAL_REQS)
  const [candidates, setCandidates] = useAppState<Candidate[]>('business-hiring', 'candidates', INITIAL_CANDIDATES)
  const [view, setView] = useState<'board' | 'table'>('board')
  const [reqFilter, setReqFilter] = useState('all')
  const [query, setQuery] = useState('')

  // Candidate Modal
  const [candOpen, setCandOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [reqId, setReqId] = useState(INITIAL_REQS[0]?.id ?? '')
  const [stage, setStage] = useState<Stage>('Applied')
  const [rating, setRating] = useState(4)
  const [source, setSource] = useState('Inbound')
  const [notes, setNotes] = useState('')

  // Requisition Modal
  const [reqOpen, setReqOpen] = useState(false)
  const [reqTitle, setReqTitle] = useState('')
  const [reqDept, setReqDept] = useState('Engineering')
  const [reqLoc, setReqLoc] = useState('Remote')
  const [reqOpenings, setReqOpenings] = useState('1')

  const reqMap = useMemo(() => {
    const map = new Map<string, JobRequisition>()
    for (const r of reqs) map.set(r.id, r)
    return map
  }, [reqs])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return candidates.filter((c) => {
      if (reqFilter !== 'all' && c.reqId !== reqFilter) return false
      if (!q) return true
      const roleTitle = reqMap.get(c.reqId)?.title ?? ''
      return (
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        roleTitle.toLowerCase().includes(q) ||
        c.source.toLowerCase().includes(q)
      )
    })
  }, [candidates, query, reqFilter, reqMap])

  const metrics = useMemo(() => {
    const active = candidates.filter((c) => c.stage !== 'Hired' && c.stage !== 'Rejected').length
    const interviewOrOffer = candidates.filter((c) => c.stage === 'Interview' || c.stage === 'Offer').length
    const hired = candidates.filter((c) => c.stage === 'Hired').length
    const avgRating =
      candidates.length > 0 ? candidates.reduce((s, c) => s + c.rating, 0) / candidates.length : 0
    const openSeats = reqs.reduce((s, r) => s + r.openings, 0)
    return { active, interviewOrOffer, hired, avgRating, openSeats }
  }, [candidates, reqs])

  function openNewCandidate() {
    setEditingId(null)
    setName('')
    setEmail('')
    setReqId(reqFilter !== 'all' ? reqFilter : (reqs[0]?.id ?? ''))
    setStage('Applied')
    setRating(4)
    setSource('LinkedIn')
    setNotes('')
    setCandOpen(true)
  }

  function openEditCandidate(c: Candidate) {
    setEditingId(c.id)
    setName(c.name)
    setEmail(c.email)
    setReqId(c.reqId)
    setStage(c.stage)
    setRating(c.rating)
    setSource(c.source)
    setNotes(c.notes)
    setCandOpen(true)
  }

  function saveCandidate(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const next: Candidate = {
      id: editingId ?? uid('cand'),
      name: name.trim(),
      email: email.trim(),
      reqId: reqId || reqs[0]?.id || '',
      stage,
      rating,
      source: source.trim() || 'Inbound',
      appliedDate: editingId
        ? (candidates.find((c) => c.id === editingId)?.appliedDate ?? todayIso())
        : todayIso(),
      notes: notes.trim(),
    }
    setCandidates((prev) => (editingId ? prev.map((c) => (c.id === editingId ? next : c)) : [next, ...prev]))
    setCandOpen(false)
    toast.success(editingId ? `Updated ${next.name}` : `Added ${next.name} to pipeline`)
  }

  function updateCandidate(id: string, patch: Partial<Candidate>) {
    setCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  }

  function removeCandidate(id: string) {
    setCandidates((prev) => prev.filter((c) => c.id !== id))
    toast.success('Candidate removed')
  }

  function createReq(e: React.FormEvent) {
    e.preventDefault()
    if (!reqTitle.trim()) return
    const next: JobRequisition = {
      id: uid('req'),
      title: reqTitle.trim(),
      department: reqDept.trim() || 'General',
      location: reqLoc.trim() || 'Remote',
      openings: Math.max(1, Math.round(Number(reqOpenings) || 1)),
    }
    setReqs((prev) => [...prev, next])
    setReqTitle('')
    setReqOpen(false)
    toast.success(`Opened requisition: ${next.title}`)
  }

  function exportCsv() {
    downloadCsv(
      'hiring-pipeline.csv',
      ['name', 'email', 'role', 'stage', 'rating', 'source', 'appliedDate', 'notes'],
      filtered.map((c) => ({
        name: c.name,
        email: c.email,
        role: reqMap.get(c.reqId)?.title ?? '',
        stage: c.stage,
        rating: `${c.rating}/5`,
        source: c.source,
        appliedDate: c.appliedDate,
        notes: c.notes,
      })),
    )
    toast.success('Exported hiring pipeline CSV')
  }

  return (
    <WorkspaceFrame
      title="Hiring ATS"
      subtitle="Manage open job requisitions, candidate scorecards, and interview pipeline"
      actions={
        <>
          <div className="flex rounded-md border p-0.5">
            <Button
              type="button"
              size="sm"
              variant={view === 'board' ? 'secondary' : 'ghost'}
              onClick={() => setView('board')}
              className="h-7 px-2"
            >
              <Kanban className="size-3.5" /> Board
            </Button>
            <Button
              type="button"
              size="sm"
              variant={view === 'table' ? 'secondary' : 'ghost'}
              onClick={() => setView('table')}
              className="h-7 px-2"
            >
              <Table2 className="size-3.5" /> Table
            </Button>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => setReqOpen(true)}>
            <Briefcase className="size-3.5" /> New Req
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={exportCsv}>
            <Download className="size-3.5" /> Export CSV
          </Button>
          <Button type="button" size="sm" onClick={openNewCandidate}>
            <Plus className="size-3.5" /> Add Candidate
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile
          label="Active Pipeline"
          value={metrics.active}
          sub={`${reqs.length} open reqs · ${metrics.openSeats} seats`}
        />
        <MetricTile label="Interview / Offer" value={metrics.interviewOrOffer} tone="warning" />
        <MetricTile label="Hired" value={metrics.hired} tone="positive" />
        <MetricTile
          label="Avg Scorecard"
          value={`${metrics.avgRating.toFixed(1)} / 5`}
          sub="Across all candidates"
        />
      </div>

      {/* Role Filter Pills + Search */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search candidate, email, or source..."
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          <Button
            type="button"
            size="sm"
            variant={reqFilter === 'all' ? 'default' : 'outline'}
            onClick={() => setReqFilter('all')}
          >
            All Roles ({candidates.length})
          </Button>
          {reqs.map((r) => {
            const count = candidates.filter((c) => c.reqId === r.id).length
            return (
              <Button
                key={r.id}
                type="button"
                size="sm"
                variant={reqFilter === r.id ? 'default' : 'outline'}
                onClick={() => setReqFilter(r.id)}
              >
                {r.title} ({count})
              </Button>
            )
          })}
        </div>
      </div>

      {view === 'board' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {STAGES.map((col) => {
            const colCands = filtered.filter((c) => c.stage === col)
            return (
              <div key={col} className="flex flex-col gap-2 rounded-xl border bg-muted/30 p-2.5">
                <div className="flex items-center justify-between px-1">
                  <StatusPill label={col} tone={stageTone(col)} />
                  <span className="text-xs font-medium text-muted-foreground">{colCands.length}</span>
                </div>
                <div className="flex flex-col gap-2">
                  {colCands.map((c) => {
                    const role = reqMap.get(c.reqId)
                    return (
                      <div key={c.id} className="flex flex-col gap-1.5 rounded-lg border bg-card p-2.5 shadow-2xs">
                        <button
                          type="button"
                          onClick={() => openEditCandidate(c)}
                          className="text-left text-sm font-medium hover:text-primary"
                        >
                          {c.name}
                        </button>
                        <p className="truncate text-xs text-muted-foreground">{role?.title ?? 'Unassigned Role'}</p>
                        <div className="flex items-center justify-between">
                          <StarRating
                            value={c.rating}
                            onChange={(next) => updateCandidate(c.id, { rating: next })}
                          />
                          <span className="text-[11px] text-muted-foreground">{c.source}</span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-1 border-t pt-2">
                          <select
                            aria-label="Move stage"
                            value={c.stage}
                            onChange={(e) => updateCandidate(c.id, { stage: e.target.value as Stage })}
                            className="max-w-full flex-1 rounded border bg-background px-1.5 py-0.5 text-[11px]"
                          >
                            {STAGES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label="Remove candidate"
                            onClick={() => removeCandidate(c.id)}
                          >
                            <Trash2 className="size-3 text-muted-foreground hover:text-destructive" />
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                  {colCands.length === 0 && (
                    <p className="py-5 text-center text-xs text-muted-foreground">Empty</p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 font-medium">Candidate</th>
                <th className="px-4 py-3 font-medium">Requisition</th>
                <th className="px-4 py-3 font-medium">Stage</th>
                <th className="px-4 py-3 font-medium">Scorecard</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium">Applied</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id} className="border-b last:border-0 hover:bg-muted/20">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openEditCandidate(c)}
                      className="font-medium hover:text-primary hover:underline"
                    >
                      {c.name}
                    </button>
                    <p className="text-xs text-muted-foreground">{c.email}</p>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{reqMap.get(c.reqId)?.title ?? '—'}</td>
                  <td className="px-4 py-3">
                    <StatusPill label={c.stage} tone={stageTone(c.stage)} />
                  </td>
                  <td className="px-4 py-3">
                    <StarRating value={c.rating} onChange={(next) => updateCandidate(c.id, { rating: next })} />
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{c.source}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{c.appliedDate}</td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Remove candidate"
                      onClick={() => removeCandidate(c.id)}
                    >
                      <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ModalSheet
        open={candOpen}
        title={editingId ? 'Edit Candidate' : 'Add Candidate'}
        onClose={() => setCandOpen(false)}
      >
        <form className="flex flex-col gap-3" onSubmit={saveCandidate}>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="c-name">Full Name</Label>
              <Input id="c-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Kim" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="c-email">Email</Label>
              <Input id="c-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="alex@email.com" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="c-req">Job Requisition</Label>
              <select
                id="c-req"
                value={reqId}
                onChange={(e) => setReqId(e.target.value)}
                className="h-8 rounded-md border bg-background px-2.5 text-sm"
              >
                {reqs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="c-stage">Stage</Label>
              <select
                id="c-stage"
                value={stage}
                onChange={(e) => setStage(e.target.value as Stage)}
                className="h-8 rounded-md border bg-background px-2.5 text-sm"
              >
                {STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 items-center gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>Scorecard Rating</Label>
              <StarRating value={rating} onChange={setRating} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="c-source">Source</Label>
              <Input id="c-source" value={source} onChange={(e) => setSource(e.target.value)} placeholder="Referral, LinkedIn..." />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="c-notes">Interview Notes</Label>
            <textarea
              id="c-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Scorecard feedback and next steps..."
              className="rounded-md border bg-background px-3 py-2 text-sm"
            />
          </div>
          <div className="mt-1 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCandOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Candidate</Button>
          </div>
        </form>
      </ModalSheet>

      <ModalSheet open={reqOpen} title="Open Job Requisition" onClose={() => setReqOpen(false)}>
        <form className="flex flex-col gap-3" onSubmit={createReq}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="req-title">Role Title</Label>
            <Input
              id="req-title"
              required
              value={reqTitle}
              onChange={(e) => setReqTitle(e.target.value)}
              placeholder="Senior Backend Engineer"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="req-dept">Department</Label>
              <Input id="req-dept" value={reqDept} onChange={(e) => setReqDept(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="req-loc">Location</Label>
              <Input id="req-loc" value={reqLoc} onChange={(e) => setReqLoc(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="req-open">Openings</Label>
              <Input
                id="req-open"
                type="number"
                min="1"
                value={reqOpenings}
                onChange={(e) => setReqOpenings(e.target.value)}
              />
            </div>
          </div>
          <div className="mt-1 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReqOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Requisition</Button>
          </div>
        </form>
      </ModalSheet>
    </WorkspaceFrame>
  )
}
