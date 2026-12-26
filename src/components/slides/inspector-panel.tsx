import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  Lock,
  Play,
  Plus,
  Trash2,
  Unlock,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { checkDeckAccessibility, slideUid } from '@/lib/slides/model'
import { SLIDE_SHAPES } from '@/lib/slides/shapes'
import { ANIMATION_CATALOG, resolveTheme } from '@/lib/slides/themes'
import {
  SLIDE_FONTS,
  type AnimationEffect,
  type AnimationTrigger,
  type BackgroundPattern,
  type BorderStyle,
  type ChartKind,
  type ShapePreset,
  type Slide,
  type SlideAnimation,
  type SlideBackground,
  type SlideElement,
  type SlideFontFamily,
  type SlidesData,
  type SmartArtLayout,
} from '@/lib/slides/types'

export type InspectorTab = 'none' | 'format' | 'background' | 'animations' | 'comments' | 'accessibility'

interface Props {
  tab: InspectorTab
  deck: SlidesData
  slide: Slide
  slideIndex: number
  selectedElements: SlideElement[]
  onClose: () => void
  onSelectTab: (tab: InspectorTab) => void
  onUpdateSelected: (patch: Partial<SlideElement>) => void
  onUpdateElementById: (id: string, updater: (el: SlideElement) => SlideElement) => void
  onReorderElement: (id: string, dir: 'up' | 'down') => void
  onSelectElementIds: (ids: Set<string>) => void
  onUpdateBackground: (bg: SlideBackground | undefined, applyAll?: boolean) => void
  onToggleHideGraphics: () => void
  onPickBackgroundImage: () => void
  onUpdateAnimations: (anims: SlideAnimation[]) => void
  onPreviewAnimations: () => void
  onAddComment: (text: string) => void
  onReplyComment: (commentId: string, text: string) => void
  onToggleResolveComment: (commentId: string) => void
  onDeleteComment: (commentId: string) => void
  onJumpToSlide: (slideIndex: number, elementId?: string) => void
  onQuickFixAccessibility: (issueId: string, slideIndex: number, elementId?: string) => void
}

const PATTERNS: BackgroundPattern[] = ['dots', 'grid', 'diagonal', 'cross', 'waves', 'diamonds', 'stripes', 'hex']
const CHART_KINDS: { id: ChartKind; label: string }[] = [
  { id: 'column', label: 'Column' },
  { id: 'bar', label: 'Bar' },
  { id: 'line', label: 'Line' },
  { id: 'area', label: 'Area' },
  { id: 'pie', label: 'Pie' },
  { id: 'donut', label: 'Donut' },
  { id: 'scatter', label: 'Scatter' },
]
const SMARTART_LAYOUTS: { id: SmartArtLayout; label: string }[] = [
  { id: 'process', label: 'Process' },
  { id: 'chevron', label: 'Chevron Flow' },
  { id: 'list', label: 'Accent List' },
  { id: 'cycle', label: 'Cycle' },
  { id: 'hierarchy', label: 'Hierarchy' },
  { id: 'pyramid', label: 'Pyramid' },
  { id: 'matrix', label: '2×2 Matrix' },
  { id: 'timeline', label: 'Timeline' },
]
const MATH_SYMBOLS = ['\\alpha', '\\beta', '\\pi', '\\Sigma', '\\sum', '\\int', '\\sqrt', '\\infty', '\\pm', '\\times', '\\approx', '\\neq', '\\leq', '\\geq', '\\rightarrow', '^2', '_i']

