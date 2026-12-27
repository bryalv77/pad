import { useCallback, useMemo, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import {
  Armchair,
  Box,
  Building2,
  DoorOpen,
  Download,
  Footprints,
  Layers,
  MousePointer2,
  PenTool,
  RotateCcw,
  RotateCw,
  Square,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { MetricTile, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadTextFile, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

type FloorId = 'ground' | 'level2'
type ViewMode = '2d' | 'iso3d'
type ToolMode = 'select' | 'wall' | 'door' | 'window' | 'stairs' | 'furniture'
type FurnitureKind = 'bed' | 'sofa' | 'table' | 'desk' | 'kitchen'
type RotationDeg = 0 | 90 | 180 | 270

interface Wall {
  id: string
  floorId: FloorId
  x1: number
  y1: number
  x2: number
  y2: number
  thickness: number
  height: number
}

interface Opening {
  id: string
  floorId: FloorId
  kind: 'door' | 'window'
  x: number
  y: number
  width: number
  angle: number
}

interface PlanBlock {
  id: string
  floorId: FloorId
  kind: 'stairs' | FurnitureKind
  label: string
  x: number
  y: number
  width: number
  depth: number
  rotation: RotationDeg
}

interface BuildingDoc {
  activeFloor: FloorId
  viewMode: ViewMode
  wallThickness: number
  showUnderlay: boolean
  walls: Wall[]
  openings: Opening[]
  blocks: PlanBlock[]
}

interface PointM {
  x: number
  y: number
}

type Selection =
  | { kind: 'wall'; id: string }
  | { kind: 'opening'; id: string }
  | { kind: 'block'; id: string }
  | null

const PX_PER_M = 48
const PLAN_W_M = 16
const PLAN_H_M = 11
const SQFT_PER_SQM = 10.7639

const FURNITURE_PRESETS: Record<
  FurnitureKind,
  { label: string; width: number; depth: number; color: string; heightM: number }
> = {
  sofa: { label: 'Sofa', width: 2.2, depth: 0.95, color: '#38bdf8', heightM: 0.8 },
  table: { label: 'Dining Table', width: 1.8, depth: 1.0, color: '#f59e0b', heightM: 0.75 },
  bed: { label: 'Queen Bed', width: 2.0, depth: 1.6, color: '#a78bfa', heightM: 0.6 },
  desk: { label: 'Studio Desk', width: 1.5, depth: 0.75, color: '#10b981', heightM: 0.75 },
  kitchen: { label: 'Kitchen Counter', width: 2.8, depth: 0.65, color: '#fb7185', heightM: 0.9 },
}

const INITIAL_DOC: BuildingDoc = {
  activeFloor: 'ground',
  viewMode: '2d',
  wallThickness: 0.2,
  showUnderlay: true,
  walls: [
    // Ground Floor — 10m x 7.5m modern residence
    { id: 'w_g1', floorId: 'ground', x1: 2.5, y1: 1.5, x2: 12.5, y2: 1.5, thickness: 0.24, height: 2.8 },
    { id: 'w_g2', floorId: 'ground', x1: 12.5, y1: 1.5, x2: 12.5, y2: 9.0, thickness: 0.24, height: 2.8 },
    { id: 'w_g3', floorId: 'ground', x1: 12.5, y1: 9.0, x2: 2.5, y2: 9.0, thickness: 0.24, height: 2.8 },
    { id: 'w_g4', floorId: 'ground', x1: 2.5, y1: 9.0, x2: 2.5, y2: 1.5, thickness: 0.24, height: 2.8 },
    { id: 'w_g5', floorId: 'ground', x1: 8.0, y1: 1.5, x2: 8.0, y2: 5.5, thickness: 0.14, height: 2.8 },
    { id: 'w_g6', floorId: 'ground', x1: 8.0, y1: 5.5, x2: 12.5, y2: 5.5, thickness: 0.14, height: 2.8 },

    // Level 2 — 10m x 7.5m upper floor
    { id: 'w_l1', floorId: 'level2', x1: 2.5, y1: 1.5, x2: 12.5, y2: 1.5, thickness: 0.24, height: 2.7 },
    { id: 'w_l2', floorId: 'level2', x1: 12.5, y1: 1.5, x2: 12.5, y2: 9.0, thickness: 0.24, height: 2.7 },
    { id: 'w_l3', floorId: 'level2', x1: 12.5, y1: 9.0, x2: 2.5, y2: 9.0, thickness: 0.24, height: 2.7 },
    { id: 'w_l4', floorId: 'level2', x1: 2.5, y1: 9.0, x2: 2.5, y2: 1.5, thickness: 0.24, height: 2.7 },
    { id: 'w_l5', floorId: 'level2', x1: 7.5, y1: 1.5, x2: 7.5, y2: 9.0, thickness: 0.14, height: 2.7 },
  ],
  openings: [
    { id: 'o_g1', floorId: 'ground', kind: 'door', x: 5.0, y: 9.0, width: 1.0, angle: 0 },
    { id: 'o_g2', floorId: 'ground', kind: 'door', x: 8.0, y: 4.0, width: 0.9, angle: 90 },
    { id: 'o_g3', floorId: 'ground', kind: 'window', x: 5.2, y: 1.5, width: 2.2, angle: 0 },
    { id: 'o_g4', floorId: 'ground', kind: 'window', x: 12.5, y: 3.5, width: 1.8, angle: 90 },
    { id: 'o_g5', floorId: 'ground', kind: 'window', x: 2.5, y: 5.2, width: 2.0, angle: 90 },
    { id: 'o_l1', floorId: 'level2', kind: 'door', x: 7.5, y: 6.5, width: 0.9, angle: 90 },
    { id: 'o_l2', floorId: 'level2', kind: 'window', x: 5.0, y: 1.5, width: 2.2, angle: 0 },
    { id: 'o_l3', floorId: 'level2', kind: 'window', x: 10.0, y: 1.5, width: 2.0, angle: 0 },
  ],
  blocks: [
    { id: 'b_g1', floorId: 'ground', kind: 'sofa', label: 'Living Sofa', x: 4.4, y: 3.4, width: 2.2, depth: 0.95, rotation: 0 },
    { id: 'b_g2', floorId: 'ground', kind: 'table', label: 'Dining', x: 5.2, y: 6.4, width: 1.8, depth: 1.0, rotation: 0 },
    { id: 'b_g3', floorId: 'ground', kind: 'kitchen', label: 'Kitchen', x: 10.2, y: 2.2, width: 2.8, depth: 0.65, rotation: 0 },
    { id: 'b_g4', floorId: 'ground', kind: 'stairs', label: 'Stairs', x: 10.6, y: 7.2, width: 2.4, depth: 1.2, rotation: 0 },
    { id: 'b_l1', floorId: 'level2', kind: 'bed', label: 'Master Bed', x: 4.8, y: 4.2, width: 2.0, depth: 1.6, rotation: 0 },
    { id: 'b_l2', floorId: 'level2', kind: 'desk', label: 'Studio Desk', x: 9.8, y: 3.0, width: 1.5, depth: 0.75, rotation: 0 },
    { id: 'b_l3', floorId: 'level2', kind: 'stairs', label: 'Stairs', x: 10.6, y: 7.2, width: 2.4, depth: 1.2, rotation: 0 },
  ],
}

function snapMeters(v: number, step = 0.25): number {
  return Math.round(v / step) * step
}

function distToSeg(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return Math.hypot(px - x1, py - y1)
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

/**
 * Estimates enclosed architectural floor area (m²) for any arbitrary wall layout
 * using a fast 0.1m raster exterior flood-fill.
 */
function computeEnclosedFloorAreaSqM(walls: readonly Wall[]): number {
  if (walls.length < 3) return 0
  const res = 0.1
  const cols = Math.ceil(PLAN_W_M / res) + 2
  const rows = Math.ceil(PLAN_H_M / res) + 2
  const grid = new Uint8Array(cols * rows) // 0 = empty, 1 = wall, 2 = outside

  for (const w of walls) {
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1)
    const steps = Math.max(1, Math.ceil(len / (res * 0.45)))
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps
      const gx = Math.round((w.x1 + (w.x2 - w.x1) * t) / res) + 1
      const gy = Math.round((w.y1 + (w.y2 - w.y1) * t) / res) + 1
      if (gx >= 0 && gx < cols && gy >= 0 && gy < rows) {
        grid[gy * cols + gx] = 1
      }
    }
  }

  // BFS flood fill from outer border (0, 0)
  const queue = new Int32Array(cols * rows)
  let head = 0
  let tail = 0
  grid[0] = 2
  queue[tail++] = 0

  while (head < tail) {
    const idx = queue[head++]
    const cx = idx % cols
    const cy = (idx - cx) / cols
    const neighbors = [
      cx > 0 ? idx - 1 : -1,
      cx < cols - 1 ? idx + 1 : -1,
      cy > 0 ? idx - cols : -1,
      cy < rows - 1 ? idx + cols : -1,
    ]
    for (const n of neighbors) {
      if (n >= 0 && grid[n] === 0) {
        grid[n] = 2
        queue[tail++] = n
      }
    }
  }

  let interiorCells = 0
  let wallCells = 0
  for (let i = 0; i < grid.length; i += 1) {
    if (grid[i] === 0) interiorCells += 1
    else if (grid[i] === 1) wallCells += 1
  }
  if (interiorCells === 0) return 0
  return (interiorCells + wallCells * 0.5) * res * res
}

function isoProject(
  x: number,
  y: number,
  z: number,
  rotIndex: number,
  centerX: number,
  centerY: number,
): { sx: number; sy: number; depth: number } {
  const dx = x - centerX
  const dy = y - centerY
  let rx = dx
  let ry = dy
  if (rotIndex === 1) {
    rx = -dy
    ry = dx
  } else if (rotIndex === 2) {
    rx = -dx
    ry = -dy
  } else if (rotIndex === 3) {
    rx = dy
    ry = -dx
  }
  const scale = 36
  const sx = 390 + (rx - ry) * Math.cos(Math.PI / 6) * scale
  const sy = 290 + (rx + ry) * Math.sin(Math.PI / 6) * scale - z * scale * 0.92
  return { sx, sy, depth: rx + ry }
}

function buildIsoPrismFaces(
  corners: readonly PointM[],
  z0: number,
  z1: number,
  rotIndex: number,
  centerX: number,
  centerY: number,
  topColor: string,
  sideColorA: string,
  sideColorB: string,
): { points: string; fill: string; stroke: string; depth: number }[] {
  const bot = corners.map((c) => isoProject(c.x, c.y, z0, rotIndex, centerX, centerY))
  const top = corners.map((c) => isoProject(c.x, c.y, z1, rotIndex, centerX, centerY))
  const faces: { points: string; fill: string; stroke: string; depth: number }[] = []

  // Side faces
  for (let i = 0; i < corners.length; i += 1) {
    const next = (i + 1) % corners.length
    const pts = [bot[i], bot[next], top[next], top[i]]
    const avgDepth = (pts[0].depth + pts[1].depth + pts[2].depth + pts[3].depth) / 4
    faces.push({
      points: pts.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' '),
      fill: i % 2 === 0 ? sideColorA : sideColorB,
      stroke: 'rgba(15,23,42,0.55)',
      depth: avgDepth,
    })
  }

  // Top cap
  const topDepth = top.reduce((s, p) => s + p.depth, 0) / top.length + 0.08
  faces.push({
    points: top.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' '),
    fill: topColor,
    stroke: 'rgba(15,23,42,0.55)',
    depth: topDepth,
  })
  return faces
}

