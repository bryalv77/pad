import { capParts, connectorPath } from '@/lib/whiteboard/connectors'
import { boundsOf, objectBounds, rotationOf } from '@/lib/whiteboard/geometry'
import { visibleBoardItems } from '@/lib/whiteboard/mindmap'
import { getShapeSpec } from '@/lib/whiteboard/shapes'
import { BOARD_FONTS, REACTIONS, type BoardItem, type BoardTag, type WhiteboardData } from '@/lib/whiteboard/types'

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function dashArrayFor(style?: string, sw = 2): number[] {
  if (style === 'dashed') return [sw * 4, sw * 2.5]
  if (style === 'dotted') return [sw, sw * 2.2]
  return []
}

function svgDashAttr(style?: string, sw = 2): string {
  const arr = dashArrayFor(style, sw)
  return arr.length ? ` stroke-dasharray="${arr.join(' ')}"` : ''
}

export function isLightHex(color: string): boolean {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return true
  const n = parseInt(color.slice(1), 16)
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum > 0.58
}

export function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split('\n')
  const lines: string[] = []
  const safeMax = Math.max(24, maxWidth)
  for (const para of paragraphs) {
    if (!para) {
      lines.push('')
      continue
    }
    const words = para.split(/\s+/)
    let line = ''
    for (const word of words) {
      const test = line ? `${line} ${word}` : word
      if (ctx.measureText(test).width <= safeMax || !line) {
        line = test
      } else {
        lines.push(line)
        line = word
      }
    }
    if (line) lines.push(line)
  }
  return lines
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.lineTo(x + w - rad, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad)
  ctx.lineTo(x + w, y + h - rad)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h)
  ctx.lineTo(x + rad, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad)
  ctx.lineTo(x, y + rad)
  ctx.quadraticCurveTo(x, y, x + rad, y)
  ctx.closePath()
}

export interface RenderOptions {
  dark: boolean
  zoom: number
  imageCache?: Map<string, HTMLImageElement>
  tags?: BoardTag[]
  voting?: WhiteboardData['voting']
  privateMode?: boolean
  showAuthors?: boolean
  editingId?: string | null
  highlightIds?: ReadonlySet<string>
}

