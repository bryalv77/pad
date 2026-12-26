import { RotateCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SlideStage } from '@/components/slides/slide-stage'
import { computeSmartSnap, slideUid, type SnapGuide } from '@/lib/slides/model'
import { resolveTheme } from '@/lib/slides/themes'
import { SLIDE_DIMENSIONS, slideFontStack, type Slide, type SlideElement, type SlidesData } from '@/lib/slides/types'

export type DrawTool = 'select' | 'pen' | 'highlighter' | 'pencil' | 'eraser'

interface Props {
  deck: SlidesData
  slide: Slide
  slideIndex: number
  zoom: number // 0 = auto fit, else 0.25..4
  selectedIds: ReadonlySet<string>
  matchedIds: ReadonlySet<string>
  drawTool: DrawTool
  drawColor: string
  drawWidth: number
  onSelectIds: (ids: Set<string>) => void
  onUpdateElements: (updater: (els: SlideElement[]) => SlideElement[]) => void
  onQuickInsert: (elementId: string, kind: 'table' | 'chart' | 'smartart' | 'image') => void
  onContextMenu: (e: React.MouseEvent, elementId: string | null) => void
  onDropFiles: (files: FileList) => void
}

type HandleDir = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

const HANDLES: { dir: HandleDir; cursor: string; style: React.CSSProperties }[] = [
  { dir: 'nw', cursor: 'nwse-resize', style: { top: -5, left: -5 } },
  { dir: 'n', cursor: 'ns-resize', style: { top: -5, left: '50%', transform: 'translateX(-50%)' } },
  { dir: 'ne', cursor: 'nesw-resize', style: { top: -5, right: -5 } },
  { dir: 'e', cursor: 'ew-resize', style: { top: '50%', right: -5, transform: 'translateY(-50%)' } },
  { dir: 'se', cursor: 'nwse-resize', style: { bottom: -5, right: -5 } },
  { dir: 's', cursor: 'ns-resize', style: { bottom: -5, left: '50%', transform: 'translateX(-50%)' } },
  { dir: 'sw', cursor: 'nesw-resize', style: { bottom: -5, left: -5 } },
  { dir: 'w', cursor: 'ew-resize', style: { top: '50%', left: -5, transform: 'translateY(-50%)' } },
]

