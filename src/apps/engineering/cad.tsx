import { useCallback, useMemo, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent, WheelEvent as ReactWheelEvent } from 'react'
import {
  Circle as CircleIcon,
  Download,
  Eye,
  EyeOff,
  Grid3x3,
  Hand,
  Layers,
  Lock,
  Maximize2,
  Minus,
  MousePointer2,
  Plus,
  RotateCcw,
  Ruler,
  Square,
  Trash2,
  Undo2,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { toast } from 'sonner'
import { MetricTile, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadTextFile, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

type ToolMode = 'select' | 'pan' | 'line' | 'rect' | 'circle' | 'dimension'

interface CadLayer {
  id: string
  name: string
  color: string
  visible: boolean
  locked: boolean
}

interface LineEntity {
  id: string
  type: 'line'
  layerId: string
  x1: number
  y1: number
  x2: number
  y2: number
  strokeWidth: number
}

interface RectEntity {
  id: string
  type: 'rect'
  layerId: string
  x: number
  y: number
  width: number
  height: number
  strokeWidth: number
}

interface CircleEntity {
  id: string
  type: 'circle'
  layerId: string
  cx: number
  cy: number
  r: number
  strokeWidth: number
}

interface DimensionEntity {
  id: string
  type: 'dimension'
  layerId: string
  x1: number
  y1: number
  x2: number
  y2: number
  offset: number
}

type CadEntity = LineEntity | RectEntity | CircleEntity | DimensionEntity

interface CadDocument {
  layers: CadLayer[]
  entities: CadEntity[]
  activeLayerId: string
  gridSpacing: number
  snapToGrid: boolean
}

interface Point2D {
  x: number
  y: number
}

interface ViewState {
  panX: number
  panY: number
  zoom: number
}

const LAYER_COLORS = [
  '#38bdf8',
  '#f59e0b',
  '#10b981',
  '#f43f5e',
  '#a78bfa',
  '#ec4899',
  '#e2e8f0',
] as const

const GRID_OPTIONS = [1, 5, 10, 20] as const

const INITIAL_DOC: CadDocument = {
  activeLayerId: 'layer_outline',
  gridSpacing: 5,
  snapToGrid: true,
  layers: [
    { id: 'layer_outline', name: 'Outline', color: '#38bdf8', visible: true, locked: false },
    { id: 'layer_holes', name: 'Holes & Bores', color: '#10b981', visible: true, locked: false },
    { id: 'layer_center', name: 'Centerlines', color: '#f43f5e', visible: true, locked: false },
    { id: 'layer_dims', name: 'Dimensions', color: '#f59e0b', visible: true, locked: false },
  ],
  entities: [
    { id: 'ent_plate', type: 'rect', layerId: 'layer_outline', x: 0, y: 0, width: 160, height: 100, strokeWidth: 1.8 },
    { id: 'ent_slot', type: 'rect', layerId: 'layer_outline', x: 55, y: 15, width: 50, height: 16, strokeWidth: 1.4 },
    { id: 'ent_bore', type: 'circle', layerId: 'layer_holes', cx: 80, cy: 55, r: 22, strokeWidth: 1.6 },
    { id: 'ent_h1', type: 'circle', layerId: 'layer_holes', cx: 18, cy: 18, r: 6, strokeWidth: 1.4 },
    { id: 'ent_h2', type: 'circle', layerId: 'layer_holes', cx: 142, cy: 18, r: 6, strokeWidth: 1.4 },
    { id: 'ent_h3', type: 'circle', layerId: 'layer_holes', cx: 18, cy: 82, r: 6, strokeWidth: 1.4 },
    { id: 'ent_h4', type: 'circle', layerId: 'layer_holes', cx: 142, cy: 82, r: 6, strokeWidth: 1.4 },
    { id: 'ent_cl_h', type: 'line', layerId: 'layer_center', x1: -10, y1: 55, x2: 170, y2: 55, strokeWidth: 0.9 },
    { id: 'ent_cl_v', type: 'line', layerId: 'layer_center', x1: 80, y1: -10, x2: 80, y2: 110, strokeWidth: 0.9 },
    { id: 'ent_dim_w', type: 'dimension', layerId: 'layer_dims', x1: 0, y1: 100, x2: 160, y2: 100, offset: 18 },
    { id: 'ent_dim_h', type: 'dimension', layerId: 'layer_dims', x1: 160, y1: 0, x2: 160, y2: 100, offset: 18 },
    { id: 'ent_dim_holes', type: 'dimension', layerId: 'layer_dims', x1: 18, y1: 18, x2: 142, y2: 18, offset: -26 },
  ],
}

function roundMm(value: number): number {
  return Math.round(value * 100) / 100
}

function snapValue(value: number, spacing: number, enabled: boolean): number {
  if (!enabled || spacing <= 0) return roundMm(value)
  return roundMm(Math.round(value / spacing) * spacing)
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return Math.hypot(px - x1, py - y1)
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

function computeDimensionGeometry(ent: DimensionEntity): {
  ax1: number
  ay1: number
  ax2: number
  ay2: number
  midX: number
  midY: number
  length: number
  angleDeg: number
} {
  const dx = ent.x2 - ent.x1
  const dy = ent.y2 - ent.y1
  const length = Math.hypot(dx, dy)
  const ux = length > 0 ? dx / length : 1
  const uy = length > 0 ? dy / length : 0
  const nx = -uy
  const ny = ux
  const ax1 = ent.x1 + nx * ent.offset
  const ay1 = ent.y1 + ny * ent.offset
  const ax2 = ent.x2 + nx * ent.offset
  const ay2 = ent.y2 + ny * ent.offset
  const midX = (ax1 + ax2) / 2
  const midY = (ay1 + ay2) / 2
  let angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI
  if (angleDeg > 90 || angleDeg < -90) {
    angleDeg += 180
  }
  return { ax1, ay1, ax2, ay2, midX, midY, length, angleDeg }
}

function entityBounds(ent: CadEntity): { minX: number; minY: number; maxX: number; maxY: number } {
  switch (ent.type) {
    case 'line':
      return {
        minX: Math.min(ent.x1, ent.x2),
        minY: Math.min(ent.y1, ent.y2),
        maxX: Math.max(ent.x1, ent.x2),
        maxY: Math.max(ent.y1, ent.y2),
      }
    case 'rect':
      return {
        minX: Math.min(ent.x, ent.x + ent.width),
        minY: Math.min(ent.y, ent.y + ent.height),
        maxX: Math.max(ent.x, ent.x + ent.width),
        maxY: Math.max(ent.y, ent.y + ent.height),
      }
    case 'circle':
      return {
        minX: ent.cx - ent.r,
        minY: ent.cy - ent.r,
        maxX: ent.cx + ent.r,
        maxY: ent.cy + ent.r,
      }
    case 'dimension': {
      const g = computeDimensionGeometry(ent)
      return {
        minX: Math.min(ent.x1, ent.x2, g.ax1, g.ax2),
        minY: Math.min(ent.y1, ent.y2, g.ay1, g.ay2),
        maxX: Math.max(ent.x1, ent.x2, g.ax1, g.ax2),
        maxY: Math.max(ent.y1, ent.y2, g.ay1, g.ay2),
      }
    }
  }
}

function hitTestEntity(ent: CadEntity, pt: Point2D, tolerance: number): boolean {
  switch (ent.type) {
    case 'line':
      return distToSegment(pt.x, pt.y, ent.x1, ent.y1, ent.x2, ent.y2) <= tolerance
    case 'rect': {
      const x1 = Math.min(ent.x, ent.x + ent.width)
      const x2 = Math.max(ent.x, ent.x + ent.width)
      const y1 = Math.min(ent.y, ent.y + ent.height)
      const y2 = Math.max(ent.y, ent.y + ent.height)
      const dTop = distToSegment(pt.x, pt.y, x1, y1, x2, y1)
      const dBottom = distToSegment(pt.x, pt.y, x1, y2, x2, y2)
      const dLeft = distToSegment(pt.x, pt.y, x1, y1, x1, y2)
      const dRight = distToSegment(pt.x, pt.y, x2, y1, x2, y2)
      return Math.min(dTop, dBottom, dLeft, dRight) <= tolerance
    }
    case 'circle': {
      const d = Math.hypot(pt.x - ent.cx, pt.y - ent.cy)
      return Math.abs(d - ent.r) <= tolerance || d <= tolerance * 0.8
    }
    case 'dimension': {
      const g = computeDimensionGeometry(ent)
      return (
        distToSegment(pt.x, pt.y, g.ax1, g.ay1, g.ax2, g.ay2) <= tolerance * 1.4 ||
        Math.hypot(pt.x - g.midX, pt.y - g.midY) <= tolerance * 2
      )
    }
  }
}

function translateEntity(ent: CadEntity, dx: number, dy: number): CadEntity {
  switch (ent.type) {
    case 'line':
      return {
        ...ent,
        x1: roundMm(ent.x1 + dx),
        y1: roundMm(ent.y1 + dy),
        x2: roundMm(ent.x2 + dx),
        y2: roundMm(ent.y2 + dy),
      }
    case 'rect':
      return {
        ...ent,
        x: roundMm(ent.x + dx),
        y: roundMm(ent.y + dy),
      }
    case 'circle':
      return {
        ...ent,
        cx: roundMm(ent.cx + dx),
        cy: roundMm(ent.cy + dy),
      }
    case 'dimension':
      return {
        ...ent,
        x1: roundMm(ent.x1 + dx),
        y1: roundMm(ent.y1 + dy),
        x2: roundMm(ent.x2 + dx),
        y2: roundMm(ent.y2 + dy),
      }
  }
}

function hexToDxfAci(hex: string): number {
  const normalized = hex.toLowerCase()
  if (normalized === '#f43f5e') return 1
  if (normalized === '#f59e0b') return 2
  if (normalized === '#10b981') return 3
  if (normalized === '#38bdf8') return 4
  if (normalized === '#a78bfa') return 6
  if (normalized === '#ec4899') return 211
  return 7
}

function buildDxf(doc: CadDocument): string {
  const layerMap = new Map(doc.layers.map((l) => [l.id, l]))
  const lines: string[] = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$ACADVER',
    '1',
    'AC1009',
    '9',
    '$INSUNITS',
    '70',
    '4',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'TABLES',
    '0',
    'TABLE',
    '2',
    'LAYER',
    '70',
    String(doc.layers.length),
  ]

  for (const layer of doc.layers) {
    const safeName = layer.name.replace(/[^a-zA-Z0-9_-]/g, '_') || layer.id
    lines.push(
      '0',
      'LAYER',
      '2',
      safeName,
      '70',
      layer.locked ? '4' : '0',
      '62',
      String(layer.visible ? hexToDxfAci(layer.color) : -hexToDxfAci(layer.color)),
      '6',
      'CONTINUOUS',
    )
  }

  lines.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES')

  const pushDxfLine = (layerName: string, x1: number, y1: number, x2: number, y2: number) => {
    lines.push(
      '0',
      'LINE',
      '8',
      layerName,
      '10',
      x1.toFixed(4),
      '20',
      (-y1).toFixed(4),
      '30',
      '0.0',
      '11',
      x2.toFixed(4),
      '21',
      (-y2).toFixed(4),
      '31',
      '0.0',
    )
  }

  for (const ent of doc.entities) {
    const layer = layerMap.get(ent.layerId)
    if (!layer || !layer.visible) continue
    const layerName = layer.name.replace(/[^a-zA-Z0-9_-]/g, '_') || layer.id

    if (ent.type === 'line') {
      pushDxfLine(layerName, ent.x1, ent.y1, ent.x2, ent.y2)
    } else if (ent.type === 'rect') {
      const x1 = ent.x
      const y1 = ent.y
      const x2 = ent.x + ent.width
      const y2 = ent.y + ent.height
      pushDxfLine(layerName, x1, y1, x2, y1)
      pushDxfLine(layerName, x2, y1, x2, y2)
      pushDxfLine(layerName, x2, y2, x1, y2)
      pushDxfLine(layerName, x1, y2, x1, y1)
    } else if (ent.type === 'circle') {
      lines.push(
        '0',
        'CIRCLE',
        '8',
        layerName,
        '10',
        ent.cx.toFixed(4),
        '20',
        (-ent.cy).toFixed(4),
        '30',
        '0.0',
        '40',
        ent.r.toFixed(4),
      )
    } else if (ent.type === 'dimension') {
      const g = computeDimensionGeometry(ent)
      pushDxfLine(layerName, ent.x1, ent.y1, g.ax1, g.ay1)
      pushDxfLine(layerName, ent.x2, ent.y2, g.ax2, g.ay2)
      pushDxfLine(layerName, g.ax1, g.ay1, g.ax2, g.ay2)
      lines.push(
        '0',
        'TEXT',
        '8',
        layerName,
        '10',
        g.midX.toFixed(4),
        '20',
        (-g.midY).toFixed(4),
        '30',
        '0.0',
        '40',
        '3.5',
        '1',
        `${g.length.toFixed(2)} mm`,
      )
    }
  }

  lines.push('0', 'ENDSEC', '0', 'EOF')
  return `${lines.join('\n')}\n`
}

function buildSvg(doc: CadDocument): string {
  const layerMap = new Map(doc.layers.map((l) => [l.id, l]))
  const visibleEntities = doc.entities.filter((e) => layerMap.get(e.layerId)?.visible)

  let minX = 0
  let minY = 0
  let maxX = 160
  let maxY = 100
  if (visibleEntities.length > 0) {
    minX = Infinity
    minY = Infinity
    maxX = -Infinity
    maxY = -Infinity
    for (const ent of visibleEntities) {
      const b = entityBounds(ent)
      minX = Math.min(minX, b.minX)
      minY = Math.min(minY, b.minY)
      maxX = Math.max(maxX, b.maxX)
      maxY = Math.max(maxY, b.maxY)
    }
  }
  const pad = 20
  const vx = minX - pad
  const vy = minY - pad
  const vw = Math.max(40, maxX - minX + pad * 2)
  const vh = Math.max(40, maxY - minY + pad * 2)

  const groups: string[] = []
  for (const layer of doc.layers) {
    if (!layer.visible) continue
    const ents = visibleEntities.filter((e) => e.layerId === layer.id)
    if (ents.length === 0) continue
    const parts: string[] = []
    for (const ent of ents) {
      if (ent.type === 'line') {
        parts.push(
          `    <line x1="${ent.x1}" y1="${ent.y1}" x2="${ent.x2}" y2="${ent.y2}" stroke="${layer.color}" stroke-width="${ent.strokeWidth}" stroke-linecap="round" />`,
        )
      } else if (ent.type === 'rect') {
        const rx = Math.min(ent.x, ent.x + ent.width)
        const ry = Math.min(ent.y, ent.y + ent.height)
        parts.push(
          `    <rect x="${rx}" y="${ry}" width="${Math.abs(ent.width)}" height="${Math.abs(ent.height)}" fill="none" stroke="${layer.color}" stroke-width="${ent.strokeWidth}" />`,
        )
      } else if (ent.type === 'circle') {
        parts.push(
          `    <circle cx="${ent.cx}" cy="${ent.cy}" r="${ent.r}" fill="none" stroke="${layer.color}" stroke-width="${ent.strokeWidth}" />`,
        )
      } else if (ent.type === 'dimension') {
        const g = computeDimensionGeometry(ent)
        parts.push(
          `    <g stroke="${layer.color}" stroke-width="0.7">`,
          `      <line x1="${ent.x1}" y1="${ent.y1}" x2="${g.ax1}" y2="${g.ay1}" stroke-dasharray="2 2" />`,
          `      <line x1="${ent.x2}" y1="${ent.y2}" x2="${g.ax2}" y2="${g.ay2}" stroke-dasharray="2 2" />`,
          `      <line x1="${g.ax1}" y1="${g.ay1}" x2="${g.ax2}" y2="${g.ay2}" />`,
          `      <text x="${g.midX}" y="${g.midY - 2.5}" fill="${layer.color}" stroke="none" font-family="monospace" font-size="4.5" text-anchor="middle">${g.length.toFixed(2)} mm</text>`,
          `    </g>`,
        )
      }
    }
    groups.push(`  <g id="layer-${layer.id}" data-layer="${layer.name}">\n${parts.join('\n')}\n  </g>`)
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${vw.toFixed(2)}mm" height="${vh.toFixed(2)}mm" viewBox="${vx.toFixed(2)} ${vy.toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}">`,
    `  <rect x="${vx.toFixed(2)}" y="${vy.toFixed(2)}" width="${vw.toFixed(2)}" height="${vh.toFixed(2)}" fill="#0f172a" />`,
    ...groups,
    '</svg>',
  ].join('\n')
}

export default function CadApp() {
  const [doc, setDoc, { saving, synced, reset }] = useAppState<CadDocument>('engineering-cad', 'document', INITIAL_DOC)
  const [tool, setTool] = useState<ToolMode>('select')
  const [selectedId, setSelectedId] = useState<string | null>('ent_bore')
  const [history, setHistory] = useState<CadEntity[][]>([])
  const [view, setView] = useState<ViewState>({ panX: 110, panY: 110, zoom: 2.8 })
  const [cursor, setCursor] = useState<Point2D>({ x: 0, y: 0 })
  const [draftStart, setDraftStart] = useState<Point2D | null>(null)
  const [newLayerName, setNewLayerName] = useState('')
  const [isPanning, setIsPanning] = useState(false)

  const svgRef = useRef<SVGSVGElement | null>(null)
  const panOriginRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number } | null>(null)
  const dragEntityRef = useRef<{ id: string; lastPt: Point2D; pushedHistory: boolean } | null>(null)

  const layerMap = useMemo(() => new Map(doc.layers.map((l) => [l.id, l])), [doc.layers])
  const activeLayer = layerMap.get(doc.activeLayerId) ?? doc.layers[0]
  const selectedEntity = useMemo(
    () => doc.entities.find((e) => e.id === selectedId) ?? null,
    [doc.entities, selectedId],
  )

  const pushHistory = useCallback((entities: CadEntity[]) => {
    setHistory((prev) => [...prev.slice(-29), entities])
  }, [])

  const screenToWorld = useCallback(
    (clientX: number, clientY: number, applySnap = true): Point2D => {
      const svg = svgRef.current
      if (!svg) return { x: 0, y: 0 }
      const rect = svg.getBoundingClientRect()
      const rawX = (clientX - rect.left - view.panX) / view.zoom
      const rawY = (clientY - rect.top - view.panY) / view.zoom
      return {
        x: snapValue(rawX, doc.gridSpacing, applySnap && doc.snapToGrid),
        y: snapValue(rawY, doc.gridSpacing, applySnap && doc.snapToGrid),
      }
    },
    [view.panX, view.panY, view.zoom, doc.gridSpacing, doc.snapToGrid],
  )

  const handleWheel = useCallback((e: ReactWheelEvent<SVGSVGElement>) => {
    e.preventDefault()
    const svg = svgRef.current
    if (!svg) return
    const rect = svg.getBoundingClientRect()
    const mx = e.clientX - rect.left
    const my = e.clientY - rect.top
    const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14

    setView((prev) => {
      const nextZoom = Math.max(0.4, Math.min(24, prev.zoom * factor))
      const scale = nextZoom / prev.zoom
      return {
        zoom: nextZoom,
        panX: mx - (mx - prev.panX) * scale,
        panY: my - (my - prev.panY) * scale,
      }
    })
  }, [])

  const handleMouseDown = useCallback(
    (e: ReactMouseEvent<SVGSVGElement>) => {
      if (e.button === 1 || tool === 'pan' || (e.button === 0 && e.altKey)) {
        setIsPanning(true)
        panOriginRef.current = {
          clientX: e.clientX,
          clientY: e.clientY,
          panX: view.panX,
          panY: view.panY,
        }
        return
      }
      if (e.button !== 0) return

      const worldPt = screenToWorld(e.clientX, e.clientY, true)
      const rawPt = screenToWorld(e.clientX, e.clientY, false)

      if (tool === 'select') {
        const tolerance = 8 / view.zoom
        let hit: CadEntity | null = null
        for (let i = doc.entities.length - 1; i >= 0; i -= 1) {
          const ent = doc.entities[i]
          const layer = layerMap.get(ent.layerId)
          if (!layer || !layer.visible) continue
          if (hitTestEntity(ent, rawPt, tolerance)) {
            hit = ent
            break
          }
        }
        setSelectedId(hit ? hit.id : null)
        if (hit) {
          const layer = layerMap.get(hit.layerId)
          if (layer && !layer.locked) {
            dragEntityRef.current = { id: hit.id, lastPt: worldPt, pushedHistory: false }
          } else {
            toast.info('Entity is on a locked layer')
          }
        }
        return
      }

      if (!activeLayer || activeLayer.locked || !activeLayer.visible) {
        toast.warning('Active layer is locked or hidden')
        return
      }

      if (!draftStart) {
        setDraftStart(worldPt)
        return
      }

      const start = draftStart
      const end = worldPt
      let created: CadEntity | null = null

      if (tool === 'line') {
        if (Math.hypot(end.x - start.x, end.y - start.y) > 0.01) {
          created = {
            id: uid('line'),
            type: 'line',
            layerId: activeLayer.id,
            x1: start.x,
            y1: start.y,
            x2: end.x,
            y2: end.y,
            strokeWidth: 1.5,
          }
        }
      } else if (tool === 'rect') {
        const w = roundMm(Math.abs(end.x - start.x))
        const h = roundMm(Math.abs(end.y - start.y))
        if (w > 0.01 && h > 0.01) {
          created = {
            id: uid('rect'),
            type: 'rect',
            layerId: activeLayer.id,
            x: Math.min(start.x, end.x),
            y: Math.min(start.y, end.y),
            width: w,
            height: h,
            strokeWidth: 1.5,
          }
        }
      } else if (tool === 'circle') {
        const r = roundMm(Math.hypot(end.x - start.x, end.y - start.y))
        if (r > 0.01) {
          created = {
            id: uid('circ'),
            type: 'circle',
            layerId: activeLayer.id,
            cx: start.x,
            cy: start.y,
            r,
            strokeWidth: 1.5,
          }
        }
      } else if (tool === 'dimension') {
        if (Math.hypot(end.x - start.x, end.y - start.y) > 0.01) {
          created = {
            id: uid('dim'),
            type: 'dimension',
            layerId: activeLayer.id,
            x1: start.x,
            y1: start.y,
            x2: end.x,
            y2: end.y,
            offset: 14,
          }
        }
      }

      if (created) {
        pushHistory(doc.entities)
        const nextEntity = created
        setDoc((prev) => ({ ...prev, entities: [...prev.entities, nextEntity] }))
        setSelectedId(nextEntity.id)
      }
      setDraftStart(null)
    },
    [tool, view.panX, view.panY, view.zoom, screenToWorld, doc.entities, layerMap, activeLayer, draftStart, pushHistory, setDoc],
  )

  const handleMouseMove = useCallback(
    (e: ReactMouseEvent<SVGSVGElement>) => {
      if (isPanning && panOriginRef.current) {
        const dx = e.clientX - panOriginRef.current.clientX
        const dy = e.clientY - panOriginRef.current.clientY
        setView((prev) => ({
          ...prev,
          panX: (panOriginRef.current?.panX ?? prev.panX) + dx,
          panY: (panOriginRef.current?.panY ?? prev.panY) + dy,
        }))
        return
      }

      const worldPt = screenToWorld(e.clientX, e.clientY, true)
      setCursor(worldPt)

      if (dragEntityRef.current) {
        const drag = dragEntityRef.current
        const dx = roundMm(worldPt.x - drag.lastPt.x)
        const dy = roundMm(worldPt.y - drag.lastPt.y)
        if (dx !== 0 || dy !== 0) {
          if (!drag.pushedHistory) {
            pushHistory(doc.entities)
            drag.pushedHistory = true
          }
          drag.lastPt = worldPt
          setDoc((prev) => ({
            ...prev,
            entities: prev.entities.map((ent) => (ent.id === drag.id ? translateEntity(ent, dx, dy) : ent)),
          }))
        }
      }
    },
    [isPanning, screenToWorld, pushHistory, doc.entities, setDoc],
  )

  const handleMouseUp = useCallback(() => {
    setIsPanning(false)
    panOriginRef.current = null
    dragEntityRef.current = null
  }, [])

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev
      const previousEntities = prev[prev.length - 1]
      setDoc((cur) => ({ ...cur, entities: previousEntities }))
      return prev.slice(0, -1)
    })
  }, [setDoc])

  const handleClear = useCallback(() => {
    if (doc.entities.length === 0) return
    pushHistory(doc.entities)
    setDoc((prev) => ({ ...prev, entities: [] }))
    setSelectedId(null)
    setDraftStart(null)
    toast.success('Canvas cleared')
  }, [doc.entities, pushHistory, setDoc])

  const handleDeleteSelected = useCallback(() => {
    if (!selectedEntity) return
    const layer = layerMap.get(selectedEntity.layerId)
    if (layer?.locked) {
      toast.warning('Cannot delete entity on locked layer')
      return
    }
    pushHistory(doc.entities)
    setDoc((prev) => ({ ...prev, entities: prev.entities.filter((e) => e.id !== selectedEntity.id) }))
    setSelectedId(null)
  }, [selectedEntity, layerMap, pushHistory, doc.entities, setDoc])

  const handleFitView = useCallback(() => {
    const svg = svgRef.current
    if (!svg) return
    const rect = svg.getBoundingClientRect()
    if (doc.entities.length === 0) {
      setView({ panX: rect.width / 2 - 80 * 2.5, panY: rect.height / 2 - 50 * 2.5, zoom: 2.5 })
      return
    }
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const ent of doc.entities) {
      const b = entityBounds(ent)
      minX = Math.min(minX, b.minX)
      minY = Math.min(minY, b.minY)
      maxX = Math.max(maxX, b.maxX)
      maxY = Math.max(maxY, b.maxY)
    }
    const bw = Math.max(20, maxX - minX)
    const bh = Math.max(20, maxY - minY)
    const zoom = Math.max(0.5, Math.min(12, Math.min((rect.width - 80) / bw, (rect.height - 80) / bh)))
    setView({
      zoom,
      panX: rect.width / 2 - ((minX + maxX) / 2) * zoom,
      panY: rect.height / 2 - ((minY + maxY) / 2) * zoom,
    })
  }, [doc.entities])

  const handleAddLayer = useCallback(() => {
    const trimmed = newLayerName.trim()
    if (!trimmed) return
    const color = LAYER_COLORS[doc.layers.length % LAYER_COLORS.length]
    const layer: CadLayer = { id: uid('layer'), name: trimmed, color, visible: true, locked: false }
    setDoc((prev) => ({
      ...prev,
      layers: [...prev.layers, layer],
      activeLayerId: layer.id,
    }))
    setNewLayerName('')
  }, [newLayerName, doc.layers.length, setDoc])

  const updateSelectedEntity = useCallback(
    (updater: (ent: CadEntity) => CadEntity) => {
      if (!selectedId) return
      setDoc((prev) => ({
        ...prev,
        entities: prev.entities.map((ent) => (ent.id === selectedId ? updater(ent) : ent)),
      }))
    },
    [selectedId, setDoc],
  )

  const metrics = useMemo(() => {
    let totalPathMm = 0
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const ent of doc.entities) {
      const b = entityBounds(ent)
      minX = Math.min(minX, b.minX)
      minY = Math.min(minY, b.minY)
      maxX = Math.max(maxX, b.maxX)
      maxY = Math.max(maxY, b.maxY)
      if (ent.type === 'line') totalPathMm += Math.hypot(ent.x2 - ent.x1, ent.y2 - ent.y1)
      else if (ent.type === 'rect') totalPathMm += 2 * (Math.abs(ent.width) + Math.abs(ent.height))
      else if (ent.type === 'circle') totalPathMm += 2 * Math.PI * ent.r
    }
    const bbox =
      doc.entities.length > 0 ? `${(maxX - minX).toFixed(0)} × ${(maxY - minY).toFixed(0)} mm` : '0 × 0 mm'
    const visibleLayers = doc.layers.filter((l) => l.visible).length
    return { totalPathMm, bbox, visibleLayers }
  }, [doc.entities, doc.layers])

  const draftTelemetry = useMemo(() => {
    if (!draftStart) return null
    const dx = cursor.x - draftStart.x
    const dy = cursor.y - draftStart.y
    const dist = Math.hypot(dx, dy)
    if (tool === 'line' || tool === 'dimension') {
      const angle = ((Math.atan2(-dy, dx) * 180) / Math.PI + 360) % 360
      return `L ${dist.toFixed(2)} mm · ${angle.toFixed(1)}°`
    }
    if (tool === 'rect') {
      return `${Math.abs(dx).toFixed(2)} × ${Math.abs(dy).toFixed(2)} mm`
    }
    if (tool === 'circle') {
      return `R ${dist.toFixed(2)} mm (Ø ${(dist * 2).toFixed(2)} mm)`
    }
    return null
  }, [draftStart, cursor, tool])

  const gridLines = useMemo(() => {
    const step = doc.gridSpacing
    const majorEvery = 5
    const range = 600
    const lines: { pos: number; major: boolean }[] = []
    for (let v = -range; v <= range; v += step) {
      lines.push({ pos: v, major: Math.round(v / step) % majorEvery === 0 })
    }
    return lines
  }, [doc.gridSpacing])

  const handleExportDxf = useCallback(() => {
    downloadTextFile('drawing.dxf', buildDxf(doc), 'application/dxf;charset=utf-8')
    toast.success('Exported AutoCAD DXF (drawing.dxf)')
  }, [doc])

  const handleExportSvg = useCallback(() => {
    downloadTextFile('drawing.svg', buildSvg(doc), 'image/svg+xml;charset=utf-8')
    toast.success('Exported SVG (drawing.svg)')
  }, [doc])

  const tools: { id: ToolMode; label: string; icon: typeof MousePointer2 }[] = [
    { id: 'select', label: 'Select', icon: MousePointer2 },
    { id: 'pan', label: 'Pan', icon: Hand },
    { id: 'line', label: 'Line', icon: Minus },
    { id: 'rect', label: 'Rect', icon: Square },
    { id: 'circle', label: 'Circle', icon: CircleIcon },
    { id: 'dimension', label: 'Dim', icon: Ruler },
  ]

  return (
    <WorkspaceFrame
      title="CAD 2D Drafting"
      subtitle="Precision millimeter drafting with layers, snap grid, auto-dimensions, and DXF/SVG export"
      actions={
        <>
          <StatusPill
            label={saving ? 'Saving…' : synced ? 'Synced' : 'Local Draft'}
            tone={synced ? 'success' : 'neutral'}
          />
          <Button variant="outline" size="sm" onClick={handleUndo} disabled={history.length === 0}>
            <Undo2 className="size-3.5" />
            Undo
          </Button>
          <Button variant="outline" size="sm" onClick={handleClear} disabled={doc.entities.length === 0}>
            <Trash2 className="size-3.5" />
            Clear
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              reset()
              setHistory([])
              setDraftStart(null)
              toast.success('Reset to mounting bracket sample')
            }}
          >
            <RotateCcw className="size-3.5" />
            Sample
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportSvg}>
            <Download className="size-3.5" />
            SVG
          </Button>
          <Button size="sm" onClick={handleExportDxf}>
            <Download className="size-3.5" />
            Export DXF
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Entities" value={doc.entities.length} sub="Vector drafting primitives" />
        <MetricTile
          label="Visible Layers"
          value={`${metrics.visibleLayers} / ${doc.layers.length}`}
          sub={`Active: ${activeLayer?.name ?? 'None'}`}
        />
        <MetricTile label="Total Path Length" value={`${metrics.totalPathMm.toFixed(1)} mm`} sub="Cut / perimeter length" />
        <MetricTile label="Bounding Box" value={metrics.bbox} sub={`Grid ${doc.gridSpacing} mm`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="flex flex-col overflow-hidden rounded-xl border bg-card">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
            <div className="flex flex-wrap items-center gap-1">
              {tools.map((item) => {
                const Icon = item.icon
                const active = tool === item.id
                return (
                  <Button
                    key={item.id}
                    variant={active ? 'default' : 'ghost'}
                    size="sm"
                    onClick={() => {
                      setTool(item.id)
                      setDraftStart(null)
                    }}
                  >
                    <Icon className="size-3.5" />
                    {item.label}
                  </Button>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant={doc.snapToGrid ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setDoc((prev) => ({ ...prev, snapToGrid: !prev.snapToGrid }))}
              >
                <Grid3x3 className="size-3.5" />
                Snap {doc.snapToGrid ? 'ON' : 'OFF'}
              </Button>
              <div className="flex items-center rounded-lg border bg-background p-0.5">
                {GRID_OPTIONS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setDoc((prev) => ({ ...prev, gridSpacing: g }))}
                    className={cn(
                      'rounded-md px-1.5 py-0.5 text-xs font-medium transition-colors',
                      doc.gridSpacing === g
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {g}mm
                  </button>
                ))}
              </div>
              <Button
                variant="outline"
                size="icon-sm"
                title="Zoom out"
                onClick={() => setView((v) => ({ ...v, zoom: Math.max(0.4, v.zoom / 1.25) }))}
              >
                <ZoomOut className="size-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                title="Zoom in"
                onClick={() => setView((v) => ({ ...v, zoom: Math.min(24, v.zoom * 1.25) }))}
              >
                <ZoomIn className="size-3.5" />
              </Button>
              <Button variant="outline" size="icon-sm" title="Zoom to fit" onClick={handleFitView}>
                <Maximize2 className="size-3.5" />
              </Button>
            </div>
          </div>

          {/* SVG Precision Viewport */}
          <div className="relative h-[520px] w-full overflow-hidden bg-slate-950 select-none">
            <svg
              ref={svgRef}
              className={cn(
                'h-full w-full',
                tool === 'pan' || isPanning ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair',
              )}
              onWheel={handleWheel}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
              onContextMenu={(e) => {
                e.preventDefault()
                setDraftStart(null)
              }}
            >
              <g transform={`translate(${view.panX}, ${view.panY}) scale(${view.zoom})`}>
                {/* Millimeter grid */}
                <g pointerEvents="none">
                  {gridLines.map((gl) => (
                    <g key={gl.pos}>
                      <line
                        x1={gl.pos}
                        y1={-600}
                        x2={gl.pos}
                        y2={600}
                        stroke={gl.pos === 0 ? '#ef4444' : gl.major ? '#1e293b' : '#0f1d35'}
                        strokeWidth={(gl.pos === 0 ? 1.2 : gl.major ? 0.9 : 0.5) / view.zoom}
                      />
                      <line
                        x1={-600}
                        y1={gl.pos}
                        x2={600}
                        y2={gl.pos}
                        stroke={gl.pos === 0 ? '#22c55e' : gl.major ? '#1e293b' : '#0f1d35'}
                        strokeWidth={(gl.pos === 0 ? 1.2 : gl.major ? 0.9 : 0.5) / view.zoom}
                      />
                    </g>
                  ))}
                </g>

                {/* Entities */}
                {doc.entities.map((ent) => {
                  const layer = layerMap.get(ent.layerId)
                  if (!layer || !layer.visible) return null
                  const isSelected = ent.id === selectedId
                  const strokeColor = isSelected ? '#ffffff' : layer.color
                  const dash = layer.name.toLowerCase().includes('center') ? '6 3 1.5 3' : undefined

                  if (ent.type === 'line') {
                    return (
                      <line
                        key={ent.id}
                        x1={ent.x1}
                        y1={ent.y1}
                        x2={ent.x2}
                        y2={ent.y2}
                        stroke={strokeColor}
                        strokeWidth={(isSelected ? ent.strokeWidth + 0.9 : ent.strokeWidth) / Math.sqrt(view.zoom / 2)}
                        strokeDasharray={dash}
                        strokeLinecap="round"
                      />
                    )
                  }
                  if (ent.type === 'rect') {
                    const rx = Math.min(ent.x, ent.x + ent.width)
                    const ry = Math.min(ent.y, ent.y + ent.height)
                    return (
                      <rect
                        key={ent.id}
                        x={rx}
                        y={ry}
                        width={Math.abs(ent.width)}
                        height={Math.abs(ent.height)}
                        fill={isSelected ? 'rgba(56,189,248,0.08)' : 'none'}
                        stroke={strokeColor}
                        strokeWidth={(isSelected ? ent.strokeWidth + 0.9 : ent.strokeWidth) / Math.sqrt(view.zoom / 2)}
                        strokeDasharray={dash}
                      />
                    )
                  }
                  if (ent.type === 'circle') {
                    return (
                      <g key={ent.id}>
                        <circle
                          cx={ent.cx}
                          cy={ent.cy}
                          r={ent.r}
                          fill={isSelected ? 'rgba(16,185,129,0.08)' : 'none'}
                          stroke={strokeColor}
                          strokeWidth={(isSelected ? ent.strokeWidth + 0.9 : ent.strokeWidth) / Math.sqrt(view.zoom / 2)}
                        />
                        <line
                          x1={ent.cx - 2}
                          y1={ent.cy}
                          x2={ent.cx + 2}
                          y2={ent.cy}
                          stroke={strokeColor}
                          strokeWidth={0.6 / Math.sqrt(view.zoom / 2)}
                        />
                        <line
                          x1={ent.cx}
                          y1={ent.cy - 2}
                          x2={ent.cx}
                          y2={ent.cy + 2}
                          stroke={strokeColor}
                          strokeWidth={0.6 / Math.sqrt(view.zoom / 2)}
                        />
                      </g>
                    )
                  }
                  const g = computeDimensionGeometry(ent)
                  const fontSize = Math.max(3.5, 11 / view.zoom)
                  const tick = Math.max(1.5, 4 / view.zoom)
                  return (
                    <g key={ent.id} stroke={strokeColor} strokeWidth={0.85 / Math.sqrt(view.zoom / 2)}>
                      <line x1={ent.x1} y1={ent.y1} x2={g.ax1} y2={g.ay1} strokeDasharray="2 2" opacity={0.75} />
                      <line x1={ent.x2} y1={ent.y2} x2={g.ax2} y2={g.ay2} strokeDasharray="2 2" opacity={0.75} />
                      <line x1={g.ax1} y1={g.ay1} x2={g.ax2} y2={g.ay2} />
                      <circle cx={g.ax1} cy={g.ay1} r={tick * 0.35} fill={strokeColor} />
                      <circle cx={g.ax2} cy={g.ay2} r={tick * 0.35} fill={strokeColor} />
                      <text
                        x={g.midX}
                        y={g.midY - fontSize * 0.45}
                        fill={strokeColor}
                        stroke="none"
                        fontFamily="ui-monospace, SFMono-Regular, monospace"
                        fontSize={fontSize}
                        textAnchor="middle"
                        transform={`rotate(${g.angleDeg}, ${g.midX}, ${g.midY})`}
                      >
                        {g.length.toFixed(2)} mm
                      </text>
                    </g>
                  )
                })}

                {/* Active drawing preview */}
                {draftStart && (
                  <g pointerEvents="none" stroke="#38bdf8" strokeDasharray={`${4 / view.zoom} ${3 / view.zoom}`}>
                    {tool === 'line' && (
                      <line
                        x1={draftStart.x}
                        y1={draftStart.y}
                        x2={cursor.x}
                        y2={cursor.y}
                        strokeWidth={1.5 / view.zoom}
                      />
                    )}
                    {tool === 'rect' && (
                      <rect
                        x={Math.min(draftStart.x, cursor.x)}
                        y={Math.min(draftStart.y, cursor.y)}
                        width={Math.abs(cursor.x - draftStart.x)}
                        height={Math.abs(cursor.y - draftStart.y)}
                        fill="rgba(56,189,248,0.1)"
                        strokeWidth={1.5 / view.zoom}
                      />
                    )}
                    {tool === 'circle' && (
                      <circle
                        cx={draftStart.x}
                        cy={draftStart.y}
                        r={Math.hypot(cursor.x - draftStart.x, cursor.y - draftStart.y)}
                        fill="rgba(56,189,248,0.08)"
                        strokeWidth={1.5 / view.zoom}
                      />
                    )}
                    {tool === 'dimension' && (
                      <line
                        x1={draftStart.x}
                        y1={draftStart.y}
                        x2={cursor.x}
                        y2={cursor.y}
                        stroke="#f59e0b"
                        strokeWidth={1.5 / view.zoom}
                      />
                    )}
                    <circle cx={draftStart.x} cy={draftStart.y} r={3 / view.zoom} fill="#38bdf8" stroke="none" />
                  </g>
                )}

                {/* Snap reticle */}
                <g pointerEvents="none">
                  <circle
                    cx={cursor.x}
                    cy={cursor.y}
                    r={3.5 / view.zoom}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth={1 / view.zoom}
                    opacity={0.7}
                  />
                </g>
              </g>
            </svg>

            {/* Coordinate HUD */}
            <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-2">
              <div className="rounded-md border border-slate-700 bg-slate-900/90 px-2.5 py-1 font-mono text-xs text-slate-100">
                X: <span className="text-sky-400">{cursor.x.toFixed(2)}</span> mm &nbsp; Y:{' '}
                <span className="text-emerald-400">{cursor.y.toFixed(2)}</span> mm
              </div>
              <div className="rounded-md border border-slate-700 bg-slate-900/90 px-2.5 py-1 font-mono text-xs text-slate-300">
                Zoom {Math.round(view.zoom * 35)}%
              </div>
              {draftTelemetry && (
                <div className="rounded-md border border-sky-500/40 bg-sky-950/90 px-2.5 py-1 font-mono text-xs text-sky-200">
                  {draftTelemetry}
                </div>
              )}
            </div>

            {draftStart && (
              <div className="pointer-events-none absolute top-3 left-3 rounded-md border border-amber-500/40 bg-slate-900/90 px-2.5 py-1 text-xs text-amber-300">
                Click second point to finish {tool} (right-click to cancel)
              </div>
            )}
          </div>
        </div>

        {/* Right Inspector & Layer Manager */}
        <div className="flex flex-col gap-4">
          {/* Layer Manager */}
          <div className="rounded-xl border bg-card p-3.5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <Layers className="size-4 text-primary" />
                Layers
              </div>
              <span className="text-xs text-muted-foreground">{doc.layers.length} total</span>
            </div>

            <div className="flex flex-col gap-1.5">
              {doc.layers.map((layer) => {
                const isActive = layer.id === doc.activeLayerId
                return (
                  <div
                    key={layer.id}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-xs transition-colors',
                      isActive ? 'border-primary bg-primary/10' : 'border-border bg-background hover:bg-muted/50',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setDoc((prev) => ({ ...prev, activeLayerId: layer.id }))}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span
                        className="size-3 shrink-0 rounded-full border border-white/20"
                        style={{ backgroundColor: layer.color }}
                      />
                      <span className="truncate font-medium">{layer.name}</span>
                    </button>

                    <div className="flex items-center gap-0.5">
                      <input
                        type="color"
                        aria-label={`Color for ${layer.name}`}
                        value={layer.color}
                        onChange={(e) =>
                          setDoc((prev) => ({
                            ...prev,
                            layers: prev.layers.map((l) => (l.id === layer.id ? { ...l, color: e.target.value } : l)),
                          }))
                        }
                        className="size-5 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <button
                        type="button"
                        title={layer.visible ? 'Hide layer' : 'Show layer'}
                        onClick={() =>
                          setDoc((prev) => ({
                            ...prev,
                            layers: prev.layers.map((l) => (l.id === layer.id ? { ...l, visible: !l.visible } : l)),
                          }))
                        }
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        {layer.visible ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5 opacity-50" />}
                      </button>
                      <button
                        type="button"
                        title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                        onClick={() =>
                          setDoc((prev) => ({
                            ...prev,
                            layers: prev.layers.map((l) => (l.id === layer.id ? { ...l, locked: !l.locked } : l)),
                          }))
                        }
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        {layer.locked ? <Lock className="size-3.5 text-amber-500" /> : <Unlock className="size-3.5" />}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="mt-2.5 flex gap-1.5">
              <Input
                value={newLayerName}
                onChange={(e) => setNewLayerName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddLayer()
                }}
                placeholder="New layer name…"
                className="h-7 text-xs"
              />
              <Button size="sm" variant="outline" onClick={handleAddLayer} disabled={!newLayerName.trim()}>
                <Plus className="size-3.5" />
              </Button>
            </div>
          </div>

          {/* Properties Inspector */}
          <div className="rounded-xl border bg-card p-3.5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold">Inspector</span>
              {selectedEntity && (
                <Button variant="destructive" size="xs" onClick={handleDeleteSelected}>
                  <Trash2 className="size-3" />
                  Delete
                </Button>
              )}
            </div>

            {!selectedEntity ? (
              <p className="text-xs text-muted-foreground">
                Select any line, rectangle, circle, or dimension in the viewport to inspect and edit exact millimeter
                coordinates.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5 text-xs">
                <div className="flex items-center justify-between rounded-md bg-muted/50 px-2 py-1">
                  <span className="text-muted-foreground">Type</span>
                  <span className="font-mono font-medium uppercase">{selectedEntity.type}</span>
                </div>

                <div className="flex flex-col gap-1">
                  <Label className="text-xs text-muted-foreground">Layer</Label>
                  <select
                    value={selectedEntity.layerId}
                    onChange={(e) =>
                      updateSelectedEntity((ent) => ({ ...ent, layerId: e.target.value }))
                    }
                    className="h-8 rounded-lg border border-input bg-background px-2 text-xs"
                  >
                    {doc.layers.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedEntity.type === 'line' && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-[11px] text-muted-foreground">X1 (mm)</Label>
                        <Input
                          type="number"
                          step="1"
                          value={selectedEntity.x1}
                          onChange={(e) =>
                            updateSelectedEntity((ent) =>
                              ent.type === 'line' ? { ...ent, x1: Number(e.target.value) || 0 } : ent,
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[11px] text-muted-foreground">Y1 (mm)</Label>
                        <Input
                          type="number"
                          step="1"
                          value={selectedEntity.y1}
                          onChange={(e) =>
                            updateSelectedEntity((ent) =>
                              ent.type === 'line' ? { ...ent, y1: Number(e.target.value) || 0 } : ent,
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[11px] text-muted-foreground">X2 (mm)</Label>
                        <Input
                          type="number"
                          step="1"
                          value={selectedEntity.x2}
                          onChange={(e) =>
                            updateSelectedEntity((ent) =>
                              ent.type === 'line' ? { ...ent, x2: Number(e.target.value) || 0 } : ent,
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[11px] text-muted-foreground">Y2 (mm)</Label>
                        <Input
                          type="number"
                          step="1"
                          value={selectedEntity.y2}
                          onChange={(e) =>
                            updateSelectedEntity((ent) =>
                              ent.type === 'line' ? { ...ent, y2: Number(e.target.value) || 0 } : ent,
                            )
                          }
                        />
                      </div>
                    </div>
                    <div className="rounded-md bg-muted/50 px-2 py-1 font-mono text-xs">
                      Length:{' '}
                      {Math.hypot(
                        selectedEntity.x2 - selectedEntity.x1,
                        selectedEntity.y2 - selectedEntity.y1,
                      ).toFixed(2)}{' '}
                      mm
                    </div>
                  </>
                )}

                {selectedEntity.type === 'rect' && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-[11px] text-muted-foreground">Origin X</Label>
                        <Input
                          type="number"
                          value={selectedEntity.x}
                          onChange={(e) =>
                            updateSelectedEntity((ent) =>
                              ent.type === 'rect' ? { ...ent, x: Number(e.target.value) || 0 } : ent,
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[11px] text-muted-foreground">Origin Y</Label>
                        <Input
                          type="number"
                          value={selectedEntity.y}
                          onChange={(e) =>
                            updateSelectedEntity((ent) =>
                              ent.type === 'rect' ? { ...ent, y: Number(e.target.value) || 0 } : ent,
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[11px] text-muted-foreground">Width (mm)</Label>
                        <Input
                          type="number"
                          min="1"
                          value={selectedEntity.width}
                          onChange={(e) =>
                            updateSelectedEntity((ent) =>
                              ent.type === 'rect' ? { ...ent, width: Math.max(1, Number(e.target.value) || 1) } : ent,
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[11px] text-muted-foreground">Height (mm)</Label>
                        <Input
                          type="number"
                          min="1"
                          value={selectedEntity.height}
                          onChange={(e) =>
                            updateSelectedEntity((ent) =>
                              ent.type === 'rect' ? { ...ent, height: Math.max(1, Number(e.target.value) || 1) } : ent,
                            )
                          }
                        />
                      </div>
                    </div>
                    <div className="rounded-md bg-muted/50 px-2 py-1 font-mono text-xs">
                      Area: {(Math.abs(selectedEntity.width * selectedEntity.height)).toFixed(1)} mm²
                    </div>
                  </>
                )}

                {selectedEntity.type === 'circle' && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-[11px] text-muted-foreground">Center X</Label>
                        <Input
                          type="number"
                          value={selectedEntity.cx}
                          onChange={(e) =>
                            updateSelectedEntity((ent) =>
                              ent.type === 'circle' ? { ...ent, cx: Number(e.target.value) || 0 } : ent,
                            )
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[11px] text-muted-foreground">Center Y</Label>
                        <Input
                          type="number"
                          value={selectedEntity.cy}
                          onChange={(e) =>
                            updateSelectedEntity((ent) =>
                              ent.type === 'circle' ? { ...ent, cy: Number(e.target.value) || 0 } : ent,
                            )
                          }
                        />
                      </div>
                    </div>
                    <div>
                      <Label className="text-[11px] text-muted-foreground">Radius (mm)</Label>
                      <Input
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={selectedEntity.r}
                        onChange={(e) =>
                          updateSelectedEntity((ent) =>
                            ent.type === 'circle' ? { ...ent, r: Math.max(0.5, Number(e.target.value) || 1) } : ent,
                          )
                        }
                      />
                    </div>
                    <div className="rounded-md bg-muted/50 px-2 py-1 font-mono text-xs">
                      Ø {(selectedEntity.r * 2).toFixed(2)} mm · Area {(Math.PI * selectedEntity.r ** 2).toFixed(1)} mm²
                    </div>
                  </>
                )}

                {selectedEntity.type === 'dimension' && (
                  <>
                    <div>
                      <Label className="text-[11px] text-muted-foreground">Offset (mm)</Label>
                      <Input
                        type="number"
                        step="2"
                        value={selectedEntity.offset}
                        onChange={(e) =>
                          updateSelectedEntity((ent) =>
                            ent.type === 'dimension' ? { ...ent, offset: Number(e.target.value) || 0 } : ent,
                          )
                        }
                      />
                    </div>
                    <div className="rounded-md bg-muted/50 px-2 py-1 font-mono text-xs">
                      Measured:{' '}
                      {Math.hypot(
                        selectedEntity.x2 - selectedEntity.x1,
                        selectedEntity.y2 - selectedEntity.y1,
                      ).toFixed(2)}{' '}
                      mm
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </WorkspaceFrame>
  )
}
