import DOMPurify from 'dompurify'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { htmlToMarkdown, markdownToHtml } from '@/lib/markdown'

const SANITIZE_CONFIG = {
  FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
  FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

/** Normalize a CSS color (`#rgb`, `#rrggbb`, `rgb(r,g,b)`) to 6-digit uppercase hex without `#`. */
function cssColorToHex(color: string | null | undefined): string | null {
  if (!color) return null
  const trimmed = color.trim()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed)
  if (hex) {
    const raw = hex[1]
    return (raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw).toUpperCase()
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(trimmed)
  if (!rgb) return null
  return [rgb[1], rgb[2], rgb[3]]
    .map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
}

interface RunMarks {
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  sup?: boolean
  sub?: boolean
  color?: string
  bg?: string
  sizeHalfPt?: number
}

function collectRuns(node: Node, marks: RunMarks): string[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? ''
    if (!text) return []
    const rPr: string[] = []
    if (marks.bold) rPr.push('<w:b/>')
    if (marks.italic) rPr.push('<w:i/>')
    if (marks.underline) rPr.push('<w:u w:val="single"/>')
    if (marks.strike) rPr.push('<w:strike/>')
    if (marks.sup) rPr.push('<w:vertAlign w:val="superscript"/>')
    if (marks.sub) rPr.push('<w:vertAlign w:val="subscript"/>')
    if (marks.color) rPr.push(`<w:color w:val="${marks.color}"/>`)
    if (marks.bg) rPr.push(`<w:shd w:val="clear" w:color="auto" w:fill="${marks.bg}"/>`)
    if (marks.sizeHalfPt) rPr.push(`<w:sz w:val="${marks.sizeHalfPt}"/><w:szCs w:val="${marks.sizeHalfPt}"/>`)
    const props = rPr.length ? `<w:rPr>${rPr.join('')}</w:rPr>` : ''
    return [`<w:r>${props}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`]
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return []
  const el = node as HTMLElement
  const tag = el.tagName.toLowerCase()
  if (tag === 'br') return ['<w:r><w:br/></w:r>']
  const next: RunMarks = { ...marks }
  if (tag === 'strong' || tag === 'b') next.bold = true
  if (tag === 'em' || tag === 'i') next.italic = true
  if (tag === 'u') next.underline = true
  if (tag === 's' || tag === 'del' || tag === 'strike') next.strike = true
  if (tag === 'sup') next.sup = true
  if (tag === 'sub') next.sub = true
  const color = cssColorToHex(el.style?.color)
  if (color) next.color = color
  const bg = cssColorToHex(el.style?.backgroundColor || (tag === 'mark' ? el.getAttribute('data-color') || '#fef08a' : null))
  if (bg) next.bg = bg
  const fontSize = el.style?.fontSize
  if (fontSize) {
    const px = parseFloat(fontSize)
    if (Number.isFinite(px) && px > 0) next.sizeHalfPt = Math.round(px * 0.75 * 2)
  }
  const out: string[] = []
  el.childNodes.forEach((child) => out.push(...collectRuns(child, next)))
  return out
}

function paragraphXml(el: HTMLElement, extraPPr = '', prefix = ''): string {
  const align = el.style?.textAlign
  const jc =
    align === 'center'
      ? '<w:jc w:val="center"/>'
      : align === 'right'
        ? '<w:jc w:val="right"/>'
        : align === 'justify'
          ? '<w:jc w:val="both"/>'
          : ''
  const pPr = extraPPr || jc ? `<w:pPr>${extraPPr}${jc}</w:pPr>` : ''
  const runs = collectRuns(el, {})
  const prefixRun = prefix ? `<w:r><w:t xml:space="preserve">${escapeXml(prefix)}</w:t></w:r>` : ''
  return `<w:p>${pPr}${prefixRun}${runs.join('')}</w:p>`
}

function blockToDocxXml(node: Node): string[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.textContent ?? '').trim()
    return text ? [`<w:p><w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`] : []
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return []
  const el = node as HTMLElement
  const tag = el.tagName.toLowerCase()
  if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
    const level = tag[1]
    return [paragraphXml(el, `<w:pStyle w:val="Heading${level}"/>`)]
  }
  if (tag === 'p' || tag === 'div') return [paragraphXml(el)]
  if (tag === 'blockquote') {
    return [paragraphXml(el, '<w:ind w:left="720"/>')]
  }
  if (tag === 'pre') {
    return [paragraphXml(el, '<w:ind w:left="360"/>')]
  }
  if (tag === 'hr') {
    return ['<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="CCCCCC"/></w:pBdr></w:pPr></w:p>']
  }
  if (tag === 'ul' || tag === 'ol') {
    const items: string[] = []
    let index = 1
    Array.from(el.children).forEach((child) => {
      if (child.tagName.toLowerCase() !== 'li') return
      const li = child as HTMLElement
      const checked = li.getAttribute('data-checked')
      const prefix =
        checked !== null ? (checked === 'true' ? '☑ ' : '☐ ') : tag === 'ol' ? `${index++}. ` : '• '
      items.push(paragraphXml(li, '<w:ind w:left="360"/>', prefix))
    })
    return items
  }
  if (tag === 'table') {
    const rows = Array.from(el.querySelectorAll('tr')).map((tr) => {
      const cells = Array.from(tr.children)
        .filter((c) => c.tagName.toLowerCase() === 'td' || c.tagName.toLowerCase() === 'th')
        .map((cell) => {
          const isHeader = cell.tagName.toLowerCase() === 'th'
          const shd = isHeader ? '<w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="F3F4F6"/></w:tcPr>' : ''
          const inner = Array.from(cell.children).length
            ? Array.from(cell.children).flatMap(blockToDocxXml).join('')
            : paragraphXml(cell as HTMLElement)
          return `<w:tc>${shd}${inner || '<w:p/>'}</w:tc>`
        })
      return `<w:tr>${cells.join('')}</w:tr>`
    })
    const tblPr =
      '<w:tblPr><w:tblBorders>' +
      '<w:top w:val="single" w:sz="4" w:color="D1D5DB"/>' +
      '<w:left w:val="single" w:sz="4" w:color="D1D5DB"/>' +
      '<w:bottom w:val="single" w:sz="4" w:color="D1D5DB"/>' +
      '<w:right w:val="single" w:sz="4" w:color="D1D5DB"/>' +
      '<w:insideH w:val="single" w:sz="4" w:color="D1D5DB"/>' +
      '<w:insideV w:val="single" w:sz="4" w:color="D1D5DB"/>' +
      '</w:tblBorders></w:tblPr>'
    return [`<w:tbl>${tblPr}${rows.join('')}</w:tbl>`]
  }
  return [paragraphXml(el)]
}