function wallToQuad(w: Wall): PointM[] {
  const dx = w.x2 - w.x1
  const dy = w.y2 - w.y1
  const len = Math.hypot(dx, dy) || 1
  const nx = (-dy / len) * (w.thickness / 2)
  const ny = (dx / len) * (w.thickness / 2)
  return [
    { x: w.x1 + nx, y: w.y1 + ny },
    { x: w.x2 + nx, y: w.y2 + ny },
    { x: w.x2 - nx, y: w.y2 - ny },
    { x: w.x1 - nx, y: w.y1 - ny },
  ]
}

function blockToQuad(b: PlanBlock): PointM[] {
  const w = b.rotation === 90 || b.rotation === 270 ? b.depth : b.width
  const d = b.rotation === 90 || b.rotation === 270 ? b.width : b.depth
  return [
    { x: b.x - w / 2, y: b.y - d / 2 },
    { x: b.x + w / 2, y: b.y - d / 2 },
    { x: b.x + w / 2, y: b.y + d / 2 },
    { x: b.x - w / 2, y: b.y + d / 2 },
  ]
}

function buildPlanSvgExport(doc: BuildingDoc, floorAreaSqM: number): string {
  const walls = doc.walls.filter((w) => w.floorId === doc.activeFloor)
  const openings = doc.openings.filter((o) => o.floorId === doc.activeFloor)
  const blocks = doc.blocks.filter((b) => b.floorId === doc.activeFloor)
  const width = PLAN_W_M * PX_PER_M
  const height = PLAN_H_M * PX_PER_M

  const wallMarkup = walls
    .map((w) => {
      const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1)
      const mx = ((w.x1 + w.x2) / 2) * PX_PER_M
      const my = ((w.y1 + w.y2) / 2) * PX_PER_M
      return [
        `  <line x1="${w.x1 * PX_PER_M}" y1="${w.y1 * PX_PER_M}" x2="${w.x2 * PX_PER_M}" y2="${w.y2 * PX_PER_M}" stroke="#e2e8f0" stroke-width="${w.thickness * PX_PER_M}" stroke-linecap="square" />`,
        `  <text x="${mx}" y="${my - 8}" fill="#38bdf8" font-family="monospace" font-size="11" text-anchor="middle">${len.toFixed(2)} m</text>`,
      ].join('\n')
    })
    .join('\n')

  const openingMarkup = openings
    .map((o) => {
      const cx = o.x * PX_PER_M
      const cy = o.y * PX_PER_M
      const wPx = o.width * PX_PER_M
      if (o.kind === 'door') {
        return `  <g transform="translate(${cx},${cy}) rotate(${o.angle})"><rect x="${-wPx / 2}" y="-6" width="${wPx}" height="12" fill="#0f172a" /><path d="M ${-wPx / 2} 0 L ${-wPx / 2} ${-wPx} A ${wPx} ${wPx} 0 0 1 ${wPx / 2} 0" fill="none" stroke="#f59e0b" stroke-width="1.6" /></g>`
      }
      return `  <g transform="translate(${cx},${cy}) rotate(${o.angle})"><rect x="${-wPx / 2}" y="-5" width="${wPx}" height="10" fill="#0f172a" stroke="#38bdf8" stroke-width="1.6" /><line x1="${-wPx / 2}" y1="0" x2="${wPx / 2}" y2="0" stroke="#38bdf8" stroke-width="1.4" /></g>`
    })
    .join('\n')

  const blockMarkup = blocks
    .map((b) => {
      const cx = b.x * PX_PER_M
      const cy = b.y * PX_PER_M
      const wPx = b.width * PX_PER_M
      const dPx = b.depth * PX_PER_M
      return `  <g transform="translate(${cx},${cy}) rotate(${b.rotation})"><rect x="${-wPx / 2}" y="${-dPx / 2}" width="${wPx}" height="${dPx}" rx="4" fill="rgba(56,189,248,0.18)" stroke="#94a3b8" stroke-width="1.4" /><text x="0" y="4" fill="#f8fafc" font-family="sans-serif" font-size="11" text-anchor="middle">${b.label}</text></g>`
    })
    .join('\n')

  const floorLabel = doc.activeFloor === 'ground' ? 'Ground Floor' : 'Level 2'
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `  <rect width="${width}" height="${height}" fill="#0f172a" />`,
    wallMarkup,
    openingMarkup,
    blockMarkup,
    `  <text x="18" y="${height - 18}" fill="#cbd5e1" font-family="monospace" font-size="12">BIM Floor Plan · ${floorLabel} · Area ${floorAreaSqM.toFixed(1)} m² (${Math.round(floorAreaSqM * SQFT_PER_SQM)} sq ft)</text>`,
    '</svg>',
  ].join('\n')
}