export function renderBoardItem(ctx: CanvasRenderingContext2D, item: BoardItem, opts: RenderOptions) {
  const surface = opts.dark ? '#18181b' : '#ffffff'
  const defaultInk = opts.dark ? '#f4f4f5' : '#0f172a'
  const mutedInk = opts.dark ? '#a1a1aa' : '#64748b'

  ctx.save()
  if (item.opacity !== undefined && item.opacity < 1) ctx.globalAlpha = item.opacity

  if (item.type === 'arrow') {
    const path = connectorPath(item)
    const sw = item.strokeWidth ?? 2
    ctx.strokeStyle = item.color || '#475569'
    ctx.lineWidth = sw
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.setLineDash(dashArrayFor(item.strokeStyle, sw))

    ctx.beginPath()
    if (item.lineType === 'curved' && path.length === 4) {
      ctx.moveTo(path[0].x, path[0].y)
      ctx.bezierCurveTo(path[1].x, path[1].y, path[2].x, path[2].y, path[3].x, path[3].y)
    } else {
      path.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y)
        else ctx.lineTo(p.x, p.y)
      })
    }
    ctx.stroke()
    ctx.setLineDash([])

    // Draw start & end caps
    const drawCaps = (kind: BoardItem['endCap'], tip: { x: number; y: number }, neighbor: { x: number; y: number }) => {
      for (const part of capParts(kind, tip, neighbor, sw)) {
        ctx.beginPath()
        if (part.type === 'circle') {
          ctx.arc(part.x, part.y, part.r, 0, Math.PI * 2)
        } else {
          part.points.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y)
            else ctx.lineTo(pt.x, pt.y)
          })
          if (part.closed) ctx.closePath()
        }
        if (part.fill === 'line') {
          ctx.fillStyle = item.color || '#475569'
          ctx.fill()
        } else if (part.fill === 'surface') {
          ctx.fillStyle = surface
          ctx.fill()
        }
        if (part.stroke) {
          ctx.strokeStyle = item.color || '#475569'
          ctx.stroke()
        }
      }
    }
    if (path.length >= 2) {
      drawCaps(item.startCap, path[0], path[1])
      drawCaps(item.endCap ?? 'arrow', path[path.length - 1], path[path.length - 2])
    }

    // Label in middle
    if (item.text?.trim() && opts.editingId !== item.id) {
      const mx = item.x + item.w / 2
      const my = item.y + item.h / 2
      const fs = item.fontSize ?? 13
      const font = BOARD_FONTS[item.fontFamily ?? 'sans'].stack
      ctx.font = `500 ${fs}px ${font}`
      const tw = ctx.measureText(item.text).width
      const padX = 8
      const padY = 4
      ctx.fillStyle = surface
      ctx.strokeStyle = opts.dark ? '#3f3f46' : '#cbd5e1'
      ctx.lineWidth = 1
      drawRoundedRect(ctx, mx - tw / 2 - padX, my - fs / 2 - padY, tw + padX * 2, fs + padY * 2, 5)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = defaultInk
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(item.text, mx, my)
    }

    ctx.restore()
    return
  }

  // Rotate around center if applicable
  const rot = rotationOf(item)
  if (rot) {
    const cx = item.x + item.w / 2
    const cy = item.y + item.h / 2
    ctx.translate(cx, cy)
    ctx.rotate((rot * Math.PI) / 180)
    ctx.translate(-cx, -cy)
  }

  const sw = item.strokeWidth ?? 1.75
  const strokeDash = dashArrayFor(item.strokeStyle, sw)

  if (item.type === 'frame') {
    ctx.fillStyle = opts.dark && item.color === '#ffffff' ? '#202024' : item.color || surface
    ctx.strokeStyle = item.strokeColor || (opts.dark ? '#52525b' : '#94a3b8')
    ctx.lineWidth = item.staged ? 2 : sw
    ctx.setLineDash(item.staged ? [6, 4] : strokeDash)
    drawRoundedRect(ctx, item.x, item.y, item.w, item.h, 8)
    ctx.fill()
    ctx.stroke()
    ctx.setLineDash([])

    // Frame title above top-left (clamped to stay readable when zoomed out)
    const labelSize = Math.max(13, 13 / Math.min(1, Math.max(0.25, opts.zoom)))
    ctx.font = `600 ${labelSize}px ${BOARD_FONTS[item.fontFamily ?? 'sans'].stack}`
    ctx.fillStyle = mutedInk
    ctx.textAlign = 'left'
    ctx.textBaseline = 'bottom'
    const prefix = item.staged ? '[Staged] ' : ''
    const dur = item.agendaMinutes ? ` · ${item.agendaMinutes}m` : ''
    ctx.fillText(`${prefix}${item.text || 'Frame'}${dur}`, item.x + 2, item.y - 6 / Math.max(0.3, opts.zoom))
    ctx.restore()
    return
  }

  if (item.type === 'pen' && item.points?.length) {
    ctx.strokeStyle = item.color || '#334155'
    ctx.lineWidth = item.strokeWidth ?? 3
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    const pts = item.points
    ctx.moveTo(item.x + pts[0][0], item.y + pts[0][1])
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = item.x + (pts[i][0] + pts[i + 1][0]) / 2
      const my = item.y + (pts[i][1] + pts[i + 1][1]) / 2
      ctx.quadraticCurveTo(item.x + pts[i][0], item.y + pts[i][1], mx, my)
    }
    if (pts.length > 1) {
      const last = pts[pts.length - 1]
      ctx.lineTo(item.x + last[0], item.y + last[1])
    }
    ctx.stroke()
    ctx.restore()
    return
  }

  if (item.type === 'note') {
    ctx.save()
    ctx.shadowColor = opts.dark ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.14)'
    ctx.shadowBlur = 12
    ctx.shadowOffsetY = 4
    ctx.fillStyle = item.color || '#f6e7a4'
    drawRoundedRect(ctx, item.x, item.y, item.w, item.h, 6)
    ctx.fill()
    ctx.restore()
    ctx.strokeStyle = 'rgba(15,23,42,0.1)'
    ctx.lineWidth = 1
    drawRoundedRect(ctx, item.x, item.y, item.w, item.h, 6)
    ctx.stroke()
  } else if (item.type === 'rect' || item.type === 'mind') {
    ctx.fillStyle = item.color || '#dce5f7'
    ctx.strokeStyle = item.strokeColor || (item.type === 'mind' ? 'rgba(15,23,42,0.22)' : '#3b82f6')
    ctx.lineWidth = sw
    ctx.setLineDash(strokeDash)
    drawRoundedRect(ctx, item.x, item.y, item.w, item.h, item.type === 'mind' ? 14 : 6)
    ctx.fill()
    ctx.stroke()
    ctx.setLineDash([])
  } else if (item.type === 'ellipse') {
    ctx.fillStyle = item.color || '#d9e9d2'
    ctx.strokeStyle = item.strokeColor || '#16a34a'
    ctx.lineWidth = sw
    ctx.setLineDash(strokeDash)
    ctx.beginPath()
    ctx.ellipse(item.x + item.w / 2, item.y + item.h / 2, item.w / 2, item.h / 2, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.setLineDash([])
  } else if (item.type === 'shape') {
    const spec = getShapeSpec(item.shapeKind)
    ctx.save()
    ctx.translate(item.x, item.y)
    ctx.fillStyle = item.color || '#eadcf0'
    ctx.strokeStyle = item.strokeColor || '#7c3aed'
    ctx.lineWidth = sw
    ctx.setLineDash(strokeDash)
    if (spec) {
      spec.draw(ctx, item.w, item.h)
    } else {
      ctx.fillRect(0, 0, item.w, item.h)
      ctx.strokeRect(0, 0, item.w, item.h)
    }
    ctx.restore()
  } else if (item.type === 'image') {
    ctx.save()
    if (item.crop?.oval) {
      ctx.beginPath()
      ctx.ellipse(item.x + item.w / 2, item.y + item.h / 2, item.w / 2, item.h / 2, 0, 0, Math.PI * 2)
      ctx.clip()
    } else {
      drawRoundedRect(ctx, item.x, item.y, item.w, item.h, 6)
      ctx.clip()
    }
    const cached = item.src ? opts.imageCache?.get(item.src) : undefined
    if (cached && cached.complete && cached.naturalWidth > 0) {
      const c = item.crop ?? { x: 0, y: 0, w: 1, h: 1 }
      ctx.drawImage(
        cached,
        c.x * cached.naturalWidth,
        c.y * cached.naturalHeight,
        c.w * cached.naturalWidth,
        c.h * cached.naturalHeight,
        item.x,
        item.y,
        item.w,
        item.h,
      )
    } else {
      ctx.fillStyle = opts.dark ? '#27272a' : '#f1f5f9'
      ctx.fillRect(item.x, item.y, item.w, item.h)
      ctx.fillStyle = mutedInk
      ctx.font = `500 13px ${BOARD_FONTS.sans.stack}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(item.alt || 'Image', item.x + item.w / 2, item.y + item.h / 2)
    }
    ctx.restore()
  } else if (item.type === 'table') {
    const cells = item.cells?.length ? item.cells : [['', '']]
    const rows = cells.length
    const cols = Math.max(1, ...cells.map((r) => r.length))
    const cw = item.w / cols
    const ch = item.h / rows
    ctx.fillStyle = opts.dark ? '#27272a' : '#ffffff'
    ctx.strokeStyle = opts.dark ? '#52525b' : '#cbd5e1'
    ctx.lineWidth = 1
    drawRoundedRect(ctx, item.x, item.y, item.w, item.h, 6)
    ctx.fill()
    ctx.stroke()

    // Header row tint
    ctx.fillStyle = opts.dark ? '#3f3f46' : '#f1f5f9'
    ctx.fillRect(item.x + 1, item.y + 1, item.w - 2, ch - 1)

    const fs = item.fontSize ?? 13
    const font = BOARD_FONTS[item.fontFamily ?? 'sans'].stack
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = item.x + c * cw
        const cy = item.y + r * ch
        ctx.strokeStyle = opts.dark ? '#52525b' : '#cbd5e1'
        ctx.strokeRect(cx, cy, cw, ch)
        const val = cells[r]?.[c] ?? ''
        if (val) {
          ctx.save()
          ctx.beginPath()
          ctx.rect(cx + 4, cy + 2, cw - 8, ch - 4)
          ctx.clip()
          ctx.font = `${r === 0 ? '600' : '400'} ${fs}px ${font}`
          ctx.fillStyle = defaultInk
          ctx.textAlign = 'left'
          ctx.textBaseline = 'middle'
          ctx.fillText(val, cx + 8, cy + ch / 2)
          ctx.restore()
        }
      }
    }
  } else if (item.type === 'link' || item.type === 'embed') {
    ctx.fillStyle = opts.dark ? '#27272a' : '#ffffff'
    ctx.strokeStyle = opts.dark ? '#52525b' : '#cbd5e1'
    ctx.lineWidth = 1.5
    drawRoundedRect(ctx, item.x, item.y, item.w, item.h, 10)
    ctx.fill()
    ctx.stroke()

    // Top accent bar
    ctx.fillStyle = item.type === 'embed' ? '#2563eb' : '#0ea5e9'
    drawRoundedRect(ctx, item.x, item.y, item.w, 6, 4)
    ctx.fill()

    // Provider badge
    ctx.font = `600 11px ${BOARD_FONTS.sans.stack}`
    ctx.fillStyle = item.type === 'embed' ? '#2563eb' : '#0284c7'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText((item.provider || (item.type === 'embed' ? 'Embed' : 'Link')).toUpperCase(), item.x + 14, item.y + 16)

    // Title
    ctx.font = `600 15px ${BOARD_FONTS.sans.stack}`
    ctx.fillStyle = defaultInk
    ctx.fillText((item.text || item.url || 'External link').slice(0, 38), item.x + 14, item.y + 34)

    // URL footer
    if (item.url) {
      ctx.font = `400 12px ${BOARD_FONTS.sans.stack}`
      ctx.fillStyle = mutedInk
      ctx.fillText(item.url.replace(/^https?:\/\//, '').slice(0, 44), item.x + 14, item.y + 58)
    }

    if (item.type === 'embed') {
      ctx.fillStyle = opts.dark ? '#3f3f46' : '#f1f5f9'
      drawRoundedRect(ctx, item.x + 14, item.y + item.h - 42, 118, 28, 6)
      ctx.fill()
      ctx.fillStyle = defaultInk
      ctx.font = `500 12px ${BOARD_FONTS.sans.stack}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('▶ Open live', item.x + 73, item.y + item.h - 28)
    }
    ctx.restore()
    return
  }

  // Render text inside note / text / rect / ellipse / shape / mind
  const isPrivateHidden = opts.privateMode && item.type === 'note' && item.hidden
  if (
    item.type !== 'image' &&
    item.type !== 'table' &&
    opts.editingId !== item.id &&
    (item.text || isPrivateHidden)
  ) {
    const padX = item.type === 'text' ? 4 : 14
    const padY = item.type === 'text' ? 4 : 14
    const footerReserve = item.task ? 28 : 0
    const availW = Math.max(20, item.w - padX * 2)
    const availH = Math.max(16, item.h - padY * 2 - footerReserve)

    const displayText = isPrivateHidden ? '••• Private note •••' : item.text ?? ''
    const fontStack = BOARD_FONTS[item.fontFamily ?? 'sans'].stack
    const weight = item.bold ? '700' : '400'
    const italic = item.italic ? 'italic ' : ''
    let fs = item.fontSize ?? 16

    // Auto-fit text for notes/shapes
    let lines: string[] = []
    if (item.autoFontSize) {
      for (let size = fs; size >= 9; size--) {
        ctx.font = `${italic}${weight} ${size}px ${fontStack}`
        const wrapped = wrapCanvasText(ctx, displayText, availW)
        if (wrapped.length * size * 1.32 <= availH) {
          fs = size
          lines = wrapped
          break
        }
        if (size === 9) {
          fs = 9
          lines = wrapped
        }
      }
    } else {
      ctx.font = `${italic}${weight} ${fs}px ${fontStack}`
      lines = wrapCanvasText(ctx, displayText, availW)
    }

    const lineH = fs * 1.32
    const totalH = lines.length * lineH
    const vAlign = item.verticalAlign ?? (item.type === 'text' ? 'top' : 'middle')
    let startY = item.y + padY
    if (vAlign === 'middle') startY = item.y + padY + Math.max(0, (availH - totalH) / 2)
    else if (vAlign === 'bottom') startY = item.y + padY + Math.max(0, availH - totalH)

    const hAlign = item.textAlign ?? (item.type === 'text' ? 'left' : 'center')
    const anchorX = hAlign === 'left' ? item.x + padX : hAlign === 'right' ? item.x + item.w - padX : item.x + item.w / 2

    const fillIsTransparent = item.type === 'text' || item.color === 'transparent'
    const ink = item.textColor || (fillIsTransparent ? defaultInk : isLightHex(item.color) ? '#0f172a' : '#f8fafc')

    ctx.save()
    ctx.beginPath()
    ctx.rect(item.x + 2, item.y + 2, item.w - 4, item.h - 4)
    ctx.clip()

    ctx.font = `${italic}${weight} ${fs}px ${fontStack}`
    ctx.fillStyle = ink
    ctx.textAlign = hAlign
    ctx.textBaseline = 'top'

    lines.forEach((line, idx) => {
      const ly = startY + idx * lineH
      ctx.fillText(line, anchorX, ly)
      if (item.underline || item.strike) {
        const tw = ctx.measureText(line).width
        const lx = hAlign === 'left' ? anchorX : hAlign === 'right' ? anchorX - tw : anchorX - tw / 2
        ctx.strokeStyle = ink
        ctx.lineWidth = Math.max(1, fs / 14)
        ctx.beginPath()
        const lineY = item.strike ? ly + fs * 0.52 : ly + fs * 1.04
        ctx.moveTo(lx, lineY)
        ctx.lineTo(lx + tw, lineY)
        ctx.stroke()
      }
    })
    ctx.restore()
  }

  // Task footer chip inside notes/shapes/text
  if (item.task) {
    const statusMap = {
      todo: { label: 'To do', bg: '#e2e8f0', fg: '#334155', sym: '○' },
      in_progress: { label: 'In progress', bg: '#dbeafe', fg: '#1d4ed8', sym: '◐' },
      blocked: { label: 'Blocked', bg: '#fee2e2', fg: '#b91c1c', sym: '⊘' },
      done: { label: 'Done', bg: '#dcfce7', fg: '#15803d', sym: '✓' },
    } as const
    const st = statusMap[item.task.status]
    const fy = item.y + item.h - 24
    ctx.fillStyle = st.bg
    drawRoundedRect(ctx, item.x + 8, fy, Math.min(item.w - 16, 110), 18, 9)
    ctx.fill()
    ctx.font = `600 10px ${BOARD_FONTS.sans.stack}`
    ctx.fillStyle = st.fg
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(`${st.sym} ${st.label}`, item.x + 15, fy + 9)

    const rightMeta = [item.task.assignee?.slice(0, 10), item.task.dueDate?.slice(5)].filter(Boolean).join(' · ')
    if (rightMeta) {
      ctx.textAlign = 'right'
      ctx.fillStyle = '#475569'
      ctx.fillText(rightMeta, item.x + item.w - 10, fy + 9)
    }
  }

  // Tags badges at bottom-left
  if (item.tagIds?.length && opts.tags?.length) {
    let tx = item.x + 6
    const ty = item.y + item.h + 6
    ctx.font = `600 10px ${BOARD_FONTS.sans.stack}`
    for (const tid of item.tagIds) {
      const tag = opts.tags.find((t) => t.id === tid)
      if (!tag) continue
      const tw = ctx.measureText(tag.label).width + 12
      ctx.fillStyle = tag.color
      drawRoundedRect(ctx, tx, ty, tw, 18, 9)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(tag.label, tx + 6, ty + 9)
      tx += tw + 4
    }
  }

  // Reactions badges at top-right
  if (item.reactions) {
    let rx = item.x + item.w - 4
    const ry = item.y - 11
    ctx.font = `600 11px ${BOARD_FONTS.sans.stack}`
    for (const r of REACTIONS) {
      const count = item.reactions[r.key]
      if (!count) continue
      const label = `${r.emoji} ${count}`
      const bw = ctx.measureText(label).width + 10
      rx -= bw
      ctx.fillStyle = surface
      ctx.strokeStyle = opts.dark ? '#52525b' : '#cbd5e1'
      ctx.lineWidth = 1
      drawRoundedRect(ctx, rx, ry, bw, 20, 10)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = defaultInk
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, rx + bw / 2, ry + 10)
      rx -= 4
    }
  }

  // Voting badge
  const voteCount = opts.voting?.votes[item.id] ?? 0
  if (voteCount > 0 && (opts.voting?.revealed || opts.voting?.active)) {
    const label = opts.voting?.revealed ? `● ${voteCount}` : '●'
    ctx.fillStyle = '#2563eb'
    drawRoundedRect(ctx, item.x - 8, item.y - 10, opts.voting?.revealed ? 36 : 20, 20, 10)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.font = `700 11px ${BOARD_FONTS.sans.stack}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, item.x - 8 + (opts.voting?.revealed ? 18 : 10), item.y)
  }

  // Mind map collapse indicator
  if (item.type === 'mind' && item.mind?.collapsed) {
    ctx.fillStyle = '#2563eb'
    ctx.beginPath()
    ctx.arc(item.x + item.w + 10, item.y + item.h / 2, 9, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.font = `700 12px ${BOARD_FONTS.sans.stack}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('+', item.x + item.w + 10, item.y + item.h / 2)
  }

  // Optional author label on sticky notes
  if (opts.showAuthors && item.type === 'note' && item.author) {
    ctx.font = `500 10px ${BOARD_FONTS.sans.stack}`
    ctx.fillStyle = '#475569'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText(item.author, item.x + 10, item.y + 6)
  }

  // Search highlight ring
  if (opts.highlightIds?.has(item.id)) {
    ctx.strokeStyle = '#f59e0b'
    ctx.lineWidth = 3
    ctx.strokeRect(item.x - 4, item.y - 4, item.w + 8, item.h + 8)
  }

  ctx.restore()
}

