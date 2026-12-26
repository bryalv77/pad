import { NOTE_COLORS, type BoardItem, type MindDirection, type Point } from '@/lib/whiteboard/types'

const GAP_X = 76
const GAP_Y = 24

export function mindChildrenOf(items: BoardItem[], parentId: string): BoardItem[] {
  return items
    .filter((i) => i.type === 'mind' && i.mind?.parent === parentId)
    .sort((a, b) => (a.mind?.order ?? 0) - (b.mind?.order ?? 0))
}

export function mindDescendantsOf(items: BoardItem[], rootId: string): Set<string> {
  const out = new Set<string>()
  const queue = [rootId]
  while (queue.length) {
    const id = queue.shift()!
    for (const child of items) {
      if (child.type === 'mind' && child.mind?.parent === id && !out.has(child.id)) {
        out.add(child.id)
        queue.push(child.id)
      }
    }
  }
  return out
}

export function visibleBoardItems(items: BoardItem[]): BoardItem[] {
  const collapsedIds = new Set(items.filter((i) => i.type === 'mind' && i.mind?.collapsed).map((i) => i.id))
  if (!collapsedIds.size) return items
  const hidden = new Set<string>()
  for (const cid of collapsedIds) {
    for (const desc of mindDescendantsOf(items, cid)) hidden.add(desc)
  }
  return items.filter((i) => !hidden.has(i.id))
}

export function createMindChild(
  items: BoardItem[],
  parent: BoardItem,
  newId: string,
  text = 'New branch',
): BoardItem {
  const siblings = mindChildrenOf(items, parent.id)
  const dir: MindDirection = parent.mind?.direction === 'left' ? 'left' : 'right'
  const x = dir === 'left' ? parent.x - 190 - GAP_X : parent.x + parent.w + GAP_X
  const y = siblings.length
    ? Math.max(...siblings.map((s) => s.y + s.h)) + GAP_Y
    : parent.y
  const colorIdx = (siblings.length + 1) % (NOTE_COLORS.length - 1)
  return {
    id: newId,
    type: 'mind',
    x,
    y,
    w: 180,
    h: 58,
    text,
    color: NOTE_COLORS[colorIdx],
    fontSize: 16,
    textAlign: 'center',
    verticalAlign: 'middle',
    autoFontSize: true,
    mind: {
      parent: parent.id,
      direction: dir,
      line: parent.mind?.line ?? 'curved',
      order: siblings.length + 1,
    },
  }
}

/** Auto-lays out a mind map tree cleanly from its root node without overlapping branches. */
export function layoutMindTree(items: BoardItem[], rootId: string): BoardItem[] {
  const byId = new Map(items.map((i) => [i.id, i]))
  const root = byId.get(rootId)
  if (!root || root.type !== 'mind') return items

  const positions = new Map<string, Point>()

  function subtreeHeight(nodeId: string): number {
    const node = byId.get(nodeId)
    if (!node) return 0
    if (node.mind?.collapsed) return node.h
    const kids = mindChildrenOf(items, nodeId)
    if (!kids.length) return node.h
    const total = kids.reduce((acc, k) => acc + subtreeHeight(k.id), 0) + GAP_Y * (kids.length - 1)
    return Math.max(node.h, total)
  }

  function place(nodeId: string, x: number, centerY: number, side: 'right' | 'left') {
    const node = byId.get(nodeId)
    if (!node) return
    positions.set(nodeId, { x, y: centerY - node.h / 2 })
    if (node.mind?.collapsed) return
    const kids = mindChildrenOf(items, nodeId)
    if (!kids.length) return
    const heights = kids.map((k) => subtreeHeight(k.id))
    const total = heights.reduce((a, b) => a + b, 0) + GAP_Y * (kids.length - 1)
    let cursor = centerY - total / 2
    kids.forEach((k, idx) => {
      const h = heights[idx]
      const kx = side === 'left' ? x - k.w - GAP_X : x + node.w + GAP_X
      place(k.id, kx, cursor + h / 2, side)
      cursor += h + GAP_Y
    })
  }

  const rootCenterY = root.y + root.h / 2
  const dir = root.mind?.direction ?? 'right'
  if (dir === 'both') {
    const kids = mindChildrenOf(items, root.id)
    const rightKids = kids.filter((_, idx) => idx % 2 === 0)
    const leftKids = kids.filter((_, idx) => idx % 2 === 1)
    positions.set(root.id, { x: root.x, y: root.y })

    const layoutSide = (sideKids: BoardItem[], side: 'right' | 'left') => {
      if (!sideKids.length) return
      const heights = sideKids.map((k) => subtreeHeight(k.id))
      const total = heights.reduce((a, b) => a + b, 0) + GAP_Y * (sideKids.length - 1)
      let cursor = rootCenterY - total / 2
      sideKids.forEach((k, idx) => {
        const h = heights[idx]
        const kx = side === 'left' ? root.x - k.w - GAP_X : root.x + root.w + GAP_X
        place(k.id, kx, cursor + h / 2, side)
        cursor += h + GAP_Y
      })
    }
    layoutSide(rightKids, 'right')
    layoutSide(leftKids, 'left')
  } else {
    place(root.id, root.x, rootCenterY, dir === 'left' ? 'left' : 'right')
  }

  return items.map((item) => {
    const pos = positions.get(item.id)
    return pos ? { ...item, x: Math.round(pos.x), y: Math.round(pos.y) } : item
  })
}

export function findMindRoot(items: BoardItem[], nodeId: string): string {
  const byId = new Map(items.map((i) => [i.id, i]))
  let cur = byId.get(nodeId)
  const visited = new Set<string>()
  while (cur?.mind?.parent && !visited.has(cur.id)) {
    visited.add(cur.id)
    const next = byId.get(cur.mind.parent)
    if (!next) break
    cur = next
  }
  return cur?.id ?? nodeId
}
