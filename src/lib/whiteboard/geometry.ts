import { connectorSegments } from '@/lib/whiteboard/connectors'
import type { BoardItem, Point, Rect, TaskStatus } from '@/lib/whiteboard/types'

export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 4
export const GRID_SIZE = 24

export const NON_ROTATABLE_TYPES = new Set(['note', 'frame', 'table', 'mind', 'arrow'])

export function canRotate(item: BoardItem): boolean {
  return !NON_ROTATABLE_TYPES.has(item.type)
}

export function rotationOf(item: BoardItem): number {
  return canRotate(item) && typeof item.rotation === 'number' && Number.isFinite(item.rotation) ? item.rotation : 0
}

export function centerOf(item: BoardItem): Point {
  if (item.type === 'arrow') {
    return { x: item.x + item.w / 2, y: item.y + item.h / 2 }
  }
  return { x: item.x + item.w / 2, y: item.y + item.h / 2 }
}

export function rotatePoint(point: Point, origin: Point, angleDeg: number): Point {
  if (!angleDeg) return point
  const rad = (angleDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const dx = point.x - origin.x
  const dy = point.y - origin.y
  return {
    x: origin.x + dx * cos - dy * sin,
    y: origin.y + dx * sin + dy * cos,
  }
}

export function localPoint(point: Point, item: BoardItem): Point {
  const rot = rotationOf(item)
  if (!rot) return point
  return rotatePoint(point, centerOf(item), -rot)
}

export function objectBounds(item: BoardItem): Rect {
  if (item.type === 'arrow') {
    const segs = connectorSegments(item)
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const p of segs) {
      if (p.x < minX) minX = p.x
      if (p.y < minY) minY = p.y
      if (p.x > maxX) maxX = p.x
      if (p.y > maxY) maxY = p.y
    }
    if (!Number.isFinite(minX)) return { x: item.x, y: item.y, w: Math.abs(item.w), h: Math.abs(item.h) }
    return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) }
  }
  const rot = rotationOf(item)
  if (!rot) {
    return { x: item.x, y: item.y, w: Math.max(1, item.w), h: Math.max(1, item.h) }
  }
  const c = centerOf(item)
  const corners: Point[] = [
    rotatePoint({ x: item.x, y: item.y }, c, rot),
    rotatePoint({ x: item.x + item.w, y: item.y }, c, rot),
    rotatePoint({ x: item.x + item.w, y: item.y + item.h }, c, rot),
    rotatePoint({ x: item.x, y: item.y + item.h }, c, rot),
  ]
  const xs = corners.map((p) => p.x)
  const ys = corners.map((p) => p.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  return { x: minX, y: minY, w: Math.max(1, Math.max(...xs) - minX), h: Math.max(1, Math.max(...ys) - minY) }
}

export function boundsOf(items: BoardItem[]): Rect | null {
  if (!items.length) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const item of items) {
    const b = objectBounds(item)
    if (b.x < minX) minX = b.x
    if (b.y < minY) minY = b.y
    if (b.x + b.w > maxX) maxX = b.x + b.w
    if (b.y + b.h > maxY) maxY = b.y + b.h
  }
  return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) }
}

export function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lenSq = dx * dx + dy * dy
  if (lenSq < 1e-6) return Math.hypot(p.x - a.x, p.y - a.y)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

