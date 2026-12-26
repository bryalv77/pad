import { ChevronDown, ChevronUp, Maximize, Minus, Plus, Search, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  ExportPrintModal,
  SetupSlideShowModal,
  SlidesFromOutlineModal,
  SlideSizeModal,
  StarterDecksModal,
  type SlideModalKind,
} from '@/components/slides/dialogs'
import { InspectorPanel, type InspectorTab } from '@/components/slides/inspector-panel'
import { SlidePresenter } from '@/components/slides/presenter'
import { SlidesRibbon } from '@/components/slides/ribbon'
import { SlideCanvas, type DrawTool } from '@/components/slides/slide-canvas'
import { SlideNavigator } from '@/components/slides/slide-navigator'
import { NotesPageView, OutlineView, SlideMasterView, SlideSorterView } from '@/components/slides/views'
import { imageToDataUrl } from '@/lib/image'
import { applyLayoutToSlide, resetSlidePlaceholders } from '@/lib/slides/layouts'
import {
  alignSlideElements,
  applyThemeToDeck,
  createSlide,
  createSlideElement,
  defaultChartSpec,
  findInDeck,
  normalizeSlides,
  replaceInDeck,
  resizeDeckAspect,
  slidesFromOutline,
  slideUid,
  type SlideAlignMode,
} from '@/lib/slides/model'
import { pptxBytesToDeck } from '@/lib/slides/pptx-io'
import { resolveTheme } from '@/lib/slides/themes'
import type {
  AnimationEffect,
  ChartKind,
  ShapePreset,
  Slide,
  SlideBackground,
  SlideElement,
  SlideLayoutId,
  SlidesData,
  SlidesRibbonTab,
  SlidesViewMode,
  SmartArtLayout,
  TransitionType,
} from '@/lib/slides/types'

interface Props {
  slides: SlidesData
  deckName?: string
  onChange: (slides: SlidesData) => void
}

const MAX_HISTORY = 80

