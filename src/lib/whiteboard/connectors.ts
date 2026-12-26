import type { BoardItem, CapKind, Point } from '@/lib/whiteboard/types'

export const CAP_CHOICES: { kind: CapKind; label: string }[] = [
  { kind: 'none', label: 'None' },
  { kind: 'arrow', label: 'Arrowhead' },
  { kind: 'triangle', label: 'Filled triangle' },
  { kind: 'triangle-open', label: 'Open triangle (UML)' },
  { kind: 'diamond', label: 'Filled diamond (UML)' },
  { kind: 'diamond-open', label: 'Open diamond (UML)' },
  { kind: 'circle', label: 'Dot' },
  { kind: 'circle-open', label: 'Open circle (BPMN)' },
  { kind: 'bar', label: 'Bar (ERD one)' },
  { kind: 'crowfoot', label: "Crow's foot (ERD many)" },
]

export interface CapPolyPart {
  type: 'poly'
  points: Point[]
  closed: boolean
  fill: 'line' | 'surface' | null
  stroke: boolean
}

export interface CapCirclePart {
  type: 'circle'
  x: number
  y: number
  r: number
  fill: 'line' | 'surface' | null
  stroke: boolean
}

export type CapPart = CapPolyPart | CapCirclePart

export function connectorPath(item: BoardItem): Point[] {
  const a: Point = { x: item.x, y: item.y }
  const b: Point = { x: item.x + item.w, y: item.y + item.h }
  if (!item.lineType || item.lineType === 'straight') return [a, b]
  if (Math.abs(item.w) >= Math.abs(item.h)) {
    return [a, { x: a.x + item.w / 2, y: a.y }, { x: a.x + item.w / 2, y: b.y }, b]
  }
  return [a, { x: a.x, y: a.y + item.h / 2 }, { x: b.x, y: a.y + item.h / 2 }, b]
}

export function connectorSegments(item: BoardItem, tolerance = 1.5): Point[] {
  const path = connectorPath(item)
  if (item.lineType !== 'curved' || path.length < 4) return path
  const [p0, p1, p2, p3] = path
  const result: Point[] = [p0]
  const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

  function split(a: Point, b: Point, c: Point, d: Point, depth: number) {
    const dx = d.x - a.x
    const dy = d.y - a.y
    const length = Math.hypot(dx, dy)
    const deviation = length
      ? Math.max(Math.abs(dy * (b.x - a.x) - dx * (b.y - a.y)), Math.abs(dy * (c.x - a.x) - dx * (c.y - a.y))) / length
      : Math.max(Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(c.x - a.x, c.y - a.y))
    if (depth >= 10 || deviation <= Math.max(0.05, tolerance)) {
      result.push(d)
      return
    }
    const ab = mid(a, b)
    const bc = mid(b, c)
    const cd = mid(c, d)
    const abc = mid(ab, bc)
    const bcd = mid(bc, cd)
    const center = mid(abc, bcd)
    split(a, ab, abc, center, depth + 1)
    split(center, bcd, cd, d, depth + 1)
  }

  split(p0, p1, p2, p3, 0)
  return result
}

