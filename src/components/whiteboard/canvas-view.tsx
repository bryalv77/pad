import { Grid3X3, Maximize2, MessageSquare, Minus, Plus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { connectorEndpointHit, updateConnectors } from '@/lib/whiteboard/connectors'
import { renderBoardItem, renderMindBranches } from '@/lib/whiteboard/export'
import {
  applyKanbanStatusSync,
  boundsOf,
  canRotate,
  centerOf,
  computeSnapGuides,
  GRID_SIZE,
  hitTestItems,
  inferParents,
  marqueeSelect,
  MAX_ZOOM,
  MIN_ZOOM,
  objectBounds,
  quickConnectHandlesFor,
  resizeHandlesFor,
  rotationOf,
  snapValue,
  type QuickConnectDir,
  type ResizeHandle,
  type SnapGuide,
} from '@/lib/whiteboard/geometry'
import { createMindChild, layoutMindTree, visibleBoardItems } from '@/lib/whiteboard/mindmap'
import { boardUid, createBoardItem, duplicateItems, MAX_PEN_POINTS } from '@/lib/whiteboard/model'
import { resolveUrlEmbed } from '@/lib/whiteboard/providers'
import { getShapeSpec } from '@/lib/whiteboard/shapes'
import {
  BOARD_FONTS,
  FRAME_FORMATS,
  type BoardComment,
  type BoardItem,
  type Camera,
  type GridStyle,
  type Point,
  type Rect,
  type ToolKind,
  type WhiteboardData,
} from '@/lib/whiteboard/types'

interface Props {
  board: WhiteboardData
  camera: Camera
  tool: ToolKind
  selectedIds: ReadonlySet<string>
  highlightIds: ReadonlySet<string>
  activeShapeKind: string
  activeFrameFormat: string
  penColor: string
  penWidth: number
  noteColor: string
  showMinimap: boolean
  liveEmbed: BoardItem | null
  dark: boolean
  onCameraChange: (cam: Camera) => void
  onSelectIds: (ids: Set<string>) => void
  onSelectTool: (tool: ToolKind) => void
  onCommitBoard: (next: WhiteboardData) => void
  onLiveChangeItems: (items: BoardItem[]) => void
  onOpenEmbed: (item: BoardItem | null) => void
  onAddCommentAt: (x: number, y: number, itemId?: string) => void
  onSelectComment: (comment: BoardComment) => void
  onToggleGrid: () => void
  onToggleSnap: () => void
  onToggleMinimap: () => void
  onFitBoard: () => void
  onContextAction: (action: string, worldPoint: Point) => void
  onDropFiles: (files: FileList, worldPoint: Point) => void
}

type DragState =
  | { kind: 'pan'; startScreen: Point; startCam: Camera }
  | { kind: 'move'; startWorld: Point; originItems: BoardItem[]; moveIds: Set<string>; duplicated: boolean }
  | { kind: 'resize'; itemId: string; handle: ResizeHandle; startWorld: Point; orig: BoardItem }
  | { kind: 'rotate'; itemId: string; center: Point; startAngle: number; origRot: number }
  | { kind: 'marquee'; startWorld: Point; currentWorld: Point }
  | { kind: 'create'; itemId: string; startWorld: Point; type: BoardItem['type'] }
  | { kind: 'pen'; itemId: string; origin: Point }
  | { kind: 'erase'; erased: Set<string> }
  | { kind: 'connector-end'; itemId: string; end: 'start' | 'end' }

export function CanvasView({
  board,
  camera,
  tool,
  selectedIds,
  highlightIds,
  activeShapeKind,
  activeFrameFormat,
  penColor,
  penWidth,
  noteColor,
  showMinimap,
  liveEmbed,
  dark,
  onCameraChange,
  onSelectIds,
  onSelectTool,
  onCommitBoard,
  onLiveChangeItems,
  onOpenEmbed,
  onAddCommentAt,
  onSelectComment,
  onToggleGrid,
  onToggleSnap,
  onToggleMinimap,
  onFitBoard,
  onContextAction,
  onDropFiles,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map())
  const dragRef = useRef<DragState | null>(null)
  const spaceDownRef = useRef(false)

  const [size, setSize] = useState({ w: 960, h: 640 })
  const [guides, setGuides] = useState<SnapGuide[]>([])
  const [marquee, setMarquee] = useState<Rect | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [editingTableId, setEditingTableId] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<{ screen: Point; world: Point } | null>(null)
  const [imgTick, setImgTick] = useState(0)

  const visibleItems = useMemo(() => visibleBoardItems(board.items), [board.items])
  const selectedItems = useMemo(() => visibleItems.filter((i) => selectedIds.has(i.id)), [visibleItems, selectedIds])

  // ResizeObserver for canvas container
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      setSize({ w: Math.max(300, Math.floor(rect.width)), h: Math.max(300, Math.floor(rect.height)) })
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Preload images into cache
  useEffect(() => {
    for (const it of board.items) {
      if (it.type === 'image' && it.src && !imageCacheRef.current.has(it.src)) {
        const img = new Image()
        img.onload = () => setImgTick((t) => t + 1)
        img.src = it.src
        imageCacheRef.current.set(it.src, img)
      }
    }
  }, [board.items])

  // Track Spacebar for temporary pan
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !editingId && !editingTableId && (e.target as HTMLElement)?.tagName !== 'INPUT' && (e.target as HTMLElement)?.tagName !== 'TEXTAREA') {
        spaceDownRef.current = true
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDownRef.current = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [editingId, editingTableId])

  const screenToWorld = (sx: number, sy: number): Point => ({
    x: (sx - camera.x) / camera.zoom,
    y: (sy - camera.y) / camera.zoom,
  })

  const worldToScreen = (wx: number, wy: number): Point => ({
    x: wx * camera.zoom + camera.x,
    y: wy * camera.zoom + camera.y,
  })

  // Main Canvas 2D draw loop
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.floor(size.w * dpr)
    canvas.height = Math.floor(size.h * dpr)
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.save()
    ctx.scale(dpr, dpr)

    // Background
    ctx.fillStyle = dark ? '#141417' : '#f8fafc'
    ctx.fillRect(0, 0, size.w, size.h)

    // Grid
    const gridStyle: GridStyle = board.grid ?? 'dots'
    if (gridStyle !== 'none') {
      const step = GRID_SIZE * camera.zoom
      if (step >= 8) {
        const offsetX = ((camera.x % step) + step) % step
        const offsetY = ((camera.y % step) + step) % step
        if (gridStyle === 'dots') {
          ctx.fillStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.14)'
          for (let x = offsetX; x < size.w; x += step) {
            for (let y = offsetY; y < size.h; y += step) {
              ctx.fillRect(x - 1, y - 1, 2, 2)
            }
          }
        } else {
          ctx.strokeStyle = dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.07)'
          ctx.lineWidth = 1
          ctx.beginPath()
          for (let x = offsetX; x < size.w; x += step) {
            ctx.moveTo(x, 0)
            ctx.lineTo(x, size.h)
          }
          for (let y = offsetY; y < size.h; y += step) {
            ctx.moveTo(0, y)
            ctx.lineTo(size.w, y)
          }
          ctx.stroke()
        }
      }
    }

    // World space transform
    ctx.translate(camera.x, camera.y)
    ctx.scale(camera.zoom, camera.zoom)

    const frames = visibleItems.filter((i) => i.type === 'frame')
    const nonFrames = visibleItems.filter((i) => i.type !== 'frame')
    const renderOpts = {
      dark,
      zoom: camera.zoom,
      imageCache: imageCacheRef.current,
      tags: board.tags,
      voting: board.voting,
      privateMode: board.privateMode,
      showAuthors: board.showAuthors,
      editingId,
      highlightIds,
    }

    for (const f of frames) renderBoardItem(ctx, f, renderOpts)
    renderMindBranches(ctx, visibleItems, dark)
    for (const it of nonFrames) renderBoardItem(ctx, it, renderOpts)

    // Snap guides
    if (guides.length) {
      ctx.save()
      ctx.strokeStyle = '#ec4899'
      ctx.lineWidth = 1 / camera.zoom
      ctx.setLineDash([4 / camera.zoom, 3 / camera.zoom])
      for (const g of guides) {
        ctx.beginPath()
        if (g.axis === 'x') {
          ctx.moveTo(g.pos, g.from)
          ctx.lineTo(g.pos, g.to)
        } else {
          ctx.moveTo(g.from, g.pos)
          ctx.lineTo(g.to, g.pos)
        }
        ctx.stroke()
      }
      ctx.restore()
    }

    // Selection overlay, resize handles, rotation handle, quick-connect handles
    if (selectedItems.length) {
      const box = boundsOf(selectedItems)
      if (box) {
        ctx.save()
        ctx.strokeStyle = '#2563eb'
        ctx.lineWidth = 1.5 / camera.zoom
        if (selectedItems.length > 1) {
          ctx.setLineDash([5 / camera.zoom, 4 / camera.zoom])
        }
        ctx.strokeRect(box.x, box.y, box.w, box.h)
        ctx.setLineDash([])

        // Single-item handles
        if (selectedItems.length === 1) {
          const single = selectedItems[0]
          if (single.type === 'arrow') {
            const r = 5.5 / camera.zoom
            for (const pt of [{ x: single.x, y: single.y }, { x: single.x + single.w, y: single.y + single.h }]) {
              ctx.fillStyle = '#ffffff'
              ctx.strokeStyle = '#2563eb'
              ctx.lineWidth = 2 / camera.zoom
              ctx.beginPath()
              ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2)
              ctx.fill()
              ctx.stroke()
            }
          } else if (!single.locked) {
            const hs = 8 / camera.zoom
            for (const h of resizeHandlesFor({ x: single.x, y: single.y, w: single.w, h: single.h })) {
              ctx.fillStyle = '#ffffff'
              ctx.strokeStyle = '#2563eb'
              ctx.lineWidth = 1.5 / camera.zoom
              ctx.fillRect(h.x - hs / 2, h.y - hs / 2, hs, hs)
              ctx.strokeRect(h.x - hs / 2, h.y - hs / 2, hs, hs)
            }
            // Rotation handle below bottom-left corner
            if (canRotate(single)) {
              const rx = single.x
              const ry = single.y + single.h + 22 / camera.zoom
              ctx.fillStyle = '#ffffff'
              ctx.strokeStyle = '#2563eb'
              ctx.lineWidth = 1.5 / camera.zoom
              ctx.beginPath()
              ctx.arc(rx, ry, 5.5 / camera.zoom, 0, Math.PI * 2)
              ctx.fill()
              ctx.stroke()
            }
            // Quick-connect blue handles on shapes, notes & text
            if (['note', 'rect', 'ellipse', 'shape', 'text'].includes(single.type)) {
              for (const qc of quickConnectHandlesFor(single, camera.zoom)) {
                ctx.fillStyle = '#2563eb'
                ctx.beginPath()
                ctx.arc(qc.x, qc.y, 4.5 / camera.zoom, 0, Math.PI * 2)
                ctx.fill()
              }
            }
          }
        }
        ctx.restore()
      }
    }

    // Marquee selection box
    if (marquee) {
      ctx.save()
      ctx.fillStyle = 'rgba(37, 99, 235, 0.1)'
      ctx.strokeStyle = '#2563eb'
      ctx.lineWidth = 1.2 / camera.zoom
      ctx.fillRect(marquee.x, marquee.y, marquee.w, marquee.h)
      ctx.strokeRect(marquee.x, marquee.y, marquee.w, marquee.h)
      ctx.restore()
    }

    ctx.restore()
  }, [board, camera, dark, editingId, guides, highlightIds, imgTick, marquee, selectedItems, size, visibleItems])

  function commitInlineEdit(createNextNote = false) {
    if (!editingId) return
    const target = board.items.find((i) => i.id === editingId)
    if (!target) {
      setEditingId(null)
      return
    }
    let nextItems = board.items.map((i) => (i.id === editingId ? { ...i, text: editText } : i))
    let nextSelected = new Set([editingId])

    if (createNextNote && target.type === 'note') {
      const sibling = createBoardItem('note', target.x + target.w + 24, target.y, {
        w: target.w,
        h: target.h,
        color: target.color,
      })
      nextItems = inferParents([...nextItems, sibling])
      nextSelected = new Set([sibling.id])
      onCommitBoard({ ...board, items: nextItems })
      onSelectIds(nextSelected)
      setEditingId(sibling.id)
      setEditText('')
      return
    }

    if (board.planning?.statusSync) nextItems = applyKanbanStatusSync(inferParents(nextItems))
    onCommitBoard({ ...board, items: nextItems })
    setEditingId(null)
  }

  function spawnQuickConnect(source: BoardItem, dir: QuickConnectDir) {
    const gap = 84
    let nx = source.x
    let ny = source.y
    if (dir === 'right') nx = source.x + source.w + gap
    else if (dir === 'left') nx = source.x - source.w - gap
    else if (dir === 'bottom') ny = source.y + source.h + gap
    else if (dir === 'top') ny = source.y - source.h - gap

    const copy = createBoardItem(source.type, nx, ny, {
      w: source.w,
      h: source.h,
      color: source.color,
      strokeColor: source.strokeColor,
      shapeKind: source.shapeKind,
      text: '',
    })
    const arrow = createBoardItem('arrow', 0, 0, {
      startId: source.id,
      endId: copy.id,
      lineType: 'elbow',
      endCap: 'arrow',
    })
    const nextItems = updateConnectors(inferParents([...board.items, copy, arrow]))
    onCommitBoard({ ...board, items: nextItems })
    onSelectIds(new Set([copy.id]))
    setEditingId(copy.id)
    setEditText('')
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    setContextMenu(null)
    if (editingId) commitInlineEdit(false)
    if (editingTableId) setEditingTableId(null)

    const rect = e.currentTarget.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const wp = screenToWorld(sx, sy)

    // Pan with middle/right button, Hand tool, or Spacebar
    if (e.button === 1 || e.button === 2 || tool === 'hand' || spaceDownRef.current) {
      e.currentTarget.setPointerCapture(e.pointerId)
      dragRef.current = { kind: 'pan', startScreen: { x: sx, y: sy }, startCam: { ...camera } }
      return
    }
    if (e.button !== 0) return

    e.currentTarget.setPointerCapture(e.pointerId)

    // Pen freehand drawing
    if (tool === 'pen') {
      const created = createBoardItem('pen', wp.x, wp.y, {
        color: penColor,
        strokeWidth: penWidth,
        points: [[0, 0]],
      })
      onLiveChangeItems([...board.items, created])
      dragRef.current = { kind: 'pen', itemId: created.id, origin: wp }
      return
    }

    // Eraser tool
    if (tool === 'eraser') {
      const hit = hitTestItems(visibleItems.filter((i) => i.type === 'pen'), wp, camera.zoom)
      const erased = new Set<string>()
      if (hit && !hit.locked) {
        erased.add(hit.id)
        onLiveChangeItems(board.items.filter((i) => i.id !== hit.id))
      }
      dragRef.current = { kind: 'erase', erased }
      return
    }

    // Creation tools
    if (tool !== 'select') {
      const px = board.snapToGrid ? snapValue(wp.x) : wp.x
      const py = board.snapToGrid ? snapValue(wp.y) : wp.y
      let extra: Partial<BoardItem> = {}
      let itemType: BoardItem['type'] = tool === 'mind' ? 'mind' : tool

      if (tool === 'note') {
        extra = { color: noteColor, ...(board.privateMode ? { hidden: true } : {}) }
      } else if (tool === 'shape') {
        const spec = getShapeSpec(activeShapeKind)
        extra = { shapeKind: activeShapeKind, w: spec?.defaultW ?? 160, h: spec?.defaultH ?? 110 }
      } else if (tool === 'frame') {
        const fmt = FRAME_FORMATS.find((f) => f.id === activeFrameFormat) ?? FRAME_FORMATS[0]
        extra = { w: fmt.w, h: fmt.h, frameFormat: fmt.id, text: `Frame ${board.items.filter((i) => i.type === 'frame').length + 1}` }
      } else if (tool === 'arrow') {
        const hit = hitTestItems(visibleItems.filter((i) => i.type !== 'arrow' && i.type !== 'frame'), wp, camera.zoom)
        extra = { w: 4, h: 4, ...(hit ? { startId: hit.id } : {}) }
      } else if (tool === 'mind') {
        itemType = 'mind'
        extra = { text: 'Central idea' }
      }

      const created = createBoardItem(itemType, px, py, extra)
      onLiveChangeItems([...board.items, created])
      onSelectIds(new Set([created.id]))
      dragRef.current = { kind: 'create', itemId: created.id, startWorld: { x: px, y: py }, type: itemType }
      return
    }

    // Select mode: check handles of single selected item first
    if (selectedItems.length === 1) {
      const single = selectedItems[0]
      if (single.type === 'arrow' && !single.locked) {
        const end = connectorEndpointHit(single, wp, camera.zoom)
        if (end) {
          dragRef.current = { kind: 'connector-end', itemId: single.id, end }
          return
        }
      } else if (!single.locked) {
        // Quick-connect handles
        if (['note', 'rect', 'ellipse', 'shape', 'text'].includes(single.type)) {
          for (const qc of quickConnectHandlesFor(single, camera.zoom)) {
            if (Math.hypot(wp.x - qc.x, wp.y - qc.y) <= 10 / camera.zoom) {
              spawnQuickConnect(single, qc.dir)
              return
            }
          }
        }
        // Rotation handle
        if (canRotate(single)) {
          const rx = single.x
          const ry = single.y + single.h + 22 / camera.zoom
          if (Math.hypot(wp.x - rx, wp.y - ry) <= 11 / camera.zoom) {
            const c = centerOf(single)
            dragRef.current = {
              kind: 'rotate',
              itemId: single.id,
              center: c,
              startAngle: (Math.atan2(wp.y - c.y, wp.x - c.x) * 180) / Math.PI,
              origRot: rotationOf(single),
            }
            return
          }
        }
        // Resize handles
        const hitReach = 10 / camera.zoom
        for (const h of resizeHandlesFor({ x: single.x, y: single.y, w: single.w, h: single.h })) {
          if (Math.hypot(wp.x - h.x, wp.y - h.y) <= hitReach) {
            dragRef.current = {
              kind: 'resize',
              itemId: single.id,
              handle: h.handle,
              startWorld: wp,
              orig: { ...single },
            }
            return
          }
        }
      }
    }

    // Hit test items on canvas
    const hit = hitTestItems(visibleItems, wp, camera.zoom)
    if (hit) {
      // Voting click shortcut: clicking any object while dot voting is active adds a vote if Alt not held
      if (board.voting?.active && e.shiftKey === false && e.metaKey === false && e.ctrlKey === false && tool === 'select' && selectedIds.has(hit.id)) {
        // Regular drag still works; clicking unselected selects it first
      }

      // Expand group unless Ctrl/Alt drilling into group
      const hitIds = new Set<string>([hit.id])
      if (hit.groupId && !e.altKey) {
        for (const it of visibleItems) {
          if (it.groupId === hit.groupId) hitIds.add(it.id)
        }
      }

      let nextSelection: Set<string>
      if (e.shiftKey || e.metaKey || e.ctrlKey) {
        nextSelection = new Set(selectedIds)
        if (nextSelection.has(hit.id)) {
          for (const id of hitIds) nextSelection.delete(id)
        } else {
          for (const id of hitIds) nextSelection.add(id)
        }
      } else if (selectedIds.has(hit.id)) {
        nextSelection = new Set(selectedIds)
      } else {
        nextSelection = hitIds
      }
      onSelectIds(nextSelection)

      // Compute full set of items to move (including frame children)
      const moveIds = new Set(nextSelection)
      const addChildren = (parentId: string) => {
        for (const it of board.items) {
          if (it.parentId === parentId && !moveIds.has(it.id)) {
            moveIds.add(it.id)
            if (it.type === 'frame') addChildren(it.id)
          }
        }
      }
      for (const id of nextSelection) {
        const it = board.items.find((x) => x.id === id)
        if (it?.type === 'frame') addChildren(it.id)
      }

      // Check if any selected item is unlocked
      const movable = Array.from(moveIds).some((id) => !board.items.find((x) => x.id === id)?.locked)
      if (movable) {
        let baseItems = board.items
        let activeMoveIds = moveIds
        let duplicated = false
        // Alt+Drag duplicates immediately
        if (e.altKey) {
          const dup = duplicateItems(board.items, nextSelection, 0, 0)
          baseItems = dup.nextItems
          activeMoveIds = new Set(dup.createdIds)
          onSelectIds(activeMoveIds)
          onLiveChangeItems(baseItems)
          duplicated = true
        }
        dragRef.current = {
          kind: 'move',
          startWorld: wp,
          originItems: baseItems,
          moveIds: activeMoveIds,
          duplicated,
        }
      }
      return
    }

    // Empty board click -> marquee selection
    if (!e.shiftKey && !e.metaKey && !e.ctrlKey) onSelectIds(new Set())
    dragRef.current = { kind: 'marquee', startWorld: wp, currentWorld: wp }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current
    if (!drag) return
    const rect = e.currentTarget.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const wp = screenToWorld(sx, sy)

    if (drag.kind === 'pan') {
      onCameraChange({
        ...camera,
        x: drag.startCam.x + (sx - drag.startScreen.x),
        y: drag.startCam.y + (sy - drag.startScreen.y),
      })
      return
    }

    if (drag.kind === 'marquee') {
      drag.currentWorld = wp
      setMarquee({
        x: Math.min(drag.startWorld.x, wp.x),
        y: Math.min(drag.startWorld.y, wp.y),
        w: Math.abs(wp.x - drag.startWorld.x),
        h: Math.abs(wp.y - drag.startWorld.y),
      })
      return
    }

    if (drag.kind === 'pen') {
      const next = board.items.map((it) => {
        if (it.id !== drag.itemId || !it.points || it.points.length >= MAX_PEN_POINTS) return it
        const rx = wp.x - drag.origin.x
        const ry = wp.y - drag.origin.y
        const last = it.points[it.points.length - 1]
        if (Math.hypot(rx - last[0], ry - last[1]) * camera.zoom < 1.5) return it
        const pts: [number, number][] = [...it.points, [Math.round(rx * 10) / 10, Math.round(ry * 10) / 10]]
        const xs = pts.map((p) => p[0])
        const ys = pts.map((p) => p[1])
        return {
          ...it,
          points: pts,
          w: Math.max(8, Math.max(...xs) - Math.min(...xs)),
          h: Math.max(8, Math.max(...ys) - Math.min(...ys)),
        }
      })
      onLiveChangeItems(next)
      return
    }

    if (drag.kind === 'erase') {
      const hit = hitTestItems(visibleItems.filter((i) => i.type === 'pen'), wp, camera.zoom)
      if (hit && !hit.locked && !drag.erased.has(hit.id)) {
        drag.erased.add(hit.id)
        onLiveChangeItems(board.items.filter((i) => i.id !== hit.id))
      }
      return
    }

    if (drag.kind === 'create') {
      const dx = wp.x - drag.startWorld.x
      const dy = wp.y - drag.startWorld.y
      if (Math.hypot(dx, dy) < 6 / camera.zoom) return
      const next = board.items.map((it) => {
        if (it.id !== drag.itemId) return it
        if (drag.type === 'arrow') {
          const target = hitTestItems(
            visibleItems.filter((x) => x.id !== it.id && x.id !== it.startId && x.type !== 'arrow' && x.type !== 'frame'),
            wp,
            camera.zoom,
          )
          return { ...it, w: dx, h: dy, endId: target?.id }
        }
        const rawW = Math.abs(dx)
        const rawH = e.shiftKey ? rawW : Math.abs(dy)
        const nx = dx < 0 ? drag.startWorld.x - rawW : drag.startWorld.x
        const ny = dy < 0 ? drag.startWorld.y - rawH : drag.startWorld.y
        return { ...it, x: Math.round(nx), y: Math.round(ny), w: Math.max(24, Math.round(rawW)), h: Math.max(24, Math.round(rawH)) }
      })
      onLiveChangeItems(updateConnectors(next))
      return
    }

    if (drag.kind === 'move') {
      let dx = wp.x - drag.startWorld.x
      let dy = wp.y - drag.startWorld.y

      // Compute snap guides unless Ctrl/Cmd is held
      if (!e.ctrlKey && !e.metaKey) {
        const movedOrigins = drag.originItems.filter((i) => drag.moveIds.has(i.id))
        const origBox = boundsOf(movedOrigins)
        if (origBox) {
          const tentative: Rect = { x: origBox.x + dx, y: origBox.y + dy, w: origBox.w, h: origBox.h }
          const others = drag.originItems.filter((i) => !drag.moveIds.has(i.id))
          const snapped = computeSnapGuides(tentative, others, camera.zoom, Boolean(board.snapToGrid))
          dx += snapped.dx
          dy += snapped.dy
          setGuides(snapped.guides)
        }
      } else {
        setGuides([])
      }

      const moved = drag.originItems.map((it) => {
        if (!drag.moveIds.has(it.id) || it.locked) return it
        return { ...it, x: Math.round(it.x + dx), y: Math.round(it.y + dy) }
      })
      onLiveChangeItems(updateConnectors(moved))
      return
    }

    if (drag.kind === 'resize') {
      const { orig, handle } = drag
      const dx = wp.x - drag.startWorld.x
      const dy = wp.y - drag.startWorld.y
      let x = orig.x
      let y = orig.y
      let w = orig.w
      let h = orig.h

      if (handle.includes('e')) w = Math.max(28, orig.w + dx)
      if (handle.includes('s')) h = Math.max(24, orig.h + dy)
      if (handle.includes('w')) {
        const nw = Math.max(28, orig.w - dx)
        x = orig.x + (orig.w - nw)
        w = nw
      }
      if (handle.includes('n')) {
        const nh = Math.max(24, orig.h - dy)
        y = orig.y + (orig.h - nh)
        h = nh
      }
      if (e.shiftKey) {
        const ratio = orig.w / Math.max(1, orig.h)
        h = Math.max(24, w / ratio)
      }
      if (board.snapToGrid) {
        w = Math.max(24, snapValue(w))
        h = Math.max(24, snapValue(h))
      }
      const next = board.items.map((it) => (it.id === drag.itemId ? { ...it, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) } : it))
      onLiveChangeItems(updateConnectors(next))
      return
    }

    if (drag.kind === 'rotate') {
      const currentAngle = (Math.atan2(wp.y - drag.center.y, wp.x - drag.center.x) * 180) / Math.PI
      let nextRot = (drag.origRot + (currentAngle - drag.startAngle)) % 360
      if (nextRot < 0) nextRot += 360
      if (e.shiftKey) nextRot = Math.round(nextRot / 15) * 15
      const next = board.items.map((it) => (it.id === drag.itemId ? { ...it, rotation: Math.round(nextRot) } : it))
      onLiveChangeItems(next)
      return
    }

    if (drag.kind === 'connector-end') {
      const target = hitTestItems(
        visibleItems.filter((x) => x.id !== drag.itemId && x.type !== 'arrow' && x.type !== 'frame'),
        wp,
        camera.zoom,
      )
      const next = board.items.map((it) => {
        if (it.id !== drag.itemId) return it
        if (drag.end === 'start') {
          const ex = it.x + it.w
          const ey = it.y + it.h
          return {
            ...it,
            x: wp.x,
            y: wp.y,
            w: ex - wp.x,
            h: ey - wp.y,
            startId: target && target.id !== it.endId ? target.id : undefined,
          }
        }
        return {
          ...it,
          w: wp.x - it.x,
          h: wp.y - it.y,
          endId: target && target.id !== it.startId ? target.id : undefined,
        }
      })
      onLiveChangeItems(updateConnectors(next))
    }
  }

  function handlePointerUp() {
    const drag = dragRef.current
    if (!drag) return
    dragRef.current = null
    setGuides([])

    if (drag.kind === 'marquee') {
      if (marquee && (marquee.w > 4 || marquee.h > 4)) {
        const hits = marqueeSelect(visibleItems, marquee)
        onSelectIds(new Set(hits))
      }
      setMarquee(null)
      return
    }

    if (drag.kind === 'pan') return

    if (drag.kind === 'erase') {
      if (drag.erased.size > 0) onCommitBoard({ ...board, items: board.items })
      return
    }

    if (drag.kind === 'create') {
      let items = updateConnectors(inferParents(board.items))
      const created = items.find((i) => i.id === drag.itemId)
      // If user clicked (didn't drag) with arrow tool, give it a readable default length
      if (created && created.type === 'arrow' && Math.hypot(created.w, created.h) < 12) {
        items = items.map((i) => (i.id === created.id ? { ...i, w: 180, h: 0 } : i))
      }
      onCommitBoard({ ...board, items })
      onSelectTool('select')
      // Immediately start typing on new sticky notes & text boxes
      if (created && (created.type === 'note' || created.type === 'text')) {
        setEditingId(created.id)
        setEditText(created.text ?? '')
      }
      return
    }

    // Move / Resize / Rotate / Pen / Connector end
    let finalized = updateConnectors(inferParents(board.items))
    if (board.planning?.statusSync) finalized = applyKanbanStatusSync(finalized)
    onCommitBoard({ ...board, items: finalized })
  }

  function handleDoubleClick(e: React.MouseEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const wp = screenToWorld(e.clientX - rect.left, e.clientY - rect.top)
    const hit = hitTestItems(visibleItems, wp, camera.zoom)
    if (!hit) {
      // Double click empty canvas creates a sticky note ready to type
      const created = createBoardItem('note', wp.x - 100, wp.y - 90, { color: noteColor })
      onCommitBoard({ ...board, items: inferParents([...board.items, created]) })
      onSelectIds(new Set([created.id]))
      setEditingId(created.id)
      setEditText('')
      return
    }
    if (hit.locked) {
      if ((hit.type === 'link' || hit.type === 'embed') && hit.url) {
        window.open(hit.url, '_blank', 'noopener,noreferrer')
      }
      return
    }
    if (hit.type === 'embed') {
      onOpenEmbed(hit)
      return
    }
    if (hit.type === 'link' && hit.url) {
      window.open(hit.url, '_blank', 'noopener,noreferrer')
      return
    }
    if (hit.type === 'table') {
      setEditingTableId(hit.id)
      return
    }
    if (['note', 'text', 'rect', 'ellipse', 'shape', 'frame', 'mind', 'arrow'].includes(hit.type)) {
      setEditingId(hit.id)
      setEditText(hit.text ?? '')
    }
  }

  function handleWheel(e: React.WheelEvent<HTMLDivElement>) {
    if (editingTableId || liveEmbed) return
    e.preventDefault()
    const rect = e.currentTarget.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    if (e.ctrlKey || e.metaKey) {
      const factor = Math.exp(-e.deltaY * 0.0025)
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, camera.zoom * factor))
      const wx = (sx - camera.x) / camera.zoom
      const wy = (sy - camera.y) / camera.zoom
      onCameraChange({ x: sx - wx * nextZoom, y: sy - wy * nextZoom, zoom: nextZoom })
    } else {
      onCameraChange({ ...camera, x: camera.x - e.deltaX, y: camera.y - e.deltaY })
    }
  }

  function handleContextMenu(e: React.MouseEvent<HTMLCanvasElement>) {
    e.preventDefault()
    const rect = e.currentTarget.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const wp = screenToWorld(sx, sy)
    const hit = hitTestItems(visibleItems, wp, camera.zoom)
    if (hit && !selectedIds.has(hit.id)) onSelectIds(new Set([hit.id]))
    setContextMenu({ screen: { x: sx, y: sy }, world: wp })
  }

  const editingItem = editingId ? board.items.find((i) => i.id === editingId) : null
  const editingTable = editingTableId ? board.items.find((i) => i.id === editingTableId) : null
  const liveResolvedEmbed = liveEmbed?.url ? resolveUrlEmbed(liveEmbed.url) : null

  // Minimap bounds
  const boardBox = useMemo(() => boundsOf(visibleItems) ?? { x: -400, y: -300, w: 800, h: 600 }, [visibleItems])

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        if (!e.dataTransfer.files.length) return
        const rect = e.currentTarget.getBoundingClientRect()
        const wp = screenToWorld(e.clientX - rect.left, e.clientY - rect.top)
        onDropFiles(e.dataTransfer.files, wp)
      }}
      className="relative flex-1 overflow-hidden select-none"
    >
      <canvas
        ref={canvasRef}
        aria-label="Whiteboard canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        className={`block h-full w-full touch-none ${
          tool === 'hand' ? 'cursor-grab' : tool === 'select' ? 'cursor-default' : 'cursor-crosshair'
        }`}
      />

      {/* Comment pins on canvas */}
      {(board.comments ?? [])
        .filter((c) => !c.resolved)
        .map((c) => {
          const sp = worldToScreen(c.x, c.y)
          if (sp.x < -30 || sp.y < -30 || sp.x > size.w + 30 || sp.y > size.h + 30) return null
          return (
            <button
              key={c.id}
              type="button"
              title={`${c.author}: ${c.text}`}
              aria-label={`Comment by ${c.author}`}
              onClick={() => onSelectComment(c)}
              style={{ left: sp.x, top: sp.y }}
              className="absolute z-10 flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-amber-500 text-white shadow-md hover:scale-110"
            >
              <MessageSquare className="size-3.5" />
            </button>
          )
        })}

      {/* Inline text editor overlay */}
      {editingItem && (() => {
        const isArrow = editingItem.type === 'arrow'
        const wx = isArrow ? editingItem.x + editingItem.w / 2 - 90 : editingItem.x
        const wy = isArrow ? editingItem.y + editingItem.h / 2 - 20 : editingItem.type === 'frame' ? editingItem.y - 34 : editingItem.y
        const ww = isArrow ? 180 : editingItem.type === 'frame' ? Math.min(300, editingItem.w) : editingItem.w
        const wh = isArrow ? 40 : editingItem.type === 'frame' ? 32 : editingItem.h
        const sp = worldToScreen(wx, wy)
        return (
          <textarea
            aria-label="Edit board text"
            autoFocus
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            onBlur={() => commitInlineEdit(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                setEditingId(null)
              } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault()
                commitInlineEdit(false)
              } else if (e.key === 'Tab' && editingItem.type === 'note') {
                e.preventDefault()
                commitInlineEdit(true)
              } else if (e.key === 'Tab' && editingItem.type === 'mind') {
                e.preventDefault()
                const updated = board.items.map((i) => (i.id === editingItem.id ? { ...i, text: editText } : i))
                const child = createMindChild(updated, editingItem, boardUid())
                const laidOut = layoutMindTree([...updated, child], editingItem.mind?.parent ? editingItem.id : editingItem.id)
                onCommitBoard({ ...board, items: laidOut })
                onSelectIds(new Set([child.id]))
                setEditingId(child.id)
                setEditText('')
              }
            }}
            style={{
              left: sp.x,
              top: sp.y,
              width: Math.max(120, ww * camera.zoom),
              height: Math.max(36, wh * camera.zoom),
              fontSize: Math.max(12, (editingItem.fontSize ?? 16) * camera.zoom),
              fontFamily: BOARD_FONTS[editingItem.fontFamily ?? 'sans'].stack,
              textAlign: editingItem.textAlign ?? (editingItem.type === 'text' ? 'left' : 'center'),
            }}
            className="absolute z-30 resize-none rounded-md border-2 border-primary bg-background/95 p-2 text-foreground shadow-lg outline-none"
          />
        )
      })()}

      {/* Inline table editor overlay */}
      {editingTable && editingTable.cells && (() => {
        const sp = worldToScreen(editingTable.x, editingTable.y)
        const cells = editingTable.cells
        const updateCells = (nextCells: string[][]) => {
          const next = board.items.map((i) => (i.id === editingTable.id ? { ...i, cells: nextCells } : i))
          onCommitBoard({ ...board, items: next })
        }
        return (
          <div
            style={{ left: Math.max(12, sp.x), top: Math.max(12, sp.y), minWidth: Math.max(300, editingTable.w * camera.zoom) }}
            className="absolute z-30 rounded-xl border-2 border-primary bg-card p-2 shadow-xl"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="font-medium">Edit table</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => updateCells([...cells, new Array(cells[0]?.length ?? 3).fill('')])}
                  className="rounded border px-1.5 py-0.5 hover:bg-muted"
                >
                  + Row
                </button>
                <button
                  type="button"
                  onClick={() => updateCells(cells.map((r) => [...r, '']))}
                  className="rounded border px-1.5 py-0.5 hover:bg-muted"
                >
                  + Col
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTableId(null)}
                  className="rounded bg-primary px-2 py-0.5 text-primary-foreground"
                >
                  Done
                </button>
              </div>
            </div>
            <table className="w-full border-collapse text-xs">
              <tbody>
                {cells.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((val, ci) => (
                      <td key={ci} className="border p-0">
                        <input
                          value={val}
                          onChange={(e) => {
                            const copy = cells.map((r) => [...r])
                            copy[ri][ci] = e.target.value
                            updateCells(copy)
                          }}
                          className={`h-7 w-full bg-transparent px-1.5 outline-none focus:bg-primary/5 ${ri === 0 ? 'font-semibold bg-muted/50' : ''}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      })()}

      {/* Live Sandboxed Embed overlay */}
      {liveEmbed && liveResolvedEmbed?.embedUrl && (
        <div
          role="dialog"
          aria-label={`Live embed: ${liveEmbed.text || liveResolvedEmbed.provider}`}
          className="absolute inset-x-16 top-16 bottom-16 z-30 flex flex-col overflow-hidden rounded-xl border-2 border-primary bg-card shadow-2xl"
        >
          <div className="flex items-center justify-between border-b bg-muted/50 px-3 py-2 text-xs">
            <span className="font-semibold">{liveResolvedEmbed.provider} · {liveEmbed.text || liveEmbed.url}</span>
            <div className="flex items-center gap-2">
              <a
                href={liveResolvedEmbed.canonicalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded border px-2 py-1 hover:bg-muted"
              >
                Open in new tab
              </a>
              <button
                type="button"
                aria-label="Close live embed"
                onClick={() => onOpenEmbed(null)}
                className="rounded p-1 hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
          <iframe
            title={liveEmbed.text || liveResolvedEmbed.provider}
            src={liveResolvedEmbed.embedUrl}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            referrerPolicy="strict-origin-when-cross-origin"
            className="flex-1 bg-white"
          />
        </div>
      )}

      {/* Right-click context menu */}
      {contextMenu && (
        <div
          role="menu"
          style={{ left: Math.min(size.w - 190, contextMenu.screen.x), top: Math.min(size.h - 260, contextMenu.screen.y) }}
          className="absolute z-40 w-48 rounded-xl border bg-popover p-1 text-xs shadow-xl"
        >
          {selectedIds.size > 0 ? (
            <>
              {[
                ['duplicate', 'Duplicate'],
                ['copy-style', 'Copy style'],
                ['paste-style', 'Paste style'],
                ['front', 'Bring to front'],
                ['back', 'Send to back'],
                ['group', 'Group / Ungroup'],
                ['lock', 'Lock / Unlock'],
                ['copy-png', 'Copy as PNG'],
                ['comment', 'Add comment here'],
                ['delete', 'Delete'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const pt = contextMenu.world
                    setContextMenu(null)
                    if (id === 'comment') onAddCommentAt(pt.x, pt.y, Array.from(selectedIds)[0])
                    else onContextAction(id, pt)
                  }}
                  className={`flex w-full items-center rounded-md px-2.5 py-1.5 text-left hover:bg-muted ${id === 'delete' ? 'text-destructive' : ''}`}
                >
                  {label}
                </button>
              ))}
            </>
          ) : (
            <>
              {[
                ['add-note', 'Add sticky note here'],
                ['comment', 'Add comment here'],
                ['select-all', 'Select all'],
                ['fit', 'Fit board to view'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const pt = contextMenu.world
                    setContextMenu(null)
                    if (id === 'comment') onAddCommentAt(pt.x, pt.y)
                    else onContextAction(id, pt)
                  }}
                  className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left hover:bg-muted"
                >
                  {label}
                </button>
              ))}
            </>
          )}
        </div>
      )}

      {/* Bottom-right Minimap + Zoom & Grid Bar */}
      <div className="pointer-events-auto absolute right-3 bottom-3 z-20 flex flex-col items-end gap-2">
        {showMinimap && (
          <div
            aria-label="Board minimap"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              const fx = (e.clientX - r.left) / r.width
              const fy = (e.clientY - r.top) / r.height
              const pad = 120
              const wx = boardBox.x - pad + fx * (boardBox.w + pad * 2)
              const wy = boardBox.y - pad + fy * (boardBox.h + pad * 2)
              onCameraChange({ ...camera, x: size.w / 2 - wx * camera.zoom, y: size.h / 2 - wy * camera.zoom })
            }}
            className="relative h-28 w-44 cursor-pointer overflow-hidden rounded-lg border bg-card/95 shadow-md backdrop-blur"
          >
            <svg
              viewBox={`${boardBox.x - 120} ${boardBox.y - 120} ${Math.max(400, boardBox.w + 240)} ${Math.max(300, boardBox.h + 240)}`}
              className="h-full w-full"
            >
              {visibleItems.map((it) => {
                const b = objectBounds(it)
                return (
                  <rect
                    key={it.id}
                    x={b.x}
                    y={b.y}
                    width={Math.max(12, b.w)}
                    height={Math.max(12, b.h)}
                    rx={4}
                    fill={it.type === 'frame' ? 'none' : it.color === 'transparent' ? '#64748b' : it.color}
                    stroke={it.type === 'frame' ? '#94a3b8' : 'none'}
                    strokeWidth={8}
                  />
                )
              })}
              {/* Current viewport rectangle */}
              <rect
                x={-camera.x / camera.zoom}
                y={-camera.y / camera.zoom}
                width={size.w / camera.zoom}
                height={size.h / camera.zoom}
                fill="rgba(37,99,235,0.12)"
                stroke="#2563eb"
                strokeWidth={Math.max(8, (boardBox.w + 240) / 80)}
              />
            </svg>
          </div>
        )}

        <div className="flex items-center gap-1 rounded-xl border bg-card/95 p-1 text-xs shadow-md backdrop-blur">
          <button
            type="button"
            title={`Grid: ${board.grid ?? 'dots'}`}
            aria-label="Cycle grid style"
            onClick={onToggleGrid}
            className="flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted"
          >
            <Grid3X3 className="size-3.5" />
            <span className="hidden capitalize sm:inline">{board.grid ?? 'dots'}</span>
          </button>
          <button
            type="button"
            title="Toggle snap to grid"
            aria-pressed={Boolean(board.snapToGrid)}
            onClick={onToggleSnap}
            className={`h-7 rounded-md px-2 ${board.snapToGrid ? 'bg-primary/15 font-medium text-primary' : 'hover:bg-muted'}`}
          >
            Snap
          </button>
          <div className="mx-0.5 h-4 w-px bg-border" />
          <button
            type="button"
            title="Zoom out"
            aria-label="Zoom out"
            onClick={() => onCameraChange({ ...camera, zoom: Math.max(MIN_ZOOM, camera.zoom / 1.25) })}
            className="flex size-7 items-center justify-center rounded-md hover:bg-muted"
          >
            <Minus className="size-3.5" />
          </button>
          <button
            type="button"
            title="Reset zoom to 100%"
            onClick={() => onCameraChange({ ...camera, zoom: 1 })}
            className="min-w-11 rounded-md px-1.5 py-1 text-center font-mono text-[11px] hover:bg-muted"
          >
            {Math.round(camera.zoom * 100)}%
          </button>
          <button
            type="button"
            title="Zoom in"
            aria-label="Zoom in"
            onClick={() => onCameraChange({ ...camera, zoom: Math.min(MAX_ZOOM, camera.zoom * 1.25) })}
            className="flex size-7 items-center justify-center rounded-md hover:bg-muted"
          >
            <Plus className="size-3.5" />
          </button>
          <button
            type="button"
            title="Fit board (Ctrl+1)"
            aria-label="Fit board"
            onClick={onFitBoard}
            className="flex size-7 items-center justify-center rounded-md hover:bg-muted"
          >
            <Maximize2 className="size-3.5" />
          </button>
          <button
            type="button"
            title="Toggle minimap (M)"
            aria-label="Toggle minimap"
            aria-pressed={showMinimap}
            onClick={onToggleMinimap}
            className={`h-7 rounded-md px-2 ${showMinimap ? 'bg-muted font-medium' : 'hover:bg-muted'}`}
          >
            Map
          </button>
        </div>
      </div>
    </div>
  )
}