export function Slides({ slides, deckName = 'presentation', onChange }: Props) {
  const [deck, setDeck] = useState<SlidesData>(slides)
  const [undoStack, setUndoStack] = useState<SlidesData[]>([])
  const [redoStack, setRedoStack] = useState<SlidesData[]>([])
  const [activeIndex, setActiveIndex] = useState(0)
  const [selectedSlideIds, setSelectedSlideIds] = useState<Set<string>>(() => new Set([slides.slides[0]?.id ?? '']))
  const [selectedElIds, setSelectedElIds] = useState<Set<string>>(new Set())
  const [clipboardEls, setClipboardEls] = useState<SlideElement[]>([])
  const [ribbonTab, setRibbonTab] = useState<SlidesRibbonTab>('home')
  const [viewMode, setViewMode] = useState<SlidesViewMode>('normal')
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('format')
  const [modal, setModal] = useState<SlideModalKind>('none')
  const [zoom, setZoom] = useState(0) // 0 = fit
  const [notesOpen, setNotesOpen] = useState(true)
  const [drawTool, setDrawTool] = useState<DrawTool>('select')
  const [drawColor, setDrawColor] = useState('#ef4444')
  const [drawWidth, setDrawWidth] = useState(4)
  const [findOpen, setFindOpen] = useState(false)
  const [findQuery, setFindQuery] = useState('')
  const [replaceText, setReplaceText] = useState('')
  const [matchCase, setMatchCase] = useState(false)
  const [findIdx, setFindIdx] = useState(0)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; elementId: string | null } | null>(null)
  const [presenting, setPresenting] = useState<{ startIndex: number; presenterView: boolean; rehearse: boolean } | null>(null)

  const imageInputRef = useRef<HTMLInputElement>(null)
  const bgImageInputRef = useRef<HTMLInputElement>(null)
  const pptxInputRef = useRef<HTMLInputElement>(null)
  const quickInsertSlotRef = useRef<string | null>(null)

  const [prevPropSlides, setPrevPropSlides] = useState(slides)
  if (slides !== prevPropSlides) {
    setPrevPropSlides(slides)
    setDeck(slides)
  }

  const deckRef = useRef(deck)
  useEffect(() => {
    deckRef.current = deck
  }, [deck])

  const safeIndex = Math.max(0, Math.min(deck.slides.length - 1, activeIndex))
  const currentSlide = deck.slides[safeIndex] ?? deck.slides[0]
  const theme = useMemo(() => resolveTheme(deck.themeId, deck.variantIdx, deck.customTheme), [deck.themeId, deck.variantIdx, deck.customTheme])

  const commit = useCallback(
    (next: SlidesData) => {
      setUndoStack((s) => [...s.slice(-(MAX_HISTORY - 1)), deckRef.current])
      setRedoStack([])
      setDeck(next)
      onChange(next)
    },
    [onChange],
  )

  const handleUndo = useCallback(() => {
    if (!undoStack.length) return
    const prev = undoStack[undoStack.length - 1]
    setUndoStack((s) => s.slice(0, -1))
    setRedoStack((r) => [...r, deckRef.current])
    setDeck(prev)
    onChange(prev)
  }, [onChange, undoStack])

  const handleRedo = useCallback(() => {
    if (!redoStack.length) return
    const next = redoStack[redoStack.length - 1]
    setRedoStack((s) => s.slice(0, -1))
    setUndoStack((u) => [...u, deckRef.current])
    setDeck(next)
    onChange(next)
  }, [onChange, redoStack])

  const updateCurrentSlide = useCallback(
    (updater: (slide: Slide) => Slide) => {
      const cur = deckRef.current
      const idx = Math.max(0, Math.min(cur.slides.length - 1, safeIndex))
      const nextSlides = cur.slides.map((s, i) => (i === idx ? updater(s) : s))
      commit({ ...cur, slides: nextSlides })
    },
    [commit, safeIndex],
  )

  const selectedElements = useMemo(
    () => currentSlide.elements.filter((el) => selectedElIds.has(el.id)),
    [currentSlide.elements, selectedElIds],
  )

  const searchMatches = useMemo(
    () => (findOpen && findQuery ? findInDeck(deck, findQuery, matchCase) : []),
    [deck, findOpen, findQuery, matchCase],
  )

  const matchedIdsOnCurrentSlide = useMemo(() => {
    const ids = new Set<string>()
    for (const m of searchMatches) {
      if (m.slideId === currentSlide.id && m.elementId) ids.add(m.elementId)
    }
    return ids
  }, [currentSlide.id, searchMatches])

  const handleSelectSlide = useCallback(
    (index: number, opts?: { shift?: boolean; meta?: boolean }) => {
      const target = deck.slides[index]
      if (!target) return
      setActiveIndex(index)
      setSelectedElIds(new Set())
      if (opts?.shift) {
        const lo = Math.min(safeIndex, index)
        const hi = Math.max(safeIndex, index)
        setSelectedSlideIds(new Set(deck.slides.slice(lo, hi + 1).map((s) => s.id)))
      } else if (opts?.meta) {
        const next = new Set(selectedSlideIds)
        if (next.has(target.id) && next.size > 1) next.delete(target.id)
        else next.add(target.id)
        setSelectedSlideIds(next)
      } else {
        setSelectedSlideIds(new Set([target.id]))
      }
    },
    [deck.slides, safeIndex, selectedSlideIds],
  )

  const handleAddSlide = useCallback(
    (layout: SlideLayoutId = 'titleContent', afterIndex = safeIndex) => {
      const fresh = createSlide(layout, deck.aspect, theme)
      const insertAt = Math.min(deck.slides.length, afterIndex + 1)
      const nextSlides = [...deck.slides.slice(0, insertAt), fresh, ...deck.slides.slice(insertAt)]
      commit({ ...deck, slides: nextSlides })
      setActiveIndex(insertAt)
      setSelectedSlideIds(new Set([fresh.id]))
      setSelectedElIds(new Set())
    },
    [commit, deck, safeIndex, theme],
  )

  const handleDuplicateSlides = useCallback(
    (ids: ReadonlySet<string>) => {
      const targetIds = ids.size ? ids : new Set([currentSlide.id])
      const nextSlides: Slide[] = []
      const createdIds: string[] = []
      let lastIdx = safeIndex
      deck.slides.forEach((s) => {
        nextSlides.push(s)
        if (targetIds.has(s.id)) {
          const clone: Slide = {
            ...structuredClone(s),
            id: slideUid(),
            elements: s.elements.map((e) => ({ ...structuredClone(e), id: slideUid() })),
          }
          createdIds.push(clone.id)
          nextSlides.push(clone)
          lastIdx = nextSlides.length - 1
        }
      })
      commit({ ...deck, slides: nextSlides })
      setActiveIndex(lastIdx)
      setSelectedSlideIds(new Set(createdIds))
    },
    [commit, currentSlide.id, deck, safeIndex],
  )

  const handleDeleteSlides = useCallback(
    (ids: ReadonlySet<string>) => {
      const remaining = deck.slides.filter((s) => !ids.has(s.id))
      if (!remaining.length) {
        toast.info('A presentation needs at least one slide.')
        return
      }
      const remainingIds = new Set(remaining.map((s) => s.id))
      const nextSections = deck.sections.filter((sec) => remainingIds.has(sec.startSlideId))
      const nextShows = (deck.customShows ?? []).map((cs) => ({
        ...cs,
        slideIds: cs.slideIds.filter((id) => remainingIds.has(id)),
      }))
      commit({ ...deck, slides: remaining, sections: nextSections, customShows: nextShows })
      const nextIdx = Math.min(safeIndex, remaining.length - 1)
      setActiveIndex(nextIdx)
      setSelectedSlideIds(new Set([remaining[nextIdx].id]))
      setSelectedElIds(new Set())
    },
    [commit, deck, safeIndex],
  )

  const handleToggleHideSlides = useCallback(
    (ids: ReadonlySet<string>) => {
      const targetIds = ids.size ? ids : new Set([currentSlide.id])
      commit({
        ...deck,
        slides: deck.slides.map((s) => (targetIds.has(s.id) ? { ...s, hidden: !s.hidden } : s)),
      })
    },
    [commit, currentSlide.id, deck],
  )

  const handleReorderSlides = useCallback(
    (from: number, to: number) => {
      if (from === to) return
      const nextSlides = [...deck.slides]
      const [moved] = nextSlides.splice(from, 1)
      nextSlides.splice(to, 0, moved)
      commit({ ...deck, slides: nextSlides })
      setActiveIndex(to)
    },
    [commit, deck],
  )

  const insertElement = useCallback(
    (el: SlideElement, replaceSlotId?: string | null) => {
      updateCurrentSlide((s) => {
        if (replaceSlotId) {
          const slot = s.elements.find((e) => e.id === replaceSlotId)
          if (slot) {
            const fitted: SlideElement = {
              ...el,
              x: slot.x,
              y: slot.y,
              w: slot.w,
              h: slot.h,
              placeholder: slot.placeholder,
            }
            return { ...s, elements: s.elements.map((e) => (e.id === replaceSlotId ? fitted : e)) }
          }
        }
        return { ...s, elements: [...s.elements, el] }
      })
      setSelectedElIds(new Set([el.id]))
      setDrawTool('select')
    },
    [updateCurrentSlide],
  )

  const updateSelectedElements = useCallback(
    (patch: Partial<SlideElement>) => {
      if (!selectedElIds.size) return
      updateCurrentSlide((s) => ({
        ...s,
        elements: s.elements.map((e) => (selectedElIds.has(e.id) && !e.locked ? { ...e, ...patch } : e)),
      }))
    },
    [selectedElIds, updateCurrentSlide],
  )

  const deleteSelectedElements = useCallback(() => {
    if (!selectedElIds.size) return
    const removable = new Set(
      currentSlide.elements.filter((e) => selectedElIds.has(e.id) && !e.locked).map((e) => e.id),
    )
    if (!removable.size) return
    updateCurrentSlide((s) => ({
      ...s,
      elements: s.elements.filter((e) => !removable.has(e.id)),
      animations: (s.animations ?? []).filter((a) => !removable.has(a.elementId)),
    }))
    setSelectedElIds(new Set())
  }, [currentSlide.elements, selectedElIds, updateCurrentSlide])

  const duplicateSelectedElements = useCallback(() => {
    if (!selectedElements.length) return
    const clones = selectedElements.map((el) => ({
      ...structuredClone(el),
      id: slideUid(),
      placeholder: undefined,
      locked: false,
      x: el.x + 24,
      y: el.y + 24,
    }))
    updateCurrentSlide((s) => ({ ...s, elements: [...s.elements, ...clones] }))
    setSelectedElIds(new Set(clones.map((c) => c.id)))
  }, [selectedElements, updateCurrentSlide])

  const handleImportImageFiles = useCallback(
    async (files: File[], replaceSlotId?: string | null) => {
      for (const file of files) {
        if (file.name.toLowerCase().endsWith('.pptx')) {
          try {
            const imported = pptxBytesToDeck(new Uint8Array(await file.arrayBuffer()))
            commit(imported)
            setActiveIndex(0)
            setSelectedSlideIds(new Set([imported.slides[0]?.id ?? '']))
            setSelectedElIds(new Set())
            toast.success(`Imported ${file.name} (${imported.slides.length} slides)`)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not import .pptx file.')
          }
          continue
        }
        if (file.name.toLowerCase().endsWith('.json')) {
          try {
            const parsed = normalizeSlides(await file.text())
            commit(parsed)
            setActiveIndex(0)
            toast.success(`Imported ${file.name}`)
          } catch {
            toast.error('Invalid slides JSON file.')
          }
          continue
        }
        if (!file.type.startsWith('image/')) continue
        try {
          const src = await imageToDataUrl(file)
          const el = createSlideElement('image', deck.aspect, theme, {
            src,
            name: file.name,
            altText: file.name.replace(/\.[^.]+$/, ''),
          })
          insertElement(el, replaceSlotId)
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Could not add image.')
        }
      }
    },
    [commit, deck.aspect, insertElement, theme],
  )

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (presenting) return
      const target = e.target as HTMLElement | null
      const inInput = Boolean(
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable),
      )
      const mod = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()

      if (mod && key === 'f') {
        e.preventDefault()
        setFindOpen(true)
        return
      }
      if (mod && key === 'h') {
        e.preventDefault()
        setFindOpen(true)
        return
      }
      if (inInput) return

      if (e.key === 'Escape') {
        setContextMenu(null)
        if (modal !== 'none') setModal('none')
        else if (findOpen) setFindOpen(false)
        else if (drawTool !== 'select') setDrawTool('select')
        else setSelectedElIds(new Set())
        return
      }
      if (mod && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) handleRedo()
        else handleUndo()
        return
      }
      if (mod && key === 'y') {
        e.preventDefault()
        handleRedo()
        return
      }
      if (mod && key === 'd') {
        e.preventDefault()
        if (e.shiftKey || !selectedElIds.size) handleDuplicateSlides(selectedSlideIds)
        else duplicateSelectedElements()
        return
      }
      if (mod && key === 'a') {
        e.preventDefault()
        setSelectedElIds(new Set(currentSlide.elements.map((el) => el.id)))
        return
      }
      if (mod && key === 'c' && selectedElements.length) {
        setClipboardEls(structuredClone(selectedElements))
        return
      }
      if (mod && key === 'v' && clipboardEls.length) {
        e.preventDefault()
        const clones = clipboardEls.map((el) => ({
          ...structuredClone(el),
          id: slideUid(),
          placeholder: undefined,
          x: el.x + 20,
          y: el.y + 20,
        }))
        updateCurrentSlide((s) => ({ ...s, elements: [...s.elements, ...clones] }))
        setSelectedElIds(new Set(clones.map((c) => c.id)))
        return
      }
      if (mod && key === '0') {
        e.preventDefault()
        setZoom(0)
        return
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElIds.size) {
        e.preventDefault()
        deleteSelectedElements()
        return
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && selectedElIds.size) {
        e.preventDefault()
        const step = e.shiftKey ? 16 : 4
        const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0
        const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0
        updateCurrentSlide((s) => ({
          ...s,
          elements: s.elements.map((el) =>
            selectedElIds.has(el.id) && !el.locked ? { ...el, x: el.x + dx, y: el.y + dy } : el,
          ),
        }))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    clipboardEls,
    currentSlide.elements,
    deleteSelectedElements,
    drawTool,
    duplicateSelectedElements,
    findOpen,
    handleDuplicateSlides,
    handleRedo,
    handleUndo,
    modal,
    presenting,
    selectedElIds,
    selectedElements,
    selectedSlideIds,
    updateCurrentSlide,
  ])

  // Convert selected ink strokes to a clean rectangle/ellipse shape
  const handleConvertInkToShape = () => {
    const inks = currentSlide.elements.filter((e) => e.type === 'ink' && (!selectedElIds.size || selectedElIds.has(e.id)))
    if (!inks.length) {
      toast.info('Draw an ink stroke first to convert it to a shape.')
      return
    }
    const target = inks[inks.length - 1]
    const aspect = target.w / Math.max(1, target.h)
    const preset: ShapePreset = aspect > 0.75 && aspect < 1.35 ? 'ellipse' : 'roundRect'
    const converted = createSlideElement('shape', deck.aspect, theme, {
      x: target.x,
      y: target.y,
      w: Math.max(60, target.w),
      h: Math.max(40, target.h),
      shape: preset,
      fill: 'transparent',
      strokeColor: target.strokeColor || theme.accents[0],
      strokeWidth: Math.max(2, target.strokeWidth ?? 3),
    })
    updateCurrentSlide((s) => ({
      ...s,
      elements: s.elements.map((e) => (e.id === target.id ? converted : e)),
    }))
    setSelectedElIds(new Set([converted.id]))
    toast.success(`Converted ink to ${preset === 'ellipse' ? 'circle/oval' : 'rounded rectangle'}`)
  }

  return (
    <div
      className="relative flex flex-1 flex-col overflow-hidden bg-background"
      data-testid="slides-root"
      onClick={() => contextMenu && setContextMenu(null)}
    >
      {/* Hidden file inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleImportImageFiles(Array.from(e.target.files), quickInsertSlotRef.current)
            quickInsertSlotRef.current = null
          }
          e.target.value = ''
        }}
      />
      <input
        ref={bgImageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          try {
            const src = await imageToDataUrl(f)
            updateCurrentSlide((s) => ({ ...s, background: { kind: 'image', imageSrc: src } }))
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not set background image.')
          }
        }}
      />
      <input
        ref={pptxInputRef}
        type="file"
        accept=".pptx,.json"
        hidden
        onChange={(e) => {
          if (e.target.files?.length) void handleImportImageFiles(Array.from(e.target.files))
          e.target.value = ''
        }}
      />

      {/* Tabbed Ribbon */}
      <SlidesRibbon
        tab={ribbonTab}
        view={viewMode}
        deck={deck}
        slide={currentSlide}
        selectedElements={selectedElements}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        drawTool={drawTool}
        drawColor={drawColor}
        drawWidth={drawWidth}
        inspectorTab={inspectorTab}
        onTabChange={setRibbonTab}
        onViewChange={setViewMode}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onAddSlide={(layout) => handleAddSlide(layout, safeIndex)}
        onChangeLayout={(layout) =>
          updateCurrentSlide((s) => applyLayoutToSlide(s, layout, deck.aspect, theme, slideUid))
        }
        onResetLayout={() =>
          updateCurrentSlide((s) => resetSlidePlaceholders(s, deck.aspect, theme, slideUid))
        }
        onDuplicateSlide={() => handleDuplicateSlides(selectedSlideIds)}
        onToggleHideSlide={() => handleToggleHideSlides(selectedSlideIds)}
        onInsertText={() => insertElement(createSlideElement('text', deck.aspect, theme))}
        onInsertShape={(preset) =>
          insertElement(createSlideElement('shape', deck.aspect, theme, { shape: preset }))
        }
        onInsertLine={() => insertElement(createSlideElement('line', deck.aspect, theme))}
        onPickImage={() => {
          quickInsertSlotRef.current = null
          imageInputRef.current?.click()
        }}
        onInsertTable={() => insertElement(createSlideElement('table', deck.aspect, theme))}
        onInsertChart={(kind: ChartKind) =>
          insertElement(createSlideElement('chart', deck.aspect, theme, { chart: defaultChartSpec(kind, theme) }))
        }
        onInsertSmartArt={(layout: SmartArtLayout) =>
          insertElement(
            createSlideElement('smartart', deck.aspect, theme, {
              smartart: {
                layout,
                items: [
                  { id: slideUid(), title: 'Step 1', detail: 'Key highlight' },
                  { id: slideUid(), title: 'Step 2', detail: 'Core action' },
                  { id: slideUid(), title: 'Step 3', detail: 'Expected outcome' },
                ],
              },
            }),
          )
        }
        onInsertEquation={() => insertElement(createSlideElement('equation', deck.aspect, theme))}
        onInsertAction={() => insertElement(createSlideElement('action', deck.aspect, theme))}
        onUpdateSelected={updateSelectedElements}
        onAlign={(mode: SlideAlignMode) =>
          updateCurrentSlide((s) => ({
            ...s,
            elements: alignSlideElements(s.elements, selectedElIds, mode, deck.aspect),
          }))
        }
        onBringForward={() =>
          updateCurrentSlide((s) => ({
            ...s,
            elements: [
              ...s.elements.filter((e) => !selectedElIds.has(e.id)),
              ...s.elements.filter((e) => selectedElIds.has(e.id)),
            ],
          }))
        }
        onSendBackward={() =>
          updateCurrentSlide((s) => ({
            ...s,
            elements: [
              ...s.elements.filter((e) => selectedElIds.has(e.id)),
              ...s.elements.filter((e) => !selectedElIds.has(e.id)),
            ],
          }))
        }
        onGroupToggle={() => {
          const hasGroup = selectedElements.some((i) => i.groupId)
          if (hasGroup) {
            const gids = new Set(selectedElements.map((i) => i.groupId).filter(Boolean))
            updateCurrentSlide((s) => ({
              ...s,
              elements: s.elements.map((e) => (e.groupId && gids.has(e.groupId) ? { ...e, groupId: undefined } : e)),
            }))
          } else if (selectedElements.length >= 2) {
            const gid = slideUid()
            updateCurrentSlide((s) => ({
              ...s,
              elements: s.elements.map((e) => (selectedElIds.has(e.id) ? { ...e, groupId: gid } : e)),
            }))
          }
        }}
        onApplyTheme={(themeId, variantIdx) => commit(applyThemeToDeck(deck, themeId, variantIdx))}
        onSetTransition={(type: TransitionType, durationMs = 450, direction, autoAdvanceSec) =>
          updateCurrentSlide((s) => ({
            ...s,
            transition: type === 'none' ? undefined : { type, durationMs, direction, autoAdvanceSec },
          }))
        }
        onApplyTransitionAll={() => {
          const tr = currentSlide.transition
          commit({ ...deck, slides: deck.slides.map((s) => ({ ...s, transition: tr ? { ...tr } : undefined })) })
          toast.success('Applied transition to all slides')
        }}
        onAddAnimation={(effect: AnimationEffect) => {
          if (!selectedElements.length) return
          const target = selectedElements[0]
          const category = effect.endsWith('Out') || effect === 'disappear' ? 'exit' : ['pulse', 'grow', 'spin', 'shake'].includes(effect) ? 'emphasis' : 'entrance'
          updateCurrentSlide((s) => ({
            ...s,
            animations: [
              ...(s.animations ?? []),
              { id: slideUid(), elementId: target.id, category, effect, trigger: 'onClick', durationMs: 500, delayMs: 0 },
            ],
          }))
          setInspectorTab('animations')
        }}
        onPreviewSlide={() => setPresenting({ startIndex: safeIndex, presenterView: false, rehearse: false })}
        onDrawToolChange={setDrawTool}
        onDrawColorChange={setDrawColor}
        onDrawWidthChange={setDrawWidth}
        onConvertInkToShape={handleConvertInkToShape}
        onClearInk={() =>
          updateCurrentSlide((s) => ({ ...s, elements: s.elements.filter((e) => e.type !== 'ink') }))
        }
        onStartShow={({ fromStart, presenterView, rehearse }) =>
          setPresenting({ startIndex: fromStart ? 0 : safeIndex, presenterView, rehearse: Boolean(rehearse) })
        }
        onOpenModal={(m) => setModal(m)}
        onToggleFind={() => setFindOpen((o) => !o)}
        onSelectInspector={setInspectorTab}
        onToggleGrid={(key) =>
          commit({
            ...deck,
            grid: {
              visible: deck.grid?.visible ?? false,
              snap: deck.grid?.snap ?? true,
              guides: deck.grid?.guides ?? true,
              rulers: deck.grid?.rulers ?? false,
              size: deck.grid?.size ?? 20,
              [key]: !(deck.grid?.[key] ?? (key === 'snap' || key === 'guides')),
            },
          })
        }
        onImportPptx={() => pptxInputRef.current?.click()}
      />

      {/* Find & Replace Bar */}
      {findOpen && (
        <div
          aria-label="Find and replace in slides"
          className="flex flex-wrap items-center gap-2 border-b bg-muted/50 px-3 py-1.5 text-xs print:hidden"
        >
          <Search className="size-3.5 text-muted-foreground" />
          <input
            aria-label="Find in slides"
            autoFocus
            value={findQuery}
            onChange={(e) => {
              setFindQuery(e.target.value)
              setFindIdx(0)
            }}
            placeholder="Find across all slides..."
            className="h-7 w-44 rounded border bg-background px-2 outline-none focus:ring-1 focus:ring-ring"
          />
          <input
            aria-label="Replace with"
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="Replace with..."
            className="h-7 w-40 rounded border bg-background px-2 outline-none focus:ring-1 focus:ring-ring"
          />
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} />
            Aa
          </label>
          <span className="text-muted-foreground">
            {searchMatches.length ? `${(findIdx % searchMatches.length) + 1}/${searchMatches.length}` : '0 matches'}
          </span>
          <button
            type="button"
            disabled={!searchMatches.length}
            onClick={() => {
              const next = (findIdx + 1) % searchMatches.length
              setFindIdx(next)
              const m = searchMatches[next]
              if (m) {
                setActiveIndex(m.slideIndex)
                if (m.elementId) setSelectedElIds(new Set([m.elementId]))
              }
            }}
            className="rounded border bg-background px-2 py-1 hover:bg-muted disabled:opacity-40"
          >
            Next
          </button>
          <button
            type="button"
            disabled={!searchMatches.length}
            onClick={() => {
              const m = searchMatches[findIdx % searchMatches.length]
              if (!m) return
              const res = replaceInDeck(deck, findQuery, replaceText, matchCase, m)
              if (res.count) commit(res.deck)
            }}
            className="rounded border bg-background px-2 py-1 hover:bg-muted disabled:opacity-40"
          >
            Replace
          </button>
          <button
            type="button"
            disabled={!searchMatches.length}
            onClick={() => {
              const res = replaceInDeck(deck, findQuery, replaceText, matchCase)
              if (res.count) {
                commit(res.deck)
                toast.success(`Replaced ${res.count} occurrence(s)`)
              }
            }}
            className="rounded bg-primary px-2 py-1 font-medium text-primary-foreground disabled:opacity-40"
          >
            Replace All
          </button>
          <button type="button" aria-label="Close find bar" onClick={() => setFindOpen(false)} className="ml-auto rounded p-1 hover:bg-muted">
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Main Editor Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {viewMode === 'normal' && (
          <SlideNavigator
            deck={deck}
            activeIndex={safeIndex}
            selectedSlideIds={selectedSlideIds}
            onSelectSlide={handleSelectSlide}
            onAddSlide={handleAddSlide}
            onDuplicateSlides={handleDuplicateSlides}
            onDeleteSlides={handleDeleteSlides}
            onToggleHideSlides={handleToggleHideSlides}
            onReorderSlides={handleReorderSlides}
            onAddSection={(startSlideId) =>
              commit({
                ...deck,
                sections: [
                  ...deck.sections.filter((s) => s.startSlideId !== startSlideId),
                  { id: slideUid(), name: `Section ${deck.sections.length + 1}`, startSlideId },
                ],
              })
            }
            onToggleSection={(sectionId) =>
              commit({
                ...deck,
                sections: deck.sections.map((s) => (s.id === sectionId ? { ...s, collapsed: !s.collapsed } : s)),
              })
            }
            onRenameSection={(sectionId, name) =>
              commit({
                ...deck,
                sections: deck.sections.map((s) => (s.id === sectionId ? { ...s, name } : s)),
              })
            }
            onDeleteSection={(sectionId) =>
              commit({ ...deck, sections: deck.sections.filter((s) => s.id !== sectionId) })
            }
          />
        )}

        {/* Center view area */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {viewMode === 'normal' && (
            <>
              <SlideCanvas
                deck={deck}
                slide={currentSlide}
                slideIndex={safeIndex}
                zoom={zoom}
                selectedIds={selectedElIds}
                matchedIds={matchedIdsOnCurrentSlide}
                drawTool={drawTool}
                drawColor={drawColor}
                drawWidth={drawWidth}
                onSelectIds={setSelectedElIds}
                onUpdateElements={(updater) =>
                  updateCurrentSlide((s) => ({ ...s, elements: updater(s.elements) }))
                }
                onQuickInsert={(slotId, kind) => {
                  if (kind === 'image') {
                    quickInsertSlotRef.current = slotId
                    imageInputRef.current?.click()
                  } else if (kind === 'table') {
                    insertElement(createSlideElement('table', deck.aspect, theme), slotId)
                  } else if (kind === 'chart') {
                    insertElement(createSlideElement('chart', deck.aspect, theme), slotId)
                  } else if (kind === 'smartart') {
                    insertElement(createSlideElement('smartart', deck.aspect, theme), slotId)
                  }
                }}
                onContextMenu={(e, elId) => setContextMenu({ x: e.clientX, y: e.clientY, elementId: elId })}
                onDropFiles={(files) => void handleImportImageFiles(Array.from(files))}
              />

              {/* Collapsible Speaker Notes Drawer */}
              <div className="border-t bg-card print:hidden">
                <button
                  type="button"
                  onClick={() => setNotesOpen((o) => !o)}
                  className="flex w-full items-center justify-between px-3 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted/50"
                >
                  <span>Speaker Notes (Slide {safeIndex + 1})</span>
                  {notesOpen ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
                </button>
                {notesOpen && (
                  <textarea
                    aria-label="Speaker notes"
                    value={currentSlide.notes ?? ''}
                    onChange={(e) => updateCurrentSlide((s) => ({ ...s, notes: e.target.value }))}
                    rows={2}
                    placeholder="Add speaker notes (shown in Presenter View and exported to .pptx)..."
                    className="w-full resize-none border-t bg-background px-3 py-1.5 text-xs outline-none focus:bg-card"
                  />
                )}
              </div>
            </>
          )}

          {viewMode === 'outline' && (
            <OutlineView
              deck={deck}
              activeIndex={safeIndex}
              onSelectSlide={(idx) => setActiveIndex(idx)}
              onUpdateSlideText={(slideId, elId, text) =>
                commit({
                  ...deck,
                  slides: deck.slides.map((s) =>
                    s.id === slideId
                      ? { ...s, elements: s.elements.map((e) => (e.id === elId ? { ...e, text } : e)) }
                      : s,
                  ),
                })
              }
              onAddSlide={() => handleAddSlide('titleContent', deck.slides.length - 1)}
            />
          )}

          {viewMode === 'sorter' && (
            <SlideSorterView
              deck={deck}
              activeIndex={safeIndex}
              onSelectSlide={(idx) => setActiveIndex(idx)}
              onOpenSlide={(idx) => {
                setActiveIndex(idx)
                setViewMode('normal')
              }}
              onReorderSlides={handleReorderSlides}
              onDeleteSlide={(id) => handleDeleteSlides(new Set([id]))}
            />
          )}

          {viewMode === 'notes' && (
            <NotesPageView
              deck={deck}
              activeIndex={safeIndex}
              onChangeNotes={(notes) => updateCurrentSlide((s) => ({ ...s, notes }))}
            />
          )}

          {viewMode === 'master' && (
            <SlideMasterView
              deck={deck}
              onUpdateMaster={(patch) => commit({ ...deck, master: { ...deck.master, ...patch } })}
              onUpdateCustomFonts={(headingFont, bodyFont) =>
                commit({ ...deck, customTheme: { ...deck.customTheme, headingFont, bodyFont } })
              }
              onClose={() => setViewMode('normal')}
            />
          )}
        </div>

        {/* Right Contextual Inspector */}
        {viewMode === 'normal' && (
          <InspectorPanel
            tab={inspectorTab}
            deck={deck}
            slide={currentSlide}
            slideIndex={safeIndex}
            selectedElements={selectedElements}
            onClose={() => setInspectorTab('none')}
            onSelectTab={setInspectorTab}
            onUpdateSelected={updateSelectedElements}
            onUpdateElementById={(id, updater) =>
              updateCurrentSlide((s) => ({ ...s, elements: s.elements.map((e) => (e.id === id ? updater(e) : e)) }))
            }
            onReorderElement={(id, dir) =>
              updateCurrentSlide((s) => {
                const idx = s.elements.findIndex((e) => e.id === id)
                if (idx < 0) return s
                const target = dir === 'up' ? idx - 1 : idx + 1
                if (target < 0 || target >= s.elements.length) return s
                const next = [...s.elements]
                ;[next[idx], next[target]] = [next[target], next[idx]]
                return { ...s, elements: next }
              })
            }
            onSelectElementIds={setSelectedElIds}
            onUpdateBackground={(bg: SlideBackground | undefined, applyAll) => {
              if (applyAll) {
                commit({ ...deck, slides: deck.slides.map((s) => ({ ...s, background: bg ? { ...bg } : undefined })) })
                toast.success('Background applied to all slides')
              } else {
                updateCurrentSlide((s) => ({ ...s, background: bg }))
              }
            }}
            onToggleHideGraphics={() =>
              updateCurrentSlide((s) => ({ ...s, hideMasterGraphics: !s.hideMasterGraphics }))
            }
            onPickBackgroundImage={() => bgImageInputRef.current?.click()}
            onUpdateAnimations={(anims) => updateCurrentSlide((s) => ({ ...s, animations: anims }))}
            onPreviewAnimations={() => setPresenting({ startIndex: safeIndex, presenterView: false, rehearse: false })}
            onAddComment={(text) =>
              updateCurrentSlide((s) => ({
                ...s,
                comments: [...(s.comments ?? []), { id: slideUid(), author: 'You', text, createdAt: Date.now() }],
              }))
            }
            onReplyComment={(cid, text) =>
              updateCurrentSlide((s) => ({
                ...s,
                comments: (s.comments ?? []).map((c) =>
                  c.id === cid
                    ? { ...c, replies: [...(c.replies ?? []), { id: slideUid(), author: 'You', text, createdAt: Date.now() }] }
                    : c,
                ),
              }))
            }
            onToggleResolveComment={(cid) =>
              updateCurrentSlide((s) => ({
                ...s,
                comments: (s.comments ?? []).map((c) => (c.id === cid ? { ...c, resolved: !c.resolved } : c)),
              }))
            }
            onDeleteComment={(cid) =>
              updateCurrentSlide((s) => ({ ...s, comments: (s.comments ?? []).filter((c) => c.id !== cid) }))
            }
            onJumpToSlide={(idx, elId) => {
              setActiveIndex(idx)
              if (elId) setSelectedElIds(new Set([elId]))
            }}
            onQuickFixAccessibility={(issueId, sIdx, elId) => {
              if (issueId.startsWith('title-')) {
                const titleEl = createSlideElement('text', deck.aspect, theme, {
                  x: 56,
                  y: 36,
                  w: 840,
                  h: 72,
                  placeholder: 'title',
                  text: `Slide ${sIdx + 1}`,
                  fontSize: 34,
                  bold: true,
                })
                commit({
                  ...deck,
                  slides: deck.slides.map((s, i) => (i === sIdx ? { ...s, elements: [titleEl, ...s.elements] } : s)),
                })
              } else if (issueId.startsWith('alt-') && elId) {
                commit({
                  ...deck,
                  slides: deck.slides.map((s, i) =>
                    i === sIdx
                      ? { ...s, elements: s.elements.map((e) => (e.id === elId ? { ...e, altText: e.name || 'Slide visual' } : e)) }
                      : s,
                  ),
                })
              } else if (issueId.startsWith('size-') && elId) {
                commit({
                  ...deck,
                  slides: deck.slides.map((s, i) =>
                    i === sIdx
                      ? { ...s, elements: s.elements.map((e) => (e.id === elId ? { ...e, fontSize: 14 } : e)) }
                      : s,
                  ),
                })
              }
            }}
          />
        )}
      </div>

      {/* Bottom Status Bar (View Switcher & Zoom) */}
      <div className="flex items-center justify-between border-t bg-card px-3 py-1 text-[11px] text-muted-foreground print:hidden">
        <div className="flex items-center gap-3">
          <span>Slide {safeIndex + 1} of {deck.slides.length}</span>
          <span>{theme.name}</span>
          <span>{deck.aspect}</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5">
            {(['normal', 'outline', 'sorter', 'notes'] as SlidesViewMode[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setViewMode(v)}
                className={`rounded px-1.5 py-0.5 capitalize ${viewMode === v ? 'bg-muted font-semibold text-foreground' : 'hover:bg-muted/60'}`}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="h-3.5 w-px bg-border" />
          <div className="flex items-center gap-1">
            <button type="button" title="Zoom out" onClick={() => setZoom((z) => Math.max(0.25, (z || 1) - 0.15))} className="rounded p-0.5 hover:bg-muted">
              <Minus className="size-3" />
            </button>
            <button type="button" title="Fit to window" onClick={() => setZoom(0)} className="min-w-10 text-center hover:text-foreground">
              {zoom === 0 ? 'Fit' : `${Math.round(zoom * 100)}%`}
            </button>
            <button type="button" title="Zoom in" onClick={() => setZoom((z) => Math.min(4, (z || 1) + 0.15))} className="rounded p-0.5 hover:bg-muted">
              <Plus className="size-3" />
            </button>
            <button type="button" title="Fit slide" onClick={() => setZoom(0)} className="rounded p-0.5 hover:bg-muted">
              <Maximize className="size-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Canvas Right-Click Context Menu */}
      {contextMenu && (
        <div
          className="fixed z-50 w-44 rounded-lg border bg-popover p-1 text-xs shadow-xl"
          style={{ left: Math.min(contextMenu.x, window.innerWidth - 190), top: Math.min(contextMenu.y, window.innerHeight - 220) }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.elementId ? (
            <>
              <button type="button" onClick={() => { setClipboardEls(structuredClone(selectedElements)); setContextMenu(null) }} className="block w-full rounded px-2 py-1.5 text-left hover:bg-muted">
                Copy
              </button>
              <button type="button" onClick={() => { duplicateSelectedElements(); setContextMenu(null) }} className="block w-full rounded px-2 py-1.5 text-left hover:bg-muted">
                Duplicate
              </button>
              <button type="button" onClick={() => { setInspectorTab('format'); setContextMenu(null) }} className="block w-full rounded px-2 py-1.5 text-left hover:bg-muted">
                Format Object
              </button>
              <button type="button" onClick={() => { setInspectorTab('animations'); setContextMenu(null) }} className="block w-full rounded px-2 py-1.5 text-left hover:bg-muted">
                Animate
              </button>
              <button type="button" onClick={() => { deleteSelectedElements(); setContextMenu(null) }} className="block w-full rounded px-2 py-1.5 text-left text-destructive hover:bg-destructive/10">
                Delete
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => { insertElement(createSlideElement('text', deck.aspect, theme)); setContextMenu(null) }} className="block w-full rounded px-2 py-1.5 text-left hover:bg-muted">
                Add Text Box
              </button>
              <button type="button" onClick={() => { setInspectorTab('background'); setContextMenu(null) }} className="block w-full rounded px-2 py-1.5 text-left hover:bg-muted">
                Format Background
              </button>
              <button type="button" onClick={() => { handleAddSlide('titleContent', safeIndex); setContextMenu(null) }} className="block w-full rounded px-2 py-1.5 text-left hover:bg-muted">
                New Slide
              </button>
            </>
          )}
        </div>
      )}

      {/* Modals */}
      {modal === 'starter' && (
        <StarterDecksModal
          aspect={deck.aspect}
          onChoose={(fresh) => {
            commit(fresh)
            setActiveIndex(0)
            setSelectedSlideIds(new Set([fresh.slides[0]?.id ?? '']))
            setSelectedElIds(new Set())
            toast.success('Loaded starter deck')
          }}
          onClose={() => setModal('none')}
        />
      )}
      {modal === 'outline' && (
        <SlidesFromOutlineModal
          onImport={(text, replace) => {
            const created = slidesFromOutline(text, deck.aspect, theme)
            const nextSlides = replace ? created : [...deck.slides, ...created]
            commit({ ...deck, slides: nextSlides })
            setActiveIndex(replace ? 0 : deck.slides.length)
            toast.success(`Generated ${created.length} slide(s) from outline`)
          }}
          onClose={() => setModal('none')}
        />
      )}
      {modal === 'export' && (
        <ExportPrintModal
          deck={deck}
          activeIndex={safeIndex}
          deckName={deckName}
          onClose={() => setModal('none')}
        />
      )}
      {modal === 'slideSize' && (
        <SlideSizeModal
          aspect={deck.aspect}
          onSelect={(aspect) => {
            commit(resizeDeckAspect(deck, aspect))
            toast.success(`Slide size changed to ${aspect}`)
          }}
          onClose={() => setModal('none')}
        />
      )}
      {modal === 'setupShow' && (
        <SetupSlideShowModal
          deck={deck}
          onSave={(showSettings, customShows) => {
            commit({ ...deck, showSettings, customShows })
            toast.success('Slide show settings saved')
          }}
          onClose={() => setModal('none')}
        />
      )}

      {/* Fullscreen Presenter Mode */}
      {presenting && (
        <SlidePresenter
          deck={deck}
          startIndex={presenting.startIndex}
          initialPresenterView={presenting.presenterView}
          rehearseMode={presenting.rehearse}
          onSaveTimings={(timings) => {
            commit({
              ...deck,
              showSettings: { ...deck.showSettings, useTimings: true },
              slides: deck.slides.map((s) =>
                timings[s.id]
                  ? { ...s, transition: { type: s.transition?.type ?? 'fade', durationMs: s.transition?.durationMs ?? 450, autoAdvanceSec: timings[s.id] } }
                  : s,
              ),
            })
            toast.success('Rehearsed timings saved to slides')
          }}
          onSaveInk={(inkBySlide) => {
            commit({
              ...deck,
              slides: deck.slides.map((s) =>
                inkBySlide[s.id]?.length ? { ...s, elements: [...s.elements, ...inkBySlide[s.id]] } : s,
              ),
            })
          }}
          onExit={() => setPresenting(null)}
        />
      )}
    </div>
  )
}

export default Slides