export function hitTestItem(item: BoardItem, p: Point, zoom = 1): boolean {
  const tol = 8 / Math.max(0.1, zoom)
  if (item.type === 'arrow') {
    const segs = connectorSegments(item)
    for (let i = 0; i < segs.length - 1; i++) {
      if (distToSegment(p, segs[i], segs[i + 1]) <= tol + (item.strokeWidth ?? 2)) return true
    }
    return false
  }
  if (item.type === 'pen' && item.points && item.points.length > 0) {
    const lp = localPoint(p, item)
    const pts = item.points
    if (pts.length === 1) {
      return Math.hypot(lp.x - (item.x + pts[0][0]), lp.y - (item.y + pts[0][1])) <= tol + (item.strokeWidth ?? 3)
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = { x: item.x + pts[i][0], y: item.y + pts[i][1] }
      const b = { x: item.x + pts[i + 1][0], y: item.y + pts[i + 1][1] }
      if (distToSegment(lp, a, b) <= tol + (item.strokeWidth ?? 3)) return true
    }
    return false
  }
  if (item.type === 'frame') {
    // Hit frame border or title bar above frame, or anywhere inside if empty
    const titleH = 26 / Math.max(0.25, Math.min(1, zoom))
    const inTitle = p.x >= item.x && p.x <= item.x + Math.min(item.w, 260) && p.y >= item.y - titleH && p.y <= item.y + 8
    if (inTitle) return true
    const onLeft = Math.abs(p.x - item.x) <= tol && p.y >= item.y && p.y <= item.y + item.h
    const onRight = Math.abs(p.x - (item.x + item.w)) <= tol && p.y >= item.y && p.y <= item.y + item.h
    const onTop = Math.abs(p.y - item.y) <= tol && p.x >= item.x && p.x <= item.x + item.w
    const onBottom = Math.abs(p.y - (item.y + item.h)) <= tol && p.x >= item.x && p.x <= item.x + item.w
    return onLeft || onRight || onTop || onBottom
  }
  const lp = localPoint(p, item)
  if (item.type === 'ellipse') {
    const rx = Math.max(1, item.w / 2)
    const ry = Math.max(1, item.h / 2)
    const nx = (lp.x - (item.x + rx)) / rx
    const ny = (lp.y - (item.y + ry)) / ry
    return nx * nx + ny * ny <= 1.05
  }
  return lp.x >= item.x && lp.x <= item.x + item.w && lp.y >= item.y && lp.y <= item.y + item.h
}

export function hitTestItems(items: BoardItem[], p: Point, zoom = 1): BoardItem | null {
  // Non-frames sit visually above frames
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]
    if (it.type !== 'frame' && hitTestItem(it, p, zoom)) return it
  }
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]
    if (it.type === 'frame' && hitTestItem(it, p, zoom)) return it
  }
  return null
}

export function rectIntersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

export function rectCoverage(container: Rect, target: Rect): number {
  const ix = Math.max(0, Math.min(container.x + container.w, target.x + target.w) - Math.max(container.x, target.x))
  const iy = Math.max(0, Math.min(container.y + container.h, target.y + target.h) - Math.max(container.y, target.y))
  const area = Math.max(1, target.w * target.h)
  return (ix * iy) / area
}

export function marqueeSelect(items: BoardItem[], box: Rect, precise = false): string[] {
  const out: string[] = []
  for (const item of items) {
    const b = objectBounds(item)
    if (!rectIntersects(box, b)) continue
    if (item.type === 'frame') {
      // Only select a frame if marquee fully encloses it (not when dragging inside it)
      if (rectCoverage(box, b) >= 0.95) out.push(item.id)
      continue
    }
    const requirePrecise = precise || item.type === 'table' || item.type === 'mind'
    if (requirePrecise ? rectCoverage(box, b) >= 0.9 : true) {
      out.push(item.id)
    }
  }
  return out
}

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

export function resizeHandlesFor(rect: Rect): { handle: ResizeHandle; x: number; y: number }[] {
  const mx = rect.x + rect.w / 2
  const my = rect.y + rect.h / 2
  return [
    { handle: 'nw', x: rect.x, y: rect.y },
    { handle: 'n', x: mx, y: rect.y },
    { handle: 'ne', x: rect.x + rect.w, y: rect.y },
    { handle: 'e', x: rect.x + rect.w, y: my },
    { handle: 'se', x: rect.x + rect.w, y: rect.y + rect.h },
    { handle: 's', x: mx, y: rect.y + rect.h },
    { handle: 'sw', x: rect.x, y: rect.y + rect.h },
    { handle: 'w', x: rect.x, y: my },
  ]
}

export type QuickConnectDir = 'top' | 'right' | 'bottom' | 'left'

export function quickConnectHandlesFor(item: BoardItem, zoom: number): { dir: QuickConnectDir; x: number; y: number }[] {
  const gap = 22 / Math.max(0.25, zoom)
  const cx = item.x + item.w / 2
  const cy = item.y + item.h / 2
  return [
    { dir: 'top', x: cx, y: item.y - gap },
    { dir: 'right', x: item.x + item.w + gap, y: cy },
    { dir: 'bottom', x: cx, y: item.y + item.h + gap },
    { dir: 'left', x: item.x - gap, y: cy },
  ]
}

export function snapValue(value: number, grid = GRID_SIZE): number {
  return Math.round(value / grid) * grid
}

export interface SnapGuide {
  axis: 'x' | 'y'
  pos: number
  from: number
  to: number
}

