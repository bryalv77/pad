import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Command,
  Download,
  Layers,
  LayoutTemplate,
  MessageSquare,
  Redo2,
  Search,
  Sparkles,
  Timer,
  Undo2,
  X,
} from 'lucide-react'
import { useTheme } from 'next-themes'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { CanvasView } from '@/components/whiteboard/canvas-view'
import {
  BulkNotesModal,
  CommandPaletteModal,
  CommentsPanel,
  ExportAndHistoryModal,
  FacilitationPanel,
  FindPanel,
  FramesPanel,
  LibraryModal,
  LinkEmbedModal,
  TasksPanel,
  type BoardCheckpoint,
  type CommandAction,
  type ModalKind,
  type SidePanelKind,
} from '@/components/whiteboard/panels'
import { SelectionBar } from '@/components/whiteboard/selection-bar'
import { ToolRail } from '@/components/whiteboard/tool-rail'
import { imageToDataUrl } from '@/lib/image'
import { updateConnectors } from '@/lib/whiteboard/connectors'
import {
  exportBoardToCsv,
  exportBoardToSvg,
  renderBoardToCanvas,
  triggerDownload,
} from '@/lib/whiteboard/export'
import {
  alignItems,
  applyKanbanStatusSync,
  boundsOf,
  distributeItems,
  inferParents,
  nextSlideSpot,
  objectBounds,
  reorderItems,
  type AlignMode,
  type LayerAction,
} from '@/lib/whiteboard/geometry'
import { createMindChild, findMindRoot, layoutMindTree } from '@/lib/whiteboard/mindmap'
import {
  applyStyle,
  boardUid,
  centerItemsAt,
  clearItemsContent,
  createBoardItem,
  createBulkNotes,
  duplicateItems,
  extractStyle,
  normalizeWhiteboard,
  serializeWhiteboard,
  type CopiedStyle,
} from '@/lib/whiteboard/model'
import { resolveUrlEmbed } from '@/lib/whiteboard/providers'
import type { ComponentBlockDef, TemplateDef } from '@/lib/whiteboard/templates'
import {
  FRAME_FORMATS,
  NOTE_COLORS,
  PEN_COLORS,
  type BoardItem,
  type Camera,
  type GridStyle,
  type Point,
  type ReactionKey,
  type ToolKind,
  type WhiteboardData,
} from '@/lib/whiteboard/types'

interface Props {
  board: WhiteboardData
  boardName?: string
  onChange: (board: WhiteboardData) => void
}

const MAX_HISTORY = 80

function checkpointKey(boardName: string) {
  return `pad:wb:checkpoints:${boardName}`
}

function playTimerChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(660, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18)
    gain.gain.setValueAtTime(0.15, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.45)
  } catch {
    // Ignore audio restriction errors
  }
}