export function SlideCanvas({
  deck,
  slide,
  slideIndex,
  zoom,
  selectedIds,
  matchedIds,
  drawTool,
  drawColor,
  drawWidth,
  onSelectIds,
  onUpdateElements,
  onQuickInsert,
  onContextMenu,
  onDropFiles,
}: Props) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const [fitScale, setFitScale] = useState(0.85)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [guides, setGuides] = useState<SnapGuide[]>([])
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [inkDraft, setInkDraft] = useState<[number, number][] | null>(null)
  const [dragHover, setDragHover] = useState(false)

  const { w: sw, h: sh } = SLIDE_DIMENSIONS[deck.aspect]
  const theme = resolveTheme(deck.themeId, deck.variantIdx, deck.customTheme)
  const scale = zoom > 0 ? zoom : fitScale

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      const padX = deck.grid?.rulers ? 72 : 48
      const padY = deck.grid?.rulers ? 72 : 48
      const sx = (rect.width - padX) / sw
      const sy = (rect.height - padY) / sh
      setFitScale(Math.max(0.2, Math.min(1.5, Math.min(sx, sy))))
    }
    update()
    const obs = new ResizeObserver(update)
    obs.observe(el)
    return () => obs.disconnect()
  }, [sw, sh, deck.grid?.rulers])

  // Clear editing state when slide changes
  const [prevSlideId, setPrevSlideId] = useState(slide.id)
  if (slide.id !== prevSlideId) {
    setPrevSlideId(slide.id)
    setEditingId(null)
  }

  const commitInlineEdit = () => {
    if (!editingId) return
    const targetId = editingId
    const nextText = editDraft
    setEditingId(null)
    onUpdateElements((els) =>
      els.map((e) => {
        if (e.id !== targetId) return e
        return e.type === 'equation' ? { ...e, formula: nextText } : { ...e, text: nextText }
      }),
    )
  }

  const startInlineEdit = (el: SlideElement) => {
    if (el.locked) return
    if (el.type === 'text' || el.type === 'shape' || el.type === 'action' || el.type === 'equation') {
      setEditingId(el.id)
      setEditDraft(el.type === 'equation' ? el.formula ?? '' : el.text ?? '')
    }
  }

  const toSlidePoint = (clientX: number, clientY: number, stageRect: DOMRect) => ({
    x: (clientX - stageRect.left) / scale,
    y: (clientY - stageRect.top) / scale,
  })

  const beginMove = (e: React.PointerEvent, el: SlideElement) => {
    if (drawTool !== 'select' || el.locked || editingId === el.id) return
    e.stopPropagation()

    // Select clicked element (Shift toggles; group expands)
    let activeIds = new Set(selectedIds)
    if (e.shiftKey) {
      if (activeIds.has(el.id)) activeIds.delete(el.id)
      else activeIds.add(el.id)
      onSelectIds(activeIds)
    } else if (!activeIds.has(el.id)) {
      activeIds = new Set([el.id])
      if (el.groupId) {
        slide.elements.filter((x) => x.groupId === el.groupId).forEach((x) => activeIds.add(x.id))
      }
      onSelectIds(activeIds)
    }

    const startX = e.clientX
    const startY = e.clientY
    const originals = new Map(
      slide.elements.filter((item) => activeIds.has(item.id) && !item.locked).map((item) => [item.id, { x: item.x, y: item.y }]),
    )
    const siblings = slide.elements.filter((item) => !activeIds.has(item.id) && !item.hidden)
    let moved = false

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / scale
      const dy = (ev.clientY - startY) / scale
      if (!moved && Math.hypot(dx, dy) < 3) return
      moved = true

      let snapDx = dx
      let snapDy = dy
      const primaryOrig = originals.get(el.id)

      if (primaryOrig && !ev.altKey && deck.grid?.guides !== false) {
        const res = computeSmartSnap(
          { x: primaryOrig.x + dx, y: primaryOrig.y + dy, w: el.w, h: el.h },
          siblings,
          deck.aspect,
        )
        snapDx = res.x - primaryOrig.x
        snapDy = res.y - primaryOrig.y
        setGuides(res.guides)
      } else if (primaryOrig && !ev.altKey && deck.grid?.snap) {
        const step = deck.grid.size || 20
        snapDx = Math.round((primaryOrig.x + dx) / step) * step - primaryOrig.x
        snapDy = Math.round((primaryOrig.y + dy) / step) * step - primaryOrig.y
        setGuides([])
      } else {
        setGuides([])
      }

      onUpdateElements((els) =>
        els.map((item) => {
          const orig = originals.get(item.id)
          if (!orig) return item
          return { ...item, x: Math.round(orig.x + snapDx), y: Math.round(orig.y + snapDy) }
        }),
      )
    }

    const onUp = () => {
      setGuides([])
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const beginResize = (e: React.PointerEvent, el: SlideElement, dir: HandleDir) => {
    e.stopPropagation()
    e.preventDefault()
    if (el.locked) return
    const startX = e.clientX
    const startY = e.clientY
    const orig = { x: el.x, y: el.y, w: el.w, h: el.h }
    const ratio = orig.w / Math.max(1, orig.h)

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / scale
      const dy = (ev.clientY - startY) / scale
      let { x, y, w, h } = orig

      if (dir.includes('e')) w = Math.max(24, orig.w + dx)
      if (dir.includes('s')) h = Math.max(20, orig.h + dy)
      if (dir.includes('w')) {
        w = Math.max(24, orig.w - dx)
        x = orig.x + (orig.w - w)
      }
      if (dir.includes('n')) {
        h = Math.max(20, orig.h - dy)
        y = orig.y + (orig.h - h)
      }

      // Images keep proportions by default unless Shift is held; other objects keep proportions when Shift is held
      const keepRatio = el.type === 'image' ? !ev.shiftKey : ev.shiftKey
      if (keepRatio && dir.length === 2) {
        h = Math.max(20, w / ratio)
        if (dir.includes('n')) y = orig.y + (orig.h - h)
      }

      onUpdateElements((els) =>
        els.map((item) => (item.id === el.id ? { ...item, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) } : item)),
      )
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const beginRotate = (e: React.PointerEvent, el: SlideElement, stageRect: DOMRect) => {
    e.stopPropagation()
    e.preventDefault()
    if (el.locked) return
    const cx = stageRect.left + (el.x + el.w / 2) * scale
    const cy = stageRect.top + (el.y + el.h / 2) * scale

    const onMove = (ev: PointerEvent) => {
      let deg = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90
      deg = ((deg % 360) + 360) % 360
      if (ev.shiftKey) deg = Math.round(deg / 15) * 15
      else deg = Math.round(deg)
      onUpdateElements((els) => els.map((item) => (item.id === el.id ? { ...item, rotation: deg } : item)))
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const stageWrapRef = useRef<HTMLDivElement>(null)

  const handleStagePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    if (editingId) commitInlineEdit()

    const stageRect = stageWrapRef.current?.getBoundingClientRect()
    if (!stageRect) return
    const start = toSlidePoint(e.clientX, e.clientY, stageRect)

    // Ink eraser: remove ink strokes near pointer
    if (drawTool === 'eraser') {
      const eraseNear = (pt: { x: number; y: number }) => {
        onUpdateElements((els) =>
          els.filter((el) => {
            if (el.type !== 'ink' || !el.points) return true
            return !el.points.some(([px, py]) => Math.hypot(el.x + px - pt.x, el.y + py - pt.y) < 18)
          }),
        )
      }
      eraseNear(start)
      const onMove = (ev: PointerEvent) => eraseNear(toSlidePoint(ev.clientX, ev.clientY, stageRect))
      const onUp = () => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      return
    }

    // Freehand pen / highlighter / pencil
    if (drawTool === 'pen' || drawTool === 'highlighter' || drawTool === 'pencil') {
      const pts: [number, number][] = [[start.x, start.y]]
      setInkDraft(pts)
      const onMove = (ev: PointerEvent) => {
        const pt = toSlidePoint(ev.clientX, ev.clientY, stageRect)
        pts.push([pt.x, pt.y])
        setInkDraft([...pts])
      }
      const onUp = () => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        setInkDraft(null)
        if (pts.length < 2) return
        const xs = pts.map((p) => p[0])
        const ys = pts.map((p) => p[1])
        const minX = Math.min(...xs)
        const minY = Math.min(...ys)
        const maxX = Math.max(...xs)
        const maxY = Math.max(...ys)
        const rel = pts.map(([px, py]) => [Math.round((px - minX) * 10) / 10, Math.round((py - minY) * 10) / 10] as [number, number])
        const inkEl: SlideElement = {
          id: slideUid(),
          type: 'ink',
          name: drawTool === 'highlighter' ? 'Highlighter' : 'Ink Stroke',
          x: Math.round(minX),
          y: Math.round(minY),
          w: Math.max(12, Math.round(maxX - minX)),
          h: Math.max(12, Math.round(maxY - minY)),
          strokeColor: drawColor,
          strokeWidth: drawTool === 'highlighter' ? Math.max(14, drawWidth * 3) : drawWidth,
          inkMode: drawTool,
          points: rel,
        }
        onUpdateElements((els) => [...els, inkEl])
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      return
    }

    // Marquee selection
    onSelectIds(new Set())
    const onMove = (ev: PointerEvent) => {
      const cur = toSlidePoint(ev.clientX, ev.clientY, stageRect)
      const mx = Math.min(start.x, cur.x)
      const my = Math.min(start.y, cur.y)
      const mw = Math.abs(cur.x - start.x)
      const mh = Math.abs(cur.y - start.y)
      if (mw > 4 || mh > 4) setMarquee({ x: mx, y: my, w: mw, h: mh })
    }
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      const cur = toSlidePoint(ev.clientX, ev.clientY, stageRect)
      const mx = Math.min(start.x, cur.x)
      const my = Math.min(start.y, cur.y)
      const mw = Math.abs(cur.x - start.x)
      const mh = Math.abs(cur.y - start.y)
      setMarquee(null)
      if (mw > 6 && mh > 6) {
        const hit = new Set<string>()
        for (const item of slide.elements) {
          if (item.hidden) continue
          if (item.x < mx + mw && item.x + item.w > mx && item.y < my + mh && item.y + item.h > my) {
            hit.add(item.id)
          }
        }
        onSelectIds(hit)
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  return (
    <div
      ref={viewportRef}
      aria-label="Slide canvas workspace"
      className={`relative flex flex-1 items-center justify-center overflow-auto bg-muted/40 p-6 ${dragHover ? 'ring-2 ring-primary ring-inset' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setDragHover(true)
      }}
      onDragLeave={() => setDragHover(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragHover(false)
        if (e.dataTransfer.files?.length) onDropFiles(e.dataTransfer.files)
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        onContextMenu(e, null)
      }}
    >
      {dragHover && (
        <div className="pointer-events-none absolute inset-4 z-40 flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-background/80 text-sm font-medium">
          Drop an image to insert on this slide, or a .pptx file to open it
        </div>
      )}

      <div className="relative flex flex-col items-center">
        {/* Optional horizontal ruler */}
        {deck.grid?.rulers && (
          <div
            className="mb-1 flex items-end justify-between border-b border-border bg-card px-1 text-[9px] text-muted-foreground select-none"
            style={{ width: sw * scale, height: 18 }}
          >
            {Array.from({ length: 11 }, (_, i) => (
              <span key={i}>{Math.round((sw / 10) * i)}</span>
            ))}
          </div>
        )}

        <div
          ref={stageWrapRef}
          className="relative shadow-lg ring-1 ring-border"
          style={{
            width: sw * scale,
            height: sh * scale,
            cursor: drawTool === 'select' ? 'default' : 'crosshair',
          }}
          onPointerDown={handleStagePointerDown}
        >
          <div
            style={{
              width: sw,
              height: sh,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
          >
            <SlideStage
              deck={deck}
              slide={slide}
              slideIndex={slideIndex}
              interactive
              matchedIds={matchedIds}
              editingId={editingId}
              onQuickInsert={onQuickInsert}
              onCellChange={(elId, row, col, val) => {
                onUpdateElements((els) =>
                  els.map((e) => {
                    if (e.id !== elId || !e.table) return e
                    const nextCells = e.table.cells.map((r, ri) =>
                      ri === row ? r.map((c, ci) => (ci === col ? val : c)) : r,
                    )
                    return { ...e, table: { ...e.table, cells: nextCells } }
                  }),
                )
              }}
              renderOverlay={(el) => {
                const isSelected = selectedIds.has(el.id)
                const isEditing = editingId === el.id
                const animIndices = (slide.animations ?? [])
                  .map((a, idx) => (a.elementId === el.id ? idx + 1 : null))
                  .filter((n): n is number => n !== null)

                return (
                  <>
                    {/* Hit surface for drag / double-click / context menu */}
                    {!isEditing && drawTool === 'select' && (
                      <div
                        className={`absolute inset-0 ${isSelected ? 'ring-2 ring-blue-500' : 'hover:ring-1 hover:ring-blue-400/60'} ${el.locked ? 'cursor-not-allowed' : 'cursor-move'}`}
                        style={{ pointerEvents: el.type === 'table' && isSelected ? 'none' : 'auto' }}
                        onPointerDown={(e) => beginMove(e, el)}
                        onDoubleClick={(e) => {
                          e.stopPropagation()
                          startInlineEdit(el)
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          if (!selectedIds.has(el.id)) onSelectIds(new Set([el.id]))
                          onContextMenu(e, el.id)
                        }}
                      />
                    )}

                    {/* Table drag border when selected */}
                    {el.type === 'table' && isSelected && drawTool === 'select' && (
                      <div
                        className="absolute -top-3 left-0 right-0 h-3 cursor-move rounded-t bg-blue-500/80 text-center text-[9px] leading-3 text-white"
                        onPointerDown={(e) => beginMove(e, el)}
                      >
                        Table
                      </div>
                    )}

                    {/* Animation order badge */}
                    {animIndices.length > 0 && (
                      <div className="pointer-events-none absolute -top-2.5 -left-2.5 z-20 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white shadow">
                        {animIndices.join(',')}
                      </div>
                    )}

                    {/* Inline text / equation editor */}
                    {isEditing && (
                      <textarea
                        aria-label="Edit slide text"
                        autoFocus
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        onBlur={commitInlineEdit}
                        onPointerDown={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape' || ((e.metaKey || e.ctrlKey) && e.key === 'Enter')) {
                            e.preventDefault()
                            commitInlineEdit()
                          }
                        }}
                        className="absolute inset-0 z-30 h-full w-full resize-none rounded bg-transparent outline-2 outline-blue-500"
                        style={{
                          padding: el.padding ?? 10,
                          fontFamily: slideFontStack(el.fontFamily ?? theme.bodyFont),
                          fontSize: el.fontSize ?? 20,
                          fontWeight: el.bold ? 700 : 400,
                          fontStyle: el.italic ? 'italic' : 'normal',
                          color: el.textColor || theme.text,
                          textAlign: el.textAlign ?? 'left',
                          lineHeight: el.lineHeight ?? 1.35,
                        }}
                      />
                    )}

                    {/* Resize & Rotate handles for single selected unlocked element */}
                    {isSelected && !isEditing && !el.locked && selectedIds.size === 1 && drawTool === 'select' && (
                      <>
                        {HANDLES.map((h) => (
                          <div
                            key={h.dir}
                            onPointerDown={(e) => beginResize(e, el, h.dir)}
                            className="absolute z-20 size-2.5 rounded-full border border-blue-600 bg-white shadow-sm"
                            style={{ ...h.style, cursor: h.cursor }}
                          />
                        ))}
                        <div
                          title="Rotate (hold Shift for 15° steps)"
                          onPointerDown={(e) => {
                            const rect = stageWrapRef.current?.getBoundingClientRect()
                            if (rect) beginRotate(e, el, rect)
                          }}
                          className="absolute -top-7 left-1/2 z-20 flex size-5 -translate-x-1/2 cursor-grab items-center justify-center rounded-full border border-blue-600 bg-white text-blue-600 shadow-sm active:cursor-grabbing"
                        >
                          <RotateCw className="size-3" />
                        </div>
                      </>
                    )}
                  </>
                )
              }}
            />

            {/* Optional Grid overlay */}
            {deck.grid?.visible && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(100,116,139,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(100,116,139,0.16) 1px, transparent 1px)',
                  backgroundSize: `${deck.grid.size}px ${deck.grid.size}px`,
                }}
              />
            )}

            {/* Smart Snap Guide lines */}
            {guides.map((g, idx) =>
              g.axis === 'x' ? (
                <div
                  key={`gx-${idx}`}
                  className="pointer-events-none absolute inset-y-0 z-30 w-px bg-rose-500"
                  style={{ left: g.pos }}
                />
              ) : (
                <div
                  key={`gy-${idx}`}
                  className="pointer-events-none absolute inset-x-0 z-30 h-px bg-rose-500"
                  style={{ top: g.pos }}
                />
              ),
            )}

            {/* Live Ink preview stroke */}
            {inkDraft && inkDraft.length > 1 && (
              <svg className="pointer-events-none absolute inset-0 z-30 h-full w-full" viewBox={`0 0 ${sw} ${sh}`}>
                <polyline
                  points={inkDraft.map(([x, y]) => `${x},${y}`).join(' ')}
                  fill="none"
                  stroke={drawColor}
                  strokeWidth={drawTool === 'highlighter' ? Math.max(14, drawWidth * 3) : drawWidth}
                  strokeOpacity={drawTool === 'highlighter' ? 0.42 : 1}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}

            {/* Marquee selection rectangle */}
            {marquee && (
              <div
                className="pointer-events-none absolute z-30 border border-blue-500 bg-blue-500/10"
                style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
