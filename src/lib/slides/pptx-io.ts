import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { emptySlidesDeck, slideUid } from '@/lib/slides/model'
import { getShapeDef, ooxmlToShapePreset } from '@/lib/slides/shapes'
import { resolveTheme } from '@/lib/slides/themes'
import {
  SLIDE_DIMENSIONS,
  type Slide,
  type SlideAspect,
  type SlideElement,
  type SlidesData,
  type TextAlign,
  type TransitionType,
} from '@/lib/slides/types'

const EMU_PER_PX = 9525 // 96 DPI -> 1 inch = 914400 EMU = 96 px
const MAX_PPTX_ENTRIES = 5000
const MAX_PPTX_BYTES = 50 * 1024 * 1024

function escXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function hex6(color: string | undefined, fallback = '0F172A'): string {
  if (!color) return fallback
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())
  if (!m) return fallback
  const raw = m[1]
  return (raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw).toUpperCase()
}

function pxToEmu(px: number): number {
  return Math.round(px * EMU_PER_PX)
}

function emuToPx(emu: number): number {
  return Math.round(emu / EMU_PER_PX)
}

function dataUrlToBytes(dataUrl: string): { ext: string; mime: string; bytes: Uint8Array } | null {
  const match = /^data:(image\/(png|jpeg|jpg|gif|webp));base64,(.+)$/i.exec(dataUrl)
  if (!match) return null
  const mime = match[1].toLowerCase()
  const ext = match[2].toLowerCase() === 'jpeg' ? 'jpg' : match[2].toLowerCase()
  const binary = atob(match[3])
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return { ext, mime, bytes }
}

function bytesToDataUrl(bytes: Uint8Array, ext: string): string {
  const mime =
    ext === 'jpg' || ext === 'jpeg'
      ? 'image/jpeg'
      : ext === 'gif'
        ? 'image/gif'
        : ext === 'webp'
          ? 'image/webp'
          : ext === 'svg'
            ? 'image/svg+xml'
            : 'image/png'
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return `data:${mime};base64,${btoa(binary)}`
}

function algnXml(align?: TextAlign): string {
  if (align === 'center') return 'ctr'
  if (align === 'right') return 'r'
  if (align === 'justify') return 'just'
  return 'l'
}

function anchorXml(vAlign?: 'top' | 'middle' | 'bottom'): string {
  if (vAlign === 'middle') return 'ctr'
  if (vAlign === 'bottom') return 'b'
  return 't'
}

function buildTextBodyXml(el: SlideElement, defaultColor: string, linkRelId?: string): string {
  const text = el.text ?? ''
  const lines = text.split('\n')
  const sz = Math.round((el.fontSize ?? 18) * 100)
  const color = hex6(el.textColor, hex6(defaultColor))
  const font = escXml(el.fontFamily || 'Arial')
  const b = el.bold ? ' b="1"' : ''
  const i = el.italic ? ' i="1"' : ''
  const u = el.underline ? ' u="sng"' : ''
  const strike = el.strike ? ' strike="sngStrike"' : ''
  const algn = algnXml(el.textAlign)
  const anchor = anchorXml(el.verticalAlign)
  const pad = pxToEmu(el.padding ?? 8)

  const linkTag = linkRelId ? `<a:hlinkClick r:id="${linkRelId}"/>` : ''

  const paragraphs = lines
    .map((line) => {
      const bulletXml =
        el.listStyle === 'bullet'
          ? '<a:buChar char="•"/>'
          : el.listStyle === 'number'
            ? '<a:buAutoNum type="arabicPeriod"/>'
            : '<a:buNone/>'
      const pPr = `<a:pPr algn="${algn}">${bulletXml}</a:pPr>`
      const run = line
        ? `<a:r><a:rPr lang="en-US" sz="${sz}"${b}${i}${u}${strike} dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="${font}"/>${linkTag}</a:rPr><a:t>${escXml(line)}</a:t></a:r>`
        : `<a:endParaRPr lang="en-US" sz="${sz}"/>`
      return `<a:p>${pPr}${run}</a:p>`
    })
    .join('')

  return (
    `<p:txBody>` +
    `<a:bodyPr wrap="square" lIns="${pad}" tIns="${pad}" rIns="${pad}" bIns="${pad}" anchor="${anchor}"/>` +
    `<a:lstStyle/>` +
    `${paragraphs || '<a:p/>'}` +
    `</p:txBody>`
  )
}

