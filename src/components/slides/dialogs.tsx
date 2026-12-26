import { Download, FileArchive, FileCode, FileJson, FileText, Image, Printer, X } from 'lucide-react'
import { useState } from 'react'
import { exportAllSlidesPngZip, exportSlidePng, exportSlidesHtml, exportSlidesJson, exportSlidesOutline, exportSlidesPptx, printSlidesDeck } from '@/lib/slides/export'
import { getSlideTitle, slideUid, STARTER_DECKS } from '@/lib/slides/model'
import { SLIDE_DIMENSIONS, type CustomShow, type SlideAspect, type SlidesData, type SlideShowSettings } from '@/lib/slides/types'

export type SlideModalKind = 'none' | 'starter' | 'outline' | 'export' | 'setupShow' | 'slideSize'

function ModalShell({
  title,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
  maxWidth?: string
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div role="dialog" aria-label={title} className={`w-full ${maxWidth} rounded-xl border bg-card p-5 shadow-xl`}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold">{title}</h3>
          <button type="button" aria-label="Close dialog" onClick={onClose} className="rounded p-1 hover:bg-muted">
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function StarterDecksModal({
  aspect,
  onChoose,
  onClose,
}: {
  aspect: SlideAspect
  onChoose: (deck: SlidesData) => void
  onClose: () => void
}) {
  return (
    <ModalShell title="Starter Decks" onClose={onClose} maxWidth="max-w-2xl">
      <p className="mb-4 text-xs text-muted-foreground">
        Replace the current deck with a professionally structured multi-slide template.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {STARTER_DECKS.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => {
              onChoose(tpl.build(aspect))
              onClose()
            }}
            className="flex flex-col items-start rounded-xl border p-3.5 text-left transition hover:border-primary hover:bg-muted/40"
          >
            <div className="text-sm font-semibold">{tpl.name}</div>
            <p className="mt-1 text-xs text-muted-foreground">{tpl.description}</p>
          </button>
        ))}
      </div>
    </ModalShell>
  )
}

export function SlidesFromOutlineModal({
  onImport,
  onClose,
}: {
  onImport: (outlineText: string, replaceDeck: boolean) => void
  onClose: () => void
}) {
  const [text, setText] = useState(
    '# Quarterly Update\n- Revenue grew 34% YoY\n- Launched Slides & Whiteboard\n\n# Next Quarter Priorities\n- Mobile polish\n- Enterprise SSO',
  )
  const [replace, setReplace] = useState(false)

  return (
    <ModalShell title="Slides from Outline" onClose={onClose}>
      <p className="mb-2 text-xs text-muted-foreground">
        Top-level lines or <code># Headings</code> become slide titles; indented or <code>- bullet</code> lines become content points.
      </p>
      <textarea
        aria-label="Outline text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={9}
        className="w-full rounded-lg border bg-background p-2.5 font-mono text-xs outline-none focus:ring-2 focus:ring-ring"
      />
      <label className="mt-2.5 flex items-center gap-2 text-xs">
        <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
        Replace existing slides (instead of appending)
      </label>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-md border px-3 py-1.5 text-xs hover:bg-muted">
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            onImport(text, replace)
            onClose()
          }}
          className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
        >
          Generate slides
        </button>
      </div>
    </ModalShell>
  )
}

