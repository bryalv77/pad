import {
  AlignCenter,
  AlignHorizontalDistributeCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalDistributeCenter,
  ArrowDownToLine,
  ArrowUpToLine,
  Bold,
  Camera,
  CheckSquare,
  Copy,
  Crop,
  Eraser,
  ExternalLink,
  GitBranch,
  Group,
  Italic,
  Lock,
  Paintbrush,
  RotateCw,
  SmilePlus,
  Strikethrough,
  Tag,
  ThumbsUp,
  Trash2,
  Underline,
  Ungroup,
  Unlock,
} from 'lucide-react'
import { useState } from 'react'
import { CAP_CHOICES } from '@/lib/whiteboard/connectors'
import type { AlignMode, LayerAction } from '@/lib/whiteboard/geometry'
import {
  BOARD_FONTS,
  FRAME_FORMATS,
  NOTE_COLORS,
  PEN_COLORS,
  REACTIONS,
  SHAPE_COLORS,
  TAG_COLORS,
  type BoardFontFamily,
  type BoardItem,
  type BoardTag,
  type CapKind,
  type LineRouteType,
  type ReactionKey,
  type StrokeStyle,
  type VerticalAlign,
} from '@/lib/whiteboard/types'

interface Props {
  selected: BoardItem[]
  tags: BoardTag[]
  hasCopiedStyle: boolean
  votingActive: boolean
  onUpdateSelected: (patch: Partial<BoardItem>) => void
  onConvertKind: (nextType: 'note' | 'rect' | 'ellipse' | 'text') => void
  onResizeFrameFormat: (formatId: string) => void
  onAlign: (mode: AlignMode) => void
  onDistribute: (axis: 'horizontal' | 'vertical') => void
  onReorder: (action: LayerAction) => void
  onGroupToggle: () => void
  onLockToggle: () => void
  onDuplicate: () => void
  onDelete: () => void
  onClearContent: () => void
  onCopyStyle: () => void
  onPasteStyle: () => void
  onReact: (key: ReactionKey) => void
  onVote: () => void
  onToggleTask: () => void
  onToggleTag: (tagId: string) => void
  onCreateTag: (label: string, color: string) => void
  onCopyPng: () => void
  onAddMindChild: () => void
  onToggleMindCollapse: () => void
  onLayoutMind: () => void
  onRotate90: () => void
  onToggleImageOval: () => void
  onOpenEmbed?: (item: BoardItem) => void
}

