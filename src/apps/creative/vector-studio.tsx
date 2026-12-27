import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Circle,
  Copy,
  Download,
  Grid3x3,
  Minus,
  MousePointer2,
  PenTool,
  Square,
  Trash2,
  Triangle,
  Type,
} from 'lucide-react'
import { toast } from 'sonner'
import { StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadBlob, downloadTextFile, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

type VectorKind = 'rect' | 'ellipse' | 'line' | 'polygon' | 'path' | 'text'
type VectorTool = 'select' | VectorKind

interface VectorElement {
  id: string
  kind: VectorKind
  name: string
  x: number
  y: number
  width: number
  height: number
  fill: string
  stroke: string
  strokeWidth: number
  opacity: number
  rotation: number
  sides?: number
  text?: string
  fontSize?: number
  points?: Array<{ x: number; y: number }>
}

const ARTBOARD_W = 840
const ARTBOARD_H = 540
const GRID_STEP = 20

const INITIAL_ELEMENTS: VectorElement[] = [
  {
    id: 'vec_bg_card',
    kind: 'rect',
    name: 'Card Frame',
    x: 160,
    y: 100,
    width: 520,
    height: 320,
    fill: '#eef2ff',
    stroke: '#4f46e5',
    strokeWidth: 3,
    opacity: 1,
    rotation: 0,
  },
  {
    id: 'vec_badge',
    kind: 'ellipse',
    name: 'Accent Circle',
    x: 210,
    y: 160,
    width: 140,
    height: 140,
    fill: '#6366f1',
    stroke: '#312e81',
    strokeWidth: 2,
    opacity: 0.9,
    rotation: 0,
  },
  {
    id: 'vec_tri',
    kind: 'polygon',
    name: 'Triangle Mark',
    x: 420,
    y: 170,
    width: 130,
    height: 120,
    fill: '#f59e0b',
    stroke: '#b45309',
    strokeWidth: 2,
    opacity: 0.95,
    rotation: 0,
    sides: 3,
  },
  {
    id: 'vec_title',
    kind: 'text',
    name: 'Title',
    x: 220,
    y: 350,
    width: 360,
    height: 44,
    fill: '#1e1b4b',
    stroke: 'none',
    strokeWidth: 0,
    opacity: 1,
    rotation: 0,
    text: 'Pad Vector Studio',
    fontSize: 34,
  },
]

function polygonPoints(el: VectorElement): string {
  const sides = Math.max(3, Math.min(12, el.sides ?? 3))
  const cx = el.x + el.width / 2
  const cy = el.y + el.height / 2
  const rx = el.width / 2
  const ry = el.height / 2
  const pts: string[] = []
  for (let i = 0; i < sides; i += 1) {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / sides
    pts.push(`${(cx + rx * Math.cos(angle)).toFixed(1)},${(cy + ry * Math.sin(angle)).toFixed(1)}`)
  }
  return pts.join(' ')
}

function pathD(el: VectorElement): string {
  const pts = el.points
  if (!pts || pts.length === 0) return ''
  return pts
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${(el.x + p.x).toFixed(1)} ${(el.y + p.y).toFixed(1)}`)
    .join(' ')
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function elementTransform(el: VectorElement): string | undefined {
  if (!el.rotation) return undefined
  const cx = el.x + el.width / 2
  const cy = el.y + el.height / 2
  return `rotate(${el.rotation} ${cx.toFixed(1)} ${cy.toFixed(1)})`
}

function renderElementSvgString(el: VectorElement): string {
  const transform = elementTransform(el)
  const common = `opacity="${el.opacity}"${transform ? ` transform="${transform}"` : ''}`
  switch (el.kind) {
    case 'rect':
      return `<rect x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" rx="4" fill="${el.fill}" stroke="${el.stroke}" stroke-width="${el.strokeWidth}" ${common} />`
    case 'ellipse':
      return `<ellipse cx="${el.x + el.width / 2}" cy="${el.y + el.height / 2}" rx="${el.width / 2}" ry="${el.height / 2}" fill="${el.fill}" stroke="${el.stroke}" stroke-width="${el.strokeWidth}" ${common} />`
    case 'line':
      return `<line x1="${el.x}" y1="${el.y}" x2="${el.x + el.width}" y2="${el.y + el.height}" stroke="${el.stroke === 'none' ? '#111827' : el.stroke}" stroke-width="${Math.max(1, el.strokeWidth)}" stroke-linecap="round" ${common} />`
    case 'polygon':
      return `<polygon points="${polygonPoints(el)}" fill="${el.fill}" stroke="${el.stroke}" stroke-width="${el.strokeWidth}" stroke-linejoin="round" ${common} />`
    case 'path':
      return `<path d="${pathD(el)}" fill="none" stroke="${el.stroke === 'none' ? '#111827' : el.stroke}" stroke-width="${Math.max(1, el.strokeWidth)}" stroke-linecap="round" stroke-linejoin="round" ${common} />`
    case 'text':
      return `<text x="${el.x}" y="${el.y + (el.fontSize ?? 28)}" fill="${el.fill}" font-size="${el.fontSize ?? 28}" font-family="system-ui, -apple-system, sans-serif" font-weight="600" ${common}>${escapeXml(el.text ?? 'Text')}</text>`
  }
}

