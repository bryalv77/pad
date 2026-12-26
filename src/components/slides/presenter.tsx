import {
  ChevronLeft,
  ChevronRight,
  Captions,
  Columns2,
  Eraser,
  Highlighter,
  LayoutGrid,
  Maximize2,
  Pause,
  Pen,
  Play,
  Pointer,
  RotateCcw,
  Save,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { toast } from 'sonner'
import { SlideStage } from '@/components/slides/slide-stage'
import { slideUid } from '@/lib/slides/model'
import { SLIDE_DIMENSIONS, type ElementLink, type Slide, type SlideElement, type SlidesData, type TransitionType } from '@/lib/slides/types'

interface Props {
  deck: SlidesData
  startIndex: number
  initialPresenterView: boolean
  rehearseMode?: boolean
  onSaveTimings?: (timingsBySlideId: Record<string, number>) => void
  onSaveInk?: (inkBySlideId: Record<string, SlideElement[]>) => void
  onExit: () => void
}

type ShowPointerTool = 'none' | 'laser' | 'pen' | 'highlighter'

function transitionClass(type?: TransitionType): string {
  if (!type || type === 'none' || type === 'cut') return ''
  return `slide-trans-${type}`
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

interface SpeechRecognitionLike {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null
  onerror: (() => void) | null
  start: () => void
  stop: () => void
}

export function SlidePresenter({
  deck,
  startIndex,
  initialPresenterView,
  rehearseMode = false,
  onSaveTimings,
  onSaveInk,
  onExit,
}: Props) {
  const showSlides = useMemo(() => {
    const activeCustom = deck.showSettings?.activeCustomShowId
      ? deck.customShows?.find((c) => c.id === deck.showSettings?.activeCustomShowId)
      : null
    if (activeCustom && activeCustom.slideIds.length) {
      return activeCustom.slideIds
        .map((id) => {
          const origIdx = deck.slides.findIndex((s) => s.id === id)
          return origIdx >= 0 ? { slide: deck.slides[origIdx], origIdx } : null
        })
        .filter((x): x is { slide: Slide; origIdx: number } => Boolean(x))
    }
    const visible = deck.slides
      .map((slide, origIdx) => ({ slide, origIdx }))
      .filter(({ slide }) => !slide.hidden)
    return visible.length ? visible : [{ slide: deck.slides[0], origIdx: 0 }]
  }, [deck])

  const initialPos = Math.max(
    0,
    showSlides.findIndex((s) => s.origIdx >= startIndex),
  )

  const [pos, setPos] = useState(initialPos)
  const [animStep, setAnimStep] = useState(0)
  const [transKey, setTransKey] = useState(0)
  const [presenterView, setPresenterView] = useState(initialPresenterView)
  const [screenOverlay, setScreenOverlay] = useState<'none' | 'black' | 'white'>('none')
  const [showGrid, setShowGrid] = useState(false)
  const [notesFontSize, setNotesFontSize] = useState(16)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [slideSec, setSlideSec] = useState(0)
  const [timerPaused, setTimerPaused] = useState(false)
  const [pointerTool, setPointerTool] = useState<ShowPointerTool>('none')
  const [laserPt, setLaserPt] = useState<{ x: number; y: number } | null>(null)
  const [liveInk, setLiveInk] = useState<Record<string, SlideElement[]>>({})
  const [inkStroke, setInkStroke] = useState<[number, number][] | null>(null)
  const [subtitlesOn, setSubtitlesOn] = useState(Boolean(deck.showSettings?.showSubtitles))
  const [subtitleText, setSubtitleText] = useState('')
  const [jumpBuffer, setJumpBuffer] = useState('')
  const [recordedTimings, setRecordedTimings] = useState<Record<string, number>>({})
  const [stageScale, setStageScale] = useState(1)

  const rootRef = useRef<HTMLDivElement>(null)
  const stageBoxRef = useRef<HTMLDivElement>(null)
  const slideCanvasRef = useRef<HTMLDivElement>(null)
  const swipeStartRef = useRef<number | null>(null)

  const current = showSlides[pos] ?? showSlides[0]
  const nextItem = showSlides[pos + 1] ?? null
  const { w: sw, h: sh } = SLIDE_DIMENSIONS[deck.aspect]

  // Count click steps on current slide
  const clickSteps = useMemo(() => {
    const anims = current.slide.animations ?? []
    return anims.filter((a) => a.trigger === 'onClick').length
  }, [current.slide.animations])

  // Compute stage scaling to fit viewport crisply
  useEffect(() => {
    const box = stageBoxRef.current
    if (!box) return
    const update = () => {
      const r = box.getBoundingClientRect()
      const sx = (r.width - 24) / sw
      const sy = (r.height - 24) / sh
      setStageScale(Math.max(0.2, Math.min(2.5, Math.min(sx, sy))))
    }
    update()
    const obs = new ResizeObserver(update)
    obs.observe(box)
    return () => obs.disconnect()
  }, [sw, sh, presenterView])

  // Timer tick
  useEffect(() => {
    if (timerPaused) return
    const id = window.setInterval(() => {
      setElapsedSec((t) => t + 1)
      setSlideSec((t) => t + 1)
    }, 1000)
    return () => window.clearInterval(id)
  }, [timerPaused])

  const goToPos = useCallback(
    (nextPos: number) => {
      if (rehearseMode) {
        setRecordedTimings((prev) => ({
          ...prev,
          [current.slide.id]: Math.max(1, slideSec),
        }))
      }
      const clamped = Math.max(0, Math.min(showSlides.length - 1, nextPos))
      setPos(clamped)
      setAnimStep(0)
      setSlideSec(0)
      setScreenOverlay('none')
      setTransKey((k) => k + 1)
    },
    [current.slide.id, rehearseMode, showSlides.length, slideSec],
  )

  const advance = useCallback(() => {
    if (screenOverlay !== 'none') {
      setScreenOverlay('none')
      return
    }
    if (animStep < clickSteps) {
      setAnimStep((s) => s + 1)
      return
    }
    if (pos < showSlides.length - 1) {
      goToPos(pos + 1)
    } else if (deck.showSettings?.loop || deck.showSettings?.mode === 'kiosk') {
      goToPos(0)
    }
  }, [animStep, clickSteps, deck.showSettings?.loop, deck.showSettings?.mode, goToPos, pos, screenOverlay, showSlides.length])

  const retreat = useCallback(() => {
    if (animStep > 0) {
      setAnimStep((s) => s - 1)
      return
    }
    if (pos > 0) goToPos(pos - 1)
  }, [animStep, goToPos, pos])

  // Auto-advance timer when enabled
  useEffect(() => {
    const autoSec = current.slide.transition?.autoAdvanceSec
    if (!deck.showSettings?.useTimings || !autoSec || autoSec <= 0 || timerPaused) return
    const id = window.setTimeout(() => advance(), autoSec * 1000)
    return () => window.clearTimeout(id)
  }, [advance, current.slide.id, current.slide.transition?.autoAdvanceSec, deck.showSettings?.useTimings, timerPaused])

  // Live Subtitles via Web Speech API
  useEffect(() => {
    if (!subtitlesOn) return
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike
      webkitSpeechRecognition?: new () => SpeechRecognitionLike
    }
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition
    if (!Ctor) return
    const rec = new Ctor()
    rec.continuous = true
    rec.interimResults = true
    rec.lang = navigator.language || 'en-US'
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1]
      if (last?.[0]?.transcript) setSubtitleText(last[0].transcript)
    }
    rec.onerror = () => {}
    try {
      rec.start()
    } catch {
      // Ignore permission or duplicate start errors
    }
    return () => {
      try {
        rec.stop()
      } catch {
        // Ignore
      }
    }
  }, [subtitlesOn])

  const handleExit = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
    }
    if (rehearseMode && onSaveTimings) {
      onSaveTimings({ ...recordedTimings, [current.slide.id]: Math.max(1, slideSec) })
    }
    if (Object.keys(liveInk).length && onSaveInk) {
      onSaveInk(liveInk)
    }
    onExit()
  }, [current.slide.id, liveInk, onExit, onSaveInk, onSaveTimings, recordedTimings, rehearseMode, slideSec])

  const toggleFullscreen = useCallback(() => {
    if (!rootRef.current) return
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    else void rootRef.current.requestFullscreen?.().catch(() => {})
  }, [])

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (showGrid) setShowGrid(false)
        else if (screenOverlay !== 'none') setScreenOverlay('none')
        else handleExit()
        return
      }
      if (/^[0-9]$/.test(e.key)) {
        setJumpBuffer((b) => (b + e.key).slice(-3))
        return
      }
      if (e.key === 'Enter' && jumpBuffer) {
        e.preventDefault()
        const target = Math.max(1, Math.min(showSlides.length, Number(jumpBuffer))) - 1
        setJumpBuffer('')
        goToPos(target)
        return
      }
      const key = e.key.toLowerCase()
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ' || e.key === 'PageDown' || key === 'n' || e.key === 'Enter') {
        e.preventDefault()
        advance()
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'Backspace' || key === 'p') {
        e.preventDefault()
        retreat()
      } else if (e.key === 'Home') {
        e.preventDefault()
        goToPos(0)
      } else if (e.key === 'End') {
        e.preventDefault()
        goToPos(showSlides.length - 1)
      } else if (key === 'b') {
        setScreenOverlay((s) => (s === 'black' ? 'none' : 'black'))
      } else if (key === 'w') {
        setScreenOverlay((s) => (s === 'white' ? 'none' : 'white'))
      } else if (key === 'g') {
        setShowGrid((g) => !g)
      } else if (key === 'l') {
        setPointerTool((t) => (t === 'laser' ? 'none' : 'laser'))
      } else if (key === 'f') {
        toggleFullscreen()
      } else if (key === 'e') {
        setLiveInk((prev) => ({ ...prev, [current.slide.id]: [] }))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [advance, current.slide.id, goToPos, handleExit, jumpBuffer, retreat, screenOverlay, showGrid, showSlides.length, toggleFullscreen])

  // Compute element animation states for current animStep
  const elementAnimState = useMemo(() => {
    const anims = current.slide.animations ?? []
    if (!anims.length) return undefined
    const state: Record<string, { visible: boolean; className?: string; style?: CSSProperties }> = {}

    // Initially hide elements that have an entrance animation
    for (const a of anims) {
      if (a.category === 'entrance' && !state[a.elementId]) {
        state[a.elementId] = { visible: false }
      }
    }

    let step = 0
    for (const a of anims) {
      if (a.trigger === 'onClick') step++
      const reached = step <= animStep
      if (!reached) continue
      const isCurrentStep = step === animStep && step > 0
      if (a.category === 'entrance') {
        state[a.elementId] = {
          visible: true,
          className: isCurrentStep ? `slide-anim-${a.effect}` : undefined,
          style: isCurrentStep ? { animationDuration: `${a.durationMs}ms`, animationDelay: `${a.delayMs}ms` } : undefined,
        }
      } else if (a.category === 'emphasis') {
        state[a.elementId] = {
          visible: true,
          className: isCurrentStep ? `slide-anim-${a.effect}` : undefined,
          style: isCurrentStep ? { animationDuration: `${a.durationMs}ms`, animationDelay: `${a.delayMs}ms` } : undefined,
        }
      } else if (a.category === 'exit') {
        state[a.elementId] = { visible: false }
      }
    }
    return state
  }, [animStep, current.slide.animations])

  const handleLinkActivate = (link: ElementLink) => {
    if (link.kind === 'url' && link.url && /^(https?:|mailto:|tel:)/i.test(link.url)) {
      window.open(link.url, '_blank', 'noopener,noreferrer')
    } else if (link.kind === 'slide' && link.slideIndex !== undefined) {
      const targetPos = showSlides.findIndex((s) => s.origIdx === link.slideIndex)
      if (targetPos >= 0) goToPos(targetPos)
    } else if (link.kind === 'action') {
      if (link.action === 'next') advance()
      else if (link.action === 'prev') retreat()
      else if (link.action === 'first') goToPos(0)
      else if (link.action === 'last') goToPos(showSlides.length - 1)
      else if (link.action === 'end') handleExit()
    }
  }

  const mergedSlide: Slide = useMemo(() => {
    const extraInk = liveInk[current.slide.id]
    if (!extraInk?.length) return current.slide
    return { ...current.slide, elements: [...current.slide.elements, ...extraInk] }
  }, [current.slide, liveInk])

  const handleStagePointerDown = (e: React.PointerEvent) => {
    const rect = slideCanvasRef.current?.getBoundingClientRect()
    if (!rect) return
    if (pointerTool === 'pen' || pointerTool === 'highlighter') {
      e.stopPropagation()
      const sx = (e.clientX - rect.left) / stageScale
      const sy = (e.clientY - rect.top) / stageScale
      const pts: [number, number][] = [[sx, sy]]
      setInkStroke(pts)
      const onMove = (ev: PointerEvent) => {
        pts.push([(ev.clientX - rect.left) / stageScale, (ev.clientY - rect.top) / stageScale])
        setInkStroke([...pts])
      }
      const onUp = () => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        setInkStroke(null)
        if (pts.length < 2) return
        const xs = pts.map((p) => p[0])
        const ys = pts.map((p) => p[1])
        const minX = Math.min(...xs)
        const minY = Math.min(...ys)
        const inkEl: SlideElement = {
          id: slideUid(),
          type: 'ink',
          name: 'Presentation Ink',
          x: Math.round(minX),
          y: Math.round(minY),
          w: Math.max(12, Math.round(Math.max(...xs) - minX)),
          h: Math.max(12, Math.round(Math.max(...ys) - minY)),
          strokeColor: deck.showSettings?.penColor ?? '#ef4444',
          strokeWidth: pointerTool === 'highlighter' ? 16 : 4,
          inkMode: pointerTool,
          points: pts.map(([px, py]) => [Math.round(px - minX), Math.round(py - minY)]),
        }
        setLiveInk((prev) => ({
          ...prev,
          [current.slide.id]: [...(prev[current.slide.id] ?? []), inkEl],
        }))
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      return
    }
    if (pointerTool === 'none') advance()
  }

  const handleStagePointerMove = (e: React.PointerEvent) => {
    if (pointerTool !== 'laser') return
    const rect = slideCanvasRef.current?.getBoundingClientRect()
    if (!rect) return
    setLaserPt({ x: (e.clientX - rect.left) / stageScale, y: (e.clientY - rect.top) / stageScale })
  }

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label="Slide show presentation"
      className="fixed inset-0 z-50 flex flex-col bg-zinc-950 text-zinc-100 select-none"
      onTouchStart={(e) => {
        swipeStartRef.current = e.touches[0]?.clientX ?? null
      }}
      onTouchEnd={(e) => {
        const start = swipeStartRef.current
        const end = e.changedTouches[0]?.clientX
        if (start !== null && end !== undefined) {
          if (start - end > 45) advance()
          else if (end - start > 45) retreat()
        }
        swipeStartRef.current = null
      }}
    >
      {/* Main Presentation / Presenter Split Area */}
      <div className="flex min-h-0 flex-1">
        <div
          ref={stageBoxRef}
          className="relative flex flex-1 items-center justify-center overflow-hidden p-3"
        >
          <div
            ref={slideCanvasRef}
            key={transKey}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerLeave={() => setLaserPt(null)}
            className={`relative overflow-hidden rounded-lg shadow-2xl ${transitionClass(current.slide.transition?.type)}`}
            style={{
              width: sw * stageScale,
              height: sh * stageScale,
              animationDuration: `${current.slide.transition?.durationMs ?? 450}ms`,
              cursor: pointerTool === 'laser' ? 'none' : pointerTool === 'pen' || pointerTool === 'highlighter' ? 'crosshair' : 'pointer',
            }}
          >
            <div style={{ width: sw, height: sh, transform: `scale(${stageScale})`, transformOrigin: 'top left' }}>
              <SlideStage
                deck={deck}
                slide={mergedSlide}
                slideIndex={current.origIdx}
                elementAnimState={elementAnimState}
                onLinkActivate={handleLinkActivate}
              />

              {/* Live stroke preview */}
              {inkStroke && inkStroke.length > 1 && (
                <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${sw} ${sh}`}>
                  <polyline
                    points={inkStroke.map(([x, y]) => `${x},${y}`).join(' ')}
                    fill="none"
                    stroke={deck.showSettings?.penColor ?? '#ef4444'}
                    strokeWidth={pointerTool === 'highlighter' ? 16 : 4}
                    strokeOpacity={pointerTool === 'highlighter' ? 0.42 : 1}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}

              {/* Laser pointer dot */}
              {pointerTool === 'laser' && laserPt && (
                <div
                  className="pointer-events-none absolute z-30 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{
                    left: laserPt.x,
                    top: laserPt.y,
                    backgroundColor: deck.showSettings?.laserColor ?? '#ef4444',
                    boxShadow: `0 0 14px 5px ${deck.showSettings?.laserColor ?? '#ef4444'}`,
                  }}
                />
              )}
            </div>

            {/* Black / White screen overlay */}
            {screenOverlay !== 'none' && (
              <div
                aria-label={`${screenOverlay} screen overlay`}
                className={`absolute inset-0 z-40 ${screenOverlay === 'black' ? 'bg-black' : 'bg-white'}`}
              />
            )}
          </div>

          {/* Live Subtitles Caption Bar */}
          {subtitlesOn && (
            <div className="pointer-events-none absolute bottom-6 left-1/2 max-w-2xl -translate-x-1/2 rounded-lg bg-black/80 px-4 py-2 text-center text-sm text-white shadow-lg">
              {subtitleText || 'Listening for speech…'}
            </div>
          )}

          {/* Slide number jump indicator */}
          {jumpBuffer && (
            <div className="absolute top-4 right-4 rounded-md bg-black/80 px-3 py-1 text-xs font-mono">
              Jump to slide: {jumpBuffer} ↵
            </div>
          )}
        </div>

        {/* Presenter View Right Sidebar */}
        {presenterView && (
          <aside aria-label="Presenter notes panel" className="flex w-80 shrink-0 flex-col border-l border-zinc-800 bg-zinc-900 p-4">
            <div className="mb-3 flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                  {rehearseMode ? 'Rehearse Timings' : 'Elapsed Time'}
                </div>
                <div className="font-mono text-2xl font-bold" data-testid="presenter-timer">
                  {formatClock(elapsedSec)}
                </div>
                {rehearseMode && (
                  <div className="text-[11px] text-amber-400">This slide: {formatClock(slideSec)}</div>
                )}
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  title={timerPaused ? 'Resume timer' : 'Pause timer'}
                  onClick={() => setTimerPaused((p) => !p)}
                  className="rounded bg-zinc-800 p-2 hover:bg-zinc-700"
                >
                  {timerPaused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
                </button>
                <button
                  type="button"
                  title="Reset timer"
                  onClick={() => {
                    setElapsedSec(0)
                    setSlideSec(0)
                  }}
                  className="rounded bg-zinc-800 p-2 hover:bg-zinc-700"
                >
                  <RotateCcw className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Next slide preview */}
            <div className="mb-4">
              <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">Next Slide</div>
              {nextItem ? (
                <div className="overflow-hidden rounded border border-zinc-700 bg-black" style={{ width: 288, height: Math.round((288 / sw) * sh) }}>
                  <div className="pointer-events-none" style={{ width: sw, height: sh, transform: `scale(${288 / sw})`, transformOrigin: 'top left' }}>
                    <SlideStage deck={deck} slide={nextItem.slide} slideIndex={nextItem.origIdx} />
                  </div>
                </div>
              ) : (
                <div className="flex h-24 items-center justify-center rounded border border-zinc-800 text-xs text-zinc-500">
                  End of slide show
                </div>
              )}
            </div>

            {/* Speaker Notes */}
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">Speaker Notes</span>
                <div className="flex gap-1 text-xs">
                  <button type="button" onClick={() => setNotesFontSize((s) => Math.max(12, s - 2))} className="rounded bg-zinc-800 px-1.5 py-0.5 hover:bg-zinc-700">
                    A-
                  </button>
                  <button type="button" onClick={() => setNotesFontSize((s) => Math.min(28, s + 2))} className="rounded bg-zinc-800 px-1.5 py-0.5 hover:bg-zinc-700">
                    A+
                  </button>
                </div>
              </div>
              <div
                className="flex-1 overflow-y-auto whitespace-pre-wrap rounded-lg bg-zinc-950/70 p-3 leading-relaxed text-zinc-200"
                style={{ fontSize: notesFontSize }}
              >
                {current.slide.notes?.trim() || 'No speaker notes for this slide.'}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Floating Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 bg-zinc-900/95 px-4 py-2 text-xs">
        <div className="flex items-center gap-1.5">
          <button type="button" aria-label="Previous slide" disabled={pos === 0 && animStep === 0} onClick={retreat} className="rounded bg-zinc-800 p-1.5 hover:bg-zinc-700 disabled:opacity-35">
            <ChevronLeft className="size-4" />
          </button>
          <span className="min-w-16 text-center font-mono text-zinc-300" data-testid="presenter-counter">
            {pos + 1} / {showSlides.length}
          </span>
          <button type="button" aria-label="Next slide" onClick={advance} className="rounded bg-zinc-800 p-1.5 hover:bg-zinc-700">
            <ChevronRight className="size-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            title="Laser pointer (L)"
            onClick={() => setPointerTool((t) => (t === 'laser' ? 'none' : 'laser'))}
            className={`flex items-center gap-1 rounded px-2 py-1 ${pointerTool === 'laser' ? 'bg-rose-600 text-white' : 'bg-zinc-800 hover:bg-zinc-700'}`}
          >
            <Pointer className="size-3.5" /> Laser
          </button>
          <button
            type="button"
            title="Pen"
            onClick={() => setPointerTool((t) => (t === 'pen' ? 'none' : 'pen'))}
            className={`flex items-center gap-1 rounded px-2 py-1 ${pointerTool === 'pen' ? 'bg-blue-600 text-white' : 'bg-zinc-800 hover:bg-zinc-700'}`}
          >
            <Pen className="size-3.5" /> Pen
          </button>
          <button
            type="button"
            title="Highlighter"
            onClick={() => setPointerTool((t) => (t === 'highlighter' ? 'none' : 'highlighter'))}
            className={`flex items-center gap-1 rounded px-2 py-1 ${pointerTool === 'highlighter' ? 'bg-amber-600 text-white' : 'bg-zinc-800 hover:bg-zinc-700'}`}
          >
            <Highlighter className="size-3.5" />
          </button>
          <button
            type="button"
            title="Clear slide ink (E)"
            onClick={() => setLiveInk((prev) => ({ ...prev, [current.slide.id]: [] }))}
            className="rounded bg-zinc-800 p-1.5 hover:bg-zinc-700"
          >
            <Eraser className="size-3.5" />
          </button>
          <button
            type="button"
            title="Black screen (B)"
            onClick={() => setScreenOverlay((s) => (s === 'black' ? 'none' : 'black'))}
            className={`rounded px-2 py-1 ${screenOverlay === 'black' ? 'bg-white text-black font-semibold' : 'bg-zinc-800 hover:bg-zinc-700'}`}
          >
            Black (B)
          </button>
          <button
            type="button"
            title="White screen (W)"
            onClick={() => setScreenOverlay((s) => (s === 'white' ? 'none' : 'white'))}
            className={`rounded px-2 py-1 ${screenOverlay === 'white' ? 'bg-white text-black font-semibold' : 'bg-zinc-800 hover:bg-zinc-700'}`}
          >
            White (W)
          </button>
          <button
            type="button"
            title="All slides grid (G)"
            onClick={() => setShowGrid((g) => !g)}
            className={`flex items-center gap-1 rounded px-2 py-1 ${showGrid ? 'bg-blue-600 text-white' : 'bg-zinc-800 hover:bg-zinc-700'}`}
          >
            <LayoutGrid className="size-3.5" /> Grid
          </button>
          <button
            type="button"
            title="Toggle Presenter View"
            onClick={() => setPresenterView((v) => !v)}
            className={`flex items-center gap-1 rounded px-2 py-1 ${presenterView ? 'bg-blue-600 text-white' : 'bg-zinc-800 hover:bg-zinc-700'}`}
          >
            <Columns2 className="size-3.5" /> Presenter
          </button>
          <button
            type="button"
            title="Live Subtitles"
            onClick={() => {
              const win = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }
              if (!subtitlesOn && !win.SpeechRecognition && !win.webkitSpeechRecognition) {
                toast.info('Live subtitles require browser Speech Recognition support.')
                return
              }
              setSubtitleText('')
              setSubtitlesOn((v) => !v)
            }}
            className={`flex items-center gap-1 rounded px-2 py-1 ${subtitlesOn ? 'bg-blue-600 text-white' : 'bg-zinc-800 hover:bg-zinc-700'}`}
          >
            <Captions className="size-3.5" /> CC
          </button>
          <button type="button" title="Fullscreen (F)" onClick={toggleFullscreen} className="rounded bg-zinc-800 p-1.5 hover:bg-zinc-700">
            <Maximize2 className="size-3.5" />
          </button>
        </div>

        <button
          type="button"
          aria-label="Exit presentation"
          onClick={handleExit}
          className="flex items-center gap-1 rounded bg-rose-600 px-3 py-1.5 font-medium text-white hover:bg-rose-500"
        >
          {rehearseMode ? <Save className="size-3.5" /> : <X className="size-3.5" />}
          {rehearseMode ? 'Save Timings & Exit' : 'End Show'}
        </button>
      </div>

      {/* All Slides Grid Overlay */}
      {showGrid && (
        <div
          aria-label="All slides jump grid"
          className="absolute inset-0 z-50 flex flex-col bg-zinc-950/95 p-6"
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Jump to Slide</h3>
            <button type="button" onClick={() => setShowGrid(false)} className="rounded bg-zinc-800 px-2.5 py-1 text-xs">
              Close
            </button>
          </div>
          <div className="flex flex-wrap gap-4 overflow-y-auto">
            {showSlides.map((item, idx) => (
              <button
                key={item.slide.id}
                type="button"
                onClick={() => {
                  goToPos(idx)
                  setShowGrid(false)
                }}
                className={`flex flex-col gap-1 rounded-lg border p-1.5 ${idx === pos ? 'border-blue-500 ring-2 ring-blue-500' : 'border-zinc-800 hover:border-zinc-600'}`}
              >
                <div className="overflow-hidden rounded" style={{ width: 220, height: Math.round((220 / sw) * sh) }}>
                  <div className="pointer-events-none" style={{ width: sw, height: sh, transform: `scale(${220 / sw})`, transformOrigin: 'top left' }}>
                    <SlideStage deck={deck} slide={item.slide} slideIndex={item.origIdx} />
                  </div>
                </div>
                <span className="text-xs text-zinc-400">Slide {idx + 1}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