export function renderMindBranches(ctx: CanvasRenderingContext2D, items: BoardItem[], dark: boolean) {
  const byId = new Map(items.map((i) => [i.id, i]))
  ctx.save()
  ctx.strokeStyle = dark ? '#71717a' : '#64748b'
  ctx.lineWidth = 2.2
  for (const node of items) {
    if (node.type !== 'mind' || !node.mind?.parent) continue
    const parent = byId.get(node.mind.parent)
    if (!parent) continue
    const leftSide = node.x + node.w / 2 < parent.x + parent.w / 2
    const sx = leftSide ? parent.x : parent.x + parent.w
    const sy = parent.y + parent.h / 2
    const ex = leftSide ? node.x + node.w : node.x
    const ey = node.y + node.h / 2
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    if (node.mind.line === 'straight') {
      ctx.lineTo(ex, ey)
    } else {
      const mx = (sx + ex) / 2
      ctx.bezierCurveTo(mx, sy, mx, ey, ex, ey)
    }
    ctx.stroke()
  }
  ctx.restore()
}

/** Exports board (or selected items) to a crisp vector SVG string. */
export function exportBoardToSvg(board: WhiteboardData, selectedIds?: ReadonlySet<string>): string {
  const visible = visibleBoardItems(board.items)
  const items = selectedIds && selectedIds.size ? visible.filter((i) => selectedIds.has(i.id)) : visible
  const box = boundsOf(items) ?? { x: 0, y: 0, w: 800, h: 600 }
  const pad = 32
  const vx = Math.floor(box.x - pad)
  const vy = Math.floor(box.y - pad)
  const vw = Math.ceil(box.w + pad * 2)
  const vh = Math.ceil(box.h + pad * 2)

  const ordered = [
    ...items.filter((i) => i.type === 'frame'),
    ...items.filter((i) => i.type !== 'frame'),
  ]

  const elements: string[] = []
  const byId = new Map(items.map((i) => [i.id, i]))

  // Mind map branches first
  for (const node of items) {
    if (node.type !== 'mind' || !node.mind?.parent) continue
    const p = byId.get(node.mind.parent)
    if (!p) continue
    const leftSide = node.x + node.w / 2 < p.x + p.w / 2
    const sx = leftSide ? p.x : p.x + p.w
    const sy = p.y + p.h / 2
    const ex = leftSide ? node.x + node.w : node.x
    const ey = node.y + node.h / 2
    const mx = (sx + ex) / 2
    const d = node.mind.line === 'straight' ? `M${sx},${sy} L${ex},${ey}` : `M${sx},${sy} C${mx},${sy} ${mx},${ey} ${ex},${ey}`
    elements.push(`<path d="${d}" fill="none" stroke="#64748b" stroke-width="2"/>`)
  }

  for (const item of ordered) {
    const rot = rotationOf(item)
    const cx = item.x + item.w / 2
    const cy = item.y + item.h / 2
    const tf = rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ''
    const sw = item.strokeWidth ?? 1.75
    const dash = svgDashAttr(item.strokeStyle, sw)
    const font = BOARD_FONTS[item.fontFamily ?? 'sans'].stack
    const fs = item.fontSize ?? 16
    const ink = item.textColor || (item.type === 'text' ? '#0f172a' : isLightHex(item.color) ? '#0f172a' : '#f8fafc')

    if (item.type === 'arrow') {
      const path = connectorPath(item)
      const d =
        item.lineType === 'curved' && path.length === 4
          ? `M${path[0].x},${path[0].y} C${path[1].x},${path[1].y} ${path[2].x},${path[2].y} ${path[3].x},${path[3].y}`
          : path.map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${pt.x},${pt.y}`).join(' ')
      const color = item.color || '#475569'
      elements.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"${dash}/>`)
      const addCap = (kind: BoardItem['endCap'], tip: { x: number; y: number }, neighbor: { x: number; y: number }) => {
        for (const part of capParts(kind, tip, neighbor, sw)) {
          const fill = part.fill === 'line' ? color : part.fill === 'surface' ? '#ffffff' : 'none'
          if (part.type === 'circle') {
            elements.push(`<circle cx="${part.x}" cy="${part.y}" r="${part.r}" fill="${fill}" stroke="${part.stroke ? color : 'none'}" stroke-width="${sw}"/>`)
          } else {
            const pts = part.points.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ')
            const tag = part.closed ? 'polygon' : 'polyline'
            elements.push(`<${tag} points="${pts}" fill="${fill}" stroke="${part.stroke ? color : 'none'}" stroke-width="${sw}"/>`)
          }
        }
      }
      if (path.length >= 2) {
        addCap(item.startCap, path[0], path[1])
        addCap(item.endCap ?? 'arrow', path[path.length - 1], path[path.length - 2])
      }
      if (item.text?.trim()) {
        elements.push(
          `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(font)}" font-size="${fs}" fill="#0f172a">${escapeXml(item.text)}</text>`,
        )
      }
      continue
    }

    if (item.type === 'pen' && item.points?.length) {
      const d = item.points.map(([px, py], idx) => `${idx === 0 ? 'M' : 'L'}${item.x + px},${item.y + py}`).join(' ')
      elements.push(`<path d="${d}" fill="none" stroke="${item.color || '#334155'}" stroke-width="${item.strokeWidth ?? 3}" stroke-linecap="round" stroke-linejoin="round"${tf}/>`)
      continue
    }

    const inner: string[] = []
    if (item.type === 'frame') {
      inner.push(`<rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" rx="8" fill="${item.color || '#ffffff'}" stroke="${item.strokeColor || '#94a3b8'}" stroke-width="${sw}"${dash}/>`)
      inner.push(`<text x="${item.x + 4}" y="${item.y - 8}" font-family="${escapeXml(font)}" font-size="13" font-weight="600" fill="#64748b">${escapeXml(item.text || 'Frame')}</text>`)
    } else if (item.type === 'note' || item.type === 'rect' || item.type === 'mind') {
      const rx = item.type === 'mind' ? 14 : 6
      const stroke = item.type === 'note' ? 'rgba(15,23,42,0.12)' : item.strokeColor || '#3b82f6'
      inner.push(`<rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" rx="${rx}" fill="${item.color}" stroke="${stroke}" stroke-width="${item.type === 'note' ? 1 : sw}"${dash}/>`)
    } else if (item.type === 'ellipse') {
      inner.push(`<ellipse cx="${cx}" cy="${cy}" rx="${item.w / 2}" ry="${item.h / 2}" fill="${item.color}" stroke="${item.strokeColor || '#16a34a'}" stroke-width="${sw}"${dash}/>`)
    } else if (item.type === 'shape') {
      const spec = getShapeSpec(item.shapeKind)
      if (spec) {
        inner.push(`<g transform="translate(${item.x} ${item.y})">${spec.svg(item.w, item.h, item.color, item.strokeColor || '#7c3aed', sw, dash)}</g>`)
      } else {
        inner.push(`<rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" fill="${item.color}" stroke="${item.strokeColor || '#7c3aed'}" stroke-width="${sw}"${dash}/>`)
      }
    } else if (item.type === 'image' && item.src) {
      inner.push(`<image href="${escapeXml(item.src)}" x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" preserveAspectRatio="xMidYMid slice"/>`)
    } else if (item.type === 'table' && item.cells?.length) {
      const rows = item.cells.length
      const cols = Math.max(1, ...item.cells.map((r) => r.length))
      const cw = item.w / cols
      const ch = item.h / rows
      inner.push(`<rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" rx="6" fill="#ffffff" stroke="#cbd5e1"/>`)
      item.cells.forEach((row, r) => {
        row.forEach((cell, c) => {
          const rx = item.x + c * cw
          const ry = item.y + r * ch
          inner.push(`<rect x="${rx}" y="${ry}" width="${cw}" height="${ch}" fill="${r === 0 ? '#f1f5f9' : 'none'}" stroke="#cbd5e1"/>`)
          if (cell) {
            inner.push(`<text x="${rx + 8}" y="${ry + ch / 2}" dominant-baseline="central" font-family="${escapeXml(font)}" font-size="13" fill="#0f172a">${escapeXml(cell)}</text>`)
          }
        })
      })
    } else if (item.type === 'link' || item.type === 'embed') {
      const href = item.url ? escapeXml(item.url) : ''
      const card = `<rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/><text x="${item.x + 14}" y="${item.y + 34}" font-family="${escapeXml(font)}" font-size="15" font-weight="600" fill="#0f172a">${escapeXml(item.text || item.url || 'Link')}</text>`
      inner.push(href ? `<a href="${href}" target="_blank">${card}</a>` : card)
    }

    if (item.type !== 'frame' && item.type !== 'image' && item.type !== 'table' && item.type !== 'link' && item.type !== 'embed' && item.text?.trim()) {
      const lines = item.text.split('\n')
      const lineH = fs * 1.32
      const startY = cy - ((lines.length - 1) * lineH) / 2
      lines.forEach((line, idx) => {
        inner.push(
          `<text x="${cx}" y="${(startY + idx * lineH).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(font)}" font-size="${fs}" font-weight="${item.bold ? '700' : '400'}" fill="${ink}">${escapeXml(line)}</text>`,
        )
      })
    }

    elements.push(tf ? `<g${tf}>${inner.join('')}</g>` : inner.join(''))
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" width="${vw}" height="${vh}">\n<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="#ffffff"/>\n${elements.join('\n')}\n</svg>`
}