export function SelectionBar({
  selected,
  tags,
  hasCopiedStyle,
  votingActive,
  onUpdateSelected,
  onConvertKind,
  onResizeFrameFormat,
  onAlign,
  onDistribute,
  onReorder,
  onGroupToggle,
  onLockToggle,
  onDuplicate,
  onDelete,
  onClearContent,
  onCopyStyle,
  onPasteStyle,
  onReact,
  onVote,
  onToggleTask,
  onToggleTag,
  onCreateTag,
  onCopyPng,
  onAddMindChild,
  onToggleMindCollapse,
  onLayoutMind,
  onRotate90,
  onToggleImageOval,
  onOpenEmbed,
}: Props) {
  const [menu, setMenu] = useState<'none' | 'color' | 'border' | 'arrange' | 'react' | 'tags'>('none')
  const [newTagLabel, setNewTagLabel] = useState('')
  const [newTagColor, setNewTagColor] = useState<string>(TAG_COLORS[0])

  if (!selected.length) return null
  const first = selected[0]
  const isSingle = selected.length === 1
  const allLocked = selected.every((i) => i.locked)
  const hasGroup = selected.some((i) => i.groupId)
  const isArrow = selected.every((i) => i.type === 'arrow')
  const isTextLike = selected.every((i) => ['note', 'text', 'rect', 'ellipse', 'shape', 'mind'].includes(i.type))
  const isShapeLike = selected.every((i) => ['rect', 'ellipse', 'shape', 'frame'].includes(i.type))
  const isFrame = isSingle && first.type === 'frame'
  const isMind = isSingle && first.type === 'mind'
  const isImage = isSingle && first.type === 'image'
  const isLinkOrEmbed = isSingle && (first.type === 'link' || first.type === 'embed')

  const palette = isArrow || first.type === 'pen' ? PEN_COLORS : first.type === 'note' ? NOTE_COLORS : SHAPE_COLORS
  const toggleMenu = (m: typeof menu) => setMenu((cur) => (cur === m ? 'none' : m))

  return (
    <div
      role="toolbar"
      aria-label="Selection formatting"
      className="pointer-events-auto absolute top-3 left-1/2 z-20 flex max-w-[calc(100%-5rem)] -translate-x-1/2 flex-wrap items-center gap-1 rounded-xl border bg-card/95 px-2 py-1.5 shadow-lg backdrop-blur"
    >
      {/* Fill / Ink Color */}
      {!isImage && (
        <div className="relative">
          <button
            type="button"
            title="Color"
            aria-label="Object color"
            onClick={() => toggleMenu('color')}
            className="flex h-7 items-center gap-1 rounded-md px-1.5 text-xs hover:bg-muted"
          >
            <span
              className="size-4 rounded-full border border-border"
              style={{ backgroundColor: first.color === 'transparent' ? '#ffffff' : first.color }}
            />
          </button>
          {menu === 'color' && (
            <div className="absolute top-9 left-0 z-30 flex w-44 flex-wrap gap-1.5 rounded-lg border bg-popover p-2 shadow-lg">
              {palette.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Color ${c}`}
                  onClick={() => { onUpdateSelected({ color: c }); setMenu('none') }}
                  className="size-6 rounded-full border border-border"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Border style & width */}
      {(isShapeLike || isArrow) && (
        <div className="relative">
          <button
            type="button"
            title="Border & stroke"
            aria-label="Border style"
            onClick={() => toggleMenu('border')}
            className="h-7 rounded-md px-2 text-xs hover:bg-muted"
          >
            Border
          </button>
          {menu === 'border' && (
            <div className="absolute top-9 left-0 z-30 w-52 space-y-2 rounded-lg border bg-popover p-2.5 shadow-lg">
              <div className="flex gap-1">
                {(['solid', 'dashed', 'dotted'] as StrokeStyle[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onUpdateSelected({ strokeStyle: st })}
                    className={`flex-1 rounded border px-1.5 py-1 text-[11px] capitalize ${
                      (first.strokeStyle ?? 'solid') === st ? 'border-primary bg-primary/10' : 'hover:bg-muted'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 5].map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onUpdateSelected({ strokeWidth: w })}
                    className={`flex-1 rounded border py-1 text-[11px] ${
                      (first.strokeWidth ?? 2) === w ? 'border-primary bg-primary/10' : 'hover:bg-muted'
                    }`}
                  >
                    {w}px
                  </button>
                ))}
              </div>
              {isShapeLike && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {PEN_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Stroke ${c}`}
                      onClick={() => onUpdateSelected({ strokeColor: c })}
                      className="size-5 rounded-full border"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Connector routing, caps & task dependency */}
      {isArrow && (
        <>
          <select
            aria-label="Line path"
            value={first.lineType ?? 'straight'}
            onChange={(e) => onUpdateSelected({ lineType: e.target.value as LineRouteType })}
            className="h-7 rounded-md border bg-background px-1.5 text-xs"
          >
            <option value="straight">Straight</option>
            <option value="elbow">Elbow</option>
            <option value="curved">Curved</option>
          </select>
          <select
            aria-label="Start cap"
            value={first.startCap ?? 'none'}
            onChange={(e) => onUpdateSelected({ startCap: e.target.value as CapKind })}
            className="h-7 rounded-md border bg-background px-1.5 text-xs"
          >
            {CAP_CHOICES.map((c) => (
              <option key={c.kind} value={c.kind}>Start: {c.label}</option>
            ))}
          </select>
          <select
            aria-label="End cap"
            value={first.endCap ?? 'arrow'}
            onChange={(e) => onUpdateSelected({ endCap: e.target.value as CapKind })}
            className="h-7 rounded-md border bg-background px-1.5 text-xs"
          >
            {CAP_CHOICES.map((c) => (
              <option key={c.kind} value={c.kind}>End: {c.label}</option>
            ))}
          </select>
          <select
            aria-label="Task dependency"
            value={first.dependency ?? ''}
            onChange={(e) =>
              onUpdateSelected({
                dependency: (e.target.value || undefined) as BoardItem['dependency'],
              })
            }
            className="h-7 rounded-md border bg-background px-1.5 text-xs"
          >
            <option value="">No dep</option>
            <option value="blocks">Blocks</option>
            <option value="depends">Depends on</option>
          </select>
        </>
      )}

      {/* Typography controls */}
      {isTextLike && (
        <>
          <select
            aria-label="Font family"
            value={first.fontFamily ?? 'sans'}
            onChange={(e) => onUpdateSelected({ fontFamily: e.target.value as BoardFontFamily })}
            className="h-7 rounded-md border bg-background px-1.5 text-xs"
          >
            {(Object.entries(BOARD_FONTS) as [BoardFontFamily, { label: string }][]).map(([id, f]) => (
              <option key={id} value={id}>{f.label}</option>
            ))}
          </select>
          <select
            aria-label="Font size"
            value={String(first.fontSize ?? 16)}
            onChange={(e) => onUpdateSelected({ fontSize: Number(e.target.value), autoFontSize: false })}
            className="h-7 rounded-md border bg-background px-1 text-xs"
          >
            {[12, 14, 16, 20, 24, 32, 42].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <button
            type="button"
            title="Bold"
            aria-label="Bold"
            onClick={() => onUpdateSelected({ bold: !first.bold })}
            className={`flex size-7 items-center justify-center rounded-md hover:bg-muted ${first.bold ? 'bg-muted font-bold' : ''}`}
          >
            <Bold className="size-3.5" />
          </button>
          <button
            type="button"
            title="Italic"
            aria-label="Italic"
            onClick={() => onUpdateSelected({ italic: !first.italic })}
            className={`flex size-7 items-center justify-center rounded-md hover:bg-muted ${first.italic ? 'bg-muted' : ''}`}
          >
            <Italic className="size-3.5" />
          </button>
          <button
            type="button"
            title="Underline"
            aria-label="Underline"
            onClick={() => onUpdateSelected({ underline: !first.underline })}
            className={`flex size-7 items-center justify-center rounded-md hover:bg-muted ${first.underline ? 'bg-muted' : ''}`}
          >
            <Underline className="size-3.5" />
          </button>
          <button
            type="button"
            title="Strikethrough"
            aria-label="Strikethrough"
            onClick={() => onUpdateSelected({ strike: !first.strike })}
            className={`flex size-7 items-center justify-center rounded-md hover:bg-muted ${first.strike ? 'bg-muted' : ''}`}
          >
            <Strikethrough className="size-3.5" />
          </button>
          <button
            type="button"
            title="Align text"
            aria-label="Cycle text alignment"
            onClick={() => {
              const next = first.textAlign === 'left' ? 'center' : first.textAlign === 'center' ? 'right' : 'left'
              onUpdateSelected({ textAlign: next })
            }}
            className="flex size-7 items-center justify-center rounded-md hover:bg-muted"
          >
            {first.textAlign === 'left' ? <AlignLeft className="size-3.5" /> : first.textAlign === 'right' ? <AlignRight className="size-3.5" /> : <AlignCenter className="size-3.5" />}
          </button>
          {first.type !== 'text' && (
            <select
              aria-label="Vertical alignment"
              value={first.verticalAlign ?? 'middle'}
              onChange={(e) => onUpdateSelected({ verticalAlign: e.target.value as VerticalAlign })}
              className="h-7 rounded-md border bg-background px-1 text-xs"
            >
              <option value="top">Top</option>
              <option value="middle">Mid</option>
              <option value="bottom">Bot</option>
            </select>
          )}
          {isSingle && ['note', 'rect', 'ellipse', 'text'].includes(first.type) && (
            <select
              aria-label="Convert shape"
              value={first.type}
              onChange={(e) => onConvertKind(e.target.value as 'note' | 'rect' | 'ellipse' | 'text')}
              className="h-7 rounded-md border bg-background px-1 text-xs"
            >
              <option value="note">Note</option>
              <option value="rect">Rect</option>
              <option value="ellipse">Ellipse</option>
              <option value="text">Text</option>
            </select>
          )}
        </>
      )}

      {/* Frame controls */}
      {isFrame && (
        <select
          aria-label="Resize frame format"
          value={first.frameFormat ?? 'custom'}
          onChange={(e) => onResizeFrameFormat(e.target.value)}
          className="h-7 rounded-md border bg-background px-1.5 text-xs"
        >
          {FRAME_FORMATS.map((f) => (
            <option key={f.id} value={f.id}>{f.name}</option>
          ))}
        </select>
      )}

      {/* Mind map controls */}
      {isMind && (
        <>
          <button
            type="button"
            onClick={onAddMindChild}
            className="flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium hover:bg-muted"
          >
            <GitBranch className="size-3.5" /> + Child
          </button>
          <button
            type="button"
            onClick={onToggleMindCollapse}
            className="h-7 rounded-md px-2 text-xs hover:bg-muted"
          >
            {first.mind?.collapsed ? 'Expand' : 'Collapse'}
          </button>
          <button
            type="button"
            onClick={onLayoutMind}
            className="h-7 rounded-md px-2 text-xs hover:bg-muted"
          >
            Auto-layout
          </button>
        </>
      )}

      {/* Image controls */}
      {isImage && (
        <button
          type="button"
          onClick={onToggleImageOval}
          className={`flex h-7 items-center gap-1 rounded-md px-2 text-xs hover:bg-muted ${first.crop?.oval ? 'bg-muted font-medium' : ''}`}
        >
          <Crop className="size-3.5" /> {first.crop?.oval ? 'Rect mask' : 'Oval mask'}
        </button>
      )}

      {/* Link / Embed open button */}
      {isLinkOrEmbed && first.url && (
        <>
          {first.type === 'embed' && onOpenEmbed && (
            <button
              type="button"
              onClick={() => onOpenEmbed(first)}
              className="flex h-7 items-center gap-1 rounded-md bg-primary px-2 text-xs font-medium text-primary-foreground"
            >
              Open live
            </button>
          )}
          <a
            href={first.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-7 items-center gap-1 rounded-md px-2 text-xs hover:bg-muted"
          >
            <ExternalLink className="size-3.5" /> Open link
          </a>
        </>
      )}

      <div className="mx-0.5 h-5 w-px bg-border" />

      {/* Task toggle */}
      {isTextLike && (
        <button
          type="button"
          title="Toggle task details"
          aria-label="Toggle task"
          onClick={onToggleTask}
          className={`flex size-7 items-center justify-center rounded-md hover:bg-muted ${first.task ? 'bg-primary/15 text-primary' : ''}`}
        >
          <CheckSquare className="size-3.5" />
        </button>
      )}

      {/* Tags */}
      <div className="relative">
        <button
          type="button"
          title="Tags"
          aria-label="Tags"
          onClick={() => toggleMenu('tags')}
          className="flex size-7 items-center justify-center rounded-md hover:bg-muted"
        >
          <Tag className="size-3.5" />
        </button>
        {menu === 'tags' && (
          <div className="absolute top-9 right-0 z-30 w-56 space-y-2 rounded-lg border bg-popover p-2.5 shadow-lg">
            <div className="text-xs font-medium text-muted-foreground">Tags</div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {tags.map((t) => {
                  const active = (first.tagIds ?? []).includes(t.id)
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onToggleTag(t.id)}
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium text-white ${active ? 'ring-2 ring-primary ring-offset-1' : 'opacity-70 hover:opacity-100'}`}
                      style={{ backgroundColor: t.color }}
                    >
                      {t.label}
                    </button>
                  )
                })}
              </div>
            )}
            <div className="flex gap-1">
              <input
                value={newTagLabel}
                onChange={(e) => setNewTagLabel(e.target.value)}
                placeholder="New tag..."
                className="h-7 flex-1 rounded border bg-background px-2 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (newTagLabel.trim()) {
                    onCreateTag(newTagLabel.trim(), newTagColor)
                    setNewTagLabel('')
                  }
                }}
                className="rounded bg-primary px-2 text-xs text-primary-foreground"
              >
                Add
              </button>
            </div>
            <div className="flex gap-1">
              {TAG_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewTagColor(c)}
                  className={`size-4 rounded-full ${newTagColor === c ? 'ring-2 ring-primary' : ''}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Reactions */}
      <div className="relative">
        <button
          type="button"
          title="React"
          aria-label="Add reaction"
          onClick={() => toggleMenu('react')}
          className="flex size-7 items-center justify-center rounded-md hover:bg-muted"
        >
          <SmilePlus className="size-3.5" />
        </button>
        {menu === 'react' && (
          <div className="absolute top-9 right-0 z-30 flex gap-1 rounded-lg border bg-popover p-1.5 shadow-lg">
            {REACTIONS.map((r) => (
              <button
                key={r.key}
                type="button"
                title={r.label}
                aria-label={`React ${r.label}`}
                onClick={() => { onReact(r.key); setMenu('none') }}
                className="flex size-7 items-center justify-center rounded hover:bg-muted text-sm"
              >
                {r.emoji}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Dot vote button */}
      {votingActive && (
        <button
          type="button"
          onClick={onVote}
          className="flex h-7 items-center gap-1 rounded-md bg-blue-600 px-2 text-xs font-medium text-white hover:bg-blue-700"
        >
          <ThumbsUp className="size-3" /> Vote
        </button>
      )}

      {/* Arrange / Layer / Align / Distribute */}
      <div className="relative">
        <button
          type="button"
          title="Arrange & align"
          aria-label="Arrange"
          onClick={() => toggleMenu('arrange')}
          className="h-7 rounded-md px-2 text-xs hover:bg-muted"
        >
          Arrange
        </button>
        {menu === 'arrange' && (
          <div className="absolute top-9 right-0 z-30 w-52 space-y-2 rounded-lg border bg-popover p-2 shadow-lg">
            <div className="grid grid-cols-2 gap-1">
              <button type="button" onClick={() => onReorder('front')} className="flex items-center gap-1 rounded px-2 py-1 text-xs hover:bg-muted">
                <ArrowUpToLine className="size-3" /> Bring front
              </button>
              <button type="button" onClick={() => onReorder('back')} className="flex items-center gap-1 rounded px-2 py-1 text-xs hover:bg-muted">
                <ArrowDownToLine className="size-3" /> Send back
              </button>
            </div>
            {selected.length >= 2 && (
              <>
                <div className="border-t pt-1.5 text-[11px] font-medium text-muted-foreground">Align</div>
                <div className="grid grid-cols-3 gap-1">
                  {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as AlignMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onAlign(m)}
                      className="rounded border px-1.5 py-1 text-[11px] capitalize hover:bg-muted"
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </>
            )}
            {selected.length >= 3 && (
              <div className="grid grid-cols-2 gap-1 border-t pt-1.5">
                <button type="button" onClick={() => onDistribute('horizontal')} className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] hover:bg-muted">
                  <AlignHorizontalDistributeCenter className="size-3" /> Dist H
                </button>
                <button type="button" onClick={() => onDistribute('vertical')} className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] hover:bg-muted">
                  <AlignVerticalDistributeCenter className="size-3" /> Dist V
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Rotate 90° for rotatable objects */}
      {isSingle && !['note', 'frame', 'table', 'mind', 'arrow'].includes(first.type) && (
        <button
          type="button"
          title="Rotate +15°"
          aria-label="Rotate object"
          onClick={onRotate90}
          className="flex size-7 items-center justify-center rounded-md hover:bg-muted"
        >
          <RotateCw className="size-3.5" />
        </button>
      )}

      {/* Copy / Paste Style */}
      <button
        type="button"
        title={hasCopiedStyle ? 'Paste style' : 'Copy style'}
        aria-label={hasCopiedStyle ? 'Paste style' : 'Copy style'}
        onClick={hasCopiedStyle ? onPasteStyle : onCopyStyle}
        className={`flex size-7 items-center justify-center rounded-md hover:bg-muted ${hasCopiedStyle ? 'text-primary' : ''}`}
      >
        <Paintbrush className="size-3.5" />
      </button>

      {/* Group / Ungroup */}
      {(selected.length >= 2 || hasGroup) && (
        <button
          type="button"
          title={hasGroup ? 'Ungroup (Ctrl+Shift+G)' : 'Group (Ctrl+G)'}
          aria-label={hasGroup ? 'Ungroup' : 'Group'}
          onClick={onGroupToggle}
          className="flex size-7 items-center justify-center rounded-md hover:bg-muted"
        >
          {hasGroup ? <Ungroup className="size-3.5" /> : <Group className="size-3.5" />}
        </button>
      )}

      {/* Clear content */}
      {selected.some((i) => ['note', 'rect', 'ellipse', 'shape'].includes(i.type)) && (
        <button
          type="button"
          title="Clear text & tags"
          aria-label="Clear content"
          onClick={onClearContent}
          className="flex size-7 items-center justify-center rounded-md hover:bg-muted"
        >
          <Eraser className="size-3.5" />
        </button>
      )}

      {/* Copy as PNG */}
      <button
        type="button"
        title="Copy selection as PNG"
        aria-label="Copy as PNG"
        onClick={onCopyPng}
        className="flex size-7 items-center justify-center rounded-md hover:bg-muted"
      >
        <Camera className="size-3.5" />
      </button>

      {/* Lock / Unlock */}
      <button
        type="button"
        title={allLocked ? 'Unlock' : 'Lock'}
        aria-label={allLocked ? 'Unlock' : 'Lock'}
        onClick={onLockToggle}
        className={`flex size-7 items-center justify-center rounded-md hover:bg-muted ${allLocked ? 'text-amber-600' : ''}`}
      >
        {allLocked ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}
      </button>

      {/* Duplicate */}
      <button
        type="button"
        title="Duplicate (Ctrl+D)"
        aria-label="Duplicate"
        onClick={onDuplicate}
        className="flex size-7 items-center justify-center rounded-md hover:bg-muted"
      >
        <Copy className="size-3.5" />
      </button>

      {/* Delete */}
      <button
        type="button"
        title="Delete"
        aria-label="Delete selected"
        onClick={onDelete}
        className="flex size-7 items-center justify-center rounded-md text-destructive hover:bg-destructive/10"
      >
        <Trash2 className="size-3.5" />
      </button>
    </div>
  )
}