export function ExportPrintModal({
  deck,
  activeIndex,
  deckName,
  onClose,
}: {
  deck: SlidesData
  activeIndex: number
  deckName: string
  onClose: () => void
}) {
  const [printMode, setPrintMode] = useState<'slides' | 'notes' | 'handouts4' | 'outline'>('slides')
  const [includeHidden, setIncludeHidden] = useState(false)
  const [busy, setBusy] = useState(false)

  return (
    <ModalShell title="Export & Print" onClose={onClose} maxWidth="max-w-xl">
      <div className="space-y-4">
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Download File</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => exportSlidesPptx(deck, deckName)}
              className="flex items-center gap-2 rounded-lg border p-2.5 text-left text-xs hover:bg-muted"
            >
              <Download className="size-4 text-orange-600" />
              <div>
                <div className="font-semibold">PowerPoint (.pptx)</div>
                <div className="text-[11px] text-muted-foreground">Real OOXML presentation</div>
              </div>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                await exportAllSlidesPngZip(deck, deckName)
                setBusy(false)
              }}
              className="flex items-center gap-2 rounded-lg border p-2.5 text-left text-xs hover:bg-muted disabled:opacity-50"
            >
              <FileArchive className="size-4 text-blue-600" />
              <div>
                <div className="font-semibold">All Slides PNG (.zip)</div>
                <div className="text-[11px] text-muted-foreground">High-res images archive</div>
              </div>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                await exportSlidePng(deck, activeIndex, deckName)
                setBusy(false)
              }}
              className="flex items-center gap-2 rounded-lg border p-2.5 text-left text-xs hover:bg-muted disabled:opacity-50"
            >
              <Image className="size-4 text-emerald-600" />
              <div>
                <div className="font-semibold">Current Slide (.png)</div>
                <div className="text-[11px] text-muted-foreground">Slide {activeIndex + 1} image</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => exportSlidesHtml(deck, deckName)}
              className="flex items-center gap-2 rounded-lg border p-2.5 text-left text-xs hover:bg-muted"
            >
              <FileCode className="size-4 text-violet-600" />
              <div>
                <div className="font-semibold">Web Page (.html)</div>
                <div className="text-[11px] text-muted-foreground">Self-contained deck</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => exportSlidesOutline(deck, deckName)}
              className="flex items-center gap-2 rounded-lg border p-2.5 text-left text-xs hover:bg-muted"
            >
              <FileText className="size-4 text-slate-600" />
              <div>
                <div className="font-semibold">Outline (.md)</div>
                <div className="text-[11px] text-muted-foreground">Titles, bullets & notes</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => exportSlidesJson(deck, deckName)}
              className="flex items-center gap-2 rounded-lg border p-2.5 text-left text-xs hover:bg-muted"
            >
              <FileJson className="size-4 text-amber-600" />
              <div>
                <div className="font-semibold">Slides JSON (.json)</div>
                <div className="text-[11px] text-muted-foreground">Full editable backup</div>
              </div>
            </button>
          </div>
        </div>

        <div className="border-t pt-3">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Print / Save as PDF</div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Print layout"
              value={printMode}
              onChange={(e) => setPrintMode(e.target.value as typeof printMode)}
              className="rounded-md border bg-background px-2.5 py-1.5 text-xs"
            >
              <option value="slides">Full-Page Slides</option>
              <option value="notes">Notes Pages</option>
              <option value="handouts4">Handouts (4 per page)</option>
              <option value="outline">Text Outline</option>
            </select>
            <label className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={includeHidden} onChange={(e) => setIncludeHidden(e.target.checked)} />
              Include hidden slides
            </label>
            <button
              type="button"
              onClick={() => void printSlidesDeck(deck, printMode, includeHidden)}
              className="ml-auto flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
            >
              <Printer className="size-3.5" /> Print / PDF
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  )
}