export default function BuildingDesignApp() {
  const [doc, setDoc, { saving, synced, reset }] = useAppState<BuildingDoc>(
    'engineering-building-design',
    'bim-plan',
    INITIAL_DOC,
  )
  const [tool, setTool] = useState<ToolMode>('select')
  const [furnitureKind, setFurnitureKind] = useState<FurnitureKind>('sofa')
  const [selection, setSelection] = useState<Selection>(null)
  const [wallStart, setWallStart] = useState<PointM | null>(null)
  const [cursorM, setCursorM] = useState<PointM>({ x: 0, y: 0 })
  const [isoRot, setIsoRot] = useState(0)

  const svgRef = useRef<SVGSVGElement | null>(null)
  const dragTargetRef = useRef<Selection>(null)

  const floorWalls = useMemo(
    () => doc.walls.filter((w) => w.floorId === doc.activeFloor),
    [doc.walls, doc.activeFloor],
  )
  const floorOpenings = useMemo(
    () => doc.openings.filter((o) => o.floorId === doc.activeFloor),
    [doc.openings, doc.activeFloor],
  )
  const floorBlocks = useMemo(
    () => doc.blocks.filter((b) => b.floorId === doc.activeFloor),
    [doc.blocks, doc.activeFloor],
  )
  const underlayWalls = useMemo(
    () => (doc.activeFloor === 'level2' && doc.showUnderlay ? doc.walls.filter((w) => w.floorId === 'ground') : []),
    [doc.walls, doc.activeFloor, doc.showUnderlay],
  )

  const metrics = useMemo(() => {
    const groundArea = computeEnclosedFloorAreaSqM(doc.walls.filter((w) => w.floorId === 'ground'))
    const level2Area = computeEnclosedFloorAreaSqM(doc.walls.filter((w) => w.floorId === 'level2'))
    const activeArea = doc.activeFloor === 'ground' ? groundArea : level2Area
    const totalArea = groundArea + level2Area
    const activeWallM = floorWalls.reduce((sum, w) => sum + Math.hypot(w.x2 - w.x1, w.y2 - w.y1), 0)
    const doors = floorOpenings.filter((o) => o.kind === 'door').length
    const windows = floorOpenings.filter((o) => o.kind === 'window').length
    return { activeArea, totalArea, activeWallM, doors, windows }
  }, [doc.walls, doc.activeFloor, floorWalls, floorOpenings])

  const toMeters = useCallback((e: ReactMouseEvent<SVGSVGElement>): PointM => {
    const svg = svgRef.current
    if (!svg) return { x: 0, y: 0 }
    const rect = svg.getBoundingClientRect()
    const scaleX = (PLAN_W_M * PX_PER_M) / rect.width
    const scaleY = (PLAN_H_M * PX_PER_M) / rect.height
    const rawX = ((e.clientX - rect.left) * scaleX) / PX_PER_M
    const rawY = ((e.clientY - rect.top) * scaleY) / PX_PER_M
    return {
      x: Math.max(0.5, Math.min(PLAN_W_M - 0.5, snapMeters(rawX))),
      y: Math.max(0.5, Math.min(PLAN_H_M - 0.5, snapMeters(rawY))),
    }
  }, [])

  const nearestWallAngle = useCallback(
    (pt: PointM): { x: number; y: number; angle: number } => {
      let bestDist = 0.65
      let result = { x: pt.x, y: pt.y, angle: 0 }
      for (const w of floorWalls) {
        const dx = w.x2 - w.x1
        const dy = w.y2 - w.y1
        const lenSq = dx * dx + dy * dy
        if (lenSq === 0) continue
        const t = Math.max(0.05, Math.min(0.95, ((pt.x - w.x1) * dx + (pt.y - w.y1) * dy) / lenSq))
        const px = w.x1 + t * dx
        const py = w.y1 + t * dy
        const d = Math.hypot(pt.x - px, pt.y - py)
        if (d < bestDist) {
          bestDist = d
          result = {
            x: Math.round(px * 20) / 20,
            y: Math.round(py * 20) / 20,
            angle: Math.round((Math.atan2(dy, dx) * 180) / Math.PI),
          }
        }
      }
      return result
    },
    [floorWalls],
  )

  const handlePlanMouseDown = useCallback(
    (e: ReactMouseEvent<SVGSVGElement>) => {
      if (e.button !== 0 || doc.viewMode !== '2d') return
      const pt = toMeters(e)

      if (tool === 'wall') {
        if (!wallStart) {
          setWallStart(pt)
          return
        }
        if (Math.hypot(pt.x - wallStart.x, pt.y - wallStart.y) >= 0.25) {
          const created: Wall = {
            id: uid('wall'),
            floorId: doc.activeFloor,
            x1: wallStart.x,
            y1: wallStart.y,
            x2: pt.x,
            y2: pt.y,
            thickness: doc.wallThickness,
            height: 2.8,
          }
          setDoc((prev) => ({ ...prev, walls: [...prev.walls, created] }))
          setSelection({ kind: 'wall', id: created.id })
        }
        setWallStart(null)
        return
      }

      if (tool === 'door' || tool === 'window') {
        const snapped = nearestWallAngle(pt)
        const created: Opening = {
          id: uid(tool),
          floorId: doc.activeFloor,
          kind: tool,
          x: snapped.x,
          y: snapped.y,
          width: tool === 'door' ? 0.95 : 1.6,
          angle: snapped.angle,
        }
        setDoc((prev) => ({ ...prev, openings: [...prev.openings, created] }))
        setSelection({ kind: 'opening', id: created.id })
        return
      }

      if (tool === 'stairs') {
        const created: PlanBlock = {
          id: uid('stairs'),
          floorId: doc.activeFloor,
          kind: 'stairs',
          label: 'Stairs',
          x: pt.x,
          y: pt.y,
          width: 2.4,
          depth: 1.2,
          rotation: 0,
        }
        setDoc((prev) => ({ ...prev, blocks: [...prev.blocks, created] }))
        setSelection({ kind: 'block', id: created.id })
        return
      }

      if (tool === 'furniture') {
        const preset = FURNITURE_PRESETS[furnitureKind]
        const created: PlanBlock = {
          id: uid('furn'),
          floorId: doc.activeFloor,
          kind: furnitureKind,
          label: preset.label,
          x: pt.x,
          y: pt.y,
          width: preset.width,
          depth: preset.depth,
          rotation: 0,
        }
        setDoc((prev) => ({ ...prev, blocks: [...prev.blocks, created] }))
        setSelection({ kind: 'block', id: created.id })
        return
      }

      // Select tool hit-testing (openings -> blocks -> walls)
      const hitOpening = floorOpenings.find((o) => Math.hypot(o.x - pt.x, o.y - pt.y) <= 0.65)
      if (hitOpening) {
        const sel: Selection = { kind: 'opening', id: hitOpening.id }
        setSelection(sel)
        dragTargetRef.current = sel
        return
      }
      const hitBlock = floorBlocks.find((b) => {
        const hw = (b.rotation === 90 || b.rotation === 270 ? b.depth : b.width) / 2
        const hd = (b.rotation === 90 || b.rotation === 270 ? b.width : b.depth) / 2
        return Math.abs(pt.x - b.x) <= hw && Math.abs(pt.y - b.y) <= hd
      })
      if (hitBlock) {
        const sel: Selection = { kind: 'block', id: hitBlock.id }
        setSelection(sel)
        dragTargetRef.current = sel
        return
      }
      const hitWall = floorWalls.find((w) => distToSeg(pt.x, pt.y, w.x1, w.y1, w.x2, w.y2) <= Math.max(0.28, w.thickness))
      if (hitWall) {
        setSelection({ kind: 'wall', id: hitWall.id })
        return
      }
      setSelection(null)
    },
    [
      doc.viewMode,
      doc.activeFloor,
      doc.wallThickness,
      tool,
      wallStart,
      furnitureKind,
      toMeters,
      nearestWallAngle,
      floorOpenings,
      floorBlocks,
      floorWalls,
      setDoc,
    ],
  )

  const handlePlanMouseMove = useCallback(
    (e: ReactMouseEvent<SVGSVGElement>) => {
      if (doc.viewMode !== '2d') return
      const pt = toMeters(e)
      setCursorM(pt)

      const drag = dragTargetRef.current
      if (!drag) return

      if (drag.kind === 'block') {
        setDoc((prev) => ({
          ...prev,
          blocks: prev.blocks.map((b) => (b.id === drag.id ? { ...b, x: pt.x, y: pt.y } : b)),
        }))
      } else if (drag.kind === 'opening') {
        const snapped = nearestWallAngle(pt)
        setDoc((prev) => ({
          ...prev,
          openings: prev.openings.map((o) =>
            o.id === drag.id ? { ...o, x: snapped.x, y: snapped.y, angle: snapped.angle } : o,
          ),
        }))
      }
    },
    [doc.viewMode, toMeters, nearestWallAngle, setDoc],
  )

  const handlePlanMouseUp = useCallback(() => {
    dragTargetRef.current = null
  }, [])

  const handleDeleteSelected = useCallback(() => {
    if (!selection) return
    if (selection.kind === 'wall') {
      setDoc((prev) => ({ ...prev, walls: prev.walls.filter((w) => w.id !== selection.id) }))
    } else if (selection.kind === 'opening') {
      setDoc((prev) => ({ ...prev, openings: prev.openings.filter((o) => o.id !== selection.id) }))
    } else if (selection.kind === 'block') {
      setDoc((prev) => ({ ...prev, blocks: prev.blocks.filter((b) => b.id !== selection.id) }))
    }
    setSelection(null)
  }, [selection, setDoc])

  const handleRotateSelected = useCallback(() => {
    if (!selection) return
    if (selection.kind === 'block') {
      setDoc((prev) => ({
        ...prev,
        blocks: prev.blocks.map((b) =>
          b.id === selection.id ? { ...b, rotation: ((b.rotation + 90) % 360) as RotationDeg } : b,
        ),
      }))
    } else if (selection.kind === 'opening') {
      setDoc((prev) => ({
        ...prev,
        openings: prev.openings.map((o) => (o.id === selection.id ? { ...o, angle: (o.angle + 90) % 360 } : o)),
      }))
    }
  }, [selection, setDoc])

  // Isometric 3D face list sorted back-to-front
  const isoFaces = useMemo(() => {
    if (doc.viewMode !== 'iso3d') return []
    const centerX = PLAN_W_M / 2
    const centerY = PLAN_H_M / 2
    const allFaces: { points: string; fill: string; stroke: string; depth: number }[] = []

    // Floor slab
    allFaces.push(
      ...buildIsoPrismFaces(
        [
          { x: 2, y: 1 },
          { x: 13, y: 1 },
          { x: 13, y: 9.5 },
          { x: 2, y: 9.5 },
        ],
        -0.18,
        0,
        isoRot,
        centerX,
        centerY,
        '#1e293b',
        '#0f172a',
        '#162033',
      ),
    )

    // Extruded walls
    for (const w of floorWalls) {
      const quad = wallToQuad(w)
      const isSelected = selection?.kind === 'wall' && selection.id === w.id
      allFaces.push(
        ...buildIsoPrismFaces(
          quad,
          0,
          w.height,
          isoRot,
          centerX,
          centerY,
          isSelected ? '#38bdf8' : '#cbd5e1',
          isSelected ? '#0284c7' : '#94a3b8',
          isSelected ? '#0369a1' : '#64748b',
        ),
      )
    }

    // Extruded openings markers (doors & windows)
    for (const o of floorOpenings) {
      const rad = (o.angle * Math.PI) / 180
      const dx = Math.cos(rad) * (o.width / 2)
      const dy = Math.sin(rad) * (o.width / 2)
      const nx = -Math.sin(rad) * 0.16
      const ny = Math.cos(rad) * 0.16
      const quad: PointM[] = [
        { x: o.x - dx + nx, y: o.y - dy + ny },
        { x: o.x + dx + nx, y: o.y + dy + ny },
        { x: o.x + dx - nx, y: o.y + dy - ny },
        { x: o.x - dx - nx, y: o.y - dy - ny },
      ]
      const z0 = o.kind === 'door' ? 0 : 0.9
      const z1 = o.kind === 'door' ? 2.1 : 2.15
      allFaces.push(
        ...buildIsoPrismFaces(
          quad,
          z0,
          z1,
          isoRot,
          centerX,
          centerY,
          o.kind === 'door' ? '#f59e0b' : '#38bdf8',
          o.kind === 'door' ? '#d97706' : '#0284c7',
          o.kind === 'door' ? '#b45309' : '#0369a1',
        ),
      )
    }

    // Extruded furniture & stairs
    for (const b of floorBlocks) {
      const quad = blockToQuad(b)
      if (b.kind === 'stairs') {
        const steps = 6
        for (let s = 0; s < steps; s += 1) {
          const w = b.rotation === 90 || b.rotation === 270 ? b.depth : b.width
          const d = b.rotation === 90 || b.rotation === 270 ? b.width : b.depth
          const x0 = b.x - w / 2 + (w / steps) * s
          const x1 = b.x - w / 2 + (w / steps) * (s + 1)
          allFaces.push(
            ...buildIsoPrismFaces(
              [
                { x: x0, y: b.y - d / 2 },
                { x: x1, y: b.y - d / 2 },
                { x: x1, y: b.y + d / 2 },
                { x: x0, y: b.y + d / 2 },
              ],
              0,
              ((s + 1) / steps) * 2.1,
              isoRot,
              centerX,
              centerY,
              '#fbbf24',
              '#d97706',
              '#b45309',
            ),
          )
        }
      } else {
        const preset = FURNITURE_PRESETS[b.kind]
        allFaces.push(
          ...buildIsoPrismFaces(
            quad,
            0,
            preset.heightM,
            isoRot,
            centerX,
            centerY,
            preset.color,
            preset.color,
            '#334155',
          ),
        )
      }
    }

    allFaces.sort((a, b) => a.depth - b.depth)
    return allFaces
  }, [doc.viewMode, floorWalls, floorOpenings, floorBlocks, isoRot, selection])

  const selectedWall = selection?.kind === 'wall' ? doc.walls.find((w) => w.id === selection.id) ?? null : null
  const selectedOpening =
    selection?.kind === 'opening' ? doc.openings.find((o) => o.id === selection.id) ?? null : null
  const selectedBlock = selection?.kind === 'block' ? doc.blocks.find((b) => b.id === selection.id) ?? null : null

  const handleExportSvg = useCallback(() => {
    downloadTextFile(
      `floorplan-${doc.activeFloor}.svg`,
      buildPlanSvgExport(doc, metrics.activeArea),
      'image/svg+xml;charset=utf-8',
    )
    toast.success(`Exported SVG floor plan (floorplan-${doc.activeFloor}.svg)`)
  }, [doc, metrics.activeArea])

  return (
    <WorkspaceFrame
      title="Building Design BIM Studio"
      subtitle="Multi-floor architectural drafting with live wall dimensions, floor area KPIs, and 2D/Isometric 3D views"
      actions={
        <>
          <StatusPill
            label={saving ? 'Saving…' : synced ? 'Synced' : 'Local BIM'}
            tone={synced ? 'success' : 'neutral'}
          />
          <div className="flex items-center rounded-lg border bg-muted p-0.5">
            {(['ground', 'level2'] as const).map((fl) => (
              <button
                key={fl}
                type="button"
                onClick={() => {
                  setDoc((prev) => ({ ...prev, activeFloor: fl }))
                  setSelection(null)
                  setWallStart(null)
                }}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  doc.activeFloor === fl ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground',
                )}
              >
                {fl === 'ground' ? 'Ground Floor' : 'Level 2'}
              </button>
            ))}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setDoc((prev) => ({ ...prev, viewMode: prev.viewMode === '2d' ? 'iso3d' : '2d' }))
            }
          >
            <Box className="size-3.5" />
            {doc.viewMode === '2d' ? 'Isometric 3D' : '2D Plan'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              reset()
              setSelection(null)
              setWallStart(null)
              toast.success('Reset to 2-story sample residence')
            }}
          >
            <RotateCcw className="size-3.5" />
            Sample
          </Button>
          <Button size="sm" onClick={handleExportSvg}>
            <Download className="size-3.5" />
            Export SVG
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile
          label="Active Floor Area"
          value={`${metrics.activeArea.toFixed(1)} m²`}
          sub={`${Math.round(metrics.activeArea * SQFT_PER_SQM).toLocaleString()} sq ft`}
          tone="positive"
        />
        <MetricTile
          label="Total Building Area"
          value={`${metrics.totalArea.toFixed(1)} m²`}
          sub={`${Math.round(metrics.totalArea * SQFT_PER_SQM).toLocaleString()} sq ft (2 floors)`}
        />
        <MetricTile
          label="Wall Linear Length"
          value={`${metrics.activeWallM.toFixed(2)} m`}
          sub={`${floorWalls.length} wall segments`}
        />
        <MetricTile
          label="Openings & Blocks"
          value={`${metrics.doors}D / ${metrics.windows}W`}
          sub={`${floorBlocks.length} stairs & furniture`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_290px]">
        {/* Main Viewport */}
        <div className="flex flex-col overflow-hidden rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
            {doc.viewMode === '2d' ? (
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'select', label: 'Select', icon: MousePointer2 },
                    { id: 'wall', label: 'Wall', icon: PenTool },
                    { id: 'door', label: 'Door', icon: DoorOpen },
                    { id: 'window', label: 'Window', icon: Square },
                    { id: 'stairs', label: 'Stairs', icon: Footprints },
                    { id: 'furniture', label: 'Furniture', icon: Armchair },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon
                  return (
                    <Button
                      key={item.id}
                      variant={tool === item.id ? 'default' : 'ghost'}
                      size="sm"
                      onClick={() => {
                        setTool(item.id)
                        setWallStart(null)
                      }}
                    >
                      <Icon className="size-3.5" />
                      {item.label}
                    </Button>
                  )
                })}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Building2 className="size-4 text-primary" />
                <span className="text-xs font-medium">
                  Isometric 3D — {doc.activeFloor === 'ground' ? 'Ground Floor' : 'Level 2'}
                </span>
                <Button variant="outline" size="xs" onClick={() => setIsoRot((r) => (r + 1) % 4)}>
                  <RotateCw className="size-3" />
                  Rotate View ({['NE', 'NW', 'SW', 'SE'][isoRot]})
                </Button>
              </div>
            )}

            <div className="flex items-center gap-2">
              {doc.viewMode === '2d' && doc.activeFloor === 'level2' && (
                <Button
                  variant={doc.showUnderlay ? 'secondary' : 'ghost'}
                  size="xs"
                  onClick={() => setDoc((prev) => ({ ...prev, showUnderlay: !prev.showUnderlay }))}
                >
                  <Layers className="size-3" />
                  Ground Underlay
                </Button>
              )}
              <span className="font-mono text-xs text-muted-foreground">
                {cursorM.x.toFixed(2)}m, {cursorM.y.toFixed(2)}m
              </span>
            </div>
          </div>

          {/* Sub-toolbar for Wall thickness or Furniture block type */}
          {doc.viewMode === '2d' && (tool === 'wall' || tool === 'furniture') && (
            <div className="flex flex-wrap items-center gap-2 border-b bg-background px-3 py-1.5 text-xs">
              {tool === 'wall' && (
                <>
                  <span className="text-muted-foreground">Wall Thickness:</span>
                  {[0.12, 0.16, 0.2, 0.24, 0.3].map((th) => (
                    <button
                      key={th}
                      type="button"
                      onClick={() => setDoc((prev) => ({ ...prev, wallThickness: th }))}
                      className={cn(
                        'rounded border px-2 py-0.5 font-mono',
                        doc.wallThickness === th
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-muted/40',
                      )}
                    >
                      {(th * 100).toFixed(0)} cm
                    </button>
                  ))}
                </>
              )}
              {tool === 'furniture' && (
                <>
                  <span className="text-muted-foreground">Block:</span>
                  {(Object.keys(FURNITURE_PRESETS) as FurnitureKind[]).map((fk) => (
                    <button
                      key={fk}
                      type="button"
                      onClick={() => setFurnitureKind(fk)}
                      className={cn(
                        'rounded border px-2 py-0.5',
                        furnitureKind === fk
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-muted/40',
                      )}
                    >
                      {FURNITURE_PRESETS[fk].label}
                    </button>
                  ))}
                </>
              )}
            </div>
          )}

          {/* SVG Plan or Isometric 3D Canvas */}
          <div className="relative w-full overflow-hidden bg-slate-950 select-none">
            {doc.viewMode === '2d' ? (
              <svg
                ref={svgRef}
                viewBox={`0 0 ${PLAN_W_M * PX_PER_M} ${PLAN_H_M * PX_PER_M}`}
                className="block h-[510px] w-full cursor-crosshair"
                onMouseDown={handlePlanMouseDown}
                onMouseMove={handlePlanMouseMove}
                onMouseUp={handlePlanMouseUp}
                onMouseLeave={handlePlanMouseUp}
                onContextMenu={(e) => {
                  e.preventDefault()
                  setWallStart(null)
                }}
              >
                {/* 1m architectural grid */}
                <defs>
                  <pattern id="bim-grid-minor" width={PX_PER_M / 2} height={PX_PER_M / 2} patternUnits="userSpaceOnUse">
                    <path
                      d={`M ${PX_PER_M / 2} 0 L 0 0 0 ${PX_PER_M / 2}`}
                      fill="none"
                      stroke="rgba(148,163,184,0.08)"
                      strokeWidth="1"
                    />
                  </pattern>
                  <pattern id="bim-grid-major" width={PX_PER_M} height={PX_PER_M} patternUnits="userSpaceOnUse">
                    <rect width={PX_PER_M} height={PX_PER_M} fill="url(#bim-grid-minor)" />
                    <path
                      d={`M ${PX_PER_M} 0 L 0 0 0 ${PX_PER_M}`}
                      fill="none"
                      stroke="rgba(148,163,184,0.18)"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>
                <rect width={PLAN_W_M * PX_PER_M} height={PLAN_H_M * PX_PER_M} fill="url(#bim-grid-major)" />

                {/* Ghost underlay of Ground Floor on Level 2 */}
                {underlayWalls.map((w) => (
                  <line
                    key={`under-${w.id}`}
                    x1={w.x1 * PX_PER_M}
                    y1={w.y1 * PX_PER_M}
                    x2={w.x2 * PX_PER_M}
                    y2={w.y2 * PX_PER_M}
                    stroke="rgba(148,163,184,0.22)"
                    strokeWidth={w.thickness * PX_PER_M}
                    strokeDasharray="6 4"
                  />
                ))}

                {/* Furniture & Stairs */}
                {floorBlocks.map((b) => {
                  const isSel = selection?.kind === 'block' && selection.id === b.id
                  const cx = b.x * PX_PER_M
                  const cy = b.y * PX_PER_M
                  const wPx = b.width * PX_PER_M
                  const dPx = b.depth * PX_PER_M
                  const color = b.kind === 'stairs' ? '#f59e0b' : FURNITURE_PRESETS[b.kind].color

                  return (
                    <g key={b.id} transform={`translate(${cx}, ${cy}) rotate(${b.rotation})`}>
                      <rect
                        x={-wPx / 2}
                        y={-dPx / 2}
                        width={wPx}
                        height={dPx}
                        rx={4}
                        fill={`${color}26`}
                        stroke={isSel ? '#ffffff' : color}
                        strokeWidth={isSel ? 2.2 : 1.4}
                      />
                      {b.kind === 'stairs' &&
                        Array.from({ length: 7 }).map((_, i) => {
                          const xPos = -wPx / 2 + ((i + 1) * wPx) / 8
                          return (
                            <line
                              key={i}
                              x1={xPos}
                              y1={-dPx / 2}
                              x2={xPos}
                              y2={dPx / 2}
                              stroke={color}
                              strokeWidth={1.1}
                              opacity={0.75}
                            />
                          )
                        })}
                      {b.kind === 'bed' && (
                        <>
                          <rect x={-wPx / 2 + 5} y={-dPx / 2 + 6} width={16} height={dPx / 2 - 9} rx={3} fill={`${color}55`} />
                          <rect x={-wPx / 2 + 5} y={3} width={16} height={dPx / 2 - 9} rx={3} fill={`${color}55`} />
                        </>
                      )}
                      <text
                        x={0}
                        y={4}
                        fill="#f8fafc"
                        fontSize={10}
                        fontWeight={500}
                        textAnchor="middle"
                        pointerEvents="none"
                      >
                        {b.label}
                      </text>
                    </g>
                  )
                })}

                {/* Walls with live length labels */}
                {floorWalls.map((w) => {
                  const isSel = selection?.kind === 'wall' && selection.id === w.id
                  const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1)
                  const mx = ((w.x1 + w.x2) / 2) * PX_PER_M
                  const my = ((w.y1 + w.y2) / 2) * PX_PER_M
                  return (
                    <g key={w.id}>
                      <line
                        x1={w.x1 * PX_PER_M}
                        y1={w.y1 * PX_PER_M}
                        x2={w.x2 * PX_PER_M}
                        y2={w.y2 * PX_PER_M}
                        stroke={isSel ? '#38bdf8' : '#e2e8f0'}
                        strokeWidth={Math.max(4, w.thickness * PX_PER_M)}
                        strokeLinecap="square"
                      />
                      <rect x={mx - 22} y={my - 17} width={44} height={14} rx={3} fill="rgba(15,23,42,0.85)" />
                      <text
                        x={mx}
                        y={my - 7}
                        fill={isSel ? '#7dd3fc' : '#38bdf8'}
                        fontSize={10}
                        fontFamily="ui-monospace, monospace"
                        textAnchor="middle"
                      >
                        {len.toFixed(2)}m
                      </text>
                    </g>
                  )
                })}

                {/* Doors & Windows */}
                {floorOpenings.map((o) => {
                  const isSel = selection?.kind === 'opening' && selection.id === o.id
                  const cx = o.x * PX_PER_M
                  const cy = o.y * PX_PER_M
                  const wPx = o.width * PX_PER_M
                  return (
                    <g key={o.id} transform={`translate(${cx}, ${cy}) rotate(${o.angle})`}>
                      {o.kind === 'door' ? (
                        <>
                          <rect x={-wPx / 2} y={-7} width={wPx} height={14} fill="#0f172a" />
                          <line
                            x1={-wPx / 2}
                            y1={0}
                            x2={-wPx / 2}
                            y2={-wPx * 0.85}
                            stroke={isSel ? '#ffffff' : '#f59e0b'}
                            strokeWidth={2.2}
                          />
                          <path
                            d={`M ${-wPx / 2} ${-wPx * 0.85} A ${wPx * 0.85} ${wPx * 0.85} 0 0 1 ${wPx / 2} 0`}
                            fill="none"
                            stroke={isSel ? '#ffffff' : '#f59e0b'}
                            strokeWidth={1.2}
                            strokeDasharray="3 3"
                          />
                        </>
                      ) : (
                        <>
                          <rect
                            x={-wPx / 2}
                            y={-6}
                            width={wPx}
                            height={12}
                            fill="#0f172a"
                            stroke={isSel ? '#ffffff' : '#38bdf8'}
                            strokeWidth={1.6}
                          />
                          <line
                            x1={-wPx / 2}
                            y1={0}
                            x2={wPx / 2}
                            y2={0}
                            stroke={isSel ? '#ffffff' : '#38bdf8'}
                            strokeWidth={1.6}
                          />
                        </>
                      )}
                    </g>
                  )
                })}

                {/* Live Wall Draft Preview */}
                {tool === 'wall' && wallStart && (
                  <g pointerEvents="none">
                    <line
                      x1={wallStart.x * PX_PER_M}
                      y1={wallStart.y * PX_PER_M}
                      x2={cursorM.x * PX_PER_M}
                      y2={cursorM.y * PX_PER_M}
                      stroke="#38bdf8"
                      strokeWidth={doc.wallThickness * PX_PER_M}
                      strokeOpacity={0.6}
                      strokeDasharray="6 4"
                    />
                    <text
                      x={((wallStart.x + cursorM.x) / 2) * PX_PER_M}
                      y={((wallStart.y + cursorM.y) / 2) * PX_PER_M - 12}
                      fill="#7dd3fc"
                      fontSize={12}
                      fontFamily="ui-monospace, monospace"
                      textAnchor="middle"
                    >
                      {Math.hypot(cursorM.x - wallStart.x, cursorM.y - wallStart.y).toFixed(2)} m
                    </text>
                  </g>
                )}
              </svg>
            ) : (
              <svg viewBox="0 0 780 510" className="block h-[510px] w-full">
                <defs>
                  <linearGradient id="iso-bg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0b1324" />
                    <stop offset="100%" stopColor="#0f172a" />
                  </linearGradient>
                </defs>
                <rect width="780" height="510" fill="url(#iso-bg)" />
                {isoFaces.map((face, idx) => (
                  <polygon
                    key={idx}
                    points={face.points}
                    fill={face.fill}
                    stroke={face.stroke}
                    strokeWidth={0.9}
                    strokeLinejoin="round"
                  />
                ))}
                <text x={18} y={490} fill="#94a3b8" fontFamily="ui-monospace, monospace" fontSize={11}>
                  Isometric BIM Model · {doc.activeFloor === 'ground' ? 'Ground Floor' : 'Level 2'} ·{' '}
                  {metrics.activeArea.toFixed(1)} m²
                </text>
              </svg>
            )}
          </div>
        </div>

        {/* Right Properties Inspector */}
        <div className="flex flex-col gap-4">
          <div className="rounded-xl border bg-card p-3.5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold">BIM Element Inspector</span>
              {selection && (
                <Button variant="destructive" size="xs" onClick={handleDeleteSelected}>
                  <Trash2 className="size-3" />
                  Delete
                </Button>
              )}
            </div>

            {!selection && (
              <p className="text-xs text-muted-foreground">
                Select any wall, door, window, stair, or furniture block in 2D Plan view to edit its architectural
                dimensions, thickness, height, or rotation.
              </p>
            )}

            {selectedWall && (
              <div className="flex flex-col gap-2.5 text-xs">
                <div className="rounded-md bg-muted/50 px-2.5 py-1.5 font-mono">
                  Wall Length: {Math.hypot(selectedWall.x2 - selectedWall.x1, selectedWall.y2 - selectedWall.y1).toFixed(2)} m
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[11px] text-muted-foreground">Thickness (m)</Label>
                    <Input
                      type="number"
                      step="0.02"
                      min="0.08"
                      max="0.6"
                      value={selectedWall.thickness}
                      onChange={(e) =>
                        setDoc((prev) => ({
                          ...prev,
                          walls: prev.walls.map((w) =>
                            w.id === selectedWall.id
                              ? { ...w, thickness: Math.max(0.08, Number(e.target.value) || 0.14) }
                              : w,
                          ),
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] text-muted-foreground">Height (m)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      min="1.5"
                      max="6"
                      value={selectedWall.height}
                      onChange={(e) =>
                        setDoc((prev) => ({
                          ...prev,
                          walls: prev.walls.map((w) =>
                            w.id === selectedWall.id
                              ? { ...w, height: Math.max(1.5, Number(e.target.value) || 2.8) }
                              : w,
                          ),
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            {selectedOpening && (
              <div className="flex flex-col gap-2.5 text-xs">
                <div className="flex items-center justify-between rounded-md bg-muted/50 px-2.5 py-1.5">
                  <span className="capitalize font-medium">{selectedOpening.kind}</span>
                  <Button variant="outline" size="xs" onClick={handleRotateSelected}>
                    <RotateCw className="size-3" />
                    Rotate
                  </Button>
                </div>
                <div>
                  <Label className="text-[11px] text-muted-foreground">Opening Width (m)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    min="0.5"
                    max="4"
                    value={selectedOpening.width}
                    onChange={(e) =>
                      setDoc((prev) => ({
                        ...prev,
                        openings: prev.openings.map((o) =>
                          o.id === selectedOpening.id
                            ? { ...o, width: Math.max(0.5, Number(e.target.value) || 0.9) }
                            : o,
                        ),
                      }))
                    }
                  />
                </div>
              </div>
            )}

            {selectedBlock && (
              <div className="flex flex-col gap-2.5 text-xs">
                <div>
                  <Label className="text-[11px] text-muted-foreground">Label</Label>
                  <Input
                    value={selectedBlock.label}
                    onChange={(e) =>
                      setDoc((prev) => ({
                        ...prev,
                        blocks: prev.blocks.map((b) =>
                          b.id === selectedBlock.id ? { ...b, label: e.target.value } : b,
                        ),
                      }))
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[11px] text-muted-foreground">Width (m)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0.4"
                      value={selectedBlock.width}
                      onChange={(e) =>
                        setDoc((prev) => ({
                          ...prev,
                          blocks: prev.blocks.map((b) =>
                            b.id === selectedBlock.id
                              ? { ...b, width: Math.max(0.4, Number(e.target.value) || 1) }
                              : b,
                          ),
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] text-muted-foreground">Depth (m)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0.4"
                      value={selectedBlock.depth}
                      onChange={(e) =>
                        setDoc((prev) => ({
                          ...prev,
                          blocks: prev.blocks.map((b) =>
                            b.id === selectedBlock.id
                              ? { ...b, depth: Math.max(0.4, Number(e.target.value) || 1) }
                              : b,
                          ),
                        }))
                      }
                    />
                  </div>
                </div>
                <Button variant="outline" size="sm" onClick={handleRotateSelected}>
                  <RotateCw className="size-3.5" />
                  Rotate 90° ({selectedBlock.rotation}°)
                </Button>
              </div>
            )}
          </div>

          <div className="rounded-xl border bg-card p-3.5 text-xs">
            <p className="mb-2 text-sm font-semibold">Floor Summary</p>
            <div className="flex flex-col gap-1.5 text-muted-foreground">
              <div className="flex justify-between">
                <span>Active Level</span>
                <span className="font-medium text-foreground">
                  {doc.activeFloor === 'ground' ? 'Ground Floor' : 'Level 2'}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Enclosed Area</span>
                <span className="font-mono text-foreground">{metrics.activeArea.toFixed(1)} m²</span>
              </div>
              <div className="flex justify-between">
                <span>Imperial Area</span>
                <span className="font-mono text-foreground">
                  {Math.round(metrics.activeArea * SQFT_PER_SQM).toLocaleString()} sq ft
                </span>
              </div>
              <div className="flex justify-between">
                <span>Wall Volume (est.)</span>
                <span className="font-mono text-foreground">
                  {floorWalls
                    .reduce((s, w) => s + Math.hypot(w.x2 - w.x1, w.y2 - w.y1) * w.thickness * w.height, 0)
                    .toFixed(1)}{' '}
                  m³
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </WorkspaceFrame>
  )
}
