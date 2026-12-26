import { describe, expect, it } from 'vitest'
import { capParts, connectorPath, connectorSegments, updateConnectors } from '@/lib/whiteboard/connectors'
import { exportBoardToCsv, exportBoardToSvg } from '@/lib/whiteboard/export'
import {
  alignItems,
  applyKanbanStatusSync,
  distributeItems,
  hitTestItems,
  inferParents,
  marqueeSelect,
  nextSlideSpot,
  objectBounds,
  reorderItems,
  rotatePoint,
} from '@/lib/whiteboard/geometry'
import { createMindChild, layoutMindTree, visibleBoardItems } from '@/lib/whiteboard/mindmap'
import {
  applyStyle,
  clearItemsContent,
  createBoardItem,
  createBulkNotes,
  duplicateItems,
  emptyWhiteboard,
  extractStyle,
  normalizeWhiteboard,
  serializeWhiteboard,
} from '@/lib/whiteboard/model'
import { resolveUrlEmbed } from '@/lib/whiteboard/providers'
import { getShapeSpec, searchShapes, SHAPE_SPECS } from '@/lib/whiteboard/shapes'
import { searchTemplates, WHITEBOARD_TEMPLATES } from '@/lib/whiteboard/templates'

describe('whiteboard model & persistence', () => {
  it('normalizes valid and malformed serialized boards safely', () => {
    expect(normalizeWhiteboard('not-json').items).toEqual([])
    const board = emptyWhiteboard()
    board.items.push(
      createBoardItem('note', 40, 50, { text: 'Hello world', task: { status: 'in_progress', assignee: 'Bryan', dueDate: '2027-01-10' } }),
    )
    const raw = serializeWhiteboard(board)
    const hydrated = normalizeWhiteboard(raw)
    expect(hydrated.items).toHaveLength(1)
    expect(hydrated.items[0].text).toBe('Hello world')
    expect(hydrated.items[0].task?.status).toBe('in_progress')
    expect(hydrated.items[0].task?.assignee).toBe('Bryan')
  })

  it('duplicates selections with internal connectors and groups intact', () => {
    const a = createBoardItem('rect', 0, 0, { text: 'A', groupId: 'g1' })
    const b = createBoardItem('rect', 240, 0, { text: 'B', groupId: 'g1' })
    const arrow = createBoardItem('arrow', 0, 0, { startId: a.id, endId: b.id })
    const { nextItems, createdIds } = duplicateItems([a, b, arrow], new Set([a.id, b.id, arrow.id]), 40, 40)
    expect(createdIds).toHaveLength(3)
    expect(nextItems).toHaveLength(6)
    const dupArrow = nextItems.find((i) => i.type === 'arrow' && i.id !== arrow.id)
    expect(dupArrow?.startId).toBeDefined()
    expect(dupArrow?.startId).not.toBe(a.id)
    expect(dupArrow?.endId).not.toBe(b.id)
  })

  it('copies & applies styles and clears note/shape content without losing geometry', () => {
    const source = createBoardItem('note', 0, 0, { color: '#d9e9d2', bold: true, fontSize: 22 })
    const target = createBoardItem('rect', 100, 100, { text: 'Keep me', color: '#ffffff', tagIds: ['t1'] })
    const styled = applyStyle(target, extractStyle(source))
    expect(styled.color).toBe('#d9e9d2')
    expect(styled.bold).toBe(true)
    expect(styled.text).toBe('Keep me')

    const cleared = clearItemsContent([styled], new Set([styled.id]))
    expect(cleared[0].text).toBe('')
    expect(cleared[0].tagIds).toBeUndefined()
    expect(cleared[0].color).toBe('#d9e9d2')
  })

  it('creates bulk sticky notes in a neat grid', () => {
    const notes = createBulkNotes(['One', 'Two', '', 'Three', 'Four', 'Five'], 100, 100, '#f6e7a4', 2)
    expect(notes).toHaveLength(5)
    expect(notes[0].x).toBe(100)
    expect(notes[1].x).toBeGreaterThan(notes[0].x)
    expect(notes[2].y).toBeGreaterThan(notes[0].y)
  })
})