function transitionToXml(type?: TransitionType, durationMs = 450, direction?: string): string {
  if (!type || type === 'none') return ''
  const spd = durationMs <= 300 ? 'fast' : durationMs >= 750 ? 'slow' : 'med'
  const dir = direction === 'right' ? 'r' : direction === 'up' ? 'u' : direction === 'down' ? 'd' : 'l'
  let inner = '<p:fade/>'
  if (type === 'push') inner = `<p:push dir="${dir}"/>`
  else if (type === 'wipe') inner = `<p:wipe dir="${dir}"/>`
  else if (type === 'split') inner = '<p:split orient="vert" dir="out"/>'
  else if (type === 'cover') inner = `<p:cover dir="${dir}"/>`
  else if (type === 'uncover' || type === 'reveal') inner = `<p:pull dir="${dir}"/>`
  else if (type === 'zoom') inner = '<p:zoom dir="in"/>'
  else if (type === 'dissolve') inner = '<p:dissolve/>'
  else if (type === 'blinds') inner = '<p:blinds dir="vert"/>'
  else if (type === 'cut') inner = '<p:cut/>'
  else if (type === 'flip' || type === 'cube') inner = '<p:comb dir="horz"/>'
  else if (type === 'morph') inner = '<p:fade/>'
  return `<p:transition spd="${spd}">${inner}</p:transition>`
}

function elementFillXml(el: SlideElement): string {
  if (el.gradient) {
    const ang = Math.round(((el.gradient.angle ?? 135) % 360) * 60000)
    return (
      `<a:gradFill><a:gsLst>` +
      `<a:gs pos="0"><a:srgbClr val="${hex6(el.gradient.from)}"/></a:gs>` +
      `<a:gs pos="100000"><a:srgbClr val="${hex6(el.gradient.to)}"/></a:gs>` +
      `</a:gsLst><a:lin ang="${ang}" scaled="1"/></a:gradFill>`
    )
  }
  if (!el.fill || el.fill === 'transparent') return '<a:noFill/>'
  return `<a:solidFill><a:srgbClr val="${hex6(el.fill)}"/></a:solidFill>`
}

function elementStrokeXml(el: SlideElement): string {
  if (!el.strokeWidth || !el.strokeColor || el.strokeColor === 'transparent') return ''
  const w = pxToEmu(el.strokeWidth)
  const dash =
    el.strokeStyle === 'dashed'
      ? '<a:prstDash val="dash"/>'
      : el.strokeStyle === 'dotted'
        ? '<a:prstDash val="dot"/>'
        : ''
  const head = el.startHead && el.startHead !== 'none' ? `<a:headEnd type="${el.startHead === 'arrow' ? 'triangle' : el.startHead === 'circle' ? 'oval' : 'diamond'}"/>` : ''
  const tail = el.endHead && el.endHead !== 'none' ? `<a:tailEnd type="${el.endHead === 'arrow' ? 'triangle' : el.endHead === 'circle' ? 'oval' : 'diamond'}"/>` : ''
  return `<a:ln w="${w}"><a:solidFill><a:srgbClr val="${hex6(el.strokeColor)}"/></a:solidFill>${dash}${head}${tail}</a:ln>`
}

