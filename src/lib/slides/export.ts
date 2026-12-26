import { zipSync } from 'fflate'
import { downloadBlob } from '@/lib/doc-io'
import { getSlideTitle } from '@/lib/slides/model'
import { deckToPptxBytes } from '@/lib/slides/pptx-io'
import { getShapeDef } from '@/lib/slides/shapes'
import { resolveTheme } from '@/lib/slides/themes'
import { SLIDE_DIMENSIONS, slideFontStack, type ResolvedTheme, type Slide, type SlideElement, type SlidesData } from '@/lib/slides/types'

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Renders a single slide to an HTML5 Canvas (used for PNG and PNG-ZIP exports). */
export async function renderSlideToCanvas(
  deck: SlidesData,
  slide: Slide,
  slideIndex: number,
  scale = 2,
): Promise<HTMLCanvasElement> {
  const { w, h } = SLIDE_DIMENSIONS[deck.aspect]
  const theme = resolveTheme(deck.themeId, deck.variantIdx, deck.customTheme)
  const canvas = document.createElement('canvas')
  canvas.width = w * scale
  canvas.height = h * scale
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)

  // Background
  await drawSlideBackground(ctx, slide, theme, w, h)

  // Master accent bar
  if (deck.master.showGraphics && !slide.hideMasterGraphics && deck.master.accentBar !== 'none') {
    ctx.fillStyle = theme.accents[0]
    if (deck.master.accentBar === 'top') ctx.fillRect(0, 0, w, 6)
    else if (deck.master.accentBar === 'bottom') ctx.fillRect(0, h - 6, w, 6)
    else if (deck.master.accentBar === 'left') ctx.fillRect(0, 0, 8, h)
    else if (deck.master.accentBar === 'corner') {
      ctx.beginPath()
      ctx.moveTo(w - 110, 0)
      ctx.lineTo(w, 0)
      ctx.lineTo(w, 110)
      ctx.closePath()
      ctx.globalAlpha = 0.2
      ctx.fill()
      ctx.globalAlpha = 1
    }
  }

  // Elements
  for (const el of slide.elements) {
    if (el.hidden) continue
    ctx.save()
    ctx.globalAlpha = el.opacity ?? 1
    const cx = el.x + el.w / 2
    const cy = el.y + el.h / 2
    ctx.translate(cx, cy)
    if (el.rotation) ctx.rotate((el.rotation * Math.PI) / 180)
    ctx.scale(el.flipH ? -1 : 1, el.flipV ? -1 : 1)
    ctx.translate(-el.w / 2, -el.h / 2)

    await drawElement(ctx, el, theme)
    ctx.restore()
  }

  // Master Footer / Slide Number / Date
  const isTitle = slide.layout === 'title'
  if (!(deck.master.hideOnTitleSlide && isTitle)) {
    ctx.save()
    ctx.fillStyle = theme.muted
    ctx.font = `12px ${slideFontStack(theme.bodyFont)}`
    ctx.textBaseline = 'bottom'
    if (deck.master.showDate && deck.master.dateText) {
      ctx.textAlign = 'left'
      ctx.fillText(deck.master.dateText, 24, h - 14)
    }
    if (deck.master.showFooter && deck.master.footerText) {
      ctx.textAlign = 'center'
      ctx.fillText(deck.master.footerText, w / 2, h - 14)
    }
    if (deck.master.showSlideNumber) {
      ctx.textAlign = 'right'
      ctx.fillText(String(slideIndex + 1), w - 24, h - 14)
    }
    ctx.restore()
  }

  return canvas
}

