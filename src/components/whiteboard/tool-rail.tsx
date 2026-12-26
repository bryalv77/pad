import {
  ArrowUpRight,
  CheckSquare,
  Circle,
  Eraser,
  Frame,
  GitBranch,
  Hand,
  ImagePlus,
  LayoutGrid,
  LayoutTemplate,
  Link2,
  MousePointer2,
  Pen,
  Plus,
  Shapes,
  Smile,
  Square,
  StickyNote,
  Table2,
  Type,
} from 'lucide-react'
import { useState } from 'react'
import { SHAPE_CATEGORIES, searchShapes, type ShapeCategory } from '@/lib/whiteboard/shapes'
import {
  FRAME_FORMATS,
  NOTE_COLORS,
  PEN_COLORS,
  type ToolKind,
} from '@/lib/whiteboard/types'

interface Props {
  tool: ToolKind
  activeShapeKind: string
  activeFrameFormat: string
  penColor: string
  penWidth: number
  noteColor: string
  onSelectTool: (tool: ToolKind) => void
  onPickShape: (shapeId: string) => void
  onPickFrameFormat: (formatId: string) => void
  onPenColorChange: (color: string) => void
  onPenWidthChange: (width: number) => void
  onNoteColorChange: (color: string) => void
  onUploadImage: () => void
  onOpenLinkModal: () => void
  onOpenBulkNotes: () => void
  onAddTaskCard: () => void
  onOpenLibrary: (tab: 'templates' | 'components' | 'stickers') => void
}

function RailButton({
  label,
  shortcut,
  active,
  onClick,
  children,
}: {
  label: string
  shortcut?: string
  active?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={shortcut ? `${label} (${shortcut})` : label}
      onClick={onClick}
      className={`relative flex size-9 items-center justify-center rounded-lg transition-colors ${
        active
          ? 'bg-primary text-primary-foreground shadow-xs'
          : 'text-foreground/80 hover:bg-muted hover:text-foreground'
      }`}
    >
      {children}
    </button>
  )
}