/** Exports a SlidesData deck into a real, standards-compliant OOXML `.pptx` byte array. */
export function deckToPptxBytes(deck: SlidesData): Uint8Array {
  const theme = resolveTheme(deck.themeId, deck.variantIdx, deck.customTheme)
  const { w: sw, h: sh } = SLIDE_DIMENSIONS[deck.aspect]
  const files: Record<string, Uint8Array> = {}
  const contentTypeOverrides: string[] = [
    '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>',
    '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>',
    '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>',
    '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>',
  ]
  const mediaExts = new Set<string>()
  let mediaCounter = 0

  const presRels: string[] = [
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>',
  ]
  const sldIdLst: string[] = []

  deck.slides.forEach((slide, slideIndex) => {
    const num = slideIndex + 1
    const slideRelId = `rId${num + 1}`
    presRels.push(
      `<Relationship Id="${slideRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${num}.xml"/>`,
    )
    sldIdLst.push(`<p:sldId id="${256 + slideIndex}" r:id="${slideRelId}"/>`)
    contentTypeOverrides.push(
      `<Override PartName="/ppt/slides/slide${num}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
    )

    const slideRels: string[] = [
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>',
    ]
    let nextSlideRel = 2

    // Background XML
    let bgXml = ''
    if (slide.background?.kind === 'solid' && slide.background.color) {
      bgXml = `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${hex6(slide.background.color)}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`
    } else if (slide.background?.kind === 'gradient' && slide.background.gradient) {
      const g = slide.background.gradient
      bgXml =
        `<p:bg><p:bgPr><a:gradFill><a:gsLst>` +
        `<a:gs pos="0"><a:srgbClr val="${hex6(g.from)}"/></a:gs>` +
        `<a:gs pos="100000"><a:srgbClr val="${hex6(g.to)}"/></a:gs>` +
        `</a:gsLst><a:lin ang="${Math.round(((g.angle ?? 135) % 360) * 60000)}" scaled="1"/></a:gradFill><a:effectLst/></p:bgPr></p:bg>`
    } else if (theme.bgGradient) {
      bgXml =
        `<p:bg><p:bgPr><a:gradFill><a:gsLst>` +
        `<a:gs pos="0"><a:srgbClr val="${hex6(theme.bgGradient.from)}"/></a:gs>` +
        `<a:gs pos="100000"><a:srgbClr val="${hex6(theme.bgGradient.to)}"/></a:gs>` +
        `</a:gsLst><a:lin ang="${Math.round(((theme.bgGradient.angle ?? 135) % 360) * 60000)}" scaled="1"/></a:gradFill><a:effectLst/></p:bgPr></p:bg>`
    } else {
      bgXml = `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${hex6(theme.bg, 'FFFFFF')}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`
    }

    const shapesXml: string[] = []
    let shapeId = 2

    for (const el of slide.elements) {
      if (el.hidden) continue
      const curId = shapeId++
      const x = pxToEmu(el.x)
      const y = pxToEmu(el.y)
      const cx = pxToEmu(el.w)
      const cy = pxToEmu(el.h)
      const rot = el.rotation ? ` rot="${Math.round(el.rotation * 60000)}"` : ''
      const flipH = el.flipH ? ' flipH="1"' : ''
      const flipV = el.flipV ? ' flipV="1"' : ''
      const xfrm = `<a:xfrm${rot}${flipH}${flipV}><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>`
      const name = escXml(el.name || el.type)

      let linkRelId: string | undefined
      if (el.link?.kind === 'url' && el.link.url) {
        linkRelId = `rId${nextSlideRel++}`
        slideRels.push(
          `<Relationship Id="${linkRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escXml(el.link.url)}" TargetMode="External"/>`,
        )
      }

      if (el.type === 'text' || el.type === 'shape' || el.type === 'action' || el.type === 'equation') {
        const isTextBox = el.type === 'text'
        const prst = isTextBox ? 'rect' : el.type === 'equation' ? 'roundRect' : getShapeDef(el.shape).ooxml
        const textEl = el.type === 'equation' ? { ...el, text: el.formula || el.text || '' } : el
        shapesXml.push(
          `<p:sp>` +
            `<p:nvSpPr><p:cNvPr id="${curId}" name="${name}" descr="${escXml(el.altText ?? '')}"/><p:cNvSpPr${isTextBox ? ' txBox="1"' : ''}/><p:nvPr/></p:nvSpPr>` +
            `<p:spPr>${xfrm}<a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>${elementFillXml(el)}${elementStrokeXml(el)}</p:spPr>` +
            `${buildTextBodyXml(textEl, theme.text, linkRelId)}` +
          `</p:sp>`,
        )
      } else if (el.type === 'line') {
        shapesXml.push(
          `<p:cxnSp>` +
            `<p:nvCxnSpPr><p:cNvPr id="${curId}" name="${name}"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr>` +
            `<p:spPr>${xfrm}<a:prstGeom prst="line"><a:avLst/></a:prstGeom>${elementStrokeXml(el)}</p:spPr>` +
          `</p:cxnSp>`,
        )
      } else if (el.type === 'image' && el.src) {
        const decoded = dataUrlToBytes(el.src)
        if (decoded) {
          mediaCounter++
          mediaExts.add(decoded.ext)
          const mediaPath = `ppt/media/image${mediaCounter}.${decoded.ext}`
          files[mediaPath] = decoded.bytes
          const imgRelId = `rId${nextSlideRel++}`
          slideRels.push(
            `<Relationship Id="${imgRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${mediaCounter}.${decoded.ext}"/>`,
          )
          shapesXml.push(
            `<p:pic>` +
              `<p:nvPicPr><p:cNvPr id="${curId}" name="${name}" descr="${escXml(el.altText ?? '')}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>` +
              `<p:blipFill><a:blip r:embed="${imgRelId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
              `<p:spPr>${xfrm}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${elementStrokeXml(el)}</p:spPr>` +
            `</p:pic>`,
          )
        }
      } else if (el.type === 'table' && el.table?.cells.length) {
        const rows = el.table.cells
        const colCount = Math.max(1, rows[0]?.length ?? 1)
        const colW = Math.round(cx / colCount)
        const rowH = Math.round(cy / rows.length)
        const gridCols = Array.from({ length: colCount }, () => `<a:gridCol w="${colW}"/>`).join('')
        const trXml = rows
          .map((row, ri) => {
            const isHeader = el.table?.headerRow && ri === 0
            const isBanded = el.table?.bandedRows && ri > 0 && ri % 2 === 1
            const tcs = row
              .map((cell, ci) => {
                const customFill = el.table?.cellFills?.[`${ri},${ci}`]
                const bg = customFill
                  ? hex6(customFill)
                  : isHeader
                    ? hex6(theme.accents[0])
                    : isBanded
                      ? hex6(theme.surface)
                      : hex6(theme.bg, 'FFFFFF')
                const fg = isHeader ? 'FFFFFF' : hex6(el.textColor, hex6(theme.text))
                const align = algnXml(el.table?.cellAligns?.[`${ri},${ci}`] ?? 'left')
                return (
                  `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>` +
                  `<a:p><a:pPr algn="${align}"/><a:r><a:rPr lang="en-US" sz="${Math.round((el.fontSize ?? 14) * 100)}"${isHeader ? ' b="1"' : ''}><a:solidFill><a:srgbClr val="${fg}"/></a:solidFill></a:rPr><a:t>${escXml(cell)}</a:t></a:r></a:p>` +
                  `</a:txBody><a:tcPr><a:solidFill><a:srgbClr val="${bg}"/></a:solidFill></a:tcPr></a:tc>`
                )
              })
              .join('')
            return `<a:tr h="${rowH}">${tcs}</a:tr>`
          })
          .join('')
        shapesXml.push(
          `<p:graphicFrame>` +
            `<p:nvGraphicFramePr><p:cNvPr id="${curId}" name="${name}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>` +
            `<p:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></p:xfrm>` +
            `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">` +
            `<a:tbl><a:tblPr firstRow="${el.table.headerRow ? '1' : '0'}" bandRow="${el.table.bandedRows ? '1' : '0'}"/><a:tblGrid>${gridCols}</a:tblGrid>${trXml}</a:tbl>` +
            `</a:graphicData></a:graphic>` +
          `</p:graphicFrame>`,
        )
      } else if (el.type === 'smartart' && el.smartart?.items.length) {
        // Export each SmartArt item as crisp native rounded cards so PowerPoint can edit them directly
        const items = el.smartart.items
        const n = items.length
        const gap = 10
        const itemW = Math.max(40, (el.w - gap * (n - 1)) / n)
        items.forEach((it, idx) => {
          const itemId = shapeId++
          const ix = pxToEmu(el.x + idx * (itemW + gap))
          const iw = pxToEmu(itemW)
          const fill = hex6(theme.accents[idx % theme.accents.length])
          const cardText = it.detail ? `${it.title}\n${it.detail}` : it.title
          shapesXml.push(
            `<p:sp>` +
              `<p:nvSpPr><p:cNvPr id="${itemId}" name="${escXml(it.title)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
              `<p:spPr><a:xfrm><a:off x="${ix}" y="${y}"/><a:ext cx="${iw}" cy="${cy}"/></a:xfrm><a:prstGeom prst="${el.smartart?.layout === 'chevron' ? 'chevron' : 'roundRect'}"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${fill}"/></a:solidFill></p:spPr>` +
              `${buildTextBodyXml({ ...el, text: cardText, textColor: '#ffffff', textAlign: 'center', verticalAlign: 'middle', fontSize: 15, bold: true }, '#ffffff')}` +
            `</p:sp>`,
          )
        })
      } else if (el.type === 'chart' && el.chart) {
        // Export chart data summary card so data survives cleanly in PowerPoint
        const summary = [
          el.chart.title || 'Chart',
          ...el.chart.categories.map((cat, ci) => `${cat}: ${el.chart!.series.map((s) => `${s.name}=${s.values[ci] ?? 0}`).join(', ')}`),
        ].join('\n')
        shapesXml.push(
          `<p:sp>` +
            `<p:nvSpPr><p:cNvPr id="${curId}" name="${escXml(el.chart.title || 'Chart')}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
            `<p:spPr>${xfrm}<a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${hex6(theme.surface)}"/></a:solidFill><a:ln w="12700"><a:solidFill><a:srgbClr val="${hex6(theme.accents[0])}"/></a:solidFill></a:ln></p:spPr>` +
            `${buildTextBodyXml({ ...el, text: summary, fontSize: 14, textColor: theme.text, textAlign: 'left', verticalAlign: 'top' }, theme.text)}` +
          `</p:sp>`,
        )
      }
    }

    // Speaker notes part
    if (slide.notes?.trim()) {
      const notesRelId = `rId${nextSlideRel++}`
      slideRels.push(
        `<Relationship Id="${notesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${num}.xml"/>`,
      )
      contentTypeOverrides.push(
        `<Override PartName="/ppt/notesSlides/notesSlide${num}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`,
      )
      const noteParas = slide.notes
        .split('\n')
        .map((line) => `<a:p><a:r><a:rPr lang="en-US"/><a:t>${escXml(line)}</a:t></a:r></a:p>`)
        .join('')
      files[`ppt/notesSlides/notesSlide${num}.xml`] = strToU8(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">` +
          `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>` +
          `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${noteParas}</p:txBody></p:sp>` +
          `</p:spTree></p:cSld></p:notes>`,
      )
      files[`ppt/notesSlides/_rels/notesSlide${num}.xml.rels`] = strToU8(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide${num}.xml"/>` +
          `</Relationships>`,
      )
    }

    const showAttr = slide.hidden ? ' show="0"' : ''
    const transXml = slide.transition ? transitionToXml(slide.transition.type, slide.transition.durationMs, slide.transition.direction) : ''
    files[`ppt/slides/slide${num}.xml`] = strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"${showAttr}>` +
        `<p:cSld>${bgXml}<p:spTree>` +
        `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
        `<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>` +
        `${shapesXml.join('')}` +
        `</p:spTree></p:cSld>${transXml}</p:sld>`,
    )
    files[`ppt/slides/_rels/slide${num}.xml.rels`] = strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${slideRels.join('')}</Relationships>`,
    )
  })

  const extDefaults = [
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    ...Array.from(mediaExts).map((ext) => {
      const ct = ext === 'jpg' ? 'image/jpeg' : ext === 'gif' ? 'image/gif' : ext === 'webp' ? 'image/webp' : 'image/png'
      return `<Default Extension="${ext}" ContentType="${ct}"/>`
    }),
  ]

  files['[Content_Types].xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${extDefaults.join('')}${contentTypeOverrides.join('')}</Types>`,
  )
  files['_rels/.rels'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>` +
      `</Relationships>`,
  )
  files['ppt/presentation.xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">` +
      `<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
      `<p:sldIdLst>${sldIdLst.join('')}</p:sldIdLst>` +
      `<p:sldSz cx="${pxToEmu(sw)}" cy="${pxToEmu(sh)}" type="${deck.aspect === '4:3' ? 'screen4x3' : 'screen16x9'}"/>` +
      `<p:notesSz cx="${pxToEmu(sh)}" cy="${pxToEmu(sw)}"/>` +
      `</p:presentation>`,
  )
  files['ppt/_rels/presentation.xml.rels'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${presRels.join('')}</Relationships>`,
  )
  files['ppt/slideMasters/slideMaster1.xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">` +
      `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>` +
      `<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>` +
      `<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`,
  )
  files['ppt/slideMasters/_rels/slideMaster1.xml.rels'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>` +
      `</Relationships>`,
  )
  files['ppt/slideLayouts/slideLayout1.xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank">` +
      `<p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld></p:sldLayout>`,
  )
  files['ppt/slideLayouts/_rels/slideLayout1.xml.rels'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>` +
      `</Relationships>`,
  )
  files['ppt/theme/theme1.xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${escXml(theme.name)}">` +
      `<a:themeElements><a:clrScheme name="${escXml(theme.name)}">` +
      `<a:dk1><a:srgbClr val="${hex6(theme.text)}"/></a:dk1><a:lt1><a:srgbClr val="${hex6(theme.bg, 'FFFFFF')}"/></a:lt1>` +
      `<a:dk2><a:srgbClr val="${hex6(theme.muted)}"/></a:dk2><a:lt2><a:srgbClr val="${hex6(theme.surface)}"/></a:lt2>` +
      `<a:accent1><a:srgbClr val="${hex6(theme.accents[0])}"/></a:accent1>` +
      `<a:accent2><a:srgbClr val="${hex6(theme.accents[1] ?? theme.accents[0])}"/></a:accent2>` +
      `<a:accent3><a:srgbClr val="${hex6(theme.accents[2] ?? theme.accents[0])}"/></a:accent3>` +
      `<a:accent4><a:srgbClr val="${hex6(theme.accents[3] ?? theme.accents[0])}"/></a:accent4>` +
      `<a:accent5><a:srgbClr val="${hex6(theme.accents[4] ?? theme.accents[0])}"/></a:accent5>` +
      `<a:accent6><a:srgbClr val="${hex6(theme.accents[5] ?? theme.accents[0])}"/></a:accent6>` +
      `<a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink>` +
      `</a:clrScheme>` +
      `<a:fontScheme name="Pad"><a:majorFont><a:latin typeface="${escXml(theme.headingFont)}"/></a:majorFont><a:minorFont><a:latin typeface="${escXml(theme.bodyFont)}"/></a:minorFont></a:fontScheme>` +
      `<a:fmtScheme name="Pad"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>` +
      `</a:themeElements></a:theme>`,
  )

  return zipSync(files)
}