export function SlideSizeModal({
  aspect,
  onSelect,
  onClose,
}: {
  aspect: SlideAspect
  onSelect: (aspect: SlideAspect) => void
  onClose: () => void
}) {
  return (
    <ModalShell title="Slide Size" onClose={onClose} maxWidth="max-w-sm">
      <div className="space-y-2">
        {(['16:9', '16:10', '4:3'] as SlideAspect[]).map((a) => {
          const dim = SLIDE_DIMENSIONS[a]
          return (
            <button
              key={a}
              type="button"
              onClick={() => {
                onSelect(a)
                onClose()
              }}
              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-xs hover:bg-muted ${
                aspect === a ? 'border-primary bg-primary/5 font-semibold' : ''
              }`}
            >
              <span>{dim.label}</span>
              <span className="text-muted-foreground">{dim.w} × {dim.h}</span>
            </button>
          )
        })}
      </div>
      <p className="mt-3 text-[11px] text-muted-foreground">
        Existing slide objects scale proportionally and center automatically.
      </p>
    </ModalShell>
  )
}

export function SetupSlideShowModal({
  deck,
  onSave,
  onClose,
}: {
  deck: SlidesData
  onSave: (settings: SlideShowSettings, customShows: CustomShow[]) => void
  onClose: () => void
}) {
  const [settings, setSettings] = useState<SlideShowSettings>({ ...(deck.showSettings ?? {}) })
  const [shows, setShows] = useState<CustomShow[]>(deck.customShows ?? [])
  const [newName, setNewName] = useState('')
  const [pickedIds, setPickedIds] = useState<Set<string>>(() => new Set(deck.slides.map((s) => s.id)))

  const addCustomShow = () => {
    const clean = newName.trim()
    if (!clean || !pickedIds.size) return
    const next: CustomShow = {
      id: slideUid(),
      name: clean,
      slideIds: deck.slides.filter((s) => pickedIds.has(s.id)).map((s) => s.id),
    }
    setShows((list) => [...list, next])
    setNewName('')
  }

  return (
    <ModalShell title="Set Up Slide Show & Custom Shows" onClose={onClose} maxWidth="max-w-xl">
      <div className="space-y-4 text-xs">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-medium">Show Mode</label>
            <select
              value={settings.mode ?? 'speaker'}
              onChange={(e) => setSettings({ ...settings, mode: e.target.value as SlideShowSettings['mode'] })}
              className="w-full rounded-md border bg-background px-2 py-1.5"
            >
              <option value="speaker">Presented by a speaker (fullscreen)</option>
              <option value="window">Browsed in window</option>
              <option value="kiosk">Browsed at a kiosk (loop)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium">Active Show Range</label>
            <select
              value={settings.activeCustomShowId ?? ''}
              onChange={(e) => setSettings({ ...settings, activeCustomShowId: e.target.value || undefined })}
              className="w-full rounded-md border bg-background px-2 py-1.5"
            >
              <option value="">All visible slides ({deck.slides.filter((s) => !s.hidden).length})</option>
              {shows.map((cs) => (
                <option key={cs.id} value={cs.id}>{cs.name} ({cs.slideIds.length} slides)</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={Boolean(settings.loop)} onChange={(e) => setSettings({ ...settings, loop: e.target.checked })} />
            Loop continuously
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={Boolean(settings.useTimings)} onChange={(e) => setSettings({ ...settings, useTimings: e.target.checked })} />
            Use slide auto-advance timings
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={Boolean(settings.showSubtitles)} onChange={(e) => setSettings({ ...settings, showSubtitles: e.target.checked })} />
            Start with live subtitles
          </label>
        </div>

        <div className="flex gap-4">
          <label className="flex items-center gap-2">
            Pen color
            <input
              type="color"
              value={settings.penColor ?? '#ef4444'}
              onChange={(e) => setSettings({ ...settings, penColor: e.target.value })}
            />
          </label>
          <label className="flex items-center gap-2">
            Laser color
            <input
              type="color"
              value={settings.laserColor ?? '#ef4444'}
              onChange={(e) => setSettings({ ...settings, laserColor: e.target.value })}
            />
          </label>
        </div>

        <div className="border-t pt-3">
          <div className="mb-2 font-semibold">Custom Shows</div>
          <div className="mb-2 flex gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Custom show name (e.g. Executive Summary)"
              className="flex-1 rounded-md border bg-background px-2 py-1"
            />
            <button type="button" onClick={addCustomShow} className="rounded-md border px-2.5 py-1 font-medium hover:bg-muted">
              Save show
            </button>
          </div>
          <div className="max-h-28 space-y-1 overflow-y-auto rounded border p-2">
            {deck.slides.map((s, idx) => (
              <label key={s.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={pickedIds.has(s.id)}
                  onChange={(e) => {
                    const next = new Set(pickedIds)
                    if (e.target.checked) next.add(s.id)
                    else next.delete(s.id)
                    setPickedIds(next)
                  }}
                />
                <span>{idx + 1}. {getSlideTitle(s, idx)}</span>
              </label>
            ))}
          </div>
          {shows.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {shows.map((cs) => (
                <span key={cs.id} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5">
                  {cs.name} ({cs.slideIds.length})
                  <button
                    type="button"
                    onClick={() => setShows((l) => l.filter((x) => x.id !== cs.id))}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t pt-3">
          <button type="button" onClick={onClose} className="rounded-md border px-3 py-1.5 hover:bg-muted">Cancel</button>
          <button
            type="button"
            onClick={() => {
              onSave(settings, shows)
              onClose()
            }}
            className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground"
          >
            Save Settings
          </button>
        </div>
      </div>
    </ModalShell>
  )
}
