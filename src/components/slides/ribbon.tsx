import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BarChart3,
  Bold,
  Copy,
  Download,
  Eraser,
  EyeOff,
  FilePlus2,
  Grid3X3,
  Group,
  Highlighter,
  ImagePlus,
  Italic,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  List,
  ListOrdered,
  MessageSquare,
  Minus,
  MousePointer2,
  Network,
  Palette,
  Pen,
  Pencil,
  Play,
  Presentation,
  Redo2,
  RotateCcw,
  Ruler,
  Search,
  Settings,
  Shapes,
  ShieldCheck,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  Strikethrough,
  Table as TableIcon,
  Type,
  Underline,
  Undo2,
  Ungroup,
  Upload,
} from 'lucide-react'
import { useState } from 'react'
import type { InspectorTab } from '@/components/slides/inspector-panel'
import type { DrawTool } from '@/components/slides/slide-canvas'
import { SLIDE_LAYOUTS } from '@/lib/slides/layouts'
import { SLIDE_SHAPES } from '@/lib/slides/shapes'
import { ANIMATION_CATALOG, SLIDE_THEMES, TRANSITION_CATALOG } from '@/lib/slides/themes'
import {
  SLIDE_FONTS,
  type AnimationEffect,
  type ChartKind,
  type ShapePreset,
  type Slide,
  type SlideElement,
  type SlideFontFamily,
  type SlideLayoutId,
  type SlidesData,
  type SlidesRibbonTab,
  type SlidesViewMode,
  type SmartArtLayout,
  type TransitionType,
} from '@/lib/slides/types'
import type { SlideAlignMode } from '@/lib/slides/model'

interface Props {
  tab: SlidesRibbonTab
  view: SlidesViewMode
  deck: SlidesData
  slide: Slide
  selectedElements: SlideElement[]
  canUndo: boolean
  canRedo: boolean
  drawTool: DrawTool
  drawColor: string
  drawWidth: number
  inspectorTab: InspectorTab
  onTabChange: (tab: SlidesRibbonTab) => void
  onViewChange: (view: SlidesViewMode) => void
  onUndo: () => void
  onRedo: () => void
  onAddSlide: (layout: SlideLayoutId) => void
  onChangeLayout: (layout: SlideLayoutId) => void
  onResetLayout: () => void
  onDuplicateSlide: () => void
  onToggleHideSlide: () => void
  onInsertText: () => void
  onInsertShape: (preset: ShapePreset) => void
  onInsertLine: () => void
  onPickImage: () => void
  onInsertTable: () => void
  onInsertChart: (kind: ChartKind) => void
  onInsertSmartArt: (layout: SmartArtLayout) => void
  onInsertEquation: () => void
  onInsertAction: () => void
  onUpdateSelected: (patch: Partial<SlideElement>) => void
  onAlign: (mode: SlideAlignMode) => void
  onBringForward: () => void
  onSendBackward: () => void
  onGroupToggle: () => void
  onApplyTheme: (themeId: string, variantIdx: number) => void
  onSetTransition: (type: TransitionType, durationMs?: number, direction?: 'left' | 'right' | 'up' | 'down', autoAdvanceSec?: number) => void
  onApplyTransitionAll: () => void
  onAddAnimation: (effect: AnimationEffect) => void
  onPreviewSlide: () => void
  onDrawToolChange: (tool: DrawTool) => void
  onDrawColorChange: (color: string) => void
  onDrawWidthChange: (w: number) => void
  onConvertInkToShape: () => void
  onClearInk: () => void
  onStartShow: (opts: { fromStart: boolean; presenterView: boolean; rehearse?: boolean }) => void
  onOpenModal: (modal: 'starter' | 'outline' | 'export' | 'setupShow' | 'slideSize') => void
  onToggleFind: () => void
  onSelectInspector: (tab: InspectorTab) => void
  onToggleGrid: (key: 'visible' | 'snap' | 'guides' | 'rulers') => void
  onImportPptx: () => void
}

const TABS: { id: SlidesRibbonTab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'insert', label: 'Insert' },
  { id: 'design', label: 'Design' },
  { id: 'transitions', label: 'Transitions' },
  { id: 'animations', label: 'Animations' },
  { id: 'draw', label: 'Draw' },
  { id: 'slideshow', label: 'Slide Show' },
  { id: 'review', label: 'Review' },
  { id: 'view', label: 'View' },
]