/** Renders board or selected items to an offscreen canvas for PNG/JPEG export or clipboard copy. */
export function renderBoardToCanvas(
  board: WhiteboardData,
  opts: { selectedIds?: ReadonlySet<string>; dark?: boolean; scale?: number; imageCache?: Map<string, HTMLImageElement> } = {},
): HTMLCanvasElement {
  const visible = visibleBoardItems(board.items)
  const items = opts.selectedIds && opts.selectedIds.size ? visible.filter((i) => opts.selectedIds!.has(i.id)) : visible
  const box = boundsOf(items) ?? { x: 0, y: 0, w: 800, h: 600 }
  const pad = 40
  const scale = Math.min(2, Math.max(1, opts.scale ?? 2))
  const w = Math.min(4096, Math.ceil((box.w + pad * 2) * scale))
  const h = Math.min(4096, Math.ceil((box.h + pad * 2) * scale))
  const effectiveScale = Math.min(scale, w / (box.w + pad * 2), h / (box.h + pad * 2))

  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, w)
  canvas.height = Math.max(1, h)
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  ctx.fillStyle = opts.dark ? '#18181b' : '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.save()
  ctx.scale(effectiveScale, effectiveScale)
  ctx.translate(-(box.x - pad), -(box.y - pad))

  const frames = items.filter((i) => i.type === 'frame')
  const nonFrames = items.filter((i) => i.type !== 'frame')
  const renderOpts: RenderOptions = {
    dark: Boolean(opts.dark),
    zoom: 1,
    imageCache: opts.imageCache,
    tags: board.tags,
    voting: board.voting,
    privateMode: board.privateMode,
    showAuthors: board.showAuthors,
  }
  for (const f of frames) renderBoardItem(ctx, f, renderOpts)
  renderMindBranches(ctx, items, Boolean(opts.dark))
  for (const it of nonFrames) renderBoardItem(ctx, it, renderOpts)
  ctx.restore()
  return canvas
}