export default function VectorStudioApp() {
  const [elements, setElements, meta] = useAppState<VectorElement[]>(
    'vector-studio',
    'elements',
    INITIAL_ELEMENTS,
  )
  const [tool, setTool] = useState<VectorTool>('select')
  const [selectedId, setSelectedId] = useState<string | null>(INITIAL_ELEMENTS[0]?.id ?? null)
  const [snapToGrid, setSnapToGrid] = useState(true)

  const svgRef = useRef<SVGSVGElement | null>(null)
  const interactionRef = useRef<
    | { mode: 'move'; id: string; startX: number; startY: number; origX: number; origY: number }
    | { mode: 'resize'; id: string; startX: number; startY: number; origW: number; origH: number }
    | { mode: 'draw'; id: string; startX: number; startY: number }
    | null
  >(null)

  const selected = elements.find((el) => el.id === selectedId) ?? null

  const snap = (v: number) => (snapToGrid ? Math.round(v / GRID_STEP) * GRID_STEP : Math.round(v))

  const getSvgPoint = (e: ReactPointerEvent<SVGSVGElement>): { x: number; y: number } => {
    const svg = svgRef.current
    if (!svg) return { x: 0, y: 0 }
    const rect = svg.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / rect.width) * ARTBOARD_W,
      y: ((e.clientY - rect.top) / rect.height) * ARTBOARD_H,
    }
  }

  const updateSelected = (patch: Partial<VectorElement>) => {
    if (!selectedId) return
    setElements((prev) => prev.map((el) => (el.id === selectedId ? { ...el, ...patch } : el)))
  }

  const handleSvgPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    const pt = getSvgPoint(e)

    if (tool === 'select') {
      if (e.target === e.currentTarget) {
        setSelectedId(null)
      }
      return
    }

    e.currentTarget.setPointerCapture(e.pointerId)
    const id = uid('vec')
    const sx = snap(pt.x)
    const sy = snap(pt.y)

    if (tool === 'text') {
      const next: VectorElement = {
        id,
        kind: 'text',
        name: `Text ${elements.length + 1}`,
        x: sx,
        y: sy,
        width: 180,
        height: 36,
        fill: '#0f172a',
        stroke: 'none',
        strokeWidth: 0,
        opacity: 1,
        rotation: 0,
        text: 'New Label',
        fontSize: 28,
      }
      setElements((prev) => [...prev, next])
      setSelectedId(id)
      setTool('select')
      return
    }

    if (tool === 'path') {
      const next: VectorElement = {
        id,
        kind: 'path',
        name: `Path ${elements.length + 1}`,
        x: Math.round(pt.x),
        y: Math.round(pt.y),
        width: 10,
        height: 10,
        fill: 'none',
        stroke: '#2563eb',
        strokeWidth: 3,
        opacity: 1,
        rotation: 0,
        points: [{ x: 0, y: 0 }],
      }
      setElements((prev) => [...prev, next])
      setSelectedId(id)
      interactionRef.current = { mode: 'draw', id, startX: pt.x, startY: pt.y }
      return
    }

    const baseFill =
      tool === 'line' ? 'none' : tool === 'polygon' ? '#f59e0b' : tool === 'ellipse' ? '#10b981' : '#3b82f6'
    const next: VectorElement = {
      id,
      kind: tool,
      name: `${tool.charAt(0).toUpperCase() + tool.slice(1)} ${elements.length + 1}`,
      x: sx,
      y: sy,
      width: 2,
      height: 2,
      fill: baseFill,
      stroke: '#0f172a',
      strokeWidth: tool === 'line' ? 3 : 2,
      opacity: 1,
      rotation: 0,
      sides: tool === 'polygon' ? 3 : undefined,
    }
    setElements((prev) => [...prev, next])
    setSelectedId(id)
    interactionRef.current = { mode: 'draw', id, startX: sx, startY: sy }
  }

  const handleElementPointerDown = (e: ReactPointerEvent<SVGElement>, el: VectorElement) => {
    if (tool !== 'select') return
    e.stopPropagation()
    setSelectedId(el.id)
    svgRef.current?.setPointerCapture(e.pointerId)
    const pt = getSvgPoint(e as unknown as ReactPointerEvent<SVGSVGElement>)
    interactionRef.current = {
      mode: 'move',
      id: el.id,
      startX: pt.x,
      startY: pt.y,
      origX: el.x,
      origY: el.y,
    }
  }

  const handleResizePointerDown = (e: ReactPointerEvent<SVGRectElement>, el: VectorElement) => {
    e.stopPropagation()
    svgRef.current?.setPointerCapture(e.pointerId)
    const pt = getSvgPoint(e as unknown as ReactPointerEvent<SVGSVGElement>)
    interactionRef.current = {
      mode: 'resize',
      id: el.id,
      startX: pt.x,
      startY: pt.y,
      origW: el.width,
      origH: el.height,
    }
  }

  const handleSvgPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const active = interactionRef.current
    if (!active) return
    const pt = getSvgPoint(e)

    if (active.mode === 'move') {
      const nx = snap(active.origX + (pt.x - active.startX))
      const ny = snap(active.origY + (pt.y - active.startY))
      setElements((prev) => prev.map((el) => (el.id === active.id ? { ...el, x: nx, y: ny } : el)))
      return
    }

    if (active.mode === 'resize') {
      const nw = Math.max(10, snap(active.origW + (pt.x - active.startX)))
      const nh = Math.max(10, snap(active.origH + (pt.y - active.startY)))
      setElements((prev) =>
        prev.map((el) => (el.id === active.id ? { ...el, width: nw, height: nh } : el)),
      )
      return
    }

    if (active.mode === 'draw') {
      setElements((prev) =>
        prev.map((el) => {
          if (el.id !== active.id) return el
          if (el.kind === 'path') {
            const relX = pt.x - el.x
            const relY = pt.y - el.y
            const nextPts = [...(el.points ?? []), { x: relX, y: relY }]
            const xs = nextPts.map((p) => p.x)
            const ys = nextPts.map((p) => p.y)
            const maxW = Math.max(10, Math.max(...xs) - Math.min(...xs))
            const maxH = Math.max(10, Math.max(...ys) - Math.min(...ys))
            return { ...el, points: nextPts, width: Math.round(maxW), height: Math.round(maxH) }
          }
          if (el.kind === 'line') {
            return {
              ...el,
              width: snap(pt.x) - active.startX,
              height: snap(pt.y) - active.startY,
            }
          }
          const x = Math.min(active.startX, snap(pt.x))
          const y = Math.min(active.startY, snap(pt.y))
          const width = Math.max(10, Math.abs(snap(pt.x) - active.startX))
          const height = Math.max(10, Math.abs(snap(pt.y) - active.startY))
          return { ...el, x, y, width, height }
        }),
      )
    }
  }

  const handleSvgPointerUp = () => {
    if (interactionRef.current?.mode === 'draw' && tool !== 'path') {
      setTool('select')
    }
    interactionRef.current = null
  }

  const moveLayer = (dir: 'up' | 'down') => {
    if (!selectedId) return
    setElements((prev) => {
      const idx = prev.findIndex((el) => el.id === selectedId)
      if (idx === -1) return prev
      const target = dir === 'up' ? idx + 1 : idx - 1
      if (target < 0 || target >= prev.length) return prev
      const copy = [...prev]
      const [item] = copy.splice(idx, 1)
      copy.splice(target, 0, item)
      return copy
    })
  }

  const duplicateSelected = () => {
    if (!selected) return
    const copy: VectorElement = {
      ...selected,
      id: uid('vec'),
      name: `${selected.name} Copy`,
      x: selected.x + 20,
      y: selected.y + 20,
      points: selected.points ? selected.points.map((p) => ({ ...p })) : undefined,
    }
    setElements((prev) => [...prev, copy])
    setSelectedId(copy.id)
  }

  const deleteSelected = () => {
    if (!selectedId) return
    setElements((prev) => prev.filter((el) => el.id !== selectedId))
    setSelectedId(null)
  }

  const buildCleanSvg = () => {
    const body = elements.map(renderElementSvgString).join('\n  ')
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ARTBOARD_W} ${ARTBOARD_H}" width="${ARTBOARD_W}" height="${ARTBOARD_H}">\n  <rect width="100%" height="100%" fill="#ffffff" />\n  ${body}\n</svg>`
  }

  const handleExportSvg = () => {
    downloadTextFile('vector-studio.svg', buildCleanSvg(), 'image/svg+xml;charset=utf-8')
    toast.success('Exported SVG')
  }

  const handleExportPng = () => {
    const svgText = buildCleanSvg()
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = ARTBOARD_W * 2
      canvas.height = ARTBOARD_H * 2
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.scale(2, 2)
        ctx.drawImage(img, 0, 0)
        canvas.toBlob((pngBlob) => {
          if (pngBlob) {
            downloadBlob('vector-studio.png', pngBlob)
            toast.success('Exported PNG (2×)')
          }
        }, 'image/png')
      }
      URL.revokeObjectURL(url)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      toast.error('Failed to rasterize SVG')
    }
    img.src = url
  }

  const tools: ReadonlyArray<{ id: VectorTool; label: string; icon: typeof MousePointer2 }> = [
    { id: 'select', label: 'Select', icon: MousePointer2 },
    { id: 'rect', label: 'Rect', icon: Square },
    { id: 'ellipse', label: 'Ellipse', icon: Circle },
    { id: 'line', label: 'Line', icon: Minus },
    { id: 'polygon', label: 'Polygon', icon: Triangle },
    { id: 'path', label: 'Freehand', icon: PenTool },
    { id: 'text', label: 'Text', icon: Type },
  ]

  return (
    <WorkspaceFrame
      title="Vector Studio"
      subtitle="Interactive SVG artboard with shapes, freehand paths, text, layers, snap-to-grid, and SVG/PNG export."
      actions={
        <>
          <StatusPill label={`${elements.length} layers`} tone="info" />
          <Button
            variant={snapToGrid ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => setSnapToGrid((s) => !s)}
          >
            <Grid3x3 className="size-3.5" />
            Snap {snapToGrid ? 'On' : 'Off'}
          </Button>
          <Button variant="outline" size="sm" onClick={meta.reset}>
            Reset Demo
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportPng}>
            <Download className="size-3.5" />
            PNG
          </Button>
          <Button size="sm" onClick={handleExportSvg}>
            <Download className="size-3.5" />
            Export SVG
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_1fr_270px]">
        {/* Left Tools + Layers */}
        <div className="flex flex-col gap-4 rounded-xl border bg-card p-3.5">
          <div className="space-y-2">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Tools</Label>
            <div className="grid grid-cols-2 gap-1.5">
              {tools.map(({ id, label, icon: Icon }) => (
                <Button
                  key={id}
                  variant={tool === id ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setTool(id)}
                  className="justify-start"
                >
                  <Icon className="size-3.5" />
                  {label}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-2 border-t pt-3">
            <div className="flex items-center justify-between">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Layers</Label>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => moveLayer('up')}
                  disabled={!selected}
                  title="Bring Forward"
                >
                  <ArrowUp className="size-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => moveLayer('down')}
                  disabled={!selected}
                  title="Send Backward"
                >
                  <ArrowDown className="size-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={duplicateSelected}
                  disabled={!selected}
                  title="Duplicate"
                >
                  <Copy className="size-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={deleteSelected}
                  disabled={!selected}
                  title="Delete"
                >
                  <Trash2 className="size-3 text-destructive" />
                </Button>
              </div>
            </div>

            <div className="flex max-h-72 flex-col gap-1 overflow-y-auto">
              {[...elements].reverse().map((el) => (
                <button
                  key={el.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(el.id)
                    setTool('select')
                  }}
                  className={`flex items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition ${
                    el.id === selectedId
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-muted text-foreground'
                  }`}
                >
                  <span className="truncate font-medium">{el.name}</span>
                  <span className="ml-2 text-[10px] uppercase opacity-70">{el.kind}</span>
                </button>
              ))}
              {elements.length === 0 && (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  Pick a shape tool and drag on the artboard.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Center SVG Artboard */}
        <div className="flex items-center justify-center rounded-xl border bg-muted/40 p-4">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${ARTBOARD_W} ${ARTBOARD_H}`}
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            className={`aspect-[840/540] w-full max-w-[840px] touch-none rounded-lg border bg-white shadow-sm ${
              tool === 'select' ? 'cursor-default' : 'cursor-crosshair'
            }`}
          >
            {snapToGrid && (
              <defs>
                <pattern id="vec-grid" width={GRID_STEP} height={GRID_STEP} patternUnits="userSpaceOnUse">
                  <path
                    d={`M ${GRID_STEP} 0 L 0 0 0 ${GRID_STEP}`}
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="0.75"
                  />
                </pattern>
              </defs>
            )}
            {snapToGrid && <rect width={ARTBOARD_W} height={ARTBOARD_H} fill="url(#vec-grid)" pointerEvents="none" />}

            {elements.map((el) => {
              const transform = elementTransform(el)
              const cursorClass = tool === 'select' ? 'cursor-move' : 'pointer-events-none'
              switch (el.kind) {
                case 'rect':
                  return (
                    <rect
                      key={el.id}
                      x={el.x}
                      y={el.y}
                      width={el.width}
                      height={el.height}
                      rx={4}
                      fill={el.fill}
                      stroke={el.stroke}
                      strokeWidth={el.strokeWidth}
                      opacity={el.opacity}
                      transform={transform}
                      className={cursorClass}
                      onPointerDown={(e) => handleElementPointerDown(e, el)}
                    />
                  )
                case 'ellipse':
                  return (
                    <ellipse
                      key={el.id}
                      cx={el.x + el.width / 2}
                      cy={el.y + el.height / 2}
                      rx={el.width / 2}
                      ry={el.height / 2}
                      fill={el.fill}
                      stroke={el.stroke}
                      strokeWidth={el.strokeWidth}
                      opacity={el.opacity}
                      transform={transform}
                      className={cursorClass}
                      onPointerDown={(e) => handleElementPointerDown(e, el)}
                    />
                  )
                case 'line':
                  return (
                    <line
                      key={el.id}
                      x1={el.x}
                      y1={el.y}
                      x2={el.x + el.width}
                      y2={el.y + el.height}
                      stroke={el.stroke === 'none' ? '#0f172a' : el.stroke}
                      strokeWidth={Math.max(2, el.strokeWidth)}
                      strokeLinecap="round"
                      opacity={el.opacity}
                      transform={transform}
                      className={cursorClass}
                      onPointerDown={(e) => handleElementPointerDown(e, el)}
                    />
                  )
                case 'polygon':
                  return (
                    <polygon
                      key={el.id}
                      points={polygonPoints(el)}
                      fill={el.fill}
                      stroke={el.stroke}
                      strokeWidth={el.strokeWidth}
                      strokeLinejoin="round"
                      opacity={el.opacity}
                      transform={transform}
                      className={cursorClass}
                      onPointerDown={(e) => handleElementPointerDown(e, el)}
                    />
                  )
                case 'path':
                  return (
                    <path
                      key={el.id}
                      d={pathD(el)}
                      fill="none"
                      stroke={el.stroke === 'none' ? '#0f172a' : el.stroke}
                      strokeWidth={Math.max(2, el.strokeWidth)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity={el.opacity}
                      transform={transform}
                      className={cursorClass}
                      onPointerDown={(e) => handleElementPointerDown(e, el)}
                    />
                  )
                case 'text':
                  return (
                    <text
                      key={el.id}
                      x={el.x}
                      y={el.y + (el.fontSize ?? 28)}
                      fill={el.fill}
                      fontSize={el.fontSize ?? 28}
                      fontWeight={600}
                      fontFamily="system-ui, -apple-system, sans-serif"
                      opacity={el.opacity}
                      transform={transform}
                      className={`select-none ${cursorClass}`}
                      onPointerDown={(e) => handleElementPointerDown(e, el)}
                    >
                      {el.text ?? 'Text'}
                    </text>
                  )
              }
            })}

            {/* Selection Box + Resize Handle */}
            {selected && (
              <g transform={elementTransform(selected)}>
                <rect
                  x={Math.min(selected.x, selected.x + selected.width) - 3}
                  y={Math.min(selected.y, selected.y + selected.height) - 3}
                  width={Math.abs(selected.width) + 6}
                  height={Math.abs(selected.height) + 6}
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  pointerEvents="none"
                />
                {selected.kind !== 'path' && (
                  <rect
                    x={selected.x + selected.width - 5}
                    y={selected.y + selected.height - 5}
                    width={10}
                    height={10}
                    rx={2}
                    fill="#ffffff"
                    stroke="#2563eb"
                    strokeWidth={2}
                    className="cursor-nwse-resize"
                    onPointerDown={(e) => handleResizePointerDown(e, selected)}
                  />
                )}
              </g>
            )}
          </svg>
        </div>

        {/* Right Inspector Panel */}
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
          <span className="text-sm font-semibold">Inspector</span>
          {selected ? (
            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <Label htmlFor="vec-name" className="text-xs">
                  Name
                </Label>
                <Input
                  id="vec-name"
                  value={selected.name}
                  onChange={(e) => updateSelected({ name: e.target.value })}
                />
              </div>

              {selected.kind === 'text' && (
                <div className="space-y-2">
                  <div className="space-y-1">
                    <Label htmlFor="vec-text" className="text-xs">
                      Text Content
                    </Label>
                    <Input
                      id="vec-text"
                      value={selected.text ?? ''}
                      onChange={(e) => updateSelected({ text: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="vec-fontsize" className="text-xs">
                      Font Size
                    </Label>
                    <Input
                      id="vec-fontsize"
                      type="number"
                      min={10}
                      max={140}
                      value={selected.fontSize ?? 28}
                      onChange={(e) => updateSelected({ fontSize: Number(e.target.value) || 12 })}
                    />
                  </div>
                </div>
              )}

              {selected.kind === 'polygon' && (
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <Label htmlFor="vec-sides" className="text-xs">
                      Polygon Sides
                    </Label>
                    <span className="font-mono text-muted-foreground">{selected.sides ?? 3}</span>
                  </div>
                  <input
                    id="vec-sides"
                    type="range"
                    min={3}
                    max={10}
                    value={selected.sides ?? 3}
                    onChange={(e) => updateSelected({ sides: Number(e.target.value) })}
                    className="w-full accent-primary"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">X</Label>
                  <Input
                    type="number"
                    value={Math.round(selected.x)}
                    onChange={(e) => updateSelected({ x: Number(e.target.value) || 0 })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Y</Label>
                  <Input
                    type="number"
                    value={Math.round(selected.y)}
                    onChange={(e) => updateSelected({ y: Number(e.target.value) || 0 })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Width</Label>
                  <Input
                    type="number"
                    value={Math.round(selected.width)}
                    onChange={(e) => updateSelected({ width: Number(e.target.value) || 1 })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Height</Label>
                  <Input
                    type="number"
                    value={Math.round(selected.height)}
                    onChange={(e) => updateSelected({ height: Number(e.target.value) || 1 })}
                  />
                </div>
              </div>

              <div className="space-y-2 border-t pt-2.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Fill</Label>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant={selected.fill === 'none' ? 'secondary' : 'outline'}
                      size="xs"
                      onClick={() =>
                        updateSelected({ fill: selected.fill === 'none' ? '#3b82f6' : 'none' })
                      }
                    >
                      {selected.fill === 'none' ? 'None' : 'Solid'}
                    </Button>
                    <input
                      type="color"
                      value={selected.fill === 'none' ? '#ffffff' : selected.fill}
                      onChange={(e) => updateSelected({ fill: e.target.value })}
                      className="h-6 w-10 cursor-pointer rounded border bg-transparent"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <Label className="text-xs">Stroke</Label>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant={selected.stroke === 'none' ? 'secondary' : 'outline'}
                      size="xs"
                      onClick={() =>
                        updateSelected({ stroke: selected.stroke === 'none' ? '#0f172a' : 'none' })
                      }
                    >
                      {selected.stroke === 'none' ? 'None' : 'Color'}
                    </Button>
                    <input
                      type="color"
                      value={selected.stroke === 'none' ? '#0f172a' : selected.stroke}
                      onChange={(e) => updateSelected({ stroke: e.target.value })}
                      className="h-6 w-10 cursor-pointer rounded border bg-transparent"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span>Stroke Width</span>
                    <span className="font-mono text-muted-foreground">{selected.strokeWidth}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    value={selected.strokeWidth}
                    onChange={(e) => updateSelected({ strokeWidth: Number(e.target.value) })}
                    className="w-full accent-primary"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span>Opacity</span>
                    <span className="font-mono text-muted-foreground">
                      {Math.round(selected.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(selected.opacity * 100)}
                    onChange={(e) => updateSelected({ opacity: Number(e.target.value) / 100 })}
                    className="w-full accent-primary"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span>Rotation</span>
                    <span className="font-mono text-muted-foreground">{selected.rotation}°</span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={selected.rotation}
                    onChange={(e) => updateSelected({ rotation: Number(e.target.value) })}
                    className="w-full accent-primary"
                  />
                </div>
              </div>
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-muted-foreground">
              Select a vector element on the artboard or in the Layers list to edit its properties.
            </p>
          )}
        </div>
      </div>
    </WorkspaceFrame>
  )
}