/** Build a valid OOXML `.docx` archive from editor HTML. */
export function htmlToDocxBytes(html: string): Uint8Array {
  const parser = new DOMParser()
  const doc = parser.parseFromString(html || '<p></p>', 'text/html')
  const blocks = Array.from(doc.body.childNodes).flatMap(blockToDocxXml)
  const body = blocks.length ? blocks.join('') : '<w:p/>'

  const contentTypes =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '</Types>'

  const rels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>'

  const docRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>'

  const styles =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>' +
    '</w:styles>'

  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${body}<w:sectPr/></w:body></w:document>`

  return zipSync({
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(rels),
    'word/_rels/document.xml.rels': strToU8(docRels),
    'word/styles.xml': strToU8(styles),
    'word/document.xml': strToU8(documentXml),
  })
}

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'

function wAttr(el: Element | null, name: string): string | null {
  if (!el) return null
  return el.getAttribute(`w:${name}`) ?? el.getAttributeNS(W_NS, name) ?? el.getAttribute(name)
}

function wChildren(el: Element, localName: string): Element[] {
  return Array.from(el.children).filter((c) => c.localName === localName || c.tagName === `w:${localName}`)
}

function wChild(el: Element, localName: string): Element | null {
  return wChildren(el, localName)[0] ?? null
}

function parseDocxParagraph(p: Element): string {
  const pPr = wChild(p, 'pPr')
  const styleVal = wAttr(pPr ? wChild(pPr, 'pStyle') : null, 'val') ?? ''
  const jcVal = wAttr(pPr ? wChild(pPr, 'jc') : null, 'val')
  const align =
    jcVal === 'center' ? 'center' : jcVal === 'right' ? 'right' : jcVal === 'both' ? 'justify' : ''

  const runs = Array.from(p.children)
    .filter((c) => c.localName === 'r' || c.tagName === 'w:r' || c.localName === 'hyperlink')
    .flatMap((node) => (node.localName === 'hyperlink' ? wChildren(node, 'r') : [node]))
    .map((r) => {
      const rPr = wChild(r, 'rPr')
      let text = ''
      Array.from(r.children).forEach((child) => {
        if (child.localName === 't' || child.tagName === 'w:t') text += child.textContent ?? ''
        else if (child.localName === 'br' || child.tagName === 'w:br') text += '\n'
        else if (child.localName === 'tab' || child.tagName === 'w:tab') text += '\t'
      })
      if (!text) return ''
      let out = escapeHtml(text).replace(/\n/g, '<br>')
      if (!rPr) return out
      const styles: string[] = []
      const color = wAttr(wChild(rPr, 'color'), 'val')
      if (color && /^[0-9a-f]{6}$/i.test(color)) styles.push(`color: #${color}`)
      const sz = Number(wAttr(wChild(rPr, 'sz'), 'val'))
      if (Number.isFinite(sz) && sz > 0) styles.push(`font-size: ${Math.round((sz / 2) * (4 / 3))}px`)
      if (styles.length) out = `<span style="${styles.join('; ')}">${out}</span>`
      const fill = wAttr(wChild(rPr, 'shd'), 'fill')
      if (fill && /^[0-9a-f]{6}$/i.test(fill) && fill.toUpperCase() !== 'FFFFFF') {
        out = `<mark data-color="#${fill}" style="background-color: #${fill}">${out}</mark>`
      }
      const vert = wAttr(wChild(rPr, 'vertAlign'), 'val')
      if (vert === 'superscript') out = `<sup>${out}</sup>`
      if (vert === 'subscript') out = `<sub>${out}</sub>`
      if (wChild(rPr, 'strike')) out = `<s>${out}</s>`
      if (wChild(rPr, 'u') && wAttr(wChild(rPr, 'u'), 'val') !== 'none') out = `<u>${out}</u>`
      if (wChild(rPr, 'i')) out = `<em>${out}</em>`
      if (wChild(rPr, 'b')) out = `<strong>${out}</strong>`
      return out
    })
    .join('')

  const heading = /^Heading([1-3])$/i.exec(styleVal)
  const tag = heading ? `h${heading[1]}` : 'p'
  const styleAttr = align ? ` style="text-align: ${align}"` : ''
  return `<${tag}${styleAttr}>${runs}</${tag}>`
}