function findDirectChild(el: Element, localName: string): Element | null {
  for (const child of Array.from(el.children)) {
    if (child.localName === localName) return child
  }
  return null
}

function findDescendants(el: Element, localName: string): Element[] {
  return Array.from(el.getElementsByTagName('*')).filter((n) => n.localName === localName)
}

function parseRelsMap(xmlText: string | undefined): Map<string, { type: string; target: string }> {
  const map = new Map<string, { type: string; target: string }>()
  if (!xmlText) return map
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml')
  for (const rel of findDescendants(doc.documentElement, 'Relationship')) {
    const id = rel.getAttribute('Id')
    const target = rel.getAttribute('Target')
    const type = rel.getAttribute('Type') ?? ''
    if (id && target) map.set(id, { type, target })
  }
  return map
}

function resolveZipPath(baseDir: string, target: string): string {
  const parts = `${baseDir}/${target}`.split('/')
  const out: string[] = []
  for (const part of parts) {
    if (!part || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return out.join('/')
}

/** Imports a `.pptx` archive into a native SlidesData deck. */
export function pptxBytesToDeck(bytes: Uint8Array): SlidesData {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('Invalid .pptx file (not a ZIP archive). Legacy .ppt files are not supported.')
  }
  const archive = unzipSync(bytes)
  const keys = Object.keys(archive)
  if (keys.length > MAX_PPTX_ENTRIES) {
    throw new Error('Archive exceeds maximum supported entry count.')
  }
  let totalBytes = 0
  for (const k of keys) totalBytes += archive[k].byteLength
  if (totalBytes > MAX_PPTX_BYTES) {
    throw new Error('Decompressed .pptx archive exceeds the 50 MB import limit.')
  }

  const presEntry = archive['ppt/presentation.xml']
  if (!presEntry) throw new Error('Invalid .pptx file (missing ppt/presentation.xml).')
  const presDoc = new DOMParser().parseFromString(strFromU8(presEntry), 'application/xml')
  const presRels = parseRelsMap(archive['ppt/_rels/presentation.xml.rels'] ? strFromU8(archive['ppt/_rels/presentation.xml.rels']) : undefined)

  // Determine aspect ratio & scale factor to fit our coordinate system
  const sldSz = findDescendants(presDoc.documentElement, 'sldSz')[0]
  const rawCx = Number(sldSz?.getAttribute('cx') ?? pxToEmu(960))
  const rawCy = Number(sldSz?.getAttribute('cy') ?? pxToEmu(540))
  const ratio = rawCx / Math.max(1, rawCy)
  const aspect: SlideAspect = ratio < 1.45 ? '4:3' : ratio < 1.7 ? '16:10' : '16:9'
  const dim = SLIDE_DIMENSIONS[aspect]
  const scaleX = dim.w / Math.max(1, emuToPx(rawCx))
  const scaleY = dim.h / Math.max(1, emuToPx(rawCy))

  // Ordered slide paths from sldIdLst
  const slidePaths: string[] = []
  for (const sldId of findDescendants(presDoc.documentElement, 'sldId')) {
    const rid = sldId.getAttribute('r:id') || sldId.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
    const rel = rid ? presRels.get(rid) : undefined
    if (rel) slidePaths.push(resolveZipPath('ppt', rel.target))
  }
  if (!slidePaths.length) {
    // Fallback: sort ppt/slides/slideN.xml numerically
    const fallback = keys
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => Number(a.match(/\d+/)?.[0] ?? 0) - Number(b.match(/\d+/)?.[0] ?? 0))
    slidePaths.push(...fallback)
  }

  const slides: Slide[] = []
  for (const slidePath of slidePaths.slice(0, 200)) {
    const entry = archive[slidePath]
    if (!entry) continue
    const doc = new DOMParser().parseFromString(strFromU8(entry), 'application/xml')
    const slideName = slidePath.split('/').pop()!
    const relsPath = `ppt/slides/_rels/${slideName}.rels`
    const sRels = parseRelsMap(archive[relsPath] ? strFromU8(archive[relsPath]) : undefined)

    const hidden = doc.documentElement.getAttribute('show') === '0'
    const elements: SlideElement[] = []

    // Background
    let background: Slide['background']
    const bgEl = findDescendants(doc.documentElement, 'bg')[0]
    if (bgEl) {
      const grad = findDescendants(bgEl, 'gradFill')[0]
      const solid = findDescendants(bgEl, 'solidFill')[0]
      if (grad) {
        const stops = findDescendants(grad, 'srgbClr').map((c) => c.getAttribute('val')).filter((v): v is string => Boolean(v))
        if (stops.length >= 2) {
          background = { kind: 'gradient', gradient: { type: 'linear', angle: 135, from: `#${stops[0]}`, to: `#${stops[stops.length - 1]}` } }
        }
      } else if (solid) {
        const clr = findDescendants(solid, 'srgbClr')[0]?.getAttribute('val')
        if (clr) background = { kind: 'solid', color: `#${clr}` }
      }
    }

    // Transition
    let transition: Slide['transition']
    const transEl = findDescendants(doc.documentElement, 'transition')[0]
    if (transEl) {
      const childName = transEl.children[0]?.localName
      const map: Record<string, TransitionType> = {
        fade: 'fade', push: 'push', wipe: 'wipe', split: 'split', cover: 'cover',
        pull: 'uncover', zoom: 'zoom', dissolve: 'dissolve', blinds: 'blinds', cut: 'cut',
      }
      if (childName && map[childName]) {
        transition = { type: map[childName], durationMs: 450 }
      }
    }

    const spTree = findDescendants(doc.documentElement, 'spTree')[0]
    if (spTree) {
      for (const node of Array.from(spTree.children)) {
        const tag = node.localName
        const xfrm = findDescendants(node, 'xfrm')[0]
        const off = xfrm ? findDirectChild(xfrm, 'off') : null
        const ext = xfrm ? findDirectChild(xfrm, 'ext') : null
        const x = Math.round(emuToPx(Number(off?.getAttribute('x') ?? 0)) * scaleX)
        const y = Math.round(emuToPx(Number(off?.getAttribute('y') ?? 0)) * scaleY)
        const w = Math.max(24, Math.round(emuToPx(Number(ext?.getAttribute('cx') ?? pxToEmu(200))) * scaleX))
        const h = Math.max(20, Math.round(emuToPx(Number(ext?.getAttribute('cy') ?? pxToEmu(80))) * scaleY))
        const rot = xfrm?.getAttribute('rot') ? Math.round(Number(xfrm.getAttribute('rot')) / 60000) : undefined

        if (tag === 'sp') {
          const spPr = findDirectChild(node, 'spPr')
          const txBody = findDirectChild(node, 'txBody')
          const prst = spPr ? findDescendants(spPr, 'prstGeom')[0]?.getAttribute('prst') : null
          const fillNode = spPr ? findDirectChild(spPr, 'solidFill') : null
          const fillVal = fillNode ? findDescendants(fillNode, 'srgbClr')[0]?.getAttribute('val') : null
          const lnNode = spPr ? findDirectChild(spPr, 'ln') : null
          const lnColor = lnNode ? findDescendants(lnNode, 'srgbClr')[0]?.getAttribute('val') : null
          const lnWidth = lnNode?.getAttribute('w') ? Math.max(1, emuToPx(Number(lnNode.getAttribute('w')))) : 0
          const cNvSpPr = findDescendants(node, 'cNvSpPr')[0]
          const isTxBox = cNvSpPr?.getAttribute('txBox') === '1' || (!fillVal && !lnColor)

          const paras = txBody ? findDescendants(txBody, 'p') : []
          const lines: string[] = []
          let fontSize = 18
          let bold = false
          let italic = false
          let underline = false
          let textColor: string | undefined
          let textAlign: TextAlign = 'left'
          let listStyle: 'none' | 'bullet' | 'number' = 'none'

          paras.forEach((p, pi) => {
            const pPr = findDirectChild(p, 'pPr')
            if (pi === 0 && pPr) {
              const al = pPr.getAttribute('algn')
              if (al === 'ctr') textAlign = 'center'
              else if (al === 'r') textAlign = 'right'
              else if (al === 'just') textAlign = 'justify'
              if (findDirectChild(pPr, 'buChar')) listStyle = 'bullet'
              else if (findDirectChild(pPr, 'buAutoNum')) listStyle = 'number'
            }
            const runs = findDescendants(p, 'r')
            let lineText = ''
            runs.forEach((r, ri) => {
              const rPr = findDirectChild(r, 'rPr')
              if (pi === 0 && ri === 0 && rPr) {
                const szAttr = Number(rPr.getAttribute('sz'))
                if (Number.isFinite(szAttr) && szAttr > 0) fontSize = Math.max(10, Math.min(120, Math.round(szAttr / 100)))
                if (rPr.getAttribute('b') === '1') bold = true
                if (rPr.getAttribute('i') === '1') italic = true
                if (rPr.getAttribute('u') && rPr.getAttribute('u') !== 'none') underline = true
                const cVal = findDescendants(rPr, 'srgbClr')[0]?.getAttribute('val')
                if (cVal) textColor = `#${cVal}`
              }
              for (const t of findDescendants(r, 't')) lineText += t.textContent ?? ''
            })
            lines.push(lineText)
          })

          const text = lines.join('\n').trimEnd()
          if (isTxBox && !text && !fillVal) continue

          elements.push({
            id: slideUid(),
            type: isTxBox ? 'text' : 'shape',
            shape: isTxBox ? undefined : ooxmlToShapePreset(prst),
            x,
            y,
            w,
            h,
            rotation: rot,
            text,
            fontSize,
            bold: bold || undefined,
            italic: italic || undefined,
            underline: underline || undefined,
            textColor: textColor ?? (fillVal ? '#ffffff' : '#0f172a'),
            textAlign,
            listStyle,
            verticalAlign: isTxBox ? 'top' : 'middle',
            fill: fillVal ? `#${fillVal}` : undefined,
            strokeColor: lnColor ? `#${lnColor}` : undefined,
            strokeWidth: lnWidth || undefined,
            padding: 8,
          })
        } else if (tag === 'cxnSp') {
          const spPr = findDirectChild(node, 'spPr')
          const lnNode = spPr ? findDirectChild(spPr, 'ln') : null
          const lnColor = lnNode ? findDescendants(lnNode, 'srgbClr')[0]?.getAttribute('val') : null
          elements.push({
            id: slideUid(),
            type: 'line',
            x,
            y,
            w: Math.max(20, w),
            h: Math.max(16, h),
            rotation: rot,
            strokeColor: lnColor ? `#${lnColor}` : '#2563eb',
            strokeWidth: 3,
            endHead: lnNode && findDirectChild(lnNode, 'tailEnd') ? 'arrow' : 'none',
          })
        } else if (tag === 'pic') {
          const blip = findDescendants(node, 'blip')[0]
          const rid =
            blip?.getAttribute('r:embed') ||
            blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed')
          const rel = rid ? sRels.get(rid) : undefined
          if (rel) {
            const mediaPath = resolveZipPath('ppt/slides', rel.target)
            const mediaBytes = archive[mediaPath]
            if (mediaBytes && mediaBytes.byteLength <= 450_000) {
              const ext = mediaPath.split('.').pop()?.toLowerCase() ?? 'png'
              elements.push({
                id: slideUid(),
                type: 'image',
                x,
                y,
                w,
                h,
                rotation: rot,
                src: bytesToDataUrl(mediaBytes, ext),
                altText: findDescendants(node, 'cNvPr')[0]?.getAttribute('descr') ?? '',
              })
            }
          }
        } else if (tag === 'graphicFrame') {
          const tbl = findDescendants(node, 'tbl')[0]
          if (tbl) {
            const cells = findDescendants(tbl, 'tr').map((tr) =>
              findDescendants(tr, 'tc').map((tc) =>
                findDescendants(tc, 't')
                  .map((t) => t.textContent ?? '')
                  .join('')
                  .trim(),
              ),
            )
            if (cells.length) {
              elements.push({
                id: slideUid(),
                type: 'table',
                x,
                y,
                w,
                h,
                table: { cells, headerRow: true, bandedRows: true },
              })
            }
          }
        }
      }
    }

    // Speaker notes if linked
    let notes = ''
    for (const rel of sRels.values()) {
      if (rel.type.includes('notesSlide')) {
        const notesPath = resolveZipPath('ppt/slides', rel.target)
        const notesBytes = archive[notesPath]
        if (notesBytes) {
          const notesDoc = new DOMParser().parseFromString(strFromU8(notesBytes), 'application/xml')
          const bodySp = findDescendants(notesDoc.documentElement, 'sp').find((sp) =>
            findDescendants(sp, 'ph').some((ph) => ph.getAttribute('type') === 'body'),
          )
          if (bodySp) {
            notes = findDescendants(bodySp, 'p')
              .map((p) => findDescendants(p, 't').map((t) => t.textContent ?? '').join(''))
              .join('\n')
              .trim()
          }
        }
      }
    }

    slides.push({
      id: slideUid(),
      layout: 'blank',
      ...(hidden ? { hidden: true } : {}),
      ...(background ? { background } : {}),
      ...(transition ? { transition } : {}),
      notes,
      elements,
    })
  }

  const deck = emptySlidesDeck(aspect, 'swiss')
  deck.slides = slides.length ? slides : deck.slides
  return deck
}