function csvEscape(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** Exports all board objects and task metadata as an RFC 4180 CSV with UTF-8 BOM. */
export function exportBoardToCsv(board: WhiteboardData): string {
  const framesById = new Map(board.items.filter((i) => i.type === 'frame').map((f) => [f.id, f.text || 'Frame']))
  const tagsById = new Map((board.tags ?? []).map((t) => [t.id, t.label]))
  const header = ['ID', 'Type', 'Text', 'Frame', 'Tags', 'Status', 'Assignee', 'Start Date', 'Due Date', 'Priority', 'Votes', 'URL', 'X', 'Y', 'W', 'H']
  const rows = [header.join(',')]
  for (const it of board.items) {
    const b = objectBounds(it)
    const row = [
      it.id,
      it.type,
      it.text ?? '',
      it.parentId ? framesById.get(it.parentId) ?? '' : '',
      (it.tagIds ?? []).map((id) => tagsById.get(id) ?? '').filter(Boolean).join('; '),
      it.task?.status ?? '',
      it.task?.assignee ?? '',
      it.task?.startDate ?? '',
      it.task?.dueDate ?? '',
      it.task?.priority ?? '',
      String(board.voting?.votes[it.id] ?? 0),
      it.url ?? it.objectLink ?? '',
      String(Math.round(b.x)),
      String(Math.round(b.y)),
      String(Math.round(b.w)),
      String(Math.round(b.h)),
    ]
    rows.push(row.map(csvEscape).join(','))
  }
  return `\uFEFF${rows.join('\r\n')}`
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