export function ToolRail({
  tool,
  activeShapeKind,
  activeFrameFormat,
  penColor,
  penWidth,
  noteColor,
  onSelectTool,
  onPickShape,
  onPickFrameFormat,
  onPenColorChange,
  onPenWidthChange,
  onNoteColorChange,
  onUploadImage,
  onOpenLinkModal,
  onOpenBulkNotes,
  onAddTaskCard,
  onOpenLibrary,
}: Props) {
  const [popover, setPopover] = useState<'none' | 'shapes' | 'pen' | 'frame' | 'note' | 'more'>('none')
  const [shapeQuery, setShapeQuery] = useState('')
  const [shapeCat, setShapeCat] = useState<ShapeCategory | ''>('')

  const filteredShapes = searchShapes(shapeQuery, shapeCat)

  const toggle = (name: typeof popover) => setPopover((p) => (p === name ? 'none' : name))

  return (
    <aside
      aria-label="Whiteboard tools"
      className="pointer-events-auto absolute top-3 left-3 z-20 flex flex-col items-center gap-1 rounded-xl border bg-card/95 p-1.5 shadow-md backdrop-blur"
    >
      <RailButton label="Select" shortcut="V" active={tool === 'select'} onClick={() => { onSelectTool('select'); setPopover('none') }}>
        <MousePointer2 className="size-4" />
      </RailButton>
      <RailButton label="Hand / Pan" shortcut="H" active={tool === 'hand'} onClick={() => { onSelectTool('hand'); setPopover('none') }}>
        <Hand className="size-4" />
      </RailButton>

      <div className="my-0.5 h-px w-6 bg-border" />

      <RailButton
        label="Sticky note"
        shortcut="N"
        active={tool === 'note'}
        onClick={() => {
          onSelectTool('note')
          toggle('note')
        }}
      >
        <StickyNote className="size-4" />
      </RailButton>
      <RailButton label="Text" shortcut="T" active={tool === 'text'} onClick={() => { onSelectTool('text'); setPopover('none') }}>
        <Type className="size-4" />
      </RailButton>
      <RailButton
        label="Shapes library"
        shortcut="S"
        active={tool === 'rect' || tool === 'ellipse' || tool === 'shape'}
        onClick={() => toggle('shapes')}
      >
        <Shapes className="size-4" />
      </RailButton>
      <RailButton label="Connector / Arrow" shortcut="A" active={tool === 'arrow'} onClick={() => { onSelectTool('arrow'); setPopover('none') }}>
        <ArrowUpRight className="size-4" />
      </RailButton>
      <RailButton
        label="Pen"
        shortcut="P"
        active={tool === 'pen'}
        onClick={() => {
          onSelectTool('pen')
          toggle('pen')
        }}
      >
        <Pen className="size-4" />
      </RailButton>
      <RailButton label="Eraser" shortcut="E" active={tool === 'eraser'} onClick={() => { onSelectTool('eraser'); setPopover('none') }}>
        <Eraser className="size-4" />
      </RailButton>
      <RailButton
        label="Frame"
        shortcut="F"
        active={tool === 'frame'}
        onClick={() => {
          onSelectTool('frame')
          toggle('frame')
        }}
      >
        <Frame className="size-4" />
      </RailButton>
      <RailButton label="Mind map" active={tool === 'mind'} onClick={() => { onSelectTool('mind'); setPopover('none') }}>
        <GitBranch className="size-4" />
      </RailButton>

      <div className="my-0.5 h-px w-6 bg-border" />

      <RailButton label="Add content" active={popover === 'more'} onClick={() => toggle('more')}>
        <Plus className="size-4" />
      </RailButton>
      <RailButton label="Templates" onClick={() => { setPopover('none'); onOpenLibrary('templates') }}>
        <LayoutTemplate className="size-4" />
      </RailButton>

      {/* Sticky note color popover */}
      {popover === 'note' && (
        <div className="absolute top-20 left-13 w-48 rounded-xl border bg-popover p-2.5 shadow-lg">
          <div className="mb-1.5 text-xs font-medium text-muted-foreground">Note color</div>
          <div className="flex flex-wrap gap-1.5">
            {NOTE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Sticky color ${c}`}
                onClick={() => {
                  onNoteColorChange(c)
                  onSelectTool('note')
                  setPopover('none')
                }}
                className={`size-6 rounded-md border ${noteColor === c ? 'ring-2 ring-primary ring-offset-1' : 'border-border'}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setPopover('none')
              onOpenBulkNotes()
            }}
            className="mt-2.5 w-full rounded-md border px-2 py-1 text-xs font-medium hover:bg-muted"
          >
            Bulk create notes (Shift+N)
          </button>
        </div>
      )}

      {/* Pen options popover */}
      {popover === 'pen' && (
        <div className="absolute top-44 left-13 w-52 rounded-xl border bg-popover p-2.5 shadow-lg">
          <div className="mb-1.5 text-xs font-medium text-muted-foreground">Ink color</div>
          <div className="flex flex-wrap gap-1.5">
            {PEN_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Pen color ${c}`}
                onClick={() => onPenColorChange(c)}
                className={`size-6 rounded-full border ${penColor === c ? 'ring-2 ring-primary ring-offset-1' : 'border-border'}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <div className="mt-2.5 mb-1 text-xs font-medium text-muted-foreground">Thickness ({penWidth}px)</div>
          <div className="flex items-center gap-1.5">
            {[2, 3, 5, 8].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => onPenWidthChange(w)}
                className={`flex h-7 flex-1 items-center justify-center rounded border text-xs ${
                  penWidth === w ? 'border-primary bg-primary/10 font-medium' : 'hover:bg-muted'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Frame presets popover */}
      {popover === 'frame' && (
        <div className="absolute top-56 left-13 w-48 rounded-xl border bg-popover p-2 shadow-lg">
          <div className="mb-1.5 px-1 text-xs font-medium text-muted-foreground">Frame format</div>
          <div className="flex flex-col gap-0.5">
            {FRAME_FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  onPickFrameFormat(f.id)
                  onSelectTool('frame')
                  setPopover('none')
                }}
                className={`flex items-center justify-between rounded-md px-2 py-1 text-xs hover:bg-muted ${
                  activeFrameFormat === f.id ? 'bg-muted font-medium' : ''
                }`}
              >
                <span>{f.name}</span>
                <span className="text-[10px] text-muted-foreground">{f.w}×{f.h}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Shapes library popover */}
      {popover === 'shapes' && (
        <div
          role="dialog"
          aria-label="Shape library"
          className="absolute top-24 left-13 w-80 rounded-xl border bg-popover p-3 shadow-xl"
        >
          <div className="mb-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => { onSelectTool('rect'); setPopover('none') }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md border py-1.5 text-xs font-medium hover:bg-muted ${tool === 'rect' ? 'border-primary bg-primary/10' : ''}`}
            >
              <Square className="size-3.5" /> Rectangle (R)
            </button>
            <button
              type="button"
              onClick={() => { onSelectTool('ellipse'); setPopover('none') }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md border py-1.5 text-xs font-medium hover:bg-muted ${tool === 'ellipse' ? 'border-primary bg-primary/10' : ''}`}
            >
              <Circle className="size-3.5" /> Ellipse (O)
            </button>
          </div>
          <input
            type="search"
            value={shapeQuery}
            onChange={(e) => setShapeQuery(e.target.value)}
            placeholder="Search shapes (BPMN, UML, cloud, wireframe...)"
            aria-label="Search shapes"
            className="mb-2 h-8 w-full rounded-md border bg-background px-2.5 text-xs outline-none focus:border-ring"
          />
          <div className="mb-2 flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setShapeCat('')}
              className={`rounded-full px-2 py-0.5 text-[11px] ${shapeCat === '' ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/80'}`}
            >
              All
            </button>
            {SHAPE_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setShapeCat(c.id)}
                className={`rounded-full px-2 py-0.5 text-[11px] ${shapeCat === c.id ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/80'}`}
              >
                {c.name}
              </button>
            ))}
          </div>
          <div className="grid max-h-60 grid-cols-4 gap-1.5 overflow-y-auto pr-0.5">
            {filteredShapes.map((spec) => (
              <button
                key={spec.id}
                type="button"
                title={spec.name}
                aria-label={spec.name}
                onClick={() => {
                  onPickShape(spec.id)
                  onSelectTool('shape')
                  setPopover('none')
                }}
                className={`flex flex-col items-center gap-1 rounded-lg border p-1.5 text-center hover:bg-muted ${
                  tool === 'shape' && activeShapeKind === spec.id ? 'border-primary bg-primary/10' : 'border-transparent'
                }`}
              >
                <svg
                  viewBox="-4 -4 56 44"
                  className="h-8 w-10"
                  dangerouslySetInnerHTML={{
                    __html: spec.svg(48, 36, '#e2e8f0', '#475569', 1.8, ''),
                  }}
                />
                <span className="line-clamp-1 text-[10px] leading-tight text-muted-foreground">{spec.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Add content tiles popover */}
      {popover === 'more' && (
        <div
          role="dialog"
          aria-label="Add content"
          className="absolute bottom-2 left-13 w-64 rounded-xl border bg-popover p-2.5 shadow-xl"
        >
          <div className="mb-2 px-1 text-xs font-medium text-muted-foreground">Add to board</div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => { onSelectTool('table'); setPopover('none') }}
              className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs hover:bg-muted"
            >
              <Table2 className="size-4 text-primary" /> Table
            </button>
            <button
              type="button"
              onClick={() => { setPopover('none'); onUploadImage() }}
              className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs hover:bg-muted"
            >
              <ImagePlus className="size-4 text-primary" /> Image
            </button>
            <button
              type="button"
              onClick={() => { setPopover('none'); onOpenLinkModal() }}
              className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs hover:bg-muted"
            >
              <Link2 className="size-4 text-primary" /> Link / Embed
            </button>
            <button
              type="button"
              onClick={() => { setPopover('none'); onAddTaskCard() }}
              className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs hover:bg-muted"
            >
              <CheckSquare className="size-4 text-primary" /> Task card
            </button>
            <button
              type="button"
              onClick={() => { setPopover('none'); onOpenBulkNotes() }}
              className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs hover:bg-muted"
            >
              <StickyNote className="size-4 text-primary" /> Bulk notes
            </button>
            <button
              type="button"
              onClick={() => { setPopover('none'); onOpenLibrary('components') }}
              className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs hover:bg-muted"
            >
              <LayoutGrid className="size-4 text-primary" /> Components
            </button>
            <button
              type="button"
              onClick={() => { setPopover('none'); onOpenLibrary('stickers') }}
              className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs hover:bg-muted"
            >
              <Smile className="size-4 text-primary" /> Stickers
            </button>
            <button
              type="button"
              onClick={() => { setPopover('none'); onOpenLibrary('templates') }}
              className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs hover:bg-muted"
            >
              <LayoutTemplate className="size-4 text-primary" /> Templates
            </button>
          </div>
        </div>
      )}
    </aside>
  )
}
