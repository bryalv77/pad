import * as Sentry from '@sentry/react'
import { FileSpreadsheet, FileText, FileType, Loader2, PenTool, Presentation } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppHub } from '@/components/apps/app-hub'
import { Header } from '@/components/header'
import { Turnstile } from '@/components/turnstile'
import { Button } from '@/components/ui/button'
import type { PadKind } from '@/lib/pad-format'
import { createErrorMessage } from '@/lib/cooldown'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  createPad,
  DURATIONS,
  getPad,
  isValidId,
  normalizeId,
  type Duration,
} from '@/lib/pads'

export default function Home() {
  const navigate = useNavigate()
  const [id, setId] = useState('')
  const [duration, setDuration] = useState<Duration>('1d')
  const [kind, setKind] = useState<PadKind>('pad')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [token, setToken] = useState('')
  const [attempt, setAttempt] = useState(0)

  const padId = normalizeId(id)

  async function run(action: 'create' | 'open') {
    setError('')
    if (!isValidId(padId)) {
      setError('Use 5–40 characters: letters, numbers and hyphens (not at the start or end).')
      return
    }
    setBusy(true)
    try {
      if (action === 'create') {
        const result = await createPad(padId, duration, token, kind)
        if (result.status !== 'created') {
          setError(createErrorMessage(result))
          return
        }
      } else if (!(await getPad(padId))) {
        setError('No pad with that name exists. Create it instead.')
        return
      }
      navigate(`/${padId}`)
    } catch (e) {
      const code = (e as { code?: string })?.code
      Sentry.logger.error('Home pad action failed', { action, padId, code: code ?? 'unknown' })
      Sentry.captureException(e, { tags: { action } })
      console.error('[pad] request failed', e)
      setError(`Something went wrong${code ? ` (${code})` : ''}. Please try again.`)
    } finally {
      setBusy(false)
      if (action === 'create') setAttempt((n) => n + 1)
    }
  }

  return (
    <div className="flex min-h-svh flex-col">
      <Header />
      <main className="flex flex-1 flex-col items-center gap-12 px-4 py-10">
        <Card className="w-full max-w-lg">
          <CardHeader>
            <CardTitle className="text-xl">Create a pad</CardTitle>
            <CardDescription>
              A simple shared notepad. Anyone with the name can read and edit it.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="flex flex-col gap-5"
              onSubmit={(e) => {
                e.preventDefault()
                void run('create')
              }}
            >
              <div className="flex flex-col gap-2">
                <Label htmlFor="pad-id">Pad name</Label>
                <Input
                  id="pad-id"
                  value={id}
                  onChange={(e) => setId(e.target.value)}
                  placeholder="my-meeting-notes"
                  autoComplete="off"
                  autoFocus
                  maxLength={40}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label>What are you making?</Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  <Button
                    type="button"
                    variant={kind === 'pad' ? 'default' : 'outline'}
                    aria-pressed={kind === 'pad'}
                    onClick={() => setKind('pad')}
                    className="gap-1.5"
                  >
                    <FileText className="size-3.5" /> Pad
                  </Button>
                  <Button
                    type="button"
                    variant={kind === 'sheet' ? 'default' : 'outline'}
                    aria-pressed={kind === 'sheet'}
                    onClick={() => setKind('sheet')}
                    className="gap-1.5"
                  >
                    <FileSpreadsheet className="size-3.5" /> Sheet
                  </Button>
                  <Button
                    type="button"
                    variant={kind === 'whiteboard' ? 'default' : 'outline'}
                    aria-pressed={kind === 'whiteboard'}
                    onClick={() => setKind('whiteboard')}
                    className="gap-1.5"
                  >
                    <PenTool className="size-3.5" /> Board
                  </Button>
                  <Button
                    type="button"
                    variant={kind === 'slides' ? 'default' : 'outline'}
                    aria-pressed={kind === 'slides'}
                    onClick={() => setKind('slides')}
                    className="gap-1.5"
                  >
                    <Presentation className="size-3.5" /> Slides
                  </Button>
                  <Button
                    type="button"
                    variant={kind === 'pdf' ? 'default' : 'outline'}
                    aria-pressed={kind === 'pdf'}
                    onClick={() => setKind('pdf')}
                    className="col-span-2 gap-1.5 sm:col-span-1"
                  >
                    <FileType className="size-3.5" /> PDF
                  </Button>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Label>Keep it for</Label>
                <Select value={duration} onValueChange={(v) => setDuration(v as Duration)}>
                  <SelectTrigger aria-label="How long to keep the pad" className="w-full">
                    <SelectValue>
                      {DURATIONS.find((d) => d.value === duration)?.label}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {DURATIONS.map((d) => (
                      <SelectItem key={d.value} value={d.value}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Turnstile key={attempt} onToken={setToken} />
              {error && <p className="text-sm text-destructive">{error}</p>}
              <div className="flex gap-2">
                <Button type="submit" disabled={busy || !padId || !token} className="flex-1">
                  {busy && <Loader2 className="animate-spin" />}
                  Create {kind}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !padId}
                  onClick={() => void run('open')}
                >
                  Open existing
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
        <AppHub compact />
      </main>
    </div>
  )
}