async function drawSlideBackground(
  ctx: CanvasRenderingContext2D,
  slide: Slide,
  theme: ResolvedTheme,
  w: number,
  h: number,
) {
  const bg = slide.background
  if (bg?.kind === 'solid' && bg.color) {
    ctx.fillStyle = bg.color
    ctx.fillRect(0, 0, w, h)
  } else if (bg?.kind === 'gradient' && bg.gradient) {
    const grad = ctx.createLinearGradient(0, 0, w, h)
    grad.addColorStop(0, bg.gradient.from)
    grad.addColorStop(1, bg.gradient.to)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
  } else if (bg?.kind === 'image' && bg.imageSrc) {
    ctx.fillStyle = theme.bg
    ctx.fillRect(0, 0, w, h)
    try {
      const img = await loadImage(bg.imageSrc)
      ctx.drawImage(img, 0, 0, w, h)
    } catch {
      // fallback already filled
    }
  } else if (theme.bgGradient) {
    const grad = ctx.createLinearGradient(0, 0, w, h)
    grad.addColorStop(0, theme.bgGradient.from)
    grad.addColorStop(1, theme.bgGradient.to)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
  } else {
    ctx.fillStyle = theme.bg
    ctx.fillRect(0, 0, w, h)
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

async function drawElement(ctx: CanvasRenderingContext2D, el: SlideElement, theme: ResolvedTheme) {
  if (el.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.18)'
    ctx.shadowBlur = 12
    ctx.shadowOffsetY = 4
  }

  if (el.type === 'shape' || el.type === 'action' || el.type === 'equation') {
    const def = getShapeDef(el.type === 'equation' ? 'roundRect' : el.shape)
    const p2d = new Path2D(def.path(el.cornerRadius))
    ctx.save()
    ctx.scale(el.w / 100, el.h / 100)
    if (el.gradient) {
      const g = ctx.createLinearGradient(0, 0, 100, 100)
      g.addColorStop(0, el.gradient.from)
      g.addColorStop(1, el.gradient.to)
      ctx.fillStyle = g
      ctx.fill(p2d)
    } else if (el.fill && el.fill !== 'transparent') {
      ctx.fillStyle = el.fill
      ctx.fill(p2d)
    }
    if (el.strokeWidth && el.strokeColor && el.strokeColor !== 'transparent') {
      ctx.strokeStyle = el.strokeColor
      ctx.lineWidth = (el.strokeWidth * 100) / Math.max(el.w, el.h)
      ctx.stroke(p2d)
    }
    ctx.restore()
    ctx.shadowColor = 'transparent'
    drawWrappedText(ctx, el.type === 'equation' ? el.formula ?? '' : el.text ?? '', el, theme)
    return
  }

  if (el.type === 'text') {
    if (el.fill && el.fill !== 'transparent') {
      ctx.fillStyle = el.fill
      ctx.fillRect(0, 0, el.w, el.h)
    }
    ctx.shadowColor = 'transparent'
    if (el.strokeWidth && el.strokeColor && el.strokeColor !== 'transparent') {
      ctx.strokeStyle = el.strokeColor
      ctx.lineWidth = el.strokeWidth
      ctx.strokeRect(0, 0, el.w, el.h)
    }
    drawWrappedText(ctx, el.text ?? '', el, theme)
    return
  }

  if (el.type === 'line') {
    ctx.strokeStyle = el.strokeColor || theme.accents[0]
    ctx.lineWidth = el.strokeWidth ?? 3
    if (el.strokeStyle === 'dashed') ctx.setLineDash([10, 6])
    else if (el.strokeStyle === 'dotted') ctx.setLineDash([3, 5])
    ctx.beginPath()
    ctx.moveTo(0, el.h / 2)
    ctx.lineTo(el.w, el.h / 2)
    ctx.stroke()
    return
  }

  if (el.type === 'image' && el.src) {
    try {
      const img = await loadImage(el.src)
      ctx.drawImage(img, 0, 0, el.w, el.h)
    } catch {
      ctx.fillStyle = theme.surface
      ctx.fillRect(0, 0, el.w, el.h)
    }
    return
  }

  if (el.type === 'table' && el.table?.cells.length) {
    const rows = el.table.cells
    const cols = Math.max(1, rows[0]?.length ?? 1)
    const cw = el.w / cols
    const rh = el.h / rows.length
    ctx.font = `${el.fontSize ?? 14}px ${slideFontStack(el.fontFamily ?? theme.bodyFont)}`
    rows.forEach((row, ri) => {
      const isHeader = el.table?.headerRow && ri === 0
      const isBanded = el.table?.bandedRows && ri > 0 && ri % 2 === 1
      row.forEach((cell, ci) => {
        ctx.fillStyle = el.table?.cellFills?.[`${ri},${ci}`] || (isHeader ? theme.accents[0] : isBanded ? theme.surface : theme.bg)
        ctx.fillRect(ci * cw, ri * rh, cw, rh)
        ctx.strokeStyle = 'rgba(148,163,184,0.35)'
        ctx.strokeRect(ci * cw, ri * rh, cw, rh)
        ctx.fillStyle = isHeader ? '#ffffff' : el.textColor || theme.text
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(cell.slice(0, 32), ci * cw + 8, ri * rh + rh / 2, cw - 16)
      })
    })
    return
  }

  if (el.type === 'ink' && el.points?.length) {
    ctx.strokeStyle = el.strokeColor || theme.accents[0]
    ctx.lineWidth = el.strokeWidth ?? 4
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    el.points.forEach(([px, py], idx) => {
      if (idx === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    })
    ctx.stroke()
    return
  }

  if (el.type === 'chart' && el.chart) {
    ctx.fillStyle = el.fill || theme.surface
    ctx.fillRect(0, 0, el.w, el.h)
    ctx.fillStyle = theme.text
    ctx.font = `600 15px ${slideFontStack(theme.headingFont)}`
    ctx.fillText(el.chart.title || 'Chart', 16, 26)
    const vals = el.chart.series.flatMap((s) => s.values)
    const maxVal = Math.max(1, ...vals)
    const chartH = el.h - 72
    const chartW = el.w - 48
    const catCount = Math.max(1, el.chart.categories.length)
    const groupW = chartW / catCount
    el.chart.categories.forEach((cat, ci) => {
      const sCount = Math.max(1, el.chart!.series.length)
      const barW = Math.max(8, (groupW - 14) / sCount)
      el.chart!.series.forEach((s, si) => {
        const val = s.values[ci] ?? 0
        const bh = (val / maxVal) * chartH
        ctx.fillStyle = s.color || theme.accents[si % theme.accents.length]
        ctx.fillRect(24 + ci * groupW + si * barW + 4, 44 + chartH - bh, barW - 4, bh)
      })
      ctx.fillStyle = theme.muted
      ctx.font = `11px ${slideFontStack(theme.bodyFont)}`
      ctx.fillText(cat, 24 + ci * groupW + 6, el.h - 10)
    })
    return
  }

  if (el.type === 'smartart' && el.smartart?.items.length) {
    const items = el.smartart.items
    const gap = 12
    const iw = (el.w - gap * (items.length - 1)) / items.length
    items.forEach((it, idx) => {
      ctx.fillStyle = theme.accents[idx % theme.accents.length]
      ctx.fillRect(idx * (iw + gap), 0, iw, el.h)
      ctx.fillStyle = '#ffffff'
      ctx.font = `600 15px ${slideFontStack(theme.headingFont)}`
      ctx.textAlign = 'center'
      ctx.fillText(it.title, idx * (iw + gap) + iw / 2, el.h / 2 - 4, iw - 12)
      if (it.detail) {
        ctx.font = `12px ${slideFontStack(theme.bodyFont)}`
        ctx.fillText(it.detail, idx * (iw + gap) + iw / 2, el.h / 2 + 16, iw - 12)
      }
    })
  }
}

function drawWrappedText(ctx: CanvasRenderingContext2D, raw: string, el: SlideElement, theme: ResolvedTheme) {
  if (!raw.trim()) return
  const pad = el.padding ?? 10
  const size = el.fontSize ?? 18
  const lineH = size * (el.lineHeight ?? 1.35)
  const weight = el.bold ? '700' : '400'
  const style = el.italic ? 'italic' : 'normal'
  ctx.font = `${style} ${weight} ${size}px ${slideFontStack(el.fontFamily ?? theme.bodyFont)}`
  ctx.fillStyle = el.textColor || theme.text
  ctx.textBaseline = 'top'

  const maxW = Math.max(20, el.w - pad * 2)
  const wrapped: string[] = []
  const rawLines = raw.split('\n')
  rawLines.forEach((line, li) => {
    const prefix = el.listStyle === 'bullet' ? '• ' : el.listStyle === 'number' ? `${li + 1}. ` : ''
    const words = `${prefix}${line}`.split(' ')
    let cur = ''
    for (const word of words) {
      const test = cur ? `${cur} ${word}` : word
      if (ctx.measureText(test).width > maxW && cur) {
        wrapped.push(cur)
        cur = word
      } else {
        cur = test
      }
    }
    wrapped.push(cur)
  })

  const totalH = wrapped.length * lineH
  let startY = pad
  if (el.verticalAlign === 'middle') startY = Math.max(pad, (el.h - totalH) / 2)
  else if (el.verticalAlign === 'bottom') startY = Math.max(pad, el.h - pad - totalH)

  const align = el.textAlign ?? 'left'
  ctx.textAlign = align === 'center' ? 'center' : align === 'right' ? 'right' : 'left'
  const drawX = align === 'center' ? el.w / 2 : align === 'right' ? el.w - pad : pad

  wrapped.forEach((line, idx) => {
    ctx.fillText(line, drawX, startY + idx * lineH, maxW)
  })
}

export function exportSlidesPptx(deck: SlidesData, name = 'presentation') {
  const bytes = deckToPptxBytes(deck)
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  downloadBlob(
    new Blob([copy], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }),
    `${name}.pptx`,
  )
}

export async function exportSlidePng(deck: SlidesData, slideIndex: number, name = 'presentation') {
  const slide = deck.slides[slideIndex]
  if (!slide) return
  const canvas = await renderSlideToCanvas(deck, slide, slideIndex, 2)
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'))
  if (blob) downloadBlob(blob, `${name}-slide-${slideIndex + 1}.png`)
}

export async function exportAllSlidesPngZip(deck: SlidesData, name = 'presentation') {
  const entries: Record<string, Uint8Array> = {}
  for (let i = 0; i < deck.slides.length; i++) {
    const slide = deck.slides[i]
    if (slide.hidden) continue
    const canvas = await renderSlideToCanvas(deck, slide, i, 2)
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'))
    if (blob) {
      entries[`slide-${String(i + 1).padStart(2, '0')}.png`] = new Uint8Array(await blob.arrayBuffer())
    }
  }
  const zipped = zipSync(entries)
  const copy = new Uint8Array(zipped.byteLength)
  copy.set(zipped)
  downloadBlob(new Blob([copy], { type: 'application/zip' }), `${name}-slides.zip`)
}

export function exportSlidesOutline(deck: SlidesData, name = 'presentation') {
  const md = deck.slides
    .map((slide, idx) => {
      const title = getSlideTitle(slide, idx)
      const bodyLines = slide.elements
        .filter((e) => e.placeholder !== 'title' && e.text?.trim())
        .flatMap((e) => e.text!.split('\n').map((l) => l.trim()).filter(Boolean))
        .map((l) => `- ${l}`)
      const notes = slide.notes?.trim() ? `\n> Notes: ${slide.notes.trim()}` : ''
      return `# ${title}\n${bodyLines.join('\n')}${notes}`
    })
    .join('\n\n')
  downloadBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${name}-outline.md`)
}

export function exportSlidesJson(deck: SlidesData, name = 'presentation') {
  downloadBlob(
    new Blob([JSON.stringify(deck, null, 2)], { type: 'application/json;charset=utf-8' }),
    `${name}.slides.json`,
  )
}

export function exportSlidesHtml(deck: SlidesData, name = 'presentation') {
  const theme = resolveTheme(deck.themeId, deck.variantIdx, deck.customTheme)
  const sections = deck.slides
    .filter((s) => !s.hidden)
    .map((slide, idx) => {
      const title = esc(getSlideTitle(slide, idx))
      const body = slide.elements
        .filter((e) => e.placeholder !== 'title' && e.text?.trim())
        .map((e) => `<p>${esc(e.text!).replace(/\n/g, '<br>')}</p>`)
        .join('')
      const notes = slide.notes?.trim() ? `<aside>${esc(slide.notes)}</aside>` : ''
      return `<section class="slide"><h1>${title}</h1>${body}${notes}</section>`
    })
    .join('')
  const html =
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(name)}</title>` +
    `<style>body{margin:0;font-family:${slideFontStack(theme.bodyFont)};background:${theme.bg};color:${theme.text}}` +
    `.slide{min-height:100vh;padding:8vh 10vw;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;border-bottom:1px solid rgba(128,128,128,.2)}` +
    `h1{font-family:${slideFontStack(theme.headingFont)};font-size:3rem;margin:0 0 1rem}p{font-size:1.35rem;line-height:1.6}` +
    `aside{margin-top:2rem;font-size:.9rem;opacity:.65}</style></head><body>${sections}</body></html>`
  downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `${name}.html`)
}