export function Whiteboard({ board, boardName = 'whiteboard', onChange }: Props) {
  const { resolvedTheme } = useTheme()
  const dark = resolvedTheme === 'dark'

  const [localBoard, setLocalBoard] = useState<WhiteboardData>(board)
  const [undoStack, setUndoStack] = useState<WhiteboardData[]>([])
  const [redoStack, setRedoStack] = useState<WhiteboardData[]>([])
  const [camera, setCamera] = useState<Camera>({ x: 120, y: 80, zoom: 1 })
  const [tool, setTool] = useState<ToolKind>('select')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [activeShapeKind, setActiveShapeKind] = useState('diamond')
  const [activeFrameFormat, setActiveFrameFormat] = useState('custom')
  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0])
  const [penWidth, setPenWidth] = useState(3)
  const [noteColor, setNoteColor] = useState<string>(NOTE_COLORS[0])
  const [copiedStyle, setCopiedStyle] = useState<CopiedStyle | null>(null)
  const [clipboardItems, setClipboardItems] = useState<BoardItem[]>([])
  const [showMinimap, setShowMinimap] = useState(true)
  const [sidePanel, setSidePanel] = useState<SidePanelKind>('none')
  const [modal, setModal] = useState<ModalKind>('none')
  const [findQuery, setFindQuery] = useState('')
  const [findType, setFindType] = useState('')
  const [liveEmbed, setLiveEmbed] = useState<BoardItem | null>(null)
  const [presentingIdx, setPresentingIdx] = useState<number | null>(null)
  const [checkpoints, setCheckpoints] = useState<BoardCheckpoint[]>(() => {
    try {
      const raw = localStorage.getItem(checkpointKey(boardName))
      return raw ? (JSON.parse(raw) as BoardCheckpoint[]) : []
    } catch {
      return []
    }
  })

  const imageInputRef = useRef<HTMLInputElement>(null)
  const [prevPropBoard, setPrevPropBoard] = useState(board)
  if (board !== prevPropBoard) {
    setPrevPropBoard(board)
    setLocalBoard(board)
  }

  const boardRef = useRef(localBoard)
  useEffect(() => {
    boardRef.current = localBoard
  }, [localBoard])

  const commit = useCallback(
    (next: WhiteboardData) => {
      setUndoStack((s) => [...s.slice(-(MAX_HISTORY - 1)), boardRef.current])
      setRedoStack([])
      setLocalBoard(next)
      onChange(next)
    },
    [onChange],
  )

  const handleUndo = useCallback(() => {
    if (!undoStack.length) return
    const prev = undoStack[undoStack.length - 1]
    setUndoStack((s) => s.slice(0, -1))
    setRedoStack((r) => [...r, boardRef.current])
    setLocalBoard(prev)
    onChange(prev)
  }, [onChange, undoStack])

  const handleRedo = useCallback(() => {
    if (!redoStack.length) return
    const next = redoStack[redoStack.length - 1]
    setRedoStack((s) => s.slice(0, -1))
    setUndoStack((u) => [...u, boardRef.current])
    setLocalBoard(next)
    onChange(next)
  }, [onChange, redoStack])

  // Workshop Timer ticker
  useEffect(() => {
    if (!localBoard.timer?.running) return
    const id = window.setInterval(() => {
      const cur = boardRef.current
      if (!cur.timer?.running) return
      const nextRem = Math.max(0, cur.timer.remainingSec - 1)
      const finished = nextRem === 0
      const updated: WhiteboardData = {
        ...cur,
        timer: { ...cur.timer, remainingSec: nextRem, running: !finished },
      }
      setLocalBoard(updated)
      if (finished) {
        if (cur.timer.chime !== false) playTimerChime()
        toast.info("Time's up!")
        onChange(updated)
      }
    }, 1000)
    return () => window.clearInterval(id)
  }, [localBoard.timer?.running, onChange])

  const selectedItems = useMemo(
    () => localBoard.items.filter((i) => selectedIds.has(i.id)),
    [localBoard.items, selectedIds],
  )

  const frames = useMemo(() => localBoard.items.filter((i) => i.type === 'frame'), [localBoard.items])

  const highlightIds = useMemo(() => {
    if (sidePanel !== 'find' || !findQuery.trim()) return new Set<string>()
    const q = findQuery.trim().toLowerCase()
    return new Set(
      localBoard.items
        .filter((i) => (!findType || i.type === findType) && ((i.text ?? '').toLowerCase().includes(q) || (i.url ?? '').toLowerCase().includes(q)))
        .map((i) => i.id),
    )
  }, [findQuery, findType, localBoard.items, sidePanel])

  const viewportCenter = useCallback((): Point => {
    const w = window.innerWidth
    const h = window.innerHeight - 100
    return { x: (w / 2 - camera.x) / camera.zoom, y: (h / 2 - camera.y) / camera.zoom }
  }, [camera])

  const focusRect = useCallback((rect: { x: number; y: number; w: number; h: number }, pad = 80) => {
    const vw = Math.max(400, window.innerWidth - (sidePanel !== 'none' ? 320 : 40))
    const vh = Math.max(300, window.innerHeight - 140)
    const zoom = Math.max(0.15, Math.min(1.5, Math.min((vw - pad * 2) / Math.max(1, rect.w), (vh - pad * 2) / Math.max(1, rect.h))))
    const cx = rect.x + rect.w / 2
    const cy = rect.y + rect.h / 2
    setCamera({ x: vw / 2 - cx * zoom, y: vh / 2 - cy * zoom, zoom })
  }, [sidePanel])

  const handleFitBoard = useCallback(() => {
    const box = boundsOf(localBoard.items)
    if (!box) {
      setCamera({ x: 120, y: 80, zoom: 1 })
      return
    }
    focusRect(box)
  }, [focusRect, localBoard.items])

  const updateSelected = useCallback(
    (patch: Partial<BoardItem>) => {
      if (!selectedIds.size) return
      const nextItems = localBoard.items.map((it) => (selectedIds.has(it.id) && !it.locked ? { ...it, ...patch } : it))
      commit({ ...localBoard, items: updateConnectors(nextItems) })
    },
    [commit, localBoard, selectedIds],
  )

  const handleDeleteSelected = useCallback(() => {
    if (!selectedIds.size) return
    const toRemove = new Set<string>()
    for (const id of selectedIds) {
      const it = localBoard.items.find((x) => x.id === id)
      if (it && !it.locked) toRemove.add(id)
    }
    if (!toRemove.size) {
      toast.info('Selected objects are locked.')
      return
    }
    const nextItems = localBoard.items
      .filter((i) => !toRemove.has(i.id))
      .map((i) => ({
        ...i,
        ...(i.startId && toRemove.has(i.startId) ? { startId: undefined } : {}),
        ...(i.endId && toRemove.has(i.endId) ? { endId: undefined } : {}),
        ...(i.parentId && toRemove.has(i.parentId) ? { parentId: undefined } : {}),
      }))
    commit({ ...localBoard, items: nextItems })
    setSelectedIds(new Set())
  }, [commit, localBoard, selectedIds])

  const handleDuplicate = useCallback(
    (dx = 28, dy = 28) => {
      if (!selectedIds.size) return
      const { nextItems, createdIds } = duplicateItems(localBoard.items, selectedIds, dx, dy)
      commit({ ...localBoard, items: nextItems })
      setSelectedIds(new Set(createdIds))
    },
    [commit, localBoard, selectedIds],
  )

  const handleGroupToggle = useCallback(() => {
    const hasGroup = selectedItems.some((i) => i.groupId)
    if (hasGroup) {
      const groupIds = new Set(selectedItems.map((i) => i.groupId).filter(Boolean))
      commit({
        ...localBoard,
        items: localBoard.items.map((i) => (i.groupId && groupIds.has(i.groupId) ? { ...i, groupId: undefined } : i)),
      })
    } else if (selectedItems.length >= 2) {
      const gid = boardUid()
      commit({
        ...localBoard,
        items: localBoard.items.map((i) => (selectedIds.has(i.id) ? { ...i, groupId: gid } : i)),
      })
    }
  }, [commit, localBoard, selectedIds, selectedItems])

  const handleLockToggle = useCallback(() => {
    const allLocked = selectedItems.every((i) => i.locked)
    commit({
      ...localBoard,
      items: localBoard.items.map((i) => (selectedIds.has(i.id) ? { ...i, locked: !allLocked } : i)),
    })
  }, [commit, localBoard, selectedIds, selectedItems])

  const handleCopyPng = useCallback(async () => {
    const canvas = renderBoardToCanvas(localBoard, { selectedIds: selectedIds.size ? selectedIds : undefined, dark })
    canvas.toBlob(async (blob) => {
      if (!blob) return
      try {
        if (navigator.clipboard && 'ClipboardItem' in window) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
          toast.success('Copied image to clipboard')
          return
        }
      } catch {
        // Fallback to download
      }
      triggerDownload(blob, `${boardName}.png`)
      toast.success('Downloaded PNG image')
    }, 'image/png')
  }, [boardName, dark, localBoard, selectedIds])

  const insertImages = useCallback(
    async (files: File[], origin?: Point) => {
      const center = origin ?? viewportCenter()
      const created: BoardItem[] = []
      for (let i = 0; i < files.length; i++) {
        const f = files[i]
        if (f.name.endsWith('.json') || f.type === 'application/json') {
          try {
            const parsed = normalizeWhiteboard(await f.text())
            commit(parsed)
            toast.success(`Imported ${f.name}`)
          } catch {
            toast.error('Could not parse whiteboard JSON file.')
          }
          continue
        }
        if (!f.type.startsWith('image/')) continue
        try {
          const src = await imageToDataUrl(f)
          created.push(
            createBoardItem('image', center.x - 140 + i * 32, center.y - 100 + i * 32, {
              src,
              alt: f.name,
              w: 280,
              h: 200,
            }),
          )
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Could not add image.')
        }
      }
      if (created.length) {
        commit({ ...localBoard, items: inferParents([...localBoard.items, ...created]) })
        setSelectedIds(new Set(created.map((c) => c.id)))
      }
    },
    [commit, localBoard, viewportCenter],
  )

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)

      // Presentation mode keyboard navigation
      if (presentingIdx !== null) {
        if (e.key === 'Escape') setPresentingIdx(null)
        else if (e.key === 'ArrowRight' || e.key === ' ') setPresentingIdx((i) => (i === null ? null : Math.min(frames.length - 1, i + 1)))
        else if (e.key === 'ArrowLeft') setPresentingIdx((i) => (i === null ? null : Math.max(0, i - 1)))
        return
      }

      const mod = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()

      if (mod && key === 'k') {
        e.preventDefault()
        setModal((m) => (m === 'command' ? 'none' : 'command'))
        return
      }
      if (mod && key === 'f') {
        e.preventDefault()
        setSidePanel('find')
        return
      }
      if (inInput) return

      if (e.key === 'Escape') {
        if (modal !== 'none') setModal('none')
        else if (liveEmbed) setLiveEmbed(null)
        else if (selectedIds.size) setSelectedIds(new Set())
        else setTool('select')
        return
      }

      if (mod && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) handleRedo()
        else handleUndo()
        return
      }
      if (mod && key === 'y') {
        e.preventDefault()
        handleRedo()
        return
      }
      if (mod && key === 'd') {
        e.preventDefault()
        handleDuplicate()
        return
      }
      if (mod && key === 'a') {
        e.preventDefault()
        setSelectedIds(new Set(localBoard.items.map((i) => i.id)))
        return
      }
      if (mod && key === 'g') {
        e.preventDefault()
        handleGroupToggle()
        return
      }
      if (mod && key === 'c' && !e.shiftKey && !e.altKey && selectedItems.length) {
        setClipboardItems(structuredClone(selectedItems))
        return
      }
      if (mod && key === 'v' && clipboardItems.length) {
        e.preventDefault()
        const center = viewportCenter()
        const clones = centerItemsAt(
          clipboardItems.map((it) => ({ ...structuredClone(it), id: boardUid(), locked: false })),
          center.x,
          center.y,
        )
        commit({ ...localBoard, items: inferParents([...localBoard.items, ...clones]) })
        setSelectedIds(new Set(clones.map((c) => c.id)))
        return
      }
      if (mod && e.shiftKey && key === 'c') {
        e.preventDefault()
        void handleCopyPng()
        return
      }
      if (mod && e.altKey && key === 'c' && selectedItems.length === 1) {
        e.preventDefault()
        setCopiedStyle(extractStyle(selectedItems[0]))
        toast.success('Style copied')
        return
      }
      if (mod && e.altKey && key === 'v' && copiedStyle && selectedIds.size) {
        e.preventDefault()
        commit({
          ...localBoard,
          items: localBoard.items.map((i) => (selectedIds.has(i.id) ? applyStyle(i, copiedStyle) : i)),
        })
        return
      }
      if (mod && key === '1') {
        e.preventDefault()
        handleFitBoard()
        return
      }
      if (mod && key === '0') {
        e.preventDefault()
        setCamera((c) => ({ ...c, zoom: 1 }))
        return
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.size) {
        e.preventDefault()
        if (mod) {
          commit({ ...localBoard, items: clearItemsContent(localBoard.items, selectedIds) })
        } else {
          handleDeleteSelected()
        }
        return
      }

      // Arrow keys: Alt+Arrow duplicates directionally; plain Arrow nudges selected items
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && selectedIds.size) {
        e.preventDefault()
        const box = boundsOf(selectedItems)
        if (e.altKey && box) {
          const gap = 24
          const dx = e.key === 'ArrowRight' ? box.w + gap : e.key === 'ArrowLeft' ? -(box.w + gap) : 0
          const dy = e.key === 'ArrowDown' ? box.h + gap : e.key === 'ArrowUp' ? -(box.h + gap) : 0
          handleDuplicate(dx, dy)
        } else {
          const step = e.shiftKey ? 16 : 4
          const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0
          const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0
          commit({
            ...localBoard,
            items: updateConnectors(
              localBoard.items.map((i) => (selectedIds.has(i.id) && !i.locked ? { ...i, x: i.x + dx, y: i.y + dy } : i)),
            ),
          })
        }
        return
      }

      // Single-letter tool shortcuts
      if (!mod && !e.altKey) {
        if (e.shiftKey && key === 'n') {
          e.preventDefault()
          setModal('bulk')
        } else if (key === 'v') setTool('select')
        else if (key === 'h') setTool('hand')
        else if (key === 'n') setTool('note')
        else if (key === 't') setTool('text')
        else if (key === 'r') setTool('rect')
        else if (key === 'o') setTool('ellipse')
        else if (key === 's') setTool('shape')
        else if (key === 'a') setTool('arrow')
        else if (key === 'p') setTool('pen')
        else if (key === 'e') setTool('eraser')
        else if (key === 'f') setTool('frame')
        else if (key === 'm') setShowMinimap((v) => !v)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    clipboardItems,
    commit,
    copiedStyle,
    frames.length,
    handleCopyPng,
    handleDeleteSelected,
    handleDuplicate,
    handleFitBoard,
    handleGroupToggle,
    handleRedo,
    handleUndo,
    liveEmbed,
    localBoard,
    modal,
    presentingIdx,
    selectedIds,
    selectedItems,
    viewportCenter,
  ])

  // Paste external text, URL, or clipboard image onto canvas
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'))
      if (files.length) {
        e.preventDefault()
        void insertImages(files)
        return
      }
      const txt = e.clipboardData?.getData('text/plain')?.trim()
      if (!txt) return
      const center = viewportCenter()
      const resolved = /^https?:\/\//i.test(txt) ? resolveUrlEmbed(txt) : null
      if (resolved) {
        e.preventDefault()
        const item = createBoardItem(resolved.canEmbed ? 'embed' : 'link', center.x - 160, center.y - 90, {
          url: resolved.canonicalUrl,
          text: resolved.title,
          provider: resolved.provider,
        })
        commit({ ...localBoard, items: inferParents([...localBoard.items, item]) })
        setSelectedIds(new Set([item.id]))
      } else if (txt.includes('\t') && txt.includes('\n')) {
        // Pasted spreadsheet rows -> editable board table
        e.preventDefault()
        const rows = txt.split(/\r?\n/).slice(0, 20).map((r) => r.split('\t').slice(0, 12))
        const item = createBoardItem('table', center.x - 180, center.y - 90, {
          cells: rows,
          w: Math.max(280, (rows[0]?.length ?? 3) * 110),
          h: Math.max(120, rows.length * 40),
        })
        commit({ ...localBoard, items: inferParents([...localBoard.items, item]) })
        setSelectedIds(new Set([item.id]))
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [commit, insertImages, localBoard, viewportCenter])

  const commandActions = useMemo<CommandAction[]>(() => {
    const c = viewportCenter()
    const base: CommandAction[] = [
      {
        id: 'add-note',
        label: 'Add sticky note',
        category: 'Create',
        shortcut: 'N',
        run: () => {
          const item = createBoardItem('note', c.x - 100, c.y - 90, { color: noteColor })
          commit({ ...localBoard, items: inferParents([...localBoard.items, item]) })
          setSelectedIds(new Set([item.id]))
        },
      },
      {
        id: 'add-task',
        label: 'Add task card',
        category: 'Create',
        run: () => {
          const item = createBoardItem('note', c.x - 100, c.y - 90, { color: NOTE_COLORS[2], text: 'New task', task: { status: 'todo' } })
          commit({ ...localBoard, items: inferParents([...localBoard.items, item]) })
          setSelectedIds(new Set([item.id]))
        },
      },
      {
        id: 'add-mind',
        label: 'Add mind map',
        category: 'Create',
        run: () => {
          const root = createBoardItem('mind', c.x - 100, c.y - 32, { text: 'Central idea' })
          commit({ ...localBoard, items: [...localBoard.items, root] })
          setSelectedIds(new Set([root.id]))
        },
      },
      {
        id: 'add-table',
        label: 'Add table',
        category: 'Create',
        run: () => {
          const tbl = createBoardItem('table', c.x - 180, c.y - 84)
          commit({ ...localBoard, items: [...localBoard.items, tbl] })
          setSelectedIds(new Set([tbl.id]))
        },
      },
      { id: 'bulk-notes', label: 'Bulk create sticky notes', category: 'Create', shortcut: 'Shift+N', run: () => setModal('bulk') },
      { id: 'open-templates', label: 'Open Template Library', category: 'Library', run: () => setModal('templates') },
      { id: 'open-components', label: 'Open Components Library', category: 'Library', run: () => setModal('components') },
      { id: 'open-stickers', label: 'Open Stickers Library', category: 'Library', run: () => setModal('stickers') },
      { id: 'open-link', label: 'Insert Link or Live Embed', category: 'Create', run: () => setModal('link') },
      { id: 'fit-board', label: 'Fit board to viewport', category: 'View', shortcut: 'Ctrl+1', run: handleFitBoard },
      { id: 'toggle-map', label: 'Toggle Minimap', category: 'View', shortcut: 'M', run: () => setShowMinimap((v) => !v) },
      { id: 'find', label: 'Find on board', category: 'Navigate', shortcut: 'Ctrl+F', run: () => setSidePanel('find') },
      { id: 'frames', label: 'Open Frames & Presentation', category: 'Navigate', run: () => setSidePanel('frames') },
      { id: 'tasks', label: 'Open Tasks & Timeline', category: 'Planning', run: () => setSidePanel('tasks') },
      { id: 'comments', label: 'Open Comments', category: 'Collaborate', run: () => setSidePanel('comments') },
      { id: 'facilitation', label: 'Open Facilitation (Timer, Voting, Polls)', category: 'Workshop', run: () => setSidePanel('facilitation') },
      { id: 'export', label: 'Export board / Version history', category: 'File', run: () => setModal('export') },
      { id: 'undo', label: 'Undo', category: 'Edit', shortcut: 'Ctrl+Z', run: handleUndo },
      { id: 'redo', label: 'Redo', category: 'Edit', shortcut: 'Ctrl+Y', run: handleRedo },
    ]
    for (const f of frames) {
      base.push({
        id: `jump-${f.id}`,
        label: `Go to frame: ${f.text || 'Frame'}`,
        category: 'Frames',
        run: () => focusRect(objectBounds(f)),
      })
    }
    return base
  }, [commit, focusRect, frames, handleFitBoard, handleRedo, handleUndo, localBoard, noteColor, viewportCenter])

  const saveCheckpoint = (name: string) => {
    const next: BoardCheckpoint[] = [
      { id: boardUid(), name, savedAt: Date.now(), board: structuredClone(localBoard) },
      ...checkpoints.slice(0, 19),
    ]
    setCheckpoints(next)
    try {
      localStorage.setItem(checkpointKey(boardName), JSON.stringify(next))
    } catch {
      // Ignore storage quota errors
    }
    toast.success(`Saved checkpoint "${name}"`)
  }

  const deleteCheckpoint = (id: string) => {
    const next = checkpoints.filter((c) => c.id !== id)
    setCheckpoints(next)
    try {
      localStorage.setItem(checkpointKey(boardName), JSON.stringify(next))
    } catch {
      // Ignore
    }
  }

  const handleInsertTemplate = (tpl: TemplateDef) => {
    const built = centerItemsAt(tpl.build(), viewportCenter().x, viewportCenter().y)
    commit({
      ...localBoard,
      items: updateConnectors(inferParents([...localBoard.items, ...built])),
      ...(tpl.statusSync ? { planning: { ...localBoard.planning, statusSync: true } } : {}),
    })
    setSelectedIds(new Set(built.map((i) => i.id)))
    const box = boundsOf(built)
    if (box) focusRect(box)
    toast.success(`Inserted "${tpl.name}"`)
  }

  const handleInsertComponent = (comp: ComponentBlockDef) => {
    const built = centerItemsAt(comp.build(), viewportCenter().x, viewportCenter().y)
    commit({ ...localBoard, items: updateConnectors(inferParents([...localBoard.items, ...built])) })
    setSelectedIds(new Set(built.map((i) => i.id)))
  }

  const handlePlaceTimeline = () => {
    const dated = localBoard.items.filter((i) => i.task && (i.task.startDate || i.task.dueDate))
    if (!dated.length) return
    const c = viewportCenter()
    const frameW = 760
    const frameH = Math.max(220, 90 + dated.length * 56)
    const fx = Math.round(c.x - frameW / 2)
    const fy = Math.round(c.y - frameH / 2)
    const frame = createBoardItem('frame', fx, fy, { w: frameW, h: frameH, text: 'Task Timeline' })
    const times = dated.flatMap((t) => [
      Date.parse(t.task?.startDate || t.task?.dueDate || ''),
      Date.parse(t.task?.dueDate || t.task?.startDate || ''),
    ]).filter(Number.isFinite)
    const minT = Math.min(...times)
    const maxT = Math.max(...times, minT + 86400_000)
    const span = Math.max(86400_000, maxT - minT)
    const bars = dated.map((t, idx) => {
      const s = Date.parse(t.task?.startDate || t.task?.dueDate || '')
      const e = Math.max(s + 86400_000, Date.parse(t.task?.dueDate || t.task?.startDate || ''))
      const bx = fx + 24 + ((s - minT) / span) * (frameW - 180)
      const bw = Math.max(120, ((e - s) / span) * (frameW - 180))
      return createBoardItem('rect', bx, fy + 48 + idx * 54, {
        w: Math.min(bw, frameW - 48),
        h: 40,
        text: `${t.text || 'Task'} (${t.task?.dueDate?.slice(5) ?? ''})`,
        color: t.task?.status === 'done' ? '#d9e9d2' : t.task?.status === 'blocked' ? '#f3d6c8' : '#dce5f7',
      })
    })
    commit({ ...localBoard, items: inferParents([...localBoard.items, frame, ...bars]) })
    focusRect(objectBounds(frame))
    toast.success('Timeline placed on board')
  }

  const timerPill = localBoard.timer && (localBoard.timer.running || localBoard.timer.remainingSec < localBoard.timer.durationSec)
    ? `${String(Math.floor(localBoard.timer.remainingSec / 60)).padStart(2, '0')}:${String(localBoard.timer.remainingSec % 60).padStart(2, '0')}`
    : null

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden bg-background" data-testid="whiteboard-root">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) void insertImages(Array.from(e.target.files))
          e.target.value = ''
        }}
      />

      {/* Top Whiteboard Action Bar */}
      <div className="flex flex-wrap items-center gap-1 border-b bg-card px-2 py-1 text-xs print:hidden">
        <button
          type="button"
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          disabled={!undoStack.length}
          onClick={handleUndo}
          className="flex size-7 items-center justify-center rounded-md hover:bg-muted disabled:opacity-35"
        >
          <Undo2 className="size-3.5" />
        </button>
        <button
          type="button"
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
          disabled={!redoStack.length}
          onClick={handleRedo}
          className="flex size-7 items-center justify-center rounded-md hover:bg-muted disabled:opacity-35"
        >
          <Redo2 className="size-3.5" />
        </button>

        <div className="mx-1 h-4 w-px bg-border" />

        <button
          type="button"
          onClick={() => setModal('templates')}
          className="flex h-7 items-center gap-1.5 rounded-md px-2 font-medium hover:bg-muted"
        >
          <LayoutTemplate className="size-3.5" /> Templates
        </button>
        <button
          type="button"
          onClick={() => setModal('command')}
          aria-label="Command palette"
          className="flex h-7 items-center gap-1.5 rounded-md px-2 hover:bg-muted"
        >
          <Command className="size-3.5" /> Commands
          <kbd className="hidden rounded border px-1 font-mono text-[10px] text-muted-foreground sm:inline">⌘K</kbd>
        </button>
        <button
          type="button"
          onClick={() => setSidePanel((p) => (p === 'find' ? 'none' : 'find'))}
          aria-label="Find on board"
          className={`flex h-7 items-center gap-1.5 rounded-md px-2 hover:bg-muted ${sidePanel === 'find' ? 'bg-muted font-medium' : ''}`}
        >
          <Search className="size-3.5" /> Find
        </button>

        <div className="ml-auto flex items-center gap-1">
          {timerPill && (
            <button
              type="button"
              onClick={() => setSidePanel('facilitation')}
              className="flex h-7 items-center gap-1 rounded-full bg-primary/15 px-2.5 font-mono text-xs font-semibold text-primary"
            >
              <Timer className="size-3.5" /> {timerPill}
            </button>
          )}
          <button
            type="button"
            onClick={() => setSidePanel((p) => (p === 'frames' ? 'none' : 'frames'))}
            className={`flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted ${sidePanel === 'frames' ? 'bg-muted font-medium' : ''}`}
          >
            <Layers className="size-3.5" /> Frames {frames.length > 0 ? `(${frames.length})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setSidePanel((p) => (p === 'tasks' ? 'none' : 'tasks'))}
            className={`flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted ${sidePanel === 'tasks' ? 'bg-muted font-medium' : ''}`}
          >
            <Calendar className="size-3.5" /> Tasks
          </button>
          <button
            type="button"
            onClick={() => setSidePanel((p) => (p === 'comments' ? 'none' : 'comments'))}
            className={`flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted ${sidePanel === 'comments' ? 'bg-muted font-medium' : ''}`}
          >
            <MessageSquare className="size-3.5" /> Comments
          </button>
          <button
            type="button"
            onClick={() => setSidePanel((p) => (p === 'facilitation' ? 'none' : 'facilitation'))}
            className={`flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted ${sidePanel === 'facilitation' ? 'bg-muted font-medium' : ''}`}
          >
            <Sparkles className="size-3.5" /> Facilitate
          </button>
          <button
            type="button"
            onClick={() => setModal('export')}
            aria-label="Export whiteboard"
            className="flex h-7 items-center gap-1 rounded-md border px-2 font-medium hover:bg-muted"
          >
            <Download className="size-3.5" /> Export
          </button>
        </div>
      </div>

      {/* Main Canvas + Side Panel Row */}
      <div className="relative flex min-h-[70svh] flex-1 overflow-hidden">
        <div className="relative flex flex-1 overflow-hidden">
          <ToolRail
            tool={tool}
            activeShapeKind={activeShapeKind}
            activeFrameFormat={activeFrameFormat}
            penColor={penColor}
            penWidth={penWidth}
            noteColor={noteColor}
            onSelectTool={setTool}
            onPickShape={setActiveShapeKind}
            onPickFrameFormat={setActiveFrameFormat}
            onPenColorChange={setPenColor}
            onPenWidthChange={setPenWidth}
            onNoteColorChange={setNoteColor}
            onUploadImage={() => imageInputRef.current?.click()}
            onOpenLinkModal={() => setModal('link')}
            onOpenBulkNotes={() => setModal('bulk')}
            onAddTaskCard={() => {
              const c = viewportCenter()
              const card = createBoardItem('note', c.x - 100, c.y - 90, {
                color: NOTE_COLORS[2],
                text: 'New task',
                task: { status: 'todo' },
              })
              commit({ ...localBoard, items: inferParents([...localBoard.items, card]) })
              setSelectedIds(new Set([card.id]))
            }}
            onOpenLibrary={(tab) => setModal(tab)}
          />

          <SelectionBar
            selected={selectedItems}
            tags={localBoard.tags ?? []}
            hasCopiedStyle={Boolean(copiedStyle)}
            votingActive={Boolean(localBoard.voting?.active)}
            onUpdateSelected={updateSelected}
            onConvertKind={(nextType) => updateSelected({ type: nextType, ...(nextType === 'text' ? { color: 'transparent' } : {}) })}
            onResizeFrameFormat={(formatId) => {
              const fmt = FRAME_FORMATS.find((f) => f.id === formatId)
              if (fmt) updateSelected({ w: fmt.w, h: fmt.h, frameFormat: fmt.id })
            }}
            onAlign={(mode: AlignMode) => commit({ ...localBoard, items: updateConnectors(alignItems(localBoard.items, selectedIds, mode)) })}
            onDistribute={(axis) => commit({ ...localBoard, items: updateConnectors(distributeItems(localBoard.items, selectedIds, axis)) })}
            onReorder={(action: LayerAction) => commit({ ...localBoard, items: reorderItems(localBoard.items, selectedIds, action) })}
            onGroupToggle={handleGroupToggle}
            onLockToggle={handleLockToggle}
            onDuplicate={() => handleDuplicate()}
            onDelete={handleDeleteSelected}
            onClearContent={() => commit({ ...localBoard, items: clearItemsContent(localBoard.items, selectedIds) })}
            onCopyStyle={() => {
              if (selectedItems.length) {
                setCopiedStyle(extractStyle(selectedItems[0]))
                toast.success('Style copied')
              }
            }}
            onPasteStyle={() => {
              if (!copiedStyle) return
              commit({
                ...localBoard,
                items: localBoard.items.map((i) => (selectedIds.has(i.id) ? applyStyle(i, copiedStyle) : i)),
              })
              setCopiedStyle(null)
            }}
            onReact={(key: ReactionKey) => {
              commit({
                ...localBoard,
                items: localBoard.items.map((i) => {
                  if (!selectedIds.has(i.id)) return i
                  const prev = i.reactions?.[key] ?? 0
                  return { ...i, reactions: { ...i.reactions, [key]: prev + 1 } }
                }),
              })
            }}
            onVote={() => {
              if (!localBoard.voting?.active) return
              const votes = { ...localBoard.voting.votes }
              for (const id of selectedIds) votes[id] = (votes[id] ?? 0) + 1
              commit({ ...localBoard, voting: { ...localBoard.voting, votes } })
            }}
            onToggleTask={() => {
              const hasTask = selectedItems.every((i) => i.task)
              commit({
                ...localBoard,
                items: localBoard.items.map((i) =>
                  selectedIds.has(i.id) ? { ...i, task: hasTask ? undefined : { status: 'todo' } } : i,
                ),
              })
              if (!hasTask) setSidePanel('tasks')
            }}
            onToggleTag={(tagId) => {
              commit({
                ...localBoard,
                items: localBoard.items.map((i) => {
                  if (!selectedIds.has(i.id)) return i
                  const current = new Set(i.tagIds ?? [])
                  if (current.has(tagId)) current.delete(tagId)
                  else current.add(tagId)
                  return { ...i, tagIds: Array.from(current) }
                }),
              })
            }}
            onCreateTag={(label, color) => {
              const tag = { id: boardUid(), label, color }
              commit({
                ...localBoard,
                tags: [...(localBoard.tags ?? []), tag],
                items: localBoard.items.map((i) =>
                  selectedIds.has(i.id) ? { ...i, tagIds: [...(i.tagIds ?? []), tag.id] } : i,
                ),
              })
            }}
            onCopyPng={() => void handleCopyPng()}
            onAddMindChild={() => {
              if (selectedItems.length !== 1 || selectedItems[0].type !== 'mind') return
              const parent = selectedItems[0]
              const child = createMindChild(localBoard.items, parent, boardUid())
              const rootId = findMindRoot(localBoard.items, parent.id)
              const laidOut = layoutMindTree([...localBoard.items, child], rootId)
              commit({ ...localBoard, items: laidOut })
              setSelectedIds(new Set([child.id]))
            }}
            onToggleMindCollapse={() => {
              if (selectedItems.length !== 1 || selectedItems[0].type !== 'mind') return
              const target = selectedItems[0]
              commit({
                ...localBoard,
                items: localBoard.items.map((i) =>
                  i.id === target.id && i.mind ? { ...i, mind: { ...i.mind, collapsed: !i.mind.collapsed } } : i,
                ),
              })
            }}
            onLayoutMind={() => {
              if (selectedItems.length !== 1 || selectedItems[0].type !== 'mind') return
              const rootId = findMindRoot(localBoard.items, selectedItems[0].id)
              commit({ ...localBoard, items: layoutMindTree(localBoard.items, rootId) })
            }}
            onRotate90={() => {
              if (selectedItems.length !== 1) return
              const cur = selectedItems[0].rotation ?? 0
              updateSelected({ rotation: (cur + 15) % 360 })
            }}
            onToggleImageOval={() => {
              if (selectedItems.length !== 1 || selectedItems[0].type !== 'image') return
              const prev = selectedItems[0].crop ?? { x: 0, y: 0, w: 1, h: 1 }
              updateSelected({ crop: { ...prev, oval: !prev.oval } })
            }}
            onOpenEmbed={(item) => setLiveEmbed(item)}
          />

          <CanvasView
            board={localBoard}
            camera={camera}
            tool={tool}
            selectedIds={selectedIds}
            highlightIds={highlightIds}
            activeShapeKind={activeShapeKind}
            activeFrameFormat={activeFrameFormat}
            penColor={penColor}
            penWidth={penWidth}
            noteColor={noteColor}
            showMinimap={showMinimap}
            liveEmbed={liveEmbed}
            dark={dark}
            onCameraChange={setCamera}
            onSelectIds={setSelectedIds}
            onSelectTool={setTool}
            onCommitBoard={commit}
            onLiveChangeItems={(items) => setLocalBoard((cur) => ({ ...cur, items }))}
            onOpenEmbed={setLiveEmbed}
            onAddCommentAt={(x, y, itemId) => {
              const text = window.prompt('Add a comment')
              if (!text?.trim()) return
              const c = { id: boardUid(), x, y, itemId, author: 'Me', text: text.trim(), createdAt: Date.now() }
              commit({ ...localBoard, comments: [...(localBoard.comments ?? []), c] })
              setSidePanel('comments')
            }}
            onSelectComment={() => setSidePanel('comments')}
            onToggleGrid={() => {
              const order: GridStyle[] = ['dots', 'lines', 'none']
              const next = order[(order.indexOf(localBoard.grid ?? 'dots') + 1) % order.length]
              commit({ ...localBoard, grid: next })
            }}
            onToggleSnap={() => commit({ ...localBoard, snapToGrid: !localBoard.snapToGrid })}
            onToggleMinimap={() => setShowMinimap((v) => !v)}
            onFitBoard={handleFitBoard}
            onContextAction={(action, worldPt) => {
              if (action === 'duplicate') handleDuplicate()
              else if (action === 'delete') handleDeleteSelected()
              else if (action === 'group') handleGroupToggle()
              else if (action === 'lock') handleLockToggle()
              else if (action === 'front' || action === 'back') {
                commit({ ...localBoard, items: reorderItems(localBoard.items, selectedIds, action) })
              } else if (action === 'copy-style' && selectedItems.length) {
                setCopiedStyle(extractStyle(selectedItems[0]))
              } else if (action === 'paste-style' && copiedStyle) {
                commit({ ...localBoard, items: localBoard.items.map((i) => (selectedIds.has(i.id) ? applyStyle(i, copiedStyle) : i)) })
              } else if (action === 'copy-png') {
                void handleCopyPng()
              } else if (action === 'select-all') {
                setSelectedIds(new Set(localBoard.items.map((i) => i.id)))
              } else if (action === 'fit') {
                handleFitBoard()
              } else if (action === 'add-note') {
                const note = createBoardItem('note', worldPt.x - 100, worldPt.y - 90, { color: noteColor })
                commit({ ...localBoard, items: inferParents([...localBoard.items, note]) })
                setSelectedIds(new Set([note.id]))
              }
            }}
            onDropFiles={(files, worldPt) => void insertImages(Array.from(files), worldPt)}
          />
        </div>

        {/* Right Side Panels */}
        {sidePanel === 'find' && (
          <FindPanel
            board={localBoard}
            query={findQuery}
            typeFilter={findType}
            onQueryChange={setFindQuery}
            onTypeFilterChange={setFindType}
            onFocusItem={(it) => {
              setSelectedIds(new Set([it.id]))
              focusRect(objectBounds(it))
            }}
            onClose={() => setSidePanel('none')}
          />
        )}

        {sidePanel === 'frames' && (
          <FramesPanel
            board={localBoard}
            onFocusFrame={(frame) => {
              setSelectedIds(new Set([frame.id]))
              focusRect(objectBounds(frame))
            }}
            onAddNextSlide={() => {
              const last = frames[frames.length - 1]
              const spot = last ? nextSlideSpot(localBoard.items, last) : { x: 80, y: 80 }
              const nextFrame = createBoardItem('frame', spot.x, spot.y, {
                w: last?.w ?? 960,
                h: last?.h ?? 540,
                text: `Slide ${frames.length + 1}`,
                frameFormat: last?.frameFormat ?? '16:9',
              })
              commit({ ...localBoard, items: [...localBoard.items, nextFrame] })
              setSelectedIds(new Set([nextFrame.id]))
              focusRect(objectBounds(nextFrame))
            }}
            onMoveFrameOrder={(frameId, dir) => {
              const frameIds = frames.map((f) => f.id)
              const pos = frameIds.indexOf(frameId)
              const swapPos = pos + dir
              if (pos < 0 || swapPos < 0 || swapPos >= frameIds.length) return
              const a = localBoard.items.findIndex((i) => i.id === frameIds[pos])
              const b = localBoard.items.findIndex((i) => i.id === frameIds[swapPos])
              const next = [...localBoard.items]
              ;[next[a], next[b]] = [next[b], next[a]]
              commit({ ...localBoard, items: next })
            }}
            onToggleStaged={(frameId) =>
              commit({
                ...localBoard,
                items: localBoard.items.map((i) => (i.id === frameId ? { ...i, staged: !i.staged } : i)),
              })
            }
            onStartPresentation={(idx = 0) => {
              if (!frames.length) return
              setPresentingIdx(idx)
              focusRect(objectBounds(frames[idx]), 24)
            }}
            onClose={() => setSidePanel('none')}
          />
        )}

        {sidePanel === 'tasks' && (
          <TasksPanel
            board={localBoard}
            selectedItems={selectedItems}
            onUpdateItemTask={(itemId, patch) => {
              commit({
                ...localBoard,
                items: localBoard.items.map((i) =>
                  i.id === itemId && i.task ? { ...i, task: { ...i.task, ...patch } } : i,
                ),
              })
            }}
            onToggleStatusSync={() => {
              const nextSync = !localBoard.planning?.statusSync
              const nextItems = nextSync ? applyKanbanStatusSync(inferParents(localBoard.items)) : localBoard.items
              commit({ ...localBoard, planning: { ...localBoard.planning, statusSync: nextSync }, items: nextItems })
            }}
            onFocusItem={(it) => {
              setSelectedIds(new Set([it.id]))
              focusRect(objectBounds(it))
            }}
            onPlaceTimeline={handlePlaceTimeline}
            onExportCsv={() => {
              const csv = exportBoardToCsv(localBoard)
              triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${boardName}-tasks.csv`)
            }}
            onClose={() => setSidePanel('none')}
          />
        )}

        {sidePanel === 'comments' && (
          <CommentsPanel
            comments={localBoard.comments ?? []}
            onAddComment={(text, author) => {
              const c = viewportCenter()
              const created = { id: boardUid(), x: c.x, y: c.y, author, text, createdAt: Date.now() }
              commit({ ...localBoard, comments: [...(localBoard.comments ?? []), created] })
            }}
            onReply={(commentId, text, author) => {
              commit({
                ...localBoard,
                comments: (localBoard.comments ?? []).map((c) =>
                  c.id === commentId
                    ? { ...c, replies: [...(c.replies ?? []), { id: boardUid(), author, text, createdAt: Date.now() }] }
                    : c,
                ),
              })
            }}
            onToggleResolve={(commentId) => {
              commit({
                ...localBoard,
                comments: (localBoard.comments ?? []).map((c) =>
                  c.id === commentId ? { ...c, resolved: !c.resolved } : c,
                ),
              })
            }}
            onDeleteComment={(commentId) => {
              commit({
                ...localBoard,
                comments: (localBoard.comments ?? []).filter((c) => c.id !== commentId),
              })
            }}
            onFocusComment={(c) => focusRect({ x: c.x - 120, y: c.y - 80, w: 240, h: 160 })}
            onClose={() => setSidePanel('none')}
          />
        )}

        {sidePanel === 'facilitation' && (
          <FacilitationPanel
            board={localBoard}
            onUpdateTimer={(timer) => commit({ ...localBoard, timer })}
            onUpdateVoting={(voting) => commit({ ...localBoard, voting })}
            onSelectTopVoted={() => {
              if (!localBoard.voting) return
              const entries = Object.entries(localBoard.voting.votes).filter(([, v]) => v > 0)
              if (!entries.length) return
              const max = Math.max(...entries.map(([, v]) => v))
              setSelectedIds(new Set(entries.filter(([, v]) => v === max).map(([k]) => k)))
            }}
            onAddPoll={(poll) => commit({ ...localBoard, polls: [poll, ...(localBoard.polls ?? [])] })}
            onVotePoll={(pollId, optionId) => {
              commit({
                ...localBoard,
                polls: (localBoard.polls ?? []).map((p) =>
                  p.id === pollId
                    ? { ...p, options: p.options.map((o) => (o.id === optionId ? { ...o, votes: o.votes + 1 } : o)) }
                    : p,
                ),
              })
            }}
            onTogglePollClosed={(pollId) => {
              commit({
                ...localBoard,
                polls: (localBoard.polls ?? []).map((p) => (p.id === pollId ? { ...p, closed: !p.closed } : p)),
              })
            }}
            onTogglePrivateMode={() => commit({ ...localBoard, privateMode: !localBoard.privateMode })}
            onRevealAllNotes={() =>
              commit({
                ...localBoard,
                privateMode: false,
                items: localBoard.items.map((i) => (i.hidden ? { ...i, hidden: undefined } : i)),
              })
            }
            onToggleShowAuthors={() => commit({ ...localBoard, showAuthors: !localBoard.showAuthors })}
            onClose={() => setSidePanel('none')}
          />
        )}
      </div>

      {/* Presentation Mode Bar */}
      {presentingIdx !== null && frames[presentingIdx] && (
        <div
          role="region"
          aria-label="Presentation controls"
          className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-card/95 px-4 py-2 text-xs shadow-2xl backdrop-blur"
        >
          <button
            type="button"
            disabled={presentingIdx === 0}
            onClick={() => {
              const next = Math.max(0, presentingIdx - 1)
              setPresentingIdx(next)
              focusRect(objectBounds(frames[next]), 24)
            }}
            className="rounded-full p-1.5 hover:bg-muted disabled:opacity-35"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="font-semibold">
            Slide {presentingIdx + 1} / {frames.length}: {frames[presentingIdx].text || 'Frame'}
          </span>
          <button
            type="button"
            disabled={presentingIdx >= frames.length - 1}
            onClick={() => {
              const next = Math.min(frames.length - 1, presentingIdx + 1)
              setPresentingIdx(next)
              focusRect(objectBounds(frames[next]), 24)
            }}
            className="rounded-full p-1.5 hover:bg-muted disabled:opacity-35"
          >
            <ChevronRight className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Exit presentation"
            onClick={() => setPresentingIdx(null)}
            className="ml-2 flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 font-medium hover:bg-muted/80"
          >
            <X className="size-3.5" /> Exit
          </button>
        </div>
      )}

      {/* Modals */}
      {(modal === 'templates' || modal === 'components' || modal === 'stickers') && (
        <LibraryModal
          initialTab={modal}
          onInsertTemplate={handleInsertTemplate}
          onInsertComponent={handleInsertComponent}
          onInsertSticker={(emoji) => {
            const c = viewportCenter()
            const item = createBoardItem('text', c.x - 40, c.y - 40, {
              w: 84,
              h: 84,
              text: emoji,
              fontSize: 54,
              textAlign: 'center',
              verticalAlign: 'middle',
            })
            commit({ ...localBoard, items: [...localBoard.items, item] })
            setSelectedIds(new Set([item.id]))
          }}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'command' && (
        <CommandPaletteModal actions={commandActions} onClose={() => setModal('none')} />
      )}

      {modal === 'export' && (
        <ExportAndHistoryModal
          checkpoints={checkpoints}
          onExportPng={() => {
            const canvas = renderBoardToCanvas(localBoard, { dark })
            canvas.toBlob((blob) => {
              if (blob) triggerDownload(blob, `${boardName}.png`)
            }, 'image/png')
          }}
          onExportJpeg={() => {
            const canvas = renderBoardToCanvas(localBoard, { dark })
            canvas.toBlob((blob) => {
              if (blob) triggerDownload(blob, `${boardName}.jpg`)
            }, 'image/jpeg', 0.92)
          }}
          onExportSvg={() => {
            const svg = exportBoardToSvg(localBoard)
            triggerDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${boardName}.svg`)
          }}
          onExportJson={() => {
            const json = serializeWhiteboard(localBoard)
            triggerDownload(new Blob([json], { type: 'application/json' }), `${boardName}.whiteboard.json`)
          }}
          onExportCsv={() => {
            const csv = exportBoardToCsv(localBoard)
            triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${boardName}.csv`)
          }}
          onImportJson={(file) => {
            void file.text().then((txt) => {
              const parsed = normalizeWhiteboard(txt)
              commit(parsed)
              toast.success(`Imported ${file.name}`)
            })
          }}
          onSaveCheckpoint={saveCheckpoint}
          onRestoreCheckpoint={(cp) => {
            commit(structuredClone(cp.board))
            toast.success(`Restored "${cp.name}"`)
          }}
          onDeleteCheckpoint={deleteCheckpoint}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'bulk' && (
        <BulkNotesModal
          onCreate={(lines, color, columns) => {
            const c = viewportCenter()
            const notes = centerItemsAt(createBulkNotes(lines, 0, 0, color, columns), c.x, c.y)
            commit({ ...localBoard, items: inferParents([...localBoard.items, ...notes]) })
            setSelectedIds(new Set(notes.map((n) => n.id)))
          }}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'link' && (
        <LinkEmbedModal
          onInsert={(mode, url, title, provider) => {
            const c = viewportCenter()
            const item = createBoardItem(mode, c.x - 160, c.y - 90, { url, text: title, provider })
            commit({ ...localBoard, items: inferParents([...localBoard.items, item]) })
            setSelectedIds(new Set([item.id]))
          }}
          onClose={() => setModal('none')}
        />
      )}
    </div>
  )
}

export default Whiteboard