export function computeSnapGuides(
  moving: Rect,
  others: BoardItem[],
  zoom: number,
  snapToGrid: boolean,
): { dx: number; dy: number; guides: SnapGuide[] } {
  const threshold = 7 / Math.max(0.25, zoom)
  let dx = 0
  let dy = 0
  let bestDx = threshold + 1
  let bestDy = threshold + 1
  const guides: SnapGuide[] = []

  const mxs = [moving.x, moving.x + moving.w / 2, moving.x + moving.w]
  const mys = [moving.y, moving.y + moving.h / 2, moving.y + moving.h]

  let snapGuideX: SnapGuide | null = null
  let snapGuideY: SnapGuide | null = null

  for (const other of others) {
    if (other.type === 'arrow') continue
    const b = objectBounds(other)
    const oxs = [b.x, b.x + b.w / 2, b.x + b.w]
    const oys = [b.y, b.y + b.h / 2, b.y + b.h]

    for (const mx of mxs) {
      for (const ox of oxs) {
        const diff = ox - mx
        if (Math.abs(diff) < bestDx) {
          bestDx = Math.abs(diff)
          dx = diff
          snapGuideX = {
            axis: 'x',
            pos: ox,
            from: Math.min(moving.y, b.y) - 16,
            to: Math.max(moving.y + moving.h, b.y + b.h) + 16,
          }
        }
      }
    }
    for (const my of mys) {
      for (const oy of oys) {
        const diff = oy - my
        if (Math.abs(diff) < bestDy) {
          bestDy = Math.abs(diff)
          dy = diff
          snapGuideY = {
            axis: 'y',
            pos: oy,
            from: Math.min(moving.x, b.x) - 16,
            to: Math.max(moving.x + moving.w, b.x + b.w) + 16,
          }
        }
      }
    }
  }

  if (snapGuideX && bestDx <= threshold) guides.push(snapGuideX)
  else if (snapToGrid) dx = snapValue(moving.x) - moving.x

  if (snapGuideY && bestDy <= threshold) guides.push(snapGuideY)
  else if (snapToGrid) dy = snapValue(moving.y) - moving.y

  return { dx, dy, guides }
}

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'

export function alignItems(items: BoardItem[], ids: ReadonlySet<string>, mode: AlignMode): BoardItem[] {
  const selected = items.filter((i) => ids.has(i.id) && !i.locked)
  if (selected.length < 2) return items
  const box = boundsOf(selected)
  if (!box) return items

  return items.map((item) => {
    if (!ids.has(item.id) || item.locked) return item
    const b = objectBounds(item)
    let dx = 0
    let dy = 0
    if (mode === 'left') dx = box.x - b.x
    else if (mode === 'center') dx = box.x + box.w / 2 - (b.x + b.w / 2)
    else if (mode === 'right') dx = box.x + box.w - (b.x + b.w)
    else if (mode === 'top') dy = box.y - b.y
    else if (mode === 'middle') dy = box.y + box.h / 2 - (b.y + b.h / 2)
    else if (mode === 'bottom') dy = box.y + box.h - (b.y + b.h)
    return dx || dy ? { ...item, x: item.x + dx, y: item.y + dy } : item
  })
}

export function distributeItems(items: BoardItem[], ids: ReadonlySet<string>, axis: 'horizontal' | 'vertical'): BoardItem[] {
  const selected = items.filter((i) => ids.has(i.id) && !i.locked)
  if (selected.length < 3) return items

  const sorted = [...selected].sort((a, b) => {
    const ba = objectBounds(a)
    const bb = objectBounds(b)
    return axis === 'horizontal' ? ba.x - bb.x : ba.y - bb.y
  })
  const first = objectBounds(sorted[0])
  const last = objectBounds(sorted[sorted.length - 1])
  const totalSpan = axis === 'horizontal' ? last.x + last.w - first.x : last.y + last.h - first.y
  const totalSize = sorted.reduce((acc, it) => acc + (axis === 'horizontal' ? objectBounds(it).w : objectBounds(it).h), 0)
  const gap = (totalSpan - totalSize) / (sorted.length - 1)

  const shifts = new Map<string, { dx: number; dy: number }>()
  let cursor = axis === 'horizontal' ? first.x : first.y
  for (const it of sorted) {
    const b = objectBounds(it)
    if (axis === 'horizontal') {
      shifts.set(it.id, { dx: cursor - b.x, dy: 0 })
      cursor += b.w + gap
    } else {
      shifts.set(it.id, { dx: 0, dy: cursor - b.y })
      cursor += b.h + gap
    }
  }

  return items.map((item) => {
    const s = shifts.get(item.id)
    return s && (s.dx || s.dy) ? { ...item, x: item.x + s.dx, y: item.y + s.dy } : item
  })
}