/** Opens a crisp print-ready window for PDF / Handouts / Notes Pages printing. */
export async function printSlidesDeck(
  deck: SlidesData,
  mode: 'slides' | 'notes' | 'handouts4' | 'outline',
  includeHidden = false,
) {
  const win = window.open('', '_blank', 'width=1024,height=768')
  if (!win) {
    window.print()
    return
  }
  const targetSlides = deck.slides
    .map((s, idx) => ({ slide: s, idx }))
    .filter(({ slide }) => includeHidden || !slide.hidden)

  let bodyHtml = ''
  if (mode === 'outline') {
    bodyHtml = targetSlides
      .map(
        ({ slide, idx }) =>
          `<div class="outline-item"><h2>${idx + 1}. ${esc(getSlideTitle(slide, idx))}</h2>` +
          slide.elements
            .filter((e) => e.placeholder !== 'title' && e.text?.trim())
            .map((e) => `<p>${esc(e.text!).replace(/\n/g, '<br>')}</p>`)
            .join('') +
          (slide.notes?.trim() ? `<p class="notes"><strong>Notes:</strong> ${esc(slide.notes)}</p>` : '') +
          `</div>`,
      )
      .join('')
  } else {
    const imgs: { url: string; notes: string; num: number }[] = []
    for (const { slide, idx } of targetSlides) {
      const canvas = await renderSlideToCanvas(deck, slide, idx, 1.5)
      imgs.push({ url: canvas.toDataURL('image/png'), notes: slide.notes ?? '', num: idx + 1 })
    }
    if (mode === 'slides') {
      bodyHtml = imgs.map((im) => `<div class="page-slide"><img src="${im.url}" alt="Slide ${im.num}"/></div>`).join('')
    } else if (mode === 'notes') {
      bodyHtml = imgs
        .map(
          (im) =>
            `<div class="page-notes"><img src="${im.url}" alt="Slide ${im.num}"/><div class="notes-box"><h3>Slide ${im.num} Notes</h3><p>${esc(im.notes || '(No speaker notes)').replace(/\n/g, '<br>')}</p></div></div>`,
        )
        .join('')
    } else {
      const pages: string[] = []
      for (let i = 0; i < imgs.length; i += 4) {
        const chunk = imgs.slice(i, i + 4)
        pages.push(
          `<div class="handout-grid">${chunk.map((im) => `<div class="handout-cell"><img src="${im.url}" alt="Slide ${im.num}"/><span>Slide ${im.num}</span></div>`).join('')}</div>`,
        )
      }
      bodyHtml = pages.join('')
    }
  }

  win.document.write(
    `<!doctype html><html><head><title>Print Presentation</title><style>` +
      `*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;color:#111}` +
      `.page-slide{page-break-after:always;display:flex;align-items:center;justify-content:center;height:100vh;padding:12px}.page-slide img{max-width:100%;max-height:100%;border:1px solid #e2e8f0}` +
      `.page-notes{page-break-after:always;padding:24px}.page-notes img{width:100%;border:1px solid #cbd5e1}.notes-box{margin-top:16px;padding:12px;border-top:2px solid #e2e8f0}` +
      `.handout-grid{page-break-after:always;display:grid;grid-template-columns:1fr 1fr;gap:20px;padding:24px}.handout-cell img{width:100%;border:1px solid #cbd5e1}.handout-cell span{display:block;font-size:12px;color:#64748b;margin-top:4px}` +
      `.outline-item{margin:16px 24px;padding-bottom:12px;border-bottom:1px solid #e2e8f0}.notes{color:#475569;font-size:13px}` +
      `@media print{@page{margin:8mm}}</style></head><body>${bodyHtml}</body></html>`,
  )
  win.document.close()
  setTimeout(() => win.print(), 250)
}