describe('whiteboard geometry, snapping, Kanban sync & connectors', () => {
  it('computes rotated bounds, hit testing, and marquee selection', () => {
    const r = createBoardItem('rect', 100, 100, { w: 200, h: 100, rotation: 90 })
    const b = objectBounds(r)
    expect(Math.round(b.w)).toBe(100)
    expect(Math.round(b.h)).toBe(200)
    const rotated = rotatePoint({ x: 10, y: 0 }, { x: 0, y: 0 }, 90)
    expect(Math.round(rotated.x)).toBe(0)
    expect(Math.round(rotated.y)).toBe(10)

    const note = createBoardItem('note', 20, 20, { w: 120, h: 120 })
    expect(hitTestItems([note], { x: 60, y: 60 })?.id).toBe(note.id)
    expect(marqueeSelect([note], { x: 0, y: 0, w: 60, h: 60 }, false)).toContain(note.id)
    expect(marqueeSelect([note], { x: 0, y: 0, w: 60, h: 60 }, true)).toEqual([])
  })

  it('aligns, distributes, reorders layers, and syncs Kanban frame task status', () => {
    const a = createBoardItem('rect', 0, 0, { w: 100, h: 50 })
    const b = createBoardItem('rect', 50, 80, { w: 100, h: 50 })
    const c = createBoardItem('rect', 300, 20, { w: 100, h: 50 })

    const aligned = alignItems([a, b, c], new Set([a.id, b.id, c.id]), 'left')
    expect(aligned.every((i) => i.x === 0)).toBe(true)

    const dist = distributeItems([a, b, c], new Set([a.id, b.id, c.id]), 'horizontal')
    expect(dist[1].x).toBe(150)

    const reordered = reorderItems([a, b, c], new Set([a.id]), 'front')
    expect(reordered[2].id).toBe(a.id)

    const doneFrame = createBoardItem('frame', 0, 0, { w: 300, h: 300, text: 'Done' })
    const card = createBoardItem('note', 40, 40, { w: 120, h: 100, task: { status: 'todo' } })
    const synced = applyKanbanStatusSync(inferParents([doneFrame, card]))
    expect(synced.find((i) => i.id === card.id)?.task?.status).toBe('done')

    const nextSpot = nextSlideSpot([doneFrame], doneFrame, 100)
    expect(nextSpot.x).toBe(400)
  })

  it('routes straight/elbow/curved connectors, generates UML/ERD caps, and follows attached items', () => {
    const a = createBoardItem('rect', 0, 0, { w: 100, h: 80 })
    const b = createBoardItem('rect', 300, 100, { w: 100, h: 80 })
    const arrow = createBoardItem('arrow', 0, 0, { startId: a.id, endId: b.id, lineType: 'curved', endCap: 'crowfoot' })
    const updated = updateConnectors([a, b, arrow])
    const conn = updated[2]
    expect(conn.x).toBeGreaterThan(0)
    expect(connectorPath(conn)).toHaveLength(4)
    expect(connectorSegments(conn).length).toBeGreaterThan(2)
    expect(capParts('crowfoot', { x: 100, y: 0 }, { x: 0, y: 0 }, 2)).toHaveLength(3)
    expect(capParts('diamond-open', { x: 100, y: 0 }, { x: 0, y: 0 }, 2)).toHaveLength(1)
  })
})

describe('whiteboard shapes, mind maps, embeds, templates & exports', () => {
  it('provides searchable shapes across families and valid SVG output', () => {
    expect(SHAPE_SPECS.length).toBeGreaterThanOrEqual(30)
    expect(searchShapes('bpmn').length).toBeGreaterThan(0)
    expect(searchShapes('', 'architecture').length).toBeGreaterThan(0)
    const spec = getShapeSpec('database')
    expect(spec?.svg(100, 100, '#fff', '#000', 2, '')).toContain('<ellipse')
  })

  it('builds, lays out, and collapses mind map hierarchies', () => {
    const root = createBoardItem('mind', 100, 200, { text: 'Root' })
    const c1 = createMindChild([root], root, 'c1', 'Branch 1')
    const c2 = createMindChild([root, c1], root, 'c2', 'Branch 2')
    const laid = layoutMindTree([root, c1, c2], root.id)
    expect(laid[1].x).toBeGreaterThan(root.x + root.w)
    expect(laid[2].y).toBeGreaterThan(laid[1].y)

    const collapsed = laid.map((n) => (n.id === root.id && n.mind ? { ...n, mind: { ...n.mind, collapsed: true } } : n))
    expect(visibleBoardItems(collapsed)).toHaveLength(1)
  })

  it('normalizes YouTube, Google Docs, Figma embeds and rejects private/unsafe URLs', () => {
    const yt = resolveUrlEmbed('https://youtu.be/dQw4w9WgXcQ')
    expect(yt?.canEmbed).toBe(true)
    expect(yt?.embedUrl).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')

    const gdoc = resolveUrlEmbed('https://docs.google.com/document/d/abc12345/edit')
    expect(gdoc?.provider).toBe('Google Docs')
    expect(gdoc?.embedUrl).toContain('/preview')

    expect(resolveUrlEmbed('javascript:alert(1)')).toBeNull()
    expect(resolveUrlEmbed('http://localhost:3000')).toBeNull()
    expect(resolveUrlEmbed('http://127.0.0.1/secret')).toBeNull()
  })

  it('builds every template cleanly and exports valid SVG & safe CSV', () => {
    expect(WHITEBOARD_TEMPLATES.length).toBeGreaterThanOrEqual(15)
    expect(searchTemplates('kanban', 'agile').length).toBe(1)
    for (const tpl of WHITEBOARD_TEMPLATES) {
      expect(tpl.build().length).toBeGreaterThan(0)
    }

    const board = emptyWhiteboard()
    board.items = [
      createBoardItem('note', 10, 20, { text: '=SUM(A1:A2)', task: { status: 'done', assignee: 'Ana' } }),
      createBoardItem('shape', 240, 20, { shapeKind: 'diamond', text: 'Decision' }),
    ]
    const svg = exportBoardToSvg(board)
    expect(svg).toContain('<svg')
    expect(svg).toContain('Decision')

    const csv = exportBoardToCsv(board)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    // Neutralizes formula-like leading '=' to avoid CSV injection
    expect(csv).toContain("'=SUM(A1:A2)")
    expect(csv).toContain('Ana')
  })
})
