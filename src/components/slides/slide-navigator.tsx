import { ChevronDown, ChevronRight, Copy, EyeOff, FolderPlus, MessageSquare, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { SlideStage } from '@/components/slides/slide-stage'
import { SLIDE_DIMENSIONS, type SlideLayoutId, type SlidesData } from '@/lib/slides/types'

interface Props {
  deck: SlidesData
  activeIndex: number
  selectedSlideIds: ReadonlySet<string>
  onSelectSlide: (index: number, opts?: { shift?: boolean; meta?: boolean }) => void
  onAddSlide: (layout?: SlideLayoutId, afterIndex?: number) => void
  onDuplicateSlides: (ids: ReadonlySet<string>) => void
  onDeleteSlides: (ids: ReadonlySet<string>) => void
  onToggleHideSlides: (ids: ReadonlySet<string>) => void
  onReorderSlides: (fromIndex: number, toIndex: number) => void
  onAddSection: (startSlideId: string) => void
  onToggleSection: (sectionId: string) => void
  onRenameSection: (sectionId: string, name: string) => void
  onDeleteSection: (sectionId: string) => void
}

export function SlideNavigator({
  deck,
  activeIndex,
  selectedSlideIds,
  onSelectSlide,
  onAddSlide,
  onDuplicateSlides,
  onDeleteSlides,
  onToggleHideSlides,
  onReorderSlides,
  onAddSection,
  onToggleSection,
  onRenameSection,
  onDeleteSection,
}: Props) {
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [overIdx, setOverIdx] = useState<number | null>(null)
  const [menuSlideIdx, setMenuSlideIdx] = useState<number | null>(null)

  const { w: sw, h: sh } = SLIDE_DIMENSIONS[deck.aspect]
  const thumbW = 152
  const thumbScale = thumbW / sw
  const thumbH = Math.round(sh * thumbScale)

  const sectionByStart = new Map(deck.sections.map((s) => [s.startSlideId, s]))
  const rows = deck.slides.reduce<{ slide: SlidesData['slides'][number]; idx: number; section: SlidesData['sections'][number] | undefined; hiddenBySection: boolean }[]>(
    (acc, slide, idx) => {
      const section = sectionByStart.get(slide.id)
      const prevCollapsed = acc.length ? acc[acc.length - 1].hiddenBySection : false
      const hiddenBySection = section ? Boolean(section.collapsed) : prevCollapsed
      acc.push({ slide, idx, section, hiddenBySection })
      return acc
    },
    [],
  )

  return (
    <aside
      aria-label="Slide navigator"
      className="relative flex w-48 shrink-0 flex-col border-r bg-card select-none print:hidden"
      onClick={() => setMenuSlideIdx(null)}
    >
      <div className="flex items-center justify-between border-b px-2.5 py-1.5">
        <span className="text-xs font-medium text-muted-foreground">
          Slides ({deck.slides.length})
        </span>
        <button
          type="button"
          title="New slide"
          aria-label="New slide"
          onClick={() => onAddSlide('titleContent', activeIndex)}
          className="flex size-6 items-center justify-center rounded-md hover:bg-muted"
        >
          <Plus className="size-3.5" />
        </button>
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto p-2">
        {rows.map(({ slide, idx, section, hiddenBySection }) => {
          const isSelected = selectedSlideIds.has(slide.id) || idx === activeIndex
          const hasTransition = Boolean(slide.transition && slide.transition.type !== 'none')
          const commentCount = (slide.comments ?? []).filter((c) => !c.resolved).length

          return (
            <div key={slide.id}>
              {section && (
                <div className="mb-1 flex items-center gap-1 rounded bg-muted/70 px-1.5 py-0.5 text-[11px] font-medium">
                  <button
                    type="button"
                    onClick={() => onToggleSection(section.id)}
                    className="flex items-center text-muted-foreground hover:text-foreground"
                  >
                    {section.collapsed ? <ChevronRight className="size-3" /> : <ChevronDown className="size-3" />}
                  </button>
                  <input
                    aria-label="Section name"
                    value={section.name}
                    onChange={(e) => onRenameSection(section.id, e.target.value)}
                    className="min-w-0 flex-1 bg-transparent text-[11px] font-semibold outline-none"
                  />
                  <button
                    type="button"
                    title="Remove section"
                    onClick={() => onDeleteSection(section.id)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              )}

              {!hiddenBySection && (
                <div
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => {
                    e.preventDefault()
                    setOverIdx(idx)
                  }}
                  onDrop={() => {
                    if (dragIdx !== null && dragIdx !== idx) onReorderSlides(dragIdx, idx)
                    setDragIdx(null)
                    setOverIdx(null)
                  }}
                  onDragEnd={() => {
                    setDragIdx(null)
                    setOverIdx(null)
                  }}
                  onClick={(e) => onSelectSlide(idx, { shift: e.shiftKey, meta: e.metaKey || e.ctrlKey })}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    onSelectSlide(idx)
                    setMenuSlideIdx(idx)
                  }}
                  className={`group relative flex cursor-pointer items-start gap-1.5 rounded-lg p-1 transition ${
                    isSelected ? 'bg-primary/10 ring-1 ring-primary' : 'hover:bg-muted/60'
                  } ${overIdx === idx && dragIdx !== idx ? 'border-t-2 border-primary' : ''}`}
                >
                  <div className="flex w-4 shrink-0 flex-col items-center gap-1 pt-0.5 text-[10px] font-medium text-muted-foreground">
                    <span>{idx + 1}</span>
                    {hasTransition && (
                      <span title={`Transition: ${slide.transition?.type}`}>
                        <Sparkles className="size-2.5 text-amber-500" />
                      </span>
                    )}
                    {commentCount > 0 && (
                      <span title={`${commentCount} comment(s)`}>
                        <MessageSquare className="size-2.5 text-blue-500" />
                      </span>
                    )}
                    {slide.hidden && (
                      <span title="Hidden slide">
                        <EyeOff className="size-2.5 text-muted-foreground" />
                      </span>
                    )}
                  </div>

                  <div
                    className={`relative overflow-hidden rounded border bg-background shadow-xs ${slide.hidden ? 'opacity-45' : ''}`}
                    style={{ width: thumbW, height: thumbH }}
                  >
                    <div
                      className="pointer-events-none"
                      style={{ width: sw, height: sh, transform: `scale(${thumbScale})`, transformOrigin: 'top left' }}
                    >
                      <SlideStage deck={deck} slide={slide} slideIndex={idx} />
                    </div>
                  </div>

                  {menuSlideIdx === idx && (
                    <div
                      className="absolute top-6 left-8 z-40 w-40 rounded-lg border bg-popover p-1 text-xs shadow-lg"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onAddSlide('titleContent', idx)
                          setMenuSlideIdx(null)
                        }}
                        className="flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-muted"
                      >
                        <Plus className="size-3.5" /> New slide after
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDuplicateSlides(selectedSlideIds.size ? selectedSlideIds : new Set([slide.id]))
                          setMenuSlideIdx(null)
                        }}
                        className="flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-muted"
                      >
                        <Copy className="size-3.5" /> Duplicate
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onToggleHideSlides(selectedSlideIds.size ? selectedSlideIds : new Set([slide.id]))
                          setMenuSlideIdx(null)
                        }}
                        className="flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-muted"
                      >
                        <EyeOff className="size-3.5" /> {slide.hidden ? 'Unhide slide' : 'Hide slide'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onAddSection(slide.id)
                          setMenuSlideIdx(null)
                        }}
                        className="flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-muted"
                      >
                        <FolderPlus className="size-3.5" /> Add section here
                      </button>
                      {deck.slides.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteSlides(selectedSlideIds.size ? selectedSlideIds : new Set([slide.id]))
                            setMenuSlideIdx(null)
                          }}
                          className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="size-3.5" /> Delete
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </aside>
  )
}