/** Parse a `.docx` archive into sanitized HTML suitable for TipTap. */
export function docxBytesToHtml(bytes: Uint8Array): string {
  const archive = unzipSync(bytes)
  const entry = archive['word/document.xml']
  if (!entry) throw new Error('Invalid .docx file (missing word/document.xml)')
  const xml = new DOMParser().parseFromString(strFromU8(entry), 'application/xml')
  const body = xml.getElementsByTagNameNS(W_NS, 'body')[0] ?? xml.getElementsByTagName('w:body')[0]
  if (!body) throw new Error('Invalid .docx document body')

  const parts: string[] = []
  Array.from(body.children).forEach((child) => {
    if (child.localName === 'p' || child.tagName === 'w:p') {
      parts.push(parseDocxParagraph(child))
    } else if (child.localName === 'tbl' || child.tagName === 'w:tbl') {
      const rows = wChildren(child, 'tr').map((tr) => {
        const cells = wChildren(tr, 'tc').map((tc) => {
          const cellHtml = wChildren(tc, 'p').map(parseDocxParagraph).join('') || '<p></p>'
          return `<td>${cellHtml}</td>`
        })
        return `<tr>${cells.join('')}</tr>`
      })
      parts.push(`<table><tbody>${rows.join('')}</tbody></table>`)
    }
  })

  return DOMPurify.sanitize(parts.join('') || '<p></p>', SANITIZE_CONFIG)
}

export function exportDocumentMarkdown(html: string, name = 'document') {
  downloadBlob(new Blob([htmlToMarkdown(html)], { type: 'text/markdown;charset=utf-8' }), `${name}.md`)
}

export function exportDocumentHtml(html: string, name = 'document', fontFamily = 'sans-serif') {
  const doc =
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(name)}</title>` +
    `<style>body{font-family:${fontFamily};max-width:48rem;margin:2rem auto;padding:0 1.25rem;line-height:1.7}` +
    `table{border-collapse:collapse;width:100%}th,td{border:1px solid #d1d5db;padding:.5rem .75rem;text-align:left}` +
    `blockquote{border-left:3px solid #d1d5db;padding-left:1rem;color:#555}</style></head><body>${html}</body></html>`
  downloadBlob(new Blob([doc], { type: 'text/html;charset=utf-8' }), `${name}.html`)
}

export function exportDocumentDocx(html: string, name = 'document') {
  const bytes = htmlToDocxBytes(html)
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  downloadBlob(
    new Blob([copy], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
    `${name}.docx`,
  )
}

/** Import `.txt`, `.md`, `.html`, or `.docx` into sanitized HTML. */
export async function importDocumentFile(file: File): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const bytes = new Uint8Array(await file.arrayBuffer())
  const isZip = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b
  if (ext === 'docx' || isZip) {
    return docxBytesToHtml(bytes)
  }
  const text = new TextDecoder().decode(bytes)
  if (ext === 'md' || ext === 'markdown') {
    return markdownToHtml(text)
  }
  if (ext === 'html' || ext === 'htm') {
    const parsed = new DOMParser().parseFromString(text, 'text/html')
    return DOMPurify.sanitize(parsed.body.innerHTML || text, SANITIZE_CONFIG)
  }
  // Plain text fallback: one paragraph per line.
  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('')
  return paragraphs || '<p></p>'
}