export function InspectorPanel({
  tab,
  deck,
  slide,
  slideIndex,
  selectedElements,
  onClose,
  onSelectTab,
  onUpdateSelected,
  onUpdateElementById,
  onReorderElement,
  onSelectElementIds,
  onUpdateBackground,
  onToggleHideGraphics,
  onPickBackgroundImage,
  onUpdateAnimations,
  onPreviewAnimations,
  onAddComment,
  onReplyComment,
  onToggleResolveComment,
  onDeleteComment,
  onJumpToSlide,
  onQuickFixAccessibility,
}: Props) {
  const [commentText, setCommentText] = useState('')
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({})

  if (tab === 'none') return null

  const theme = resolveTheme(deck.themeId, deck.variantIdx, deck.customTheme)
  const el = selectedElements[0] ?? null
  const anims = slide.animations ?? []
  const comments = slide.comments ?? []
  const issues = tab === 'accessibility' ? checkDeckAccessibility(deck) : []

  const addAnimForSelected = (effect: AnimationEffect) => {
    if (!el) return
    const meta = ANIMATION_CATALOG.find((a) => a.id === effect)
    const next: SlideAnimation = {
      id: slideUid(),
      elementId: el.id,
      category: meta?.category ?? 'entrance',
      effect,
      trigger: 'onClick',
      durationMs: 500,
      delayMs: 0,
      direction: 'up',
    }
    onUpdateAnimations([...anims, next])
  }

  return (
    <aside
      aria-label="Slide inspector panel"
      className="flex w-72 shrink-0 flex-col border-l bg-card text-xs print:hidden"
    >
      <div className="flex items-center justify-between border-b px-2.5 py-2">
        <div className="flex gap-1">
          {(
            [
              ['format', 'Format'],
              ['background', 'Bg'],
              ['animations', 'Anim'],
              ['comments', 'Notes'],
              ['accessibility', 'Order'],
            ] as [InspectorTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                tab === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" aria-label="Close inspector" onClick={onClose} className="rounded p-1 hover:bg-muted">
          <X className="size-3.5" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3">
        {/* FORMAT OBJECT */}
        {tab === 'format' && (
          <>
            {!el ? (
              <div className="space-y-3 text-muted-foreground">
                <p>Select an object on the slide to format its position, style, text, data, or link.</p>
                <button
                  type="button"
                  onClick={() => onSelectTab('background')}
                  className="w-full rounded-md border bg-background px-3 py-1.5 font-medium text-foreground hover:bg-muted"
                >
                  Format Slide Background
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-semibold capitalize">{selectedElements.length > 1 ? `${selectedElements.length} objects` : el.name || el.type}</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      title="Flip horizontal"
                      onClick={() => onUpdateSelected({ flipH: !el.flipH })}
                      className={`rounded p-1 hover:bg-muted ${el.flipH ? 'bg-muted' : ''}`}
                    >
                      <FlipHorizontal2 className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Flip vertical"
                      onClick={() => onUpdateSelected({ flipV: !el.flipV })}
                      className={`rounded p-1 hover:bg-muted ${el.flipV ? 'bg-muted' : ''}`}
                    >
                      <FlipVertical2 className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      title={el.locked ? 'Unlock' : 'Lock'}
                      onClick={() => onUpdateSelected({ locked: !el.locked })}
                      className={`rounded p-1 hover:bg-muted ${el.locked ? 'bg-muted text-amber-600' : ''}`}
                    >
                      {el.locked ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Geometry */}
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground">X</span>
                    <input
                      type="number"
                      value={el.x}
                      onChange={(e) => onUpdateSelected({ x: Number(e.target.value) || 0 })}
                      className="w-full rounded border bg-background px-1.5 py-1"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground">Y</span>
                    <input
                      type="number"
                      value={el.y}
                      onChange={(e) => onUpdateSelected({ y: Number(e.target.value) || 0 })}
                      className="w-full rounded border bg-background px-1.5 py-1"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground">Width</span>
                    <input
                      type="number"
                      min={16}
                      value={el.w}
                      onChange={(e) => onUpdateSelected({ w: Math.max(16, Number(e.target.value) || 16) })}
                      className="w-full rounded border bg-background px-1.5 py-1"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground">Height</span>
                    <input
                      type="number"
                      min={16}
                      value={el.h}
                      onChange={(e) => onUpdateSelected({ h: Math.max(16, Number(e.target.value) || 16) })}
                      className="w-full rounded border bg-background px-1.5 py-1"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground">Rotation (°)</span>
                    <input
                      type="number"
                      value={el.rotation ?? 0}
                      onChange={(e) => onUpdateSelected({ rotation: Number(e.target.value) || 0 })}
                      className="w-full rounded border bg-background px-1.5 py-1"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground">Opacity</span>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={Math.round((el.opacity ?? 1) * 100)}
                      onChange={(e) => onUpdateSelected({ opacity: Number(e.target.value) / 100 })}
                      className="w-full"
                    />
                  </label>
                </div>

                {/* Shape selector */}
                {el.type === 'shape' && (
                  <div className="space-y-1.5 border-t pt-3">
                    <label className="block font-medium">Change Shape</label>
                    <select
                      value={el.shape ?? 'rect'}
                      onChange={(e) => onUpdateSelected({ shape: e.target.value as ShapePreset })}
                      className="w-full rounded border bg-background px-2 py-1"
                    >
                      {SLIDE_SHAPES.map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Fill & Border */}
                {el.type !== 'line' && el.type !== 'ink' && (
                  <div className="space-y-2 border-t pt-3">
                    <div className="font-medium">Fill & Border</div>
                    <div className="flex flex-wrap gap-1">
                      {['transparent', '#ffffff', '#0f172a', ...theme.accents].map((c) => (
                        <button
                          key={c}
                          type="button"
                          title={c}
                          onClick={() => onUpdateSelected({ fill: c, gradient: undefined })}
                          className="size-5 rounded border border-border"
                          style={{ background: c === 'transparent' ? 'repeating-conic-gradient(#ccc 0% 25%, #fff 0% 50%) 50% / 8px 8px' : c }}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="Custom fill color"
                        value={el.fill && el.fill.startsWith('#') ? el.fill : theme.accents[0]}
                        onChange={(e) => onUpdateSelected({ fill: e.target.value, gradient: undefined })}
                        className="size-5 cursor-pointer rounded border"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={Boolean(el.gradient)}
                          onChange={(e) =>
                            onUpdateSelected({
                              gradient: e.target.checked
                                ? { type: 'linear', angle: 135, from: theme.accents[0], to: theme.accents[1] ?? '#0ea5e9' }
                                : undefined,
                            })
                          }
                        />
                        Gradient
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={Boolean(el.shadow)}
                          onChange={(e) => onUpdateSelected({ shadow: e.target.checked })}
                        />
                        Drop shadow
                      </label>
                    </div>
                    {el.gradient && (
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={el.gradient.from}
                          onChange={(e) => onUpdateSelected({ gradient: { ...el.gradient!, from: e.target.value } })}
                        />
                        <span>→</span>
                        <input
                          type="color"
                          value={el.gradient.to}
                          onChange={(e) => onUpdateSelected({ gradient: { ...el.gradient!, to: e.target.value } })}
                        />
                      </div>
                    )}
                    <div className="grid grid-cols-3 gap-1.5">
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">Border</span>
                        <input
                          type="color"
                          value={el.strokeColor && el.strokeColor.startsWith('#') ? el.strokeColor : '#64748b'}
                          onChange={(e) => onUpdateSelected({ strokeColor: e.target.value, strokeWidth: Math.max(1, el.strokeWidth ?? 2) })}
                          className="h-6 w-full rounded border"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">Width</span>
                        <input
                          type="number"
                          min={0}
                          max={16}
                          value={el.strokeWidth ?? 0}
                          onChange={(e) => onUpdateSelected({ strokeWidth: Number(e.target.value) || 0 })}
                          className="w-full rounded border bg-background px-1 py-0.5"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">Style</span>
                        <select
                          value={el.strokeStyle ?? 'solid'}
                          onChange={(e) => onUpdateSelected({ strokeStyle: e.target.value as BorderStyle })}
                          className="w-full rounded border bg-background px-1 py-0.5"
                        >
                          <option value="solid">Solid</option>
                          <option value="dashed">Dash</option>
                          <option value="dotted">Dot</option>
                        </select>
                      </label>
                    </div>
                    {(el.type === 'shape' || el.type === 'image' || el.type === 'text') && (
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">Corner radius ({el.cornerRadius ?? 0})</span>
                        <input
                          type="range"
                          min={0}
                          max={45}
                          value={el.cornerRadius ?? 0}
                          onChange={(e) => onUpdateSelected({ cornerRadius: Number(e.target.value) })}
                          className="w-full"
                        />
                      </label>
                    )}
                  </div>
                )}

                {/* Line / Arrow options */}
                {el.type === 'line' && (
                  <div className="space-y-2 border-t pt-3">
                    <div className="font-medium">Line & Arrowheads</div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">Start head</span>
                        <select
                          value={el.startHead ?? 'none'}
                          onChange={(e) => onUpdateSelected({ startHead: e.target.value as SlideElement['startHead'] })}
                          className="w-full rounded border bg-background px-1.5 py-1"
                        >
                          <option value="none">None</option>
                          <option value="arrow">Arrow</option>
                          <option value="circle">Circle</option>
                          <option value="diamond">Diamond</option>
                        </select>
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">End head</span>
                        <select
                          value={el.endHead ?? 'arrow'}
                          onChange={(e) => onUpdateSelected({ endHead: e.target.value as SlideElement['endHead'] })}
                          className="w-full rounded border bg-background px-1.5 py-1"
                        >
                          <option value="none">None</option>
                          <option value="arrow">Arrow</option>
                          <option value="circle">Circle</option>
                          <option value="diamond">Diamond</option>
                        </select>
                      </label>
                    </div>
                  </div>
                )}

                {/* Text & Typography */}
                {(el.type === 'text' || el.type === 'shape' || el.type === 'action') && (
                  <div className="space-y-2 border-t pt-3">
                    <div className="font-medium">Text</div>
                    <textarea
                      aria-label="Object text content"
                      rows={3}
                      value={el.text ?? ''}
                      onChange={(e) => onUpdateSelected({ text: e.target.value })}
                      className="w-full rounded border bg-background p-1.5 text-xs outline-none focus:ring-1 focus:ring-ring"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={el.fontFamily ?? theme.bodyFont}
                        onChange={(e) => onUpdateSelected({ fontFamily: e.target.value as SlideFontFamily })}
                        className="rounded border bg-background px-1.5 py-1"
                      >
                        {SLIDE_FONTS.map((f) => (
                          <option key={f.id} value={f.id}>{f.label}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={8}
                        max={160}
                        value={el.fontSize ?? 20}
                        onChange={(e) => onUpdateSelected({ fontSize: Number(e.target.value) || 20 })}
                        className="rounded border bg-background px-1.5 py-1"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={el.verticalAlign ?? 'top'}
                        onChange={(e) => onUpdateSelected({ verticalAlign: e.target.value as SlideElement['verticalAlign'] })}
                        className="rounded border bg-background px-1.5 py-1"
                      >
                        <option value="top">Top</option>
                        <option value="middle">Middle</option>
                        <option value="bottom">Bottom</option>
                      </select>
                      <select
                        value={el.listStyle ?? 'none'}
                        onChange={(e) => onUpdateSelected({ listStyle: e.target.value as SlideElement['listStyle'] })}
                        className="rounded border bg-background px-1.5 py-1"
                      >
                        <option value="none">No list</option>
                        <option value="bullet">Bullets</option>
                        <option value="number">Numbered</option>
                      </select>
                    </div>
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-muted-foreground">Line spacing ({el.lineHeight ?? 1.35})</span>
                      <input
                        type="range"
                        min={10}
                        max={25}
                        value={Math.round((el.lineHeight ?? 1.35) * 10)}
                        onChange={(e) => onUpdateSelected({ lineHeight: Number(e.target.value) / 10 })}
                        className="w-full"
                      />
                    </label>
                  </div>
                )}

                {/* Image Filters & Crop & Alt Text */}
                {el.type === 'image' && (
                  <div className="space-y-2 border-t pt-3">
                    <div className="font-medium">Picture Adjustments</div>
                    <label className="block">
                      <span className="text-[10px] text-muted-foreground">Brightness ({el.filters?.brightness ?? 100}%)</span>
                      <input
                        type="range"
                        min={50}
                        max={150}
                        value={el.filters?.brightness ?? 100}
                        onChange={(e) => onUpdateSelected({ filters: { ...el.filters, brightness: Number(e.target.value) } })}
                        className="w-full"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] text-muted-foreground">Contrast ({el.filters?.contrast ?? 100}%)</span>
                      <input
                        type="range"
                        min={50}
                        max={150}
                        value={el.filters?.contrast ?? 100}
                        onChange={(e) => onUpdateSelected({ filters: { ...el.filters, contrast: Number(e.target.value) } })}
                        className="w-full"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] text-muted-foreground">Grayscale ({el.filters?.grayscale ?? 0}%)</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={el.filters?.grayscale ?? 0}
                        onChange={(e) => onUpdateSelected({ filters: { ...el.filters, grayscale: Number(e.target.value) } })}
                        className="w-full"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
                        <label key={side} className="space-y-0.5">
                          <span className="text-[10px] capitalize text-muted-foreground">Crop {side} (%)</span>
                          <input
                            type="number"
                            min={0}
                            max={40}
                            value={el.crop?.[side] ?? 0}
                            onChange={(e) =>
                              onUpdateSelected({
                                crop: {
                                  top: el.crop?.top ?? 0,
                                  right: el.crop?.right ?? 0,
                                  bottom: el.crop?.bottom ?? 0,
                                  left: el.crop?.left ?? 0,
                                  [side]: Math.max(0, Math.min(40, Number(e.target.value) || 0)),
                                },
                              })
                            }
                            className="w-full rounded border bg-background px-1.5 py-0.5"
                          />
                        </label>
                      ))}
                    </div>
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-muted-foreground">Alternative Text</span>
                      <input
                        value={el.altText ?? ''}
                        placeholder="Describe image for screen readers"
                        onChange={(e) => onUpdateSelected({ altText: e.target.value })}
                        className="w-full rounded border bg-background px-2 py-1"
                      />
                    </label>
                  </div>
                )}

                {/* Table structure */}
                {el.type === 'table' && el.table && (
                  <div className="space-y-2 border-t pt-3">
                    <div className="font-medium">Table Design</div>
                    <div className="flex gap-3">
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={el.table.headerRow !== false}
                          onChange={(e) => onUpdateSelected({ table: { ...el.table!, headerRow: e.target.checked } })}
                        />
                        Header row
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={el.table.bandedRows !== false}
                          onChange={(e) => onUpdateSelected({ table: { ...el.table!, bandedRows: e.target.checked } })}
                        />
                        Banded
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const cols = el.table!.cells[0]?.length ?? 3
                          onUpdateSelected({ table: { ...el.table!, cells: [...el.table!.cells, Array(cols).fill('')] } })
                        }}
                        className="rounded border px-2 py-1 hover:bg-muted"
                      >
                        + Row
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateSelected({ table: { ...el.table!, cells: el.table!.cells.map((r) => [...r, '']) } })
                        }}
                        className="rounded border px-2 py-1 hover:bg-muted"
                      >
                        + Column
                      </button>
                      <button
                        type="button"
                        disabled={el.table.cells.length <= 1}
                        onClick={() => {
                          onUpdateSelected({ table: { ...el.table!, cells: el.table!.cells.slice(0, -1) } })
                        }}
                        className="rounded border px-2 py-1 hover:bg-muted disabled:opacity-40"
                      >
                        − Row
                      </button>
                      <button
                        type="button"
                        disabled={(el.table.cells[0]?.length ?? 1) <= 1}
                        onClick={() => {
                          onUpdateSelected({ table: { ...el.table!, cells: el.table!.cells.map((r) => r.slice(0, -1)) } })
                        }}
                        className="rounded border px-2 py-1 hover:bg-muted disabled:opacity-40"
                      >
                        − Column
                      </button>
                    </div>
                  </div>
                )}

                {/* Chart editor */}
                {el.type === 'chart' && el.chart && (
                  <div className="space-y-2 border-t pt-3">
                    <div className="font-medium">Chart & Data</div>
                    <select
                      value={el.chart.kind}
                      onChange={(e) => onUpdateSelected({ chart: { ...el.chart!, kind: e.target.value as ChartKind } })}
                      className="w-full rounded border bg-background px-2 py-1"
                    >
                      {CHART_KINDS.map((ck) => (
                        <option key={ck.id} value={ck.id}>{ck.label} chart</option>
                      ))}
                    </select>
                    <input
                      value={el.chart.title ?? ''}
                      placeholder="Chart title"
                      onChange={(e) => onUpdateSelected({ chart: { ...el.chart!, title: e.target.value } })}
                      className="w-full rounded border bg-background px-2 py-1"
                    />
                    <div className="flex gap-3">
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={el.chart.showLegend !== false}
                          onChange={(e) => onUpdateSelected({ chart: { ...el.chart!, showLegend: e.target.checked } })}
                        />
                        Legend
                      </label>
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={Boolean(el.chart.showValues)}
                          onChange={(e) => onUpdateSelected({ chart: { ...el.chart!, showValues: e.target.checked } })}
                        />
                        Labels
                      </label>
                    </div>
                    <div className="space-y-1">
                      <div className="text-[11px] text-muted-foreground">Categories (comma-separated)</div>
                      <input
                        value={el.chart.categories.join(', ')}
                        onChange={(e) => {
                          const cats = e.target.value.split(',').map((s) => s.trim())
                          onUpdateSelected({ chart: { ...el.chart!, categories: cats } })
                        }}
                        className="w-full rounded border bg-background px-2 py-1"
                      />
                    </div>
                    {el.chart.series.map((s, si) => (
                      <div key={si} className="space-y-1 rounded border p-1.5">
                        <div className="flex items-center gap-1">
                          <input
                            type="color"
                            value={s.color || theme.accents[si % theme.accents.length]}
                            onChange={(e) => {
                              const nextSeries = el.chart!.series.map((item, idx) => (idx === si ? { ...item, color: e.target.value } : item))
                              onUpdateSelected({ chart: { ...el.chart!, series: nextSeries } })
                            }}
                          />
                          <input
                            value={s.name}
                            onChange={(e) => {
                              const nextSeries = el.chart!.series.map((item, idx) => (idx === si ? { ...item, name: e.target.value } : item))
                              onUpdateSelected({ chart: { ...el.chart!, series: nextSeries } })
                            }}
                            className="flex-1 rounded border bg-background px-1.5 py-0.5"
                          />
                        </div>
                        <input
                          value={s.values.join(', ')}
                          onChange={(e) => {
                            const vals = e.target.value.split(',').map((n) => Number(n.trim()) || 0)
                            const nextSeries = el.chart!.series.map((item, idx) => (idx === si ? { ...item, values: vals } : item))
                            onUpdateSelected({ chart: { ...el.chart!, series: nextSeries } })
                          }}
                          className="w-full rounded border bg-background px-1.5 py-0.5 font-mono text-[11px]"
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const len = el.chart!.categories.length
                        const nextSeries = [
                          ...el.chart!.series,
                          {
                            name: `Series ${el.chart!.series.length + 1}`,
                            values: Array(len).fill(50),
                            color: theme.accents[el.chart!.series.length % theme.accents.length],
                          },
                        ]
                        onUpdateSelected({ chart: { ...el.chart!, series: nextSeries } })
                      }}
                      className="w-full rounded border py-1 hover:bg-muted"
                    >
                      + Add series
                    </button>
                  </div>
                )}

                {/* SmartArt editor */}
                {el.type === 'smartart' && el.smartart && (
                  <div className="space-y-2 border-t pt-3">
                    <div className="font-medium">SmartArt Diagram</div>
                    <select
                      value={el.smartart.layout}
                      onChange={(e) => onUpdateSelected({ smartart: { ...el.smartart!, layout: e.target.value as SmartArtLayout } })}
                      className="w-full rounded border bg-background px-2 py-1"
                    >
                      {SMARTART_LAYOUTS.map((l) => (
                        <option key={l.id} value={l.id}>{l.label}</option>
                      ))}
                    </select>
                    {el.smartart.items.map((it, idx) => (
                      <div key={it.id} className="space-y-1 rounded border p-1.5">
                        <div className="flex items-center gap-1">
                          <input
                            value={it.title}
                            placeholder="Title"
                            onChange={(e) => {
                              const items = el.smartart!.items.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                              onUpdateSelected({ smartart: { ...el.smartart!, items } })
                            }}
                            className="flex-1 rounded border bg-background px-1.5 py-0.5 font-medium"
                          />
                          {el.smartart!.items.length > 2 && (
                            <button
                              type="button"
                              onClick={() => {
                                const items = el.smartart!.items.filter((_, i) => i !== idx)
                                onUpdateSelected({ smartart: { ...el.smartart!, items } })
                              }}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3" />
                            </button>
                          )}
                        </div>
                        <input
                          value={it.detail ?? ''}
                          placeholder="Detail"
                          onChange={(e) => {
                            const items = el.smartart!.items.map((x, i) => (i === idx ? { ...x, detail: e.target.value } : x))
                            onUpdateSelected({ smartart: { ...el.smartart!, items } })
                          }}
                          className="w-full rounded border bg-background px-1.5 py-0.5 text-[11px]"
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const items = [...el.smartart!.items, { id: slideUid(), title: `Step ${el.smartart!.items.length + 1}`, detail: '' }]
                        onUpdateSelected({ smartart: { ...el.smartart!, items } })
                      }}
                      className="w-full rounded border py-1 hover:bg-muted"
                    >
                      + Add item
                    </button>
                  </div>
                )}

                {/* Equation editor */}
                {el.type === 'equation' && (
                  <div className="space-y-2 border-t pt-3">
                    <div className="font-medium">Equation Formula</div>
                    <input
                      value={el.formula ?? ''}
                      onChange={(e) => onUpdateSelected({ formula: e.target.value })}
                      className="w-full rounded border bg-background px-2 py-1 font-mono"
                    />
                    <div className="flex flex-wrap gap-1">
                      {MATH_SYMBOLS.map((sym) => (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => onUpdateSelected({ formula: `${el.formula ?? ''}${sym}` })}
                          className="rounded border px-1.5 py-0.5 font-mono text-[10px] hover:bg-muted"
                        >
                          {sym}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Link / Action */}
                <div className="space-y-2 border-t pt-3">
                  <div className="font-medium">Link / Action</div>
                  <select
                    value={el.link?.kind ?? ''}
                    onChange={(e) => {
                      const v = e.target.value
                      if (!v) onUpdateSelected({ link: undefined })
                      else if (v === 'url') onUpdateSelected({ link: { kind: 'url', url: 'https://' } })
                      else if (v === 'slide') onUpdateSelected({ link: { kind: 'slide', slideIndex: 0 } })
                      else onUpdateSelected({ link: { kind: 'action', action: 'next' } })
                    }}
                    className="w-full rounded border bg-background px-2 py-1"
                  >
                    <option value="">No link</option>
                    <option value="url">Web URL</option>
                    <option value="slide">Jump to Slide</option>
                    <option value="action">Slide Show Action</option>
                  </select>
                  {el.link?.kind === 'url' && (
                    <input
                      value={el.link.url ?? ''}
                      placeholder="https://example.com"
                      onChange={(e) => onUpdateSelected({ link: { kind: 'url', url: e.target.value } })}
                      className="w-full rounded border bg-background px-2 py-1"
                    />
                  )}
                  {el.link?.kind === 'slide' && (
                    <select
                      value={el.link.slideIndex ?? 0}
                      onChange={(e) => onUpdateSelected({ link: { kind: 'slide', slideIndex: Number(e.target.value) } })}
                      className="w-full rounded border bg-background px-2 py-1"
                    >
                      {deck.slides.map((s, idx) => (
                        <option key={s.id} value={idx}>Slide {idx + 1}</option>
                      ))}
                    </select>
                  )}
                  {el.link?.kind === 'action' && (
                    <select
                      value={el.link.action ?? 'next'}
                      onChange={(e) => onUpdateSelected({ link: { kind: 'action', action: e.target.value as 'next' | 'prev' | 'first' | 'last' | 'end' } })}
                      className="w-full rounded border bg-background px-2 py-1"
                    >
                      <option value="next">Next Slide</option>
                      <option value="prev">Previous Slide</option>
                      <option value="first">First Slide</option>
                      <option value="last">Last Slide</option>
                      <option value="end">End Show</option>
                    </select>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* FORMAT BACKGROUND */}
        {tab === 'background' && (
          <div className="space-y-3">
            <div className="font-semibold">Format Background</div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['inherit', 'Theme Default'],
                  ['solid', 'Solid Fill'],
                  ['gradient', 'Gradient'],
                  ['pattern', 'Pattern'],
                ] as const
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => {
                    if (kind === 'inherit') onUpdateBackground(undefined)
                    else if (kind === 'solid') onUpdateBackground({ kind: 'solid', color: slide.background?.color || theme.bg })
                    else if (kind === 'gradient') {
                      onUpdateBackground({
                        kind: 'gradient',
                        gradient: slide.background?.gradient || { type: 'linear', angle: 135, from: theme.bg, to: theme.surface },
                      })
                    } else {
                      onUpdateBackground({
                        kind: 'pattern',
                        color: theme.bg,
                        pattern: slide.background?.pattern || 'dots',
                        patternColor: `${theme.accents[0]}33`,
                      })
                    }
                  }}
                  className={`rounded border px-2 py-1.5 text-center hover:bg-muted ${
                    (slide.background?.kind ?? 'inherit') === kind ? 'border-primary bg-primary/10 font-medium' : ''
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {slide.background?.kind === 'solid' && (
              <div className="flex items-center gap-2">
                <span>Color</span>
                <input
                  type="color"
                  value={slide.background.color || theme.bg}
                  onChange={(e) => onUpdateBackground({ kind: 'solid', color: e.target.value })}
                />
              </div>
            )}

            {slide.background?.kind === 'gradient' && slide.background.gradient && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={slide.background.gradient.from}
                    onChange={(e) =>
                      onUpdateBackground({ kind: 'gradient', gradient: { ...slide.background!.gradient!, from: e.target.value } })
                    }
                  />
                  <span>→</span>
                  <input
                    type="color"
                    value={slide.background.gradient.to}
                    onChange={(e) =>
                      onUpdateBackground({ kind: 'gradient', gradient: { ...slide.background!.gradient!, to: e.target.value } })
                    }
                  />
                  <select
                    value={slide.background.gradient.type}
                    onChange={(e) =>
                      onUpdateBackground({
                        kind: 'gradient',
                        gradient: { ...slide.background!.gradient!, type: e.target.value as 'linear' | 'radial' },
                      })
                    }
                    className="rounded border bg-background px-1.5 py-0.5"
                  >
                    <option value="linear">Linear</option>
                    <option value="radial">Radial</option>
                  </select>
                </div>
                <label className="block">
                  <span className="text-[10px] text-muted-foreground">Angle ({slide.background.gradient.angle}°)</span>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={slide.background.gradient.angle}
                    onChange={(e) =>
                      onUpdateBackground({
                        kind: 'gradient',
                        gradient: { ...slide.background!.gradient!, angle: Number(e.target.value) },
                      })
                    }
                    className="w-full"
                  />
                </label>
              </div>
            )}

            {slide.background?.kind === 'pattern' && (
              <div className="grid grid-cols-4 gap-1.5">
                {PATTERNS.map((pat) => (
                  <button
                    key={pat}
                    type="button"
                    onClick={() => onUpdateBackground({ ...slide.background!, kind: 'pattern', pattern: pat })}
                    className={`rounded border px-1 py-1.5 capitalize hover:bg-muted ${
                      slide.background?.pattern === pat ? 'border-primary bg-primary/10' : ''
                    }`}
                  >
                    {pat}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onPickBackgroundImage}
              className="w-full rounded border py-1.5 hover:bg-muted"
            >
              Choose Background Image...
            </button>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(slide.hideMasterGraphics)}
                onChange={onToggleHideGraphics}
              />
              Hide master background graphics
            </label>

            <div className="flex gap-2 border-t pt-3">
              <button
                type="button"
                onClick={() => onUpdateBackground(slide.background, true)}
                className="flex-1 rounded bg-primary py-1.5 font-medium text-primary-foreground"
              >
                Apply to All
              </button>
              <button
                type="button"
                onClick={() => onUpdateBackground(undefined)}
                className="rounded border px-2.5 py-1.5 hover:bg-muted"
              >
                Reset
              </button>
            </div>
          </div>
        )}

        {/* ANIMATION PANE */}
        {tab === 'animations' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Animation Pane ({anims.length})</span>
              <button
                type="button"
                disabled={!anims.length}
                onClick={onPreviewAnimations}
                className="flex items-center gap-1 rounded bg-primary px-2 py-1 text-[11px] font-medium text-primary-foreground disabled:opacity-40"
              >
                <Play className="size-3" /> Preview
              </button>
            </div>

            {el && (
              <div className="space-y-1.5 rounded-lg border bg-muted/30 p-2">
                <div className="text-[11px] font-medium">Add to “{el.name || el.type}”</div>
                <div className="flex flex-wrap gap-1">
                  {ANIMATION_CATALOG.slice(0, 9).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => addAnimForSelected(a.id)}
                      className="rounded border bg-background px-1.5 py-0.5 text-[11px] hover:bg-muted"
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!anims.length ? (
              <p className="text-muted-foreground">Select an object on the slide and choose an animation to build a click-by-click reveal sequence.</p>
            ) : (
              <div className="space-y-2">
                {anims.map((anim, idx) => {
                  const target = slide.elements.find((e) => e.id === anim.elementId)
                  const barColor =
                    anim.category === 'entrance' ? 'bg-emerald-500' : anim.category === 'emphasis' ? 'bg-amber-500' : 'bg-rose-500'
                  return (
                    <div key={anim.id} className="space-y-1.5 rounded-lg border p-2">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-medium">
                          {idx + 1}. {target?.name || target?.type || 'Object'} · {anim.effect}
                        </span>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => {
                              const next = [...anims]
                              ;[next[idx - 1], next[idx]] = [next[idx], next[idx - 1]]
                              onUpdateAnimations(next)
                            }}
                            className="rounded p-0.5 hover:bg-muted disabled:opacity-30"
                          >
                            <ArrowUp className="size-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === anims.length - 1}
                            onClick={() => {
                              const next = [...anims]
                              ;[next[idx], next[idx + 1]] = [next[idx + 1], next[idx]]
                              onUpdateAnimations(next)
                            }}
                            className="rounded p-0.5 hover:bg-muted disabled:opacity-30"
                          >
                            <ArrowDown className="size-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateAnimations(anims.filter((a) => a.id !== anim.id))}
                            className="rounded p-0.5 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </div>
                      </div>
                      {/* Visual timeline bar */}
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{
                            marginLeft: `${Math.min(70, (anim.delayMs / 3000) * 100)}%`,
                            width: `${Math.max(12, Math.min(100, (anim.durationMs / 2500) * 100))}%`,
                          }}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <select
                          value={anim.trigger}
                          onChange={(e) =>
                            onUpdateAnimations(
                              anims.map((a) => (a.id === anim.id ? { ...a, trigger: e.target.value as AnimationTrigger } : a)),
                            )
                          }
                          className="rounded border bg-background px-1 py-0.5 text-[10px]"
                        >
                          <option value="onClick">On Click</option>
                          <option value="withPrevious">With Prev</option>
                          <option value="afterPrevious">After Prev</option>
                        </select>
                        <input
                          type="number"
                          step={100}
                          min={100}
                          max={4000}
                          title="Duration (ms)"
                          value={anim.durationMs}
                          onChange={(e) =>
                            onUpdateAnimations(
                              anims.map((a) => (a.id === anim.id ? { ...a, durationMs: Math.max(100, Number(e.target.value) || 500) } : a)),
                            )
                          }
                          className="rounded border bg-background px-1 py-0.5 text-[10px]"
                        />
                        <input
                          type="number"
                          step={100}
                          min={0}
                          max={5000}
                          title="Delay (ms)"
                          value={anim.delayMs}
                          onChange={(e) =>
                            onUpdateAnimations(
                              anims.map((a) => (a.id === anim.id ? { ...a, delayMs: Math.max(0, Number(e.target.value) || 0) } : a)),
                            )
                          }
                          className="rounded border bg-background px-1 py-0.5 text-[10px]"
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* COMMENTS PANE */}
        {tab === 'comments' && (
          <div className="space-y-3">
            <div className="font-semibold">Slide {slideIndex + 1} Comments ({comments.length})</div>
            <div className="flex gap-1.5">
              <input
                aria-label="New slide comment"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && commentText.trim()) {
                    onAddComment(commentText.trim())
                    setCommentText('')
                  }
                }}
                placeholder="Add a comment..."
                className="flex-1 rounded border bg-background px-2 py-1"
              />
              <button
                type="button"
                onClick={() => {
                  if (!commentText.trim()) return
                  onAddComment(commentText.trim())
                  setCommentText('')
                }}
                className="rounded bg-primary px-2 py-1 font-medium text-primary-foreground"
              >
                <Plus className="size-3.5" />
              </button>
            </div>
            {comments.map((c) => (
              <div key={c.id} className={`space-y-1.5 rounded-lg border p-2 ${c.resolved ? 'opacity-60' : ''}`}>
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{c.author}</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => onToggleResolveComment(c.id)}
                      className="rounded px-1.5 py-0.5 text-[10px] hover:bg-muted"
                    >
                      {c.resolved ? 'Reopen' : 'Resolve'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteComment(c.id)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </div>
                <p className="text-foreground">{c.text}</p>
                {(c.replies ?? []).map((rp) => (
                  <div key={rp.id} className="ml-2 border-l-2 pl-2 text-[11px] text-muted-foreground">
                    <span className="font-medium text-foreground">{rp.author}: </span>
                    {rp.text}
                  </div>
                ))}
                <div className="flex gap-1 pt-1">
                  <input
                    value={replyDrafts[c.id] ?? ''}
                    onChange={(e) => setReplyDrafts({ ...replyDrafts, [c.id]: e.target.value })}
                    placeholder="Reply..."
                    className="flex-1 rounded border bg-background px-1.5 py-0.5 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = (replyDrafts[c.id] ?? '').trim()
                      if (!val) return
                      onReplyComment(c.id, val)
                      setReplyDrafts({ ...replyDrafts, [c.id]: '' })
                    }}
                    className="rounded border px-1.5 py-0.5 text-[10px] hover:bg-muted"
                  >
                    Send
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* READING ORDER & ACCESSIBILITY CHECKER */}
        {tab === 'accessibility' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="font-semibold">Selection & Reading Order</div>
              {slide.elements.map((item, idx) => (
                <div
                  key={item.id}
                  onClick={() => onSelectElementIds(new Set([item.id]))}
                  className="flex cursor-pointer items-center justify-between rounded border px-2 py-1 hover:bg-muted/60"
                >
                  <span className="truncate">
                    {idx + 1}. {item.name || item.type}
                  </span>
                  <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                    <button type="button" onClick={() => onReorderElement(item.id, 'up')} className="rounded p-0.5 hover:bg-muted">
                      <ArrowUp className="size-3" />
                    </button>
                    <button type="button" onClick={() => onReorderElement(item.id, 'down')} className="rounded p-0.5 hover:bg-muted">
                      <ArrowDown className="size-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateElementById(item.id, (cur) => ({ ...cur, hidden: !cur.hidden }))}
                      className="rounded p-0.5 hover:bg-muted"
                    >
                      {item.hidden ? <EyeOff className="size-3 text-muted-foreground" /> : <Eye className="size-3" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t pt-3">
              <div className="font-semibold">Accessibility Checker ({issues.length})</div>
              {!issues.length ? (
                <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 p-2.5 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="size-4 shrink-0" />
                  <span>No accessibility issues found across {deck.slides.length} slide(s).</span>
                </div>
              ) : (
                issues.map((issue) => (
                  <div key={issue.id} className="space-y-1.5 rounded-lg border p-2">
                    <div className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-500" />
                      <span>{issue.message}</span>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => onJumpToSlide(issue.slideIndex, issue.elementId)}
                        className="rounded border px-2 py-0.5 text-[11px] hover:bg-muted"
                      >
                        Go to slide
                      </button>
                      {issue.fixLabel && (
                        <button
                          type="button"
                          onClick={() => onQuickFixAccessibility(issue.id, issue.slideIndex, issue.elementId)}
                          className="rounded bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground"
                        >
                          {issue.fixLabel}
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}