const DRAW_COLORS = ['#ef4444', '#2563eb', '#16a34a', '#eab308', '#9333ea', '#0f172a', '#ffffff']

export function SlidesRibbon(props: Props) {
  const {
    tab,
    view,
    deck,
    slide,
    selectedElements,
    canUndo,
    canRedo,
    drawTool,
    drawColor,
    drawWidth,
    inspectorTab,
  } = props
  const [openMenu, setOpenMenu] = useState<'none' | 'newSlide' | 'layout' | 'shapes' | 'charts' | 'smartart' | 'align'>('none')
  const el = selectedElements[0] ?? null
  const currentTheme = SLIDE_THEMES.find((t) => t.id === deck.themeId) ?? SLIDE_THEMES[0]

  const toggleMenu = (m: typeof openMenu) => setOpenMenu((cur) => (cur === m ? 'none' : m))

  return (
    <div className="relative z-30 border-b bg-card print:hidden" onMouseLeave={() => setOpenMenu('none')}>
      {/* Top tab strip + quick actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-2 py-1">
        <div className="flex flex-wrap items-center gap-0.5">
          <button
            type="button"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            disabled={!canUndo}
            onClick={props.onUndo}
            className="flex size-7 items-center justify-center rounded hover:bg-muted disabled:opacity-35"
          >
            <Undo2 className="size-3.5" />
          </button>
          <button
            type="button"
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            disabled={!canRedo}
            onClick={props.onRedo}
            className="flex size-7 items-center justify-center rounded hover:bg-muted disabled:opacity-35"
          >
            <Redo2 className="size-3.5" />
          </button>
          <div className="mx-1 h-4 w-px bg-border" />
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => props.onTabChange(t.id)}
              className={`rounded-md px-2 py-1 text-xs font-medium transition ${
                tab === t.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={props.onImportPptx}
            className="flex h-7 items-center gap-1 rounded-md border px-2 text-xs hover:bg-muted"
          >
            <Upload className="size-3.5" /> Import .pptx
          </button>
          <button
            type="button"
            onClick={() => props.onOpenModal('export')}
            className="flex h-7 items-center gap-1 rounded-md border px-2 text-xs hover:bg-muted"
          >
            <Download className="size-3.5" /> Export
          </button>
          <button
            type="button"
            onClick={() => props.onStartShow({ fromStart: false, presenterView: false })}
            className="flex h-7 items-center gap-1 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:opacity-90"
          >
            <Play className="size-3.5" /> Present
          </button>
        </div>
      </div>

      {/* Contextual ribbon body */}
      <div className="flex min-h-10 flex-wrap items-center gap-1.5 px-2.5 py-1.5 text-xs">
        {/* HOME TAB */}
        {tab === 'home' && (
          <>
            <div className="relative">
              <button
                type="button"
                onClick={() => toggleMenu('newSlide')}
                className="flex h-7 items-center gap-1 rounded-md border bg-background px-2 font-medium hover:bg-muted"
              >
                <FilePlus2 className="size-3.5" /> New Slide ▾
              </button>
              {openMenu === 'newSlide' && (
                <div className="absolute top-8 left-0 z-50 grid w-80 grid-cols-3 gap-1.5 rounded-xl border bg-popover p-2 shadow-xl">
                  {SLIDE_LAYOUTS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => {
                        props.onAddSlide(l.id)
                        setOpenMenu('none')
                      }}
                      className="rounded-lg border p-2 text-left hover:border-primary hover:bg-muted/60"
                    >
                      <div className="text-[11px] font-semibold">{l.name}</div>
                      <div className="mt-0.5 line-clamp-2 text-[10px] text-muted-foreground">{l.description}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => toggleMenu('layout')}
                className="flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted"
              >
                <LayoutTemplate className="size-3.5" /> Layout ▾
              </button>
              {openMenu === 'layout' && (
                <div className="absolute top-8 left-0 z-50 grid w-72 grid-cols-2 gap-1 rounded-xl border bg-popover p-2 shadow-xl">
                  {SLIDE_LAYOUTS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => {
                        props.onChangeLayout(l.id)
                        setOpenMenu('none')
                      }}
                      className={`rounded-md px-2 py-1.5 text-left text-[11px] hover:bg-muted ${
                        slide.layout === l.id ? 'bg-primary/10 font-semibold text-primary' : ''
                      }`}
                    >
                      {l.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button type="button" title="Reset placeholders to layout" onClick={props.onResetLayout} className="flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted">
              <RotateCcw className="size-3.5" /> Reset
            </button>
            <button type="button" title="Duplicate slide" onClick={props.onDuplicateSlide} className="flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted">
              <Copy className="size-3.5" />
            </button>

            <div className="mx-0.5 h-5 w-px bg-border" />

            <button type="button" onClick={props.onInsertText} className="flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted">
              <Type className="size-3.5" /> Text
            </button>
            <button type="button" onClick={() => props.onInsertShape('roundRect')} className="flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted">
              <Shapes className="size-3.5" /> Shape
            </button>
            <button type="button" onClick={props.onPickImage} className="flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted">
              <ImagePlus className="size-3.5" /> Picture
            </button>

            <div className="mx-0.5 h-5 w-px bg-border" />

            {/* Typography controls */}
            <select
              aria-label="Font family"
              disabled={!el}
              value={el?.fontFamily ?? 'Geist'}
              onChange={(e) => props.onUpdateSelected({ fontFamily: e.target.value as SlideFontFamily })}
              className="h-7 rounded border bg-background px-1.5 text-xs disabled:opacity-40"
            >
              {SLIDE_FONTS.map((f) => (
                <option key={f.id} value={f.id}>{f.label}</option>
              ))}
            </select>
            <input
              type="number"
              aria-label="Font size"
              disabled={!el}
              min={8}
              max={160}
              value={el?.fontSize ?? 20}
              onChange={(e) => props.onUpdateSelected({ fontSize: Number(e.target.value) || 20 })}
              className="h-7 w-14 rounded border bg-background px-1.5 text-xs disabled:opacity-40"
            />
            <button
              type="button"
              aria-label="Bold"
              disabled={!el}
              onClick={() => props.onUpdateSelected({ bold: !el?.bold })}
              className={`flex size-7 items-center justify-center rounded hover:bg-muted disabled:opacity-40 ${el?.bold ? 'bg-muted font-bold' : ''}`}
            >
              <Bold className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label="Italic"
              disabled={!el}
              onClick={() => props.onUpdateSelected({ italic: !el?.italic })}
              className={`flex size-7 items-center justify-center rounded hover:bg-muted disabled:opacity-40 ${el?.italic ? 'bg-muted' : ''}`}
            >
              <Italic className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label="Underline"
              disabled={!el}
              onClick={() => props.onUpdateSelected({ underline: !el?.underline })}
              className={`flex size-7 items-center justify-center rounded hover:bg-muted disabled:opacity-40 ${el?.underline ? 'bg-muted' : ''}`}
            >
              <Underline className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label="Strikethrough"
              disabled={!el}
              onClick={() => props.onUpdateSelected({ strike: !el?.strike })}
              className={`flex size-7 items-center justify-center rounded hover:bg-muted disabled:opacity-40 ${el?.strike ? 'bg-muted' : ''}`}
            >
              <Strikethrough className="size-3.5" />
            </button>
            <input
              type="color"
              aria-label="Text color"
              disabled={!el}
              value={el?.textColor && el.textColor.startsWith('#') ? el.textColor : '#0f172a'}
              onChange={(e) => props.onUpdateSelected({ textColor: e.target.value })}
              className="size-6 cursor-pointer rounded border disabled:opacity-40"
            />

            <div className="mx-0.5 h-5 w-px bg-border" />

            <button type="button" aria-label="Align left" disabled={!el} onClick={() => props.onUpdateSelected({ textAlign: 'left' })} className={`flex size-7 items-center justify-center rounded hover:bg-muted disabled:opacity-40 ${el?.textAlign === 'left' ? 'bg-muted' : ''}`}>
              <AlignLeft className="size-3.5" />
            </button>
            <button type="button" aria-label="Align center" disabled={!el} onClick={() => props.onUpdateSelected({ textAlign: 'center' })} className={`flex size-7 items-center justify-center rounded hover:bg-muted disabled:opacity-40 ${el?.textAlign === 'center' ? 'bg-muted' : ''}`}>
              <AlignCenter className="size-3.5" />
            </button>
            <button type="button" aria-label="Align right" disabled={!el} onClick={() => props.onUpdateSelected({ textAlign: 'right' })} className={`flex size-7 items-center justify-center rounded hover:bg-muted disabled:opacity-40 ${el?.textAlign === 'right' ? 'bg-muted' : ''}`}>
              <AlignRight className="size-3.5" />
            </button>
            <button type="button" aria-label="Bullet list" disabled={!el} onClick={() => props.onUpdateSelected({ listStyle: el?.listStyle === 'bullet' ? 'none' : 'bullet' })} className={`flex size-7 items-center justify-center rounded hover:bg-muted disabled:opacity-40 ${el?.listStyle === 'bullet' ? 'bg-muted' : ''}`}>
              <List className="size-3.5" />
            </button>
            <button type="button" aria-label="Numbered list" disabled={!el} onClick={() => props.onUpdateSelected({ listStyle: el?.listStyle === 'number' ? 'none' : 'number' })} className={`flex size-7 items-center justify-center rounded hover:bg-muted disabled:opacity-40 ${el?.listStyle === 'number' ? 'bg-muted' : ''}`}>
              <ListOrdered className="size-3.5" />
            </button>

            <div className="mx-0.5 h-5 w-px bg-border" />

            {/* Arrange */}
            <div className="relative">
              <button
                type="button"
                disabled={!selectedElements.length}
                onClick={() => toggleMenu('align')}
                className="flex h-7 items-center gap-1 rounded px-2 hover:bg-muted disabled:opacity-40"
              >
                <Layers className="size-3.5" /> Arrange ▾
              </button>
              {openMenu === 'align' && (
                <div className="absolute top-8 right-0 z-50 w-44 rounded-xl border bg-popover p-1.5 shadow-xl">
                  {(
                    [
                      ['left', 'Align Left'],
                      ['center', 'Align Center'],
                      ['right', 'Align Right'],
                      ['top', 'Align Top'],
                      ['middle', 'Align Middle'],
                      ['bottom', 'Align Bottom'],
                      ['distributeH', 'Distribute Horizontally'],
                      ['distributeV', 'Distribute Vertically'],
                    ] as [SlideAlignMode, string][]
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        props.onAlign(m)
                        setOpenMenu('none')
                      }}
                      className="block w-full rounded px-2 py-1 text-left text-[11px] hover:bg-muted"
                    >
                      {label}
                    </button>
                  ))}
                  <div className="my-1 border-t" />
                  <button type="button" onClick={() => { props.onBringForward(); setOpenMenu('none') }} className="block w-full rounded px-2 py-1 text-left text-[11px] hover:bg-muted">
                    Bring to Front
                  </button>
                  <button type="button" onClick={() => { props.onSendBackward(); setOpenMenu('none') }} className="block w-full rounded px-2 py-1 text-left text-[11px] hover:bg-muted">
                    Send to Back
                  </button>
                </div>
              )}
            </div>

            {selectedElements.length >= 2 && (
              <button type="button" onClick={props.onGroupToggle} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-muted">
                {selectedElements.some((i) => i.groupId) ? <Ungroup className="size-3.5" /> : <Group className="size-3.5" />}
                {selectedElements.some((i) => i.groupId) ? 'Ungroup' : 'Group'}
              </button>
            )}

            <button type="button" onClick={props.onToggleFind} className="ml-auto flex h-7 items-center gap-1 rounded px-2 hover:bg-muted">
              <Search className="size-3.5" /> Find
            </button>
            <button
              type="button"
              onClick={() => props.onSelectInspector(inspectorTab === 'format' ? 'none' : 'format')}
              className={`flex h-7 items-center gap-1 rounded px-2 hover:bg-muted ${inspectorTab !== 'none' ? 'bg-muted font-medium' : ''}`}
            >
              <SlidersHorizontal className="size-3.5" /> Format
            </button>
          </>
        )}

        {/* INSERT TAB */}
        {tab === 'insert' && (
          <>
            <button type="button" onClick={props.onInsertText} className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
              <Type className="size-3.5" /> Text Box
            </button>

            <div className="relative">
              <button type="button" onClick={() => toggleMenu('shapes')} className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
                <Shapes className="size-3.5" /> Shapes (22) ▾
              </button>
              {openMenu === 'shapes' && (
                <div className="absolute top-8 left-0 z-50 grid w-80 grid-cols-4 gap-1 rounded-xl border bg-popover p-2 shadow-xl">
                  {SLIDE_SHAPES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      title={s.label}
                      onClick={() => {
                        props.onInsertShape(s.id)
                        setOpenMenu('none')
                      }}
                      className="flex flex-col items-center gap-1 rounded-lg p-1.5 hover:bg-muted"
                    >
                      <svg className="size-6" viewBox="0 0 100 100">
                        <path d={s.path()} fill="currentColor" fillOpacity={0.2} stroke="currentColor" strokeWidth={5} />
                      </svg>
                      <span className="max-w-full truncate text-[10px]">{s.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button type="button" onClick={props.onInsertLine} className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
              <Minus className="size-3.5" /> Line / Arrow
            </button>
            <button type="button" onClick={props.onPickImage} className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
              <ImagePlus className="size-3.5" /> Picture
            </button>
            <button type="button" onClick={props.onInsertTable} className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
              <TableIcon className="size-3.5" /> Table
            </button>

            <div className="relative">
              <button type="button" onClick={() => toggleMenu('charts')} className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
                <BarChart3 className="size-3.5" /> Chart ▾
              </button>
              {openMenu === 'charts' && (
                <div className="absolute top-8 left-0 z-50 w-40 rounded-xl border bg-popover p-1 shadow-xl">
                  {(['column', 'bar', 'line', 'area', 'pie', 'donut', 'scatter'] as ChartKind[]).map((ck) => (
                    <button
                      key={ck}
                      type="button"
                      onClick={() => {
                        props.onInsertChart(ck)
                        setOpenMenu('none')
                      }}
                      className="block w-full rounded px-2 py-1 text-left capitalize hover:bg-muted"
                    >
                      {ck} chart
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <button type="button" onClick={() => toggleMenu('smartart')} className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
                <Network className="size-3.5" /> SmartArt ▾
              </button>
              {openMenu === 'smartart' && (
                <div className="absolute top-8 left-0 z-50 w-44 rounded-xl border bg-popover p-1 shadow-xl">
                  {(['process', 'chevron', 'list', 'cycle', 'hierarchy', 'pyramid', 'matrix', 'timeline'] as SmartArtLayout[]).map((sa) => (
                    <button
                      key={sa}
                      type="button"
                      onClick={() => {
                        props.onInsertSmartArt(sa)
                        setOpenMenu('none')
                      }}
                      className="block w-full rounded px-2 py-1 text-left capitalize hover:bg-muted"
                    >
                      {sa}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button type="button" onClick={props.onInsertEquation} className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
              <Sigma className="size-3.5" /> Equation
            </button>
            <button type="button" onClick={props.onInsertAction} className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
              <Play className="size-3.5" /> Action Button
            </button>

            <div className="mx-0.5 h-5 w-px bg-border" />

            <button type="button" onClick={() => props.onOpenModal('starter')} className="flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted">
              <Sparkles className="size-3.5" /> Starter Decks
            </button>
            <button type="button" onClick={() => props.onOpenModal('outline')} className="flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted">
              <FilePlus2 className="size-3.5" /> Slides from Outline
            </button>
          </>
        )}

        {/* DESIGN TAB */}
        {tab === 'design' && (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {SLIDE_THEMES.map((t) => {
                const v = t.variants[0]
                const active = deck.themeId === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => props.onApplyTheme(t.id, 0)}
                    className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition ${
                      active ? 'border-primary ring-1 ring-primary' : 'hover:border-foreground/30'
                    }`}
                    style={{ backgroundColor: v.bg, color: v.text }}
                  >
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: v.accents[0] }} />
                    <span className="font-medium">{t.name}</span>
                  </button>
                )
              })}
            </div>

            <div className="mx-1 h-5 w-px bg-border" />

            <div className="flex items-center gap-1">
              <span className="text-[11px] text-muted-foreground">Variants:</span>
              {currentTheme.variants.map((v, idx) => (
                <button
                  key={v.name}
                  type="button"
                  title={v.name}
                  onClick={() => props.onApplyTheme(currentTheme.id, idx)}
                  className={`flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] ${
                    deck.variantIdx === idx ? 'border-primary ring-1 ring-primary' : ''
                  }`}
                  style={{ backgroundColor: v.bg, color: v.text }}
                >
                  <span className="size-2 rounded-full" style={{ backgroundColor: v.accents[0] }} />
                  {v.name.split(' ')[0]}
                </button>
              ))}
            </div>

            <div className="ml-auto flex items-center gap-1.5">
              <button type="button" onClick={() => props.onOpenModal('slideSize')} className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
                Slide Size ({deck.aspect})
              </button>
              <button type="button" onClick={() => props.onSelectInspector('background')} className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
                <Palette className="size-3.5" /> Format Background
              </button>
            </div>
          </>
        )}

        {/* TRANSITIONS TAB */}
        {tab === 'transitions' && (
          <>
            <div className="flex flex-wrap items-center gap-1">
              {TRANSITION_CATALOG.map((tr) => {
                const active = (slide.transition?.type ?? 'none') === tr.id
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => props.onSetTransition(tr.id, slide.transition?.durationMs ?? 450, slide.transition?.direction ?? 'left', slide.transition?.autoAdvanceSec)}
                    className={`rounded-md border px-2 py-1 text-[11px] ${
                      active ? 'border-primary bg-primary/10 font-semibold text-primary' : 'hover:bg-muted'
                    }`}
                  >
                    {tr.label}
                  </button>
                )
              })}
            </div>
            <div className="mx-1 h-5 w-px bg-border" />
            <label className="flex items-center gap-1 text-[11px]">
              Duration
              <input
                type="number"
                step={0.1}
                min={0.1}
                max={3}
                value={((slide.transition?.durationMs ?? 450) / 1000).toFixed(1)}
                onChange={(e) =>
                  props.onSetTransition(
                    slide.transition?.type ?? 'fade',
                    Math.round((Number(e.target.value) || 0.45) * 1000),
                    slide.transition?.direction,
                    slide.transition?.autoAdvanceSec,
                  )
                }
                className="w-14 rounded border bg-background px-1.5 py-0.5"
              />
              s
            </label>
            <label className="flex items-center gap-1 text-[11px]">
              Auto (s)
              <input
                type="number"
                min={0}
                max={300}
                value={slide.transition?.autoAdvanceSec ?? 0}
                onChange={(e) =>
                  props.onSetTransition(
                    slide.transition?.type ?? 'fade',
                    slide.transition?.durationMs ?? 450,
                    slide.transition?.direction,
                    Number(e.target.value) || undefined,
                  )
                }
                className="w-14 rounded border bg-background px-1.5 py-0.5"
              />
            </label>
            <button type="button" onClick={props.onApplyTransitionAll} className="rounded-md border px-2 py-1 hover:bg-muted">
              Apply to All
            </button>
          </>
        )}

        {/* ANIMATIONS TAB */}
        {tab === 'animations' && (
          <>
            <span className="text-[11px] text-muted-foreground">
              {el ? `Animate "${el.name || el.type}":` : 'Select an object to add animation:'}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {ANIMATION_CATALOG.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  disabled={!el}
                  onClick={() => props.onAddAnimation(a.id)}
                  className={`rounded-md border px-2 py-1 text-[11px] hover:bg-muted disabled:opacity-40 ${
                    a.category === 'entrance'
                      ? 'border-emerald-500/40'
                      : a.category === 'emphasis'
                        ? 'border-amber-500/40'
                        : 'border-rose-500/40'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
            <div className="ml-auto flex items-center gap-1.5">
              <button type="button" onClick={props.onPreviewSlide} className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
                <Play className="size-3.5" /> Preview
              </button>
              <button type="button" onClick={() => props.onSelectInspector('animations')} className="flex h-7 items-center gap-1 rounded-md bg-primary px-2.5 font-medium text-primary-foreground">
                Animation Pane ({(slide.animations ?? []).length})
              </button>
            </div>
          </>
        )}

        {/* DRAW TAB */}
        {tab === 'draw' && (
          <>
            {(
              [
                ['select', 'Select', MousePointer2],
                ['pen', 'Pen', Pen],
                ['highlighter', 'Highlighter', Highlighter],
                ['pencil', 'Pencil', Pencil],
                ['eraser', 'Eraser', Eraser],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => props.onDrawToolChange(id)}
                className={`flex h-7 items-center gap-1 rounded-md border px-2 ${
                  drawTool === id ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted'
                }`}
              >
                <Icon className="size-3.5" /> {label}
              </button>
            ))}
            <div className="mx-1 h-5 w-px bg-border" />
            <div className="flex items-center gap-1">
              {DRAW_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Ink color ${c}`}
                  onClick={() => props.onDrawColorChange(c)}
                  className={`size-5 rounded-full border ${drawColor === c ? 'ring-2 ring-primary ring-offset-1' : ''}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <label className="flex items-center gap-1.5 text-[11px]">
              Width
              <input
                type="range"
                min={1}
                max={12}
                value={drawWidth}
                onChange={(e) => props.onDrawWidthChange(Number(e.target.value))}
                className="w-20"
              />
            </label>
            <button type="button" onClick={props.onConvertInkToShape} className="rounded-md border px-2 py-1 hover:bg-muted">
              Ink to Shape
            </button>
            <button type="button" onClick={props.onClearInk} className="rounded-md border px-2 py-1 text-destructive hover:bg-destructive/10">
              Clear Slide Ink
            </button>
          </>
        )}

        {/* SLIDE SHOW TAB */}
        {tab === 'slideshow' && (
          <>
            <button
              type="button"
              onClick={() => props.onStartShow({ fromStart: true, presenterView: false })}
              className="flex h-7 items-center gap-1 rounded-md bg-primary px-2.5 font-medium text-primary-foreground"
            >
              <Play className="size-3.5" /> From Beginning
            </button>
            <button
              type="button"
              onClick={() => props.onStartShow({ fromStart: false, presenterView: false })}
              className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted"
            >
              <Presentation className="size-3.5" /> From Current Slide
            </button>
            <button
              type="button"
              onClick={() => props.onStartShow({ fromStart: false, presenterView: true })}
              className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted"
            >
              Presenter View
            </button>
            <button
              type="button"
              onClick={() => props.onStartShow({ fromStart: true, presenterView: true, rehearse: true })}
              className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted"
            >
              Rehearse Timings
            </button>
            <button
              type="button"
              onClick={() => props.onOpenModal('setupShow')}
              className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted"
            >
              <Settings className="size-3.5" /> Set Up Show & Custom Shows
            </button>
            <button
              type="button"
              onClick={props.onToggleHideSlide}
              className={`flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted ${slide.hidden ? 'bg-muted font-medium' : ''}`}
            >
              <EyeOff className="size-3.5" /> {slide.hidden ? 'Unhide Slide' : 'Hide Slide'}
            </button>
          </>
        )}

        {/* REVIEW TAB */}
        {tab === 'review' && (
          <>
            <button
              type="button"
              onClick={() => props.onSelectInspector('comments')}
              className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted"
            >
              <MessageSquare className="size-3.5" /> Comments ({(slide.comments ?? []).length})
            </button>
            <button
              type="button"
              onClick={() => props.onSelectInspector('accessibility')}
              className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted"
            >
              <ShieldCheck className="size-3.5" /> Accessibility & Reading Order
            </button>
            <button
              type="button"
              onClick={props.onToggleFind}
              className="flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted"
            >
              <Search className="size-3.5" /> Find & Replace
            </button>
            <span className="ml-auto text-[11px] text-muted-foreground">
              {deck.slides.length} slide(s) · {deck.slides.reduce((acc, s) => acc + s.elements.length, 0)} objects
            </span>
          </>
        )}

        {/* VIEW TAB */}
        {tab === 'view' && (
          <>
            {(
              [
                ['normal', 'Normal'],
                ['outline', 'Outline View'],
                ['sorter', 'Slide Sorter'],
                ['notes', 'Notes Page'],
                ['master', 'Slide Master'],
              ] as [SlidesViewMode, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => props.onViewChange(id)}
                className={`flex h-7 items-center gap-1 rounded-md border px-2 ${
                  view === id ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted'
                }`}
              >
                {id === 'sorter' && <LayoutGrid className="size-3.5" />}
                {label}
              </button>
            ))}

            <div className="mx-1 h-5 w-px bg-border" />

            <button
              type="button"
              onClick={() => props.onToggleGrid('visible')}
              className={`flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted ${deck.grid?.visible ? 'bg-muted font-medium' : ''}`}
            >
              <Grid3X3 className="size-3.5" /> Gridlines
            </button>
            <button
              type="button"
              onClick={() => props.onToggleGrid('rulers')}
              className={`flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted ${deck.grid?.rulers ? 'bg-muted font-medium' : ''}`}
            >
              <Ruler className="size-3.5" /> Rulers
            </button>
            <button
              type="button"
              onClick={() => props.onToggleGrid('guides')}
              className={`flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted ${deck.grid?.guides !== false ? 'bg-muted font-medium' : ''}`}
            >
              Smart Guides
            </button>
            <button
              type="button"
              onClick={() => props.onToggleGrid('snap')}
              className={`flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted ${deck.grid?.snap ? 'bg-muted font-medium' : ''}`}
            >
              Snap to Grid
            </button>
          </>
        )}
      </div>
    </div>
  )
}