export type LayerAction = 'front' | 'back' | 'forward' | 'backward'

export function reorderItems(items: BoardItem[], ids: ReadonlySet<string>, action: LayerAction): BoardItem[] {
  if (!ids.size) return items
  if (action === 'front') {
    return [...items.filter((i) => !ids.has(i.id)), ...items.filter((i) => ids.has(i.id))]
  }
  if (action === 'back') {
    return [...items.filter((i) => ids.has(i.id)), ...items.filter((i) => !ids.has(i.id))]
  }
  const next = [...items]
  if (action === 'forward') {
    for (let i = next.length - 2; i >= 0; i--) {
      if (ids.has(next[i].id) && !ids.has(next[i + 1].id)) {
        ;[next[i], next[i + 1]] = [next[i + 1], next[i]]
      }
    }
  } else {
    for (let i = 1; i < next.length; i++) {
      if (ids.has(next[i].id) && !ids.has(next[i - 1].id)) {
        ;[next[i], next[i - 1]] = [next[i - 1], next[i]]
      }
    }
  }
  return next
}

/** Infers frame containment (`parentId`) for objects and nested frames. */
export function inferParents(items: BoardItem[]): BoardItem[] {
  const frames = items.filter((i) => i.type === 'frame')
  if (!frames.length) {
    return items.some((i) => i.parentId) ? items.map((i) => (i.parentId ? { ...i, parentId: undefined } : i)) : items
  }
  // Smallest enclosing frame wins so nested frames take precedence
  const sortedFrames = [...frames].sort((a, b) => a.w * a.h - b.w * b.h)

  let changed = false
  const next = items.map((item) => {
    if (item.type === 'arrow') return item
    const b = objectBounds(item)
    const cx = b.x + b.w / 2
    const cy = b.y + b.h / 2
    let parentId: string | undefined
    for (const f of sortedFrames) {
      if (f.id === item.id) continue
      if (item.type === 'frame') {
        // Nested frame only if fully inside a larger frame
        if (b.x >= f.x && b.y >= f.y && b.x + b.w <= f.x + f.w && b.y + b.h <= f.y + f.h) {
          parentId = f.id
          break
        }
      } else if (cx >= f.x && cx <= f.x + f.w && cy >= f.y && cy <= f.y + f.h) {
        parentId = f.id
        break
      }
    }
    if (parentId !== item.parentId) {
      changed = true
      return { ...item, parentId }
    }
    return item
  })
  return changed ? next : items
}

export function statusFromTitle(title?: string): TaskStatus | null {
  const norm = (title ?? '').trim().toLowerCase()
  if (/^(to ?do|backlog|por hacer|pendiente|à faire)$/.test(norm)) return 'todo'
  if (/^(in progress|doing|en progreso|en curso|en cours)$/.test(norm)) return 'in_progress'
  if (/^(blocked|bloqueado|bloqué|stuck)$/.test(norm)) return 'blocked'
  if (/^(done|complete|completed|hecho|terminado|terminé)$/.test(norm)) return 'done'
  return null
}

/** Syncs task status with enclosing Kanban frame titles when `statusSync` is enabled. */
export function applyKanbanStatusSync(items: BoardItem[]): BoardItem[] {
  const frameStatus = new Map<string, TaskStatus>()
  for (const it of items) {
    if (it.type === 'frame') {
      const s = statusFromTitle(it.text)
      if (s) frameStatus.set(it.id, s)
    }
  }
  if (!frameStatus.size) return items

  let changed = false
  const next = items.map((it) => {
    if (!it.parentId || !it.task) return it
    const targetStatus = frameStatus.get(it.parentId)
    if (targetStatus && it.task.status !== targetStatus) {
      changed = true
      return { ...it, task: { ...it.task, status: targetStatus } }
    }
    return it
  })
  return changed ? next : items
}

export function nextSlideSpot(items: BoardItem[], last: BoardItem, gap = 100): Point {
  const box: Rect = { x: last.x + last.w + gap, y: last.y, w: last.w, h: last.h }
  const solid = items.filter((i) => i.type !== 'arrow')
  for (let step = 0; step < 100; step++) {
    const covering = solid.filter((i) => rectIntersects(box, objectBounds(i)))
    if (!covering.length) break
    box.x = Math.max(...covering.map((i) => objectBounds(i).x + objectBounds(i).w)) + gap
  }
  return { x: box.x, y: box.y }
}