export function capParts(kind: CapKind | undefined, point: Point, neighbor: Point, thickness: number): CapPart[] {
  if (!kind || kind === 'none') return []
  const angle = Math.atan2(point.y - neighbor.y, point.x - neighbor.x)
  const length = 9 + thickness * 1.4
  const ux = Math.cos(angle)
  const uy = Math.sin(angle)
  const px = -uy
  const py = ux
  const at = (back: number, side: number): Point => ({
    x: point.x - ux * back + px * side,
    y: point.y - uy * back + py * side,
  })
  const half = length * 0.5

  switch (kind) {
    case 'arrow':
      return [
        {
          type: 'poly',
          points: [
            { x: point.x - length * Math.cos(angle - 0.5), y: point.y - length * Math.sin(angle - 0.5) },
            { x: point.x, y: point.y },
            { x: point.x - length * Math.cos(angle + 0.5), y: point.y - length * Math.sin(angle + 0.5) },
          ],
          closed: false,
          fill: null,
          stroke: true,
        },
      ]
    case 'triangle':
    case 'triangle-open':
      return [
        {
          type: 'poly',
          points: [at(0, 0), at(length, half), at(length, -half)],
          closed: true,
          fill: kind === 'triangle' ? 'line' : 'surface',
          stroke: true,
        },
      ]
    case 'diamond':
    case 'diamond-open':
      return [
        {
          type: 'poly',
          points: [at(0, 0), at(length * 0.75, half * 0.85), at(length * 1.5, 0), at(length * 0.75, -half * 0.85)],
          closed: true,
          fill: kind === 'diamond' ? 'line' : 'surface',
          stroke: true,
        },
      ]
    case 'circle':
      return [{ type: 'circle', x: point.x, y: point.y, r: thickness + 2.5, fill: 'line', stroke: false }]
    case 'circle-open': {
      const r = thickness + 3.5
      const c = at(r, 0)
      return [{ type: 'circle', x: c.x, y: c.y, r, fill: 'surface', stroke: true }]
    }
    case 'bar':
      return [{ type: 'poly', points: [at(length * 0.6, half), at(length * 0.6, -half)], closed: false, fill: null, stroke: true }]
    case 'crowfoot': {
      const join = at(length, 0)
      return [half, 0, -half].map((side) => ({
        type: 'poly' as const,
        points: [join, at(0, side)],
        closed: false,
        fill: null,
        stroke: true,
      }))
    }
    default:
      return []
  }
}

/** Finds the closest point on the outer perimeter of `target` facing `from`. */
export function anchorPointOnItem(target: BoardItem, from: Point): Point {
  const cx = target.x + target.w / 2
  const cy = target.y + target.h / 2
  const dx = from.x - cx
  const dy = from.y - cy
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return { x: cx + target.w / 2, y: cy }

  if (target.type === 'ellipse') {
    const a = Math.max(1, target.w / 2)
    const b = Math.max(1, target.h / 2)
    const t = Math.atan2(dy / b, dx / a)
    return { x: cx + Math.cos(t) * a, y: cy + Math.sin(t) * b }
  }

  const hw = Math.max(1, target.w / 2)
  const hh = Math.max(1, target.h / 2)
  const scale = Math.min(hw / Math.max(0.001, Math.abs(dx)), hh / Math.max(0.001, Math.abs(dy)))
  return { x: cx + dx * scale, y: cy + dy * scale }
}

/** Updates all attached connector endpoints whenever target items move or resize. */
export function updateConnectors(items: BoardItem[]): BoardItem[] {
  const byId = new Map(items.map((item) => [item.id, item]))
  let changed = false
  const next = items.map((item) => {
    if (item.type !== 'arrow' || (!item.startId && !item.endId)) return item
    const startTarget = item.startId ? byId.get(item.startId) : undefined
    const endTarget = item.endId ? byId.get(item.endId) : undefined
    let sx = item.x
    let sy = item.y
    let ex = item.x + item.w
    let ey = item.y + item.h

    const startCenter = startTarget
      ? { x: startTarget.x + startTarget.w / 2, y: startTarget.y + startTarget.h / 2 }
      : { x: sx, y: sy }
    const endCenter = endTarget
      ? { x: endTarget.x + endTarget.w / 2, y: endTarget.y + endTarget.h / 2 }
      : { x: ex, y: ey }

    if (startTarget) {
      const p = anchorPointOnItem(startTarget, endCenter)
      sx = p.x
      sy = p.y
    }
    if (endTarget) {
      const p = anchorPointOnItem(endTarget, startCenter)
      ex = p.x
      ey = p.y
    }
    const nw = ex - sx
    const nh = ey - sy
    if (Math.abs(sx - item.x) > 0.1 || Math.abs(sy - item.y) > 0.1 || Math.abs(nw - item.w) > 0.1 || Math.abs(nh - item.h) > 0.1) {
      changed = true
      return { ...item, x: sx, y: sy, w: nw, h: nh }
    }
    return item
  })
  return changed ? next : items
}

export function connectorEndpointHit(item: BoardItem, p: Point, zoom: number): 'start' | 'end' | null {
  if (item.type !== 'arrow') return null
  const reach = 12 / Math.max(0.1, zoom)
  if (Math.hypot(p.x - item.x, p.y - item.y) <= reach) return 'start'
  if (Math.hypot(p.x - (item.x + item.w), p.y - (item.y + item.h)) <= reach) return 'end'
  return null
}
