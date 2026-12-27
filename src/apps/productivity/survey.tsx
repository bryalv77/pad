import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  Eye,
  Plus,
  Send,
  Star,
  Trash2,
  Wrench,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { WorkspaceFrame, MetricTile, StatusPill } from '@/apps/_shared/app-shell'
import { downloadCsv, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

type QuestionType = 'text' | 'choice' | 'checkbox' | 'rating'
type StudioTab = 'builder' | 'live' | 'analytics'
type AnswerValue = string | string[] | number

interface SurveyQuestion {
  id: string
  type: QuestionType
  prompt: string
  required: boolean
  options: string[]
}

interface SurveyResponse {
  id: string
  submittedAt: string
  answers: Record<string, AnswerValue>
}

interface SurveyWorkspaceState {
  title: string
  description: string
  questions: SurveyQuestion[]
  responses: SurveyResponse[]
}

const INITIAL_STATE: SurveyWorkspaceState = {
  title: 'Product Feedback Pulse',
  description: 'Help us shape the next release of our productivity suite in under 60 seconds.',
  questions: [
    {
      id: 'q_rating',
      type: 'rating',
      prompt: 'How satisfied are you with the workspace overall?',
      required: true,
      options: [],
    },
    {
      id: 'q_role',
      type: 'choice',
      prompt: 'Which best describes your primary role?',
      required: true,
      options: ['Engineering', 'Product & Design', 'Operations', 'Founder / Executive'],
    },
    {
      id: 'q_features',
      type: 'checkbox',
      prompt: 'Which tools do you use most often each week?',
      required: false,
      options: ['Notes & Wiki', 'Tasks & Projects', 'Records & Tables', 'Time Tracking'],
    },
    {
      id: 'q_feedback',
      type: 'text',
      prompt: 'What is one improvement that would save you time?',
      required: false,
      options: [],
    },
  ],
  responses: [
    {
      id: 'resp_1',
      submittedAt: todayIso(),
      answers: {
        q_rating: 5,
        q_role: 'Engineering',
        q_features: ['Notes & Wiki', 'Tasks & Projects'],
        q_feedback: 'Fast local persistence feels great — keyboard shortcuts would make it even faster.',
      },
    },
    {
      id: 'resp_2',
      submittedAt: todayIso(),
      answers: {
        q_rating: 4,
        q_role: 'Product & Design',
        q_features: ['Notes & Wiki', 'Records & Tables'],
        q_feedback: 'Love switching from Grid to Kanban in Records.',
      },
    },
    {
      id: 'resp_3',
      submittedAt: todayIso(),
      answers: {
        q_rating: 5,
        q_role: 'Operations',
        q_features: ['Records & Tables', 'Time Tracking'],
        q_feedback: 'CSV exports save me an hour every Friday.',
      },
    },
    {
      id: 'resp_4',
      submittedAt: todayIso(),
      answers: {
        q_rating: 4,
        q_role: 'Engineering',
        q_features: ['Tasks & Projects', 'Time Tracking'],
        q_feedback: 'Subtasks and billable rates cover our entire agency workflow.',
      },
    },
  ],
}

export default function SurveyApp() {
  const [state, setState] = useAppState<SurveyWorkspaceState>('survey', 'workspace', INITIAL_STATE)
  const [activeTab, setActiveTab] = useState<StudioTab>('builder')
  const [draftAnswers, setDraftAnswers] = useState<Record<string, AnswerValue>>({})
  const [submittedNotice, setSubmittedNotice] = useState(false)

  // Builder operations
  const addQuestion = (type: QuestionType) => {
    const q: SurveyQuestion = {
      id: uid('q'),
      type,
      prompt:
        type === 'rating'
          ? 'How would you rate this experience?'
          : type === 'choice'
            ? 'Choose the best option'
            : type === 'checkbox'
              ? 'Select all that apply'
              : 'Share your thoughts',
      required: false,
      options: type === 'choice' || type === 'checkbox' ? ['Option A', 'Option B', 'Option C'] : [],
    }
    setState((prev) => ({ ...prev, questions: [...prev.questions, q] }))
    toast.success(`Added ${type} question`)
  }

  const updateQuestion = (id: string, updater: (q: SurveyQuestion) => SurveyQuestion) => {
    setState((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === id ? updater(q) : q)),
    }))
  }

  const moveQuestion = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= state.questions.length) return
    setState((prev) => {
      const next = [...prev.questions]
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return { ...prev, questions: next }
    })
  }

  const duplicateQuestion = (q: SurveyQuestion) => {
    const copy: SurveyQuestion = {
      ...q,
      id: uid('q'),
      prompt: `${q.prompt} (Copy)`,
      options: [...q.options],
    }
    setState((prev) => ({ ...prev, questions: [...prev.questions, copy] }))
    toast.success('Question duplicated')
  }

  const deleteQuestion = (id: string) => {
    setState((prev) => ({ ...prev, questions: prev.questions.filter((q) => q.id !== id) }))
    toast.success('Question removed')
  }

  const addOption = (qId: string) => {
    updateQuestion(qId, (q) => ({
      ...q,
      options: [...q.options, `Option ${q.options.length + 1}`],
    }))
  }

  const updateOption = (qId: string, optIdx: number, value: string) => {
    updateQuestion(qId, (q) => ({
      ...q,
      options: q.options.map((o, i) => (i === optIdx ? value : o)),
    }))
  }

  const removeOption = (qId: string, optIdx: number) => {
    updateQuestion(qId, (q) => ({
      ...q,
      options: q.options.filter((_, i) => i !== optIdx),
    }))
  }

  // Live form operations
  const toggleCheckboxAnswer = (qId: string, option: string) => {
    setDraftAnswers((prev) => {
      const current = Array.isArray(prev[qId]) ? prev[qId] : []
      const exists = current.includes(option)
      return {
        ...prev,
        [qId]: exists ? current.filter((v) => v !== option) : [...current, option],
      }
    })
  }

  const answeredCount = useMemo(() => {
    return state.questions.filter((q) => {
      const v = draftAnswers[q.id]
      if (typeof v === 'number') return v > 0
      if (Array.isArray(v)) return v.length > 0
      return typeof v === 'string' && v.trim().length > 0
    }).length
  }, [state.questions, draftAnswers])

  const submitForm = () => {
    for (const q of state.questions) {
      if (!q.required) continue
      const v = draftAnswers[q.id]
      const empty =
        v === undefined ||
        (typeof v === 'string' && v.trim() === '') ||
        (typeof v === 'number' && v <= 0) ||
        (Array.isArray(v) && v.length === 0)
      if (empty) {
        toast.error(`Please answer required question: "${q.prompt}"`)
        return
      }
    }
    const response: SurveyResponse = {
      id: uid('resp'),
      submittedAt: todayIso(),
      answers: { ...draftAnswers },
    }
    setState((prev) => ({ ...prev, responses: [response, ...prev.responses] }))
    setDraftAnswers({})
    setSubmittedNotice(true)
    toast.success('Response submitted!')
  }

  // Analytics
  const overallRating = useMemo(() => {
    const ratingQs = state.questions.filter((q) => q.type === 'rating')
    if (ratingQs.length === 0 || state.responses.length === 0) return '—'
    let sum = 0
    let count = 0
    for (const r of state.responses) {
      for (const q of ratingQs) {
        const v = Number(r.answers[q.id] ?? 0)
        if (v > 0) {
          sum += v
          count += 1
        }
      }
    }
    return count > 0 ? `${(sum / count).toFixed(2)} / 5` : '—'
  }, [state.questions, state.responses])

  const deleteResponse = (id: string) => {
    setState((prev) => ({ ...prev, responses: prev.responses.filter((r) => r.id !== id) }))
    toast.success('Response deleted')
  }

  const exportResponsesCsv = () => {
    const columns = ['Submitted At', ...state.questions.map((q) => q.prompt)]
    const rows = state.responses.map((r) => {
      const record: Record<string, unknown> = { 'Submitted At': r.submittedAt }
      for (const q of state.questions) {
        const val = r.answers[q.id]
        record[q.prompt] = Array.isArray(val) ? val.join('; ') : val ?? ''
      }
      return record
    })
    const slug = (state.title || 'survey').toLowerCase().replace(/[^a-z0-9]+/g, '-')
    downloadCsv(`${slug || 'survey'}-responses.csv`, columns, rows)
    toast.success('Exported responses CSV')
  }

  return (
    <WorkspaceFrame
      title="Surveys"
      subtitle="Build custom forms, collect live responses, and analyze results"
      actions={
        <>
          <div className="inline-flex rounded-lg border bg-card p-0.5">
            {(
              [
                { id: 'builder', label: 'Builder', icon: Wrench },
                { id: 'live', label: 'Live Form', icon: Eye },
                { id: 'analytics', label: `Responses (${state.responses.length})`, icon: BarChart3 },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id)
                  setSubmittedNotice(false)
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  activeTab === id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="size-3.5" />
                {label}
              </button>
            ))}
          </div>
          {activeTab === 'analytics' && (
            <Button size="sm" onClick={exportResponsesCsv} disabled={state.responses.length === 0}>
              <Download className="size-4" />
              Export CSV
            </Button>
          )}
        </>
      }
    >
      {/* TAB 1: BUILDER */}
      {activeTab === 'builder' && (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
          {/* Survey Header Card */}
          <div className="space-y-3 rounded-xl border bg-card p-5">
            <div className="space-y-1.5">
              <Label htmlFor="survey-title">Survey Title</Label>
              <Input
                id="survey-title"
                value={state.title}
                onChange={(e) => setState((prev) => ({ ...prev, title: e.target.value }))}
                className="text-base font-semibold"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="survey-desc">Description</Label>
              <Input
                id="survey-desc"
                value={state.description}
                onChange={(e) => setState((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Introductory message for respondents..."
              />
            </div>
          </div>

          {/* Question Cards */}
          <div className="space-y-3">
            {state.questions.map((q, index) => (
              <div key={q.id} className="space-y-3 rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex size-6 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                      {index + 1}
                    </span>
                    <select
                      aria-label="Question type"
                      value={q.type}
                      onChange={(e) => {
                        const nextType = e.target.value as QuestionType
                        updateQuestion(q.id, (cur) => ({
                          ...cur,
                          type: nextType,
                          options:
                            (nextType === 'choice' || nextType === 'checkbox') &&
                            cur.options.length === 0
                              ? ['Option 1', 'Option 2']
                              : cur.options,
                        }))
                      }}
                      className="h-7 rounded-md border border-input bg-background px-2 text-xs font-medium"
                    >
                      <option value="text">Text Answer</option>
                      <option value="choice">Single Choice</option>
                      <option value="checkbox">Multi-select Checkboxes</option>
                      <option value="rating">Rating (1–5 Stars)</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1">
                    <label className="mr-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={q.required}
                        onChange={(e) =>
                          updateQuestion(q.id, (cur) => ({ ...cur, required: e.target.checked }))
                        }
                        className="size-3.5 accent-primary"
                      />
                      Required
                    </label>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      disabled={index === 0}
                      onClick={() => moveQuestion(index, -1)}
                      aria-label="Move up"
                    >
                      <ArrowUp className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      disabled={index === state.questions.length - 1}
                      onClick={() => moveQuestion(index, 1)}
                      aria-label="Move down"
                    >
                      <ArrowDown className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => duplicateQuestion(q)}
                      aria-label="Duplicate question"
                    >
                      <Copy className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => deleteQuestion(q.id)}
                      aria-label="Delete question"
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>

                <Input
                  value={q.prompt}
                  onChange={(e) =>
                    updateQuestion(q.id, (cur) => ({ ...cur, prompt: e.target.value }))
                  }
                  placeholder="Enter your question prompt..."
                  className="font-medium"
                />

                {(q.type === 'choice' || q.type === 'checkbox') && (
                  <div className="space-y-2 rounded-lg bg-muted/30 p-3">
                    <p className="text-xs font-medium text-muted-foreground">Options</p>
                    {q.options.map((opt, optIdx) => (
                      <div key={optIdx} className="flex items-center gap-2">
                        <span className="w-4 text-center text-xs text-muted-foreground">
                          {q.type === 'choice' ? '○' : '☐'}
                        </span>
                        <Input
                          value={opt}
                          onChange={(e) => updateOption(q.id, optIdx, e.target.value)}
                          className="h-7 bg-background text-xs"
                        />
                        {q.options.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeOption(q.id, optIdx)}
                            aria-label="Remove option"
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <X className="size-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    <Button variant="ghost" size="xs" onClick={() => addOption(q.id)}>
                      <Plus className="size-3" />
                      Add Option
                    </Button>
                  </div>
                )}

                {q.type === 'rating' && (
                  <div className="flex items-center gap-1 text-amber-500">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} className="size-4 fill-amber-400/30" />
                    ))}
                    <span className="ml-2 text-xs text-muted-foreground">1 to 5 star scale</span>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Add Question Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed bg-card p-4">
            <span className="text-xs font-semibold text-muted-foreground">Add Question:</span>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => addQuestion('text')}>
                <Plus className="size-3.5" /> Text
              </Button>
              <Button variant="outline" size="sm" onClick={() => addQuestion('choice')}>
                <Plus className="size-3.5" /> Choice
              </Button>
              <Button variant="outline" size="sm" onClick={() => addQuestion('checkbox')}>
                <Plus className="size-3.5" /> Checkbox
              </Button>
              <Button variant="outline" size="sm" onClick={() => addQuestion('rating')}>
                <Plus className="size-3.5" /> Rating
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LIVE FORM */}
      {activeTab === 'live' && (
        <div className="mx-auto w-full max-w-2xl">
          {submittedNotice ? (
            <div className="flex flex-col items-center gap-4 rounded-xl border bg-card p-10 text-center">
              <CheckCircle2 className="size-12 text-emerald-500" />
              <div>
                <h2 className="text-lg font-semibold">Thank you for your response!</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Your submission has been recorded and added to live analytics.
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setSubmittedNotice(false)}>
                  Submit Another
                </Button>
                <Button onClick={() => setActiveTab('analytics')}>
                  <BarChart3 className="size-4" />
                  View Analytics
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-5 rounded-xl border bg-card p-6">
              <div className="space-y-2 border-b pb-4">
                <h2 className="text-xl font-bold tracking-tight">{state.title || 'Untitled Survey'}</h2>
                {state.description && (
                  <p className="text-sm text-muted-foreground">{state.description}</p>
                )}
                <div className="pt-2">
                  <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                    <span>
                      Progress: {answeredCount} of {state.questions.length} answered
                    </span>
                    <span>
                      {state.questions.length > 0
                        ? Math.round((answeredCount / state.questions.length) * 100)
                        : 0}
                      %
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      style={{
                        width: `${state.questions.length > 0 ? (answeredCount / state.questions.length) * 100 : 0}%`,
                      }}
                      className="h-full bg-primary transition-all"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-6">
                {state.questions.map((q, idx) => (
                  <div key={q.id} className="space-y-2.5">
                    <p className="text-sm font-medium">
                      <span className="mr-1.5 text-muted-foreground">{idx + 1}.</span>
                      {q.prompt}
                      {q.required && <span className="ml-1 text-destructive">*</span>}
                    </p>

                    {q.type === 'text' && (
                      <textarea
                        value={typeof draftAnswers[q.id] === 'string' ? (draftAnswers[q.id] as string) : ''}
                        onChange={(e) =>
                          setDraftAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        rows={3}
                        placeholder="Type your answer..."
                        className="w-full rounded-lg border border-input bg-transparent p-2.5 text-sm outline-none focus-visible:border-ring"
                      />
                    )}

                    {q.type === 'choice' && (
                      <div className="space-y-2">
                        {q.options.map((opt) => {
                          const selected = draftAnswers[q.id] === opt
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setDraftAnswers((prev) => ({ ...prev, [q.id]: opt }))
                              }
                              className={cn(
                                'flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors',
                                selected
                                  ? 'border-primary bg-primary/10 font-medium'
                                  : 'hover:bg-muted/50',
                              )}
                            >
                              <span
                                className={cn(
                                  'size-4 rounded-full border',
                                  selected ? 'border-4 border-primary' : 'border-muted-foreground/50',
                                )}
                              />
                              {opt}
                            </button>
                          )
                        })}
                      </div>
                    )}

                    {q.type === 'checkbox' && (
                      <div className="space-y-2">
                        {q.options.map((opt) => {
                          const current = Array.isArray(draftAnswers[q.id])
                            ? (draftAnswers[q.id] as string[])
                            : []
                          const checked = current.includes(opt)
                          return (
                            <label
                              key={opt}
                              className={cn(
                                'flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors',
                                checked
                                  ? 'border-primary bg-primary/10 font-medium'
                                  : 'hover:bg-muted/50',
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleCheckboxAnswer(q.id, opt)}
                                className="size-4 accent-primary"
                              />
                              {opt}
                            </label>
                          )
                        })}
                      </div>
                    )}

                    {q.type === 'rating' && (
                      <div className="flex items-center gap-2">
                        {[1, 2, 3, 4, 5].map((star) => {
                          const current = Number(draftAnswers[q.id] ?? 0)
                          return (
                            <button
                              key={star}
                              type="button"
                              onClick={() =>
                                setDraftAnswers((prev) => ({ ...prev, [q.id]: star }))
                              }
                              aria-label={`Rate ${star} out of 5`}
                              className={cn(
                                'flex size-10 items-center justify-center rounded-lg border transition-all hover:scale-105',
                                star <= current
                                  ? 'border-amber-400 bg-amber-500/15 text-amber-500'
                                  : 'text-muted-foreground hover:bg-muted',
                              )}
                            >
                              <Star className={cn('size-5', star <= current && 'fill-amber-400')} />
                            </button>
                          )
                        })}
                        {Number(draftAnswers[q.id] ?? 0) > 0 && (
                          <span className="ml-2 text-xs font-medium text-muted-foreground">
                            {draftAnswers[q.id]} / 5
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex justify-end border-t pt-4">
                <Button onClick={submitForm} disabled={state.questions.length === 0}>
                  <Send className="size-4" />
                  Submit Response
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RESPONSES & ANALYTICS */}
      {activeTab === 'analytics' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricTile
              label="Total Responses"
              value={state.responses.length}
              tone="positive"
              sub="Collected submissions"
            />
            <MetricTile
              label="Questions"
              value={state.questions.length}
              sub={`${state.questions.filter((q) => q.required).length} required`}
            />
            <MetricTile label="Avg Rating" value={overallRating} sub="Across rating items" />
            <MetricTile
              label="Latest Submission"
              value={state.responses[0]?.submittedAt ?? '—'}
              sub="Most recent entry"
            />
          </div>

          {state.responses.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card py-12 text-center">
              <ClipboardList className="size-8 text-muted-foreground" />
              <p className="text-sm font-medium">No responses yet</p>
              <Button size="sm" onClick={() => setActiveTab('live')}>
                Open Live Form
              </Button>
            </div>
          ) : (
            <>
              {/* Per-question charts */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {state.questions.map((q) => (
                  <div key={q.id} className="space-y-3 rounded-xl border bg-card p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold">{q.prompt}</h3>
                      <StatusPill label={q.type} />
                    </div>

                    {q.type === 'rating' && (() => {
                      const values = state.responses
                        .map((r) => Number(r.answers[q.id] ?? 0))
                        .filter((v) => v > 0)
                      const avg =
                        values.length > 0
                          ? (values.reduce((s, v) => s + v, 0) / values.length).toFixed(2)
                          : '0.00'
                      return (
                        <div className="space-y-2">
                          <div className="flex items-baseline gap-2">
                            <span className="text-2xl font-bold">{avg}</span>
                            <span className="text-xs text-muted-foreground">
                              / 5 average ({values.length} ratings)
                            </span>
                          </div>
                          {[5, 4, 3, 2, 1].map((star) => {
                            const count = values.filter((v) => v === star).length
                            const pct = values.length > 0 ? Math.round((count / values.length) * 100) : 0
                            return (
                              <div key={star} className="flex items-center gap-2 text-xs">
                                <span className="w-8 text-muted-foreground">{star} ★</span>
                                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                                  <div
                                    style={{ width: `${pct}%` }}
                                    className="h-full bg-amber-500"
                                  />
                                </div>
                                <span className="w-12 text-right tabular-nums text-muted-foreground">
                                  {count} ({pct}%)
                                </span>
                              </div>
                            )
                          })}
                        </div>
                      )
                    })()}

                    {(q.type === 'choice' || q.type === 'checkbox') && (
                      <div className="space-y-2">
                        {q.options.map((opt) => {
                          const count = state.responses.filter((r) => {
                            const ans = r.answers[q.id]
                            if (Array.isArray(ans)) return ans.includes(opt)
                            return ans === opt
                          }).length
                          const pct = Math.round((count / state.responses.length) * 100)
                          return (
                            <div key={opt} className="space-y-1 text-xs">
                              <div className="flex justify-between">
                                <span className="font-medium">{opt}</span>
                                <span className="tabular-nums text-muted-foreground">
                                  {count} ({pct}%)
                                </span>
                              </div>
                              <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                                <div style={{ width: `${pct}%` }} className="h-full bg-primary" />
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {q.type === 'text' && (
                      <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                        {state.responses
                          .map((r) => ({ id: r.id, text: String(r.answers[q.id] ?? '').trim() }))
                          .filter((x) => x.text.length > 0)
                          .map((item) => (
                            <p
                              key={item.id}
                              className="rounded-lg border bg-muted/30 px-3 py-2 text-xs leading-relaxed"
                            >
                              {item.text}
                            </p>
                          ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Raw Responses Table */}
              <div className="overflow-x-auto rounded-xl border bg-card">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b bg-muted/40 font-medium text-muted-foreground">
                      <th className="px-3 py-2.5">Date</th>
                      {state.questions.map((q) => (
                        <th key={q.id} className="max-w-[200px] truncate px-3 py-2.5">
                          {q.prompt}
                        </th>
                      ))}
                      <th className="w-10 px-2 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {state.responses.map((r) => (
                      <tr key={r.id} className="hover:bg-muted/20">
                        <td className="px-3 py-2.5 whitespace-nowrap text-muted-foreground">
                          {r.submittedAt}
                        </td>
                        {state.questions.map((q) => {
                          const val = r.answers[q.id]
                          const formatted = Array.isArray(val)
                            ? val.join(', ')
                            : q.type === 'rating' && val
                              ? `${val} ★`
                              : String(val ?? '—')
                          return (
                            <td key={q.id} className="max-w-[220px] truncate px-3 py-2.5">
                              {formatted || '—'}
                            </td>
                          )
                        })}
                        <td className="px-2 py-2.5 text-right">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => deleteResponse(r.id)}
                            aria-label="Delete response"
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </WorkspaceFrame>
  )
}
