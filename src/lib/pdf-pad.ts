export interface PdfPadData {
  /** R2 object key for the active PDF (e.g. "pads/my-pad/document.pdf"), or null before first save. */
  activePath: string | null
  /** Display name of the active PDF. */
  fileName: string
  /** File size in bytes. */
  size: number
  /** Last saved epoch ms. */
  updatedAt: number
}

export const emptyPdfPad = (): PdfPadData => ({
  activePath: null,
  fileName: 'Untitled.pdf',
  size: 0,
  updatedAt: 0,
})

export function serializePdfPad(data: PdfPadData): string {
  return JSON.stringify(data)
}

export function normalizePdfPad(raw: PdfPadData | string | null | undefined): PdfPadData {
  if (!raw) return emptyPdfPad()
  let parsed: unknown = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      return emptyPdfPad()
    }
  }
  if (!parsed || typeof parsed !== 'object') return emptyPdfPad()
  const rec = parsed as Partial<PdfPadData>
  return {
    activePath: typeof rec.activePath === 'string' && rec.activePath.length > 0 ? rec.activePath : null,
    fileName: typeof rec.fileName === 'string' && rec.fileName.trim() ? rec.fileName.trim() : 'Untitled.pdf',
    size: typeof rec.size === 'number' && Number.isFinite(rec.size) && rec.size >= 0 ? rec.size : 0,
    updatedAt: typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt) && rec.updatedAt >= 0 ? rec.updatedAt : 0,
  }
}

export function pdfPadToHtml(data: PdfPadData): string {
  if (!data.activePath) return ''
  const escaped = data.fileName
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
  return `<p>PDF: ${escaped}</p>`
}
