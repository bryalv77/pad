import { EyeOff, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { SlideStage } from '@/components/slides/slide-stage'
import { SLIDE_DIMENSIONS, SLIDE_FONTS, type SlideFontFamily, type SlideMasterConfig, type SlidesData } from '@/lib/slides/types'

export function OutlineView({
  deck,
  activeIndex,
  onSelectSlide,
  onUpdateSlideText,
  onAddSlide,
}: {
  deck: SlidesData
  activeIndex: number
  onSelectSlide: (idx: number) => void
  onUpdateSlideText: (slideId: string, elementId: string, text: string) => void
  onAddSlide: () => void
}) {
  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-muted/20 p-6" aria-label="Outline view">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Outline View</h2>
            <p className="text-xs text-muted-foreground">Edit slide titles and body text across your presentation.</p>
          </div>
          <button
            type="button"
            onClick={onAddSlide}
            className="flex items-center gap-1.5 rounded-md border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted"
          >
            <Plus className="size-3.5" /> Add slide
          </button>
        </div>

        {deck.slides.map((slide, idx) => {
          const titleEl = slide.elements.find((e) => e.placeholder === 'title') ?? slide.elements.find((e) => e.type === 'text')
          const bodyEls = slide.elements.filter((e) => e.type === 'text' && e.id !== titleEl?.id)
          return (
            <div
              key={slide.id}
              onClick={() => onSelectSlide(idx)}
              className={`rounded-xl border bg-card p-4 shadow-xs transition ${idx === activeIndex ? 'ring-2 ring-primary' : ''}`}
            >
              <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                <span className="flex size-5 items-center justify-center rounded bg-muted font-semibold text-foreground">
                  {idx + 1}
                </span>
                <span className="capitalize">{slide.layout}</span>
                {slide.hidden && <span className="rounded bg-muted px-1.5 py-0.5 text-[10px]">Hidden</span>}
              </div>
              {titleEl && (
                <input
                  aria-label={`Slide ${idx + 1} title`}
                  value={titleEl.text ?? ''}
                  placeholder="Slide title..."
                  onChange={(e) => onUpdateSlideText(slide.id, titleEl.id, e.target.value)}
                  className="mb-2 w-full rounded bg-transparent text-lg font-bold outline-none focus:bg-muted/40 focus:px-2"
                />
              )}
              {bodyEls.map((el) => (
                <textarea
                  key={el.id}
                  aria-label={`Slide ${idx + 1} body`}
                  value={el.text ?? ''}
                  placeholder="Slide content..."
                  rows={Math.max(2, (el.text ?? '').split('\n').length)}
                  onChange={(e) => onUpdateSlideText(slide.id, el.id, e.target.value)}
                  className="mt-1 w-full resize-y rounded bg-transparent text-sm leading-relaxed outline-none focus:bg-muted/40 focus:p-2"
                />
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function SlideSorterView({
  deck,
  activeIndex,
  onSelectSlide,
  onOpenSlide,
  onReorderSlides,
  onDeleteSlide,
}: {
  deck: SlidesData
  activeIndex: number
  onSelectSlide: (idx: number) => void
  onOpenSlide: (idx: number) => void
  onReorderSlides: (from: number, to: number) => void
  onDeleteSlide: (id: string) => void
}) {
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [cardWidth, setCardWidth] = useState(240)
  const { w: sw, h: sh } = SLIDE_DIMENSIONS[deck.aspect]
  const scale = cardWidth / sw
  const cardHeight = Math.round(sh * scale)
  const sectionByStart = new Map(deck.sections.map((s) => [s.startSlideId, s]))

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-muted/30 p-6" aria-label="Slide sorter view">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold">Slide Sorter</h2>
          <p className="text-xs text-muted-foreground">Drag slides to reorder, or double-click a slide to edit it.</p>
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Thumbnail size
          <input
            type="range"
            min={160}
            max={340}
            value={cardWidth}
            onChange={(e) => setCardWidth(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-5">
        {deck.slides.map((slide, idx) => {
          const section = sectionByStart.get(slide.id)
          return (
            <div key={slide.id} className="contents">
              {section && (
                <div className="w-full border-b pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {section.name}
                </div>
              )}
              <div
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null && dragIdx !== idx) onReorderSlides(dragIdx, idx)
                  setDragIdx(null)
                }}
                onClick={() => onSelectSlide(idx)}
                onDoubleClick={() => onOpenSlide(idx)}
                className={`group flex cursor-pointer flex-col gap-1.5 rounded-xl border bg-card p-2 shadow-xs transition ${
                  idx === activeIndex ? 'ring-2 ring-primary' : 'hover:shadow-md'
                }`}
              >
                <div
                  className={`relative overflow-hidden rounded border ${slide.hidden ? 'opacity-45' : ''}`}
                  style={{ width: cardWidth, height: cardHeight }}
                >
                  <div
                    className="pointer-events-none"
                    style={{ width: sw, height: sh, transform: `scale(${scale})`, transformOrigin: 'top left' }}
                  >
                    <SlideStage deck={deck} slide={slide} slideIndex={idx} />
                  </div>
                </div>
                <div className="flex items-center justify-between px-0.5 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span>{idx + 1}</span>
                    {slide.transition && slide.transition.type !== 'none' && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1 text-[10px] text-amber-600 dark:text-amber-400">
                        <Sparkles className="size-2.5" /> {slide.transition.type}
                      </span>
                    )}
                    {slide.hidden && <EyeOff className="size-3" />}
                  </span>
                  {deck.slides.length > 1 && (
                    <button
                      type="button"
                      title="Delete slide"
                      onClick={(e) => {
                        e.stopPropagation()
                        onDeleteSlide(slide.id)
                      }}
                      className="opacity-0 hover:text-destructive group-hover:opacity-100"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function NotesPageView({
  deck,
  activeIndex,
  onChangeNotes,
}: {
  deck: SlidesData
  activeIndex: number
  onChangeNotes: (notes: string) => void
}) {
  const slide = deck.slides[activeIndex]
  if (!slide) return null
  const { w: sw, h: sh } = SLIDE_DIMENSIONS[deck.aspect]
  const previewW = 640
  const scale = previewW / sw
  const previewH = Math.round(sh * scale)

  return (
    <div className="flex flex-1 flex-col items-center overflow-y-auto bg-muted/30 p-6" aria-label="Notes page view">
      <div className="flex w-full max-w-2xl flex-col items-center gap-5 rounded-xl border bg-card p-6 shadow-sm">
        <div className="overflow-hidden rounded-lg border shadow-xs" style={{ width: previewW, height: previewH }}>
          <div className="pointer-events-none" style={{ width: sw, height: sh, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
            <SlideStage deck={deck} slide={slide} slideIndex={activeIndex} />
          </div>
        </div>
        <div className="w-full">
          <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">
            Speaker Notes — Slide {activeIndex + 1}
          </label>
          <textarea
            aria-label="Speaker notes page editor"
            value={slide.notes ?? ''}
            onChange={(e) => onChangeNotes(e.target.value)}
            rows={8}
            placeholder="Write talking points, cues, and references for Presenter View..."
            className="w-full rounded-lg border bg-background p-3 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      </div>
    </div>
  )
}

export function SlideMasterView({
  deck,
  onUpdateMaster,
  onUpdateCustomFonts,
  onClose,
}: {
  deck: SlidesData
  onUpdateMaster: (patch: Partial<SlideMasterConfig>) => void
  onUpdateCustomFonts: (headingFont: SlideFontFamily, bodyFont: SlideFontFamily) => void
  onClose: () => void
}) {
  const sampleSlide = deck.slides[Math.min(1, deck.slides.length - 1)] ?? deck.slides[0]
  const { w: sw, h: sh } = SLIDE_DIMENSIONS[deck.aspect]
  const previewW = 620
  const scale = previewW / sw

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-muted/30 p-6" aria-label="Slide master view">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex items-center justify-between border-b pb-3">
          <div>
            <h2 className="text-base font-semibold">Slide Master</h2>
            <p className="text-xs text-muted-foreground">
              Configure deck-wide accent graphics, header/footer placeholders, and master fonts.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
          >
            Close Master View
          </button>
        </div>

        <div className="grid gap-6 md:grid-cols-[1fr_280px]">
          <div className="flex items-center justify-center rounded-lg bg-muted/40 p-4">
            <div className="overflow-hidden rounded border shadow" style={{ width: previewW, height: Math.round(sh * scale) }}>
              <div className="pointer-events-none" style={{ width: sw, height: sh, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
                <SlideStage deck={deck} slide={sampleSlide} slideIndex={1} />
              </div>
            </div>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="mb-1 block font-medium">Accent Graphic</label>
              <select
                value={deck.master.accentBar ?? 'top'}
                onChange={(e) => onUpdateMaster({ accentBar: e.target.value as SlideMasterConfig['accentBar'] })}
                className="w-full rounded-md border bg-background px-2 py-1.5"
              >
                <option value="top">Top Bar</option>
                <option value="left">Left Bar</option>
                <option value="bottom">Bottom Bar</option>
                <option value="corner">Corner Triangle</option>
                <option value="none">None</option>
              </select>
            </div>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={deck.master.showGraphics}
                onChange={(e) => onUpdateMaster({ showGraphics: e.target.checked })}
              />
              Show master background graphics
            </label>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={deck.master.showSlideNumber}
                onChange={(e) => onUpdateMaster({ showSlideNumber: e.target.checked })}
              />
              Show slide numbers
            </label>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={deck.master.showDate}
                onChange={(e) => onUpdateMaster({ showDate: e.target.checked })}
              />
              Show date
            </label>
            {deck.master.showDate && (
              <input
                value={deck.master.dateText ?? ''}
                onChange={(e) => onUpdateMaster({ dateText: e.target.value })}
                placeholder="Date label"
                className="w-full rounded-md border bg-background px-2 py-1"
              />
            )}

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={deck.master.showFooter}
                onChange={(e) => onUpdateMaster({ showFooter: e.target.checked })}
              />
              Show footer text
            </label>
            {deck.master.showFooter && (
              <input
                value={deck.master.footerText ?? ''}
                onChange={(e) => onUpdateMaster({ footerText: e.target.value })}
                placeholder="Confidential · Acme Corp"
                className="w-full rounded-md border bg-background px-2 py-1"
              />
            )}

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={deck.master.hideOnTitleSlide}
                onChange={(e) => onUpdateMaster({ hideOnTitleSlide: e.target.checked })}
              />
              Hide footer & numbers on Title Slide
            </label>

            <div className="border-t pt-3">
              <label className="mb-1 block font-medium">Heading Font</label>
              <select
                value={deck.customTheme?.headingFont ?? 'Geist'}
                onChange={(e) =>
                  onUpdateCustomFonts(
                    e.target.value as SlideFontFamily,
                    deck.customTheme?.bodyFont ?? 'Geist',
                  )
                }
                className="mb-2 w-full rounded-md border bg-background px-2 py-1.5"
              >
                {SLIDE_FONTS.map((f) => (
                  <option key={f.id} value={f.id}>{f.label}</option>
                ))}
              </select>
              <label className="mb-1 block font-medium">Body Font</label>
              <select
                value={deck.customTheme?.bodyFont ?? 'Geist'}
                onChange={(e) =>
                  onUpdateCustomFonts(
                    deck.customTheme?.headingFont ?? 'Geist',
                    e.target.value as SlideFontFamily,
                  )
                }
                className="w-full rounded-md border bg-background px-2 py-1.5"
              >
                {SLIDE_FONTS.map((f) => (
                  <option key={f.id} value={f.id}>{f.label}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
