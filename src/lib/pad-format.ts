import { DEFAULT_FONT, isFontId, type FontId } from '@/lib/fonts'
import { htmlToMarkdown, markdownToHtml } from '@/lib/markdown'
import { htmlToText, normalizeSheet, sheetToHtml, textToSheet, type SheetData } from '@/lib/sheet'

export type PadKind = 'pad' | 'sheet'

export interface PadDraft {
  content: string
  markdown: string
  font: FontId
  markdownMode: boolean
  kind: PadKind
  sheet: SheetData | null
}

type StoredPad = Partial<PadDraft>

export const defaultDraft = (): PadDraft => ({
  content: '',
  markdown: '',
  font: DEFAULT_FONT,
  markdownMode: false,
  kind: 'pad',
  sheet: null,
})

/** Normalize stored pad data, including pads created before fonts, markdown or sheets existed. */
export const draftFromPad = (pad: StoredPad): PadDraft => ({
  content: typeof pad.content === 'string' ? pad.content : '',
  markdown: typeof pad.markdown === 'string' ? pad.markdown : '',
  font: isFontId(pad.font) ? pad.font : DEFAULT_FONT,
  markdownMode: Boolean(pad.markdownMode),
  kind: pad.kind === 'sheet' ? 'sheet' : 'pad',
  sheet: pad.kind === 'sheet' ? normalizeSheet(pad.sheet) : null,
})

/** Rich HTML -> Markdown source when entering markdown mode. */
export const toMarkdownMode = (draft: PadDraft): PadDraft => ({
  ...draft,
  markdownMode: true,
  markdown: draft.markdown || htmlToMarkdown(draft.content),
})

/** Markdown source -> HTML when leaving markdown mode. */
export const toRichMode = (draft: PadDraft): PadDraft => ({
  ...draft,
  markdownMode: false,
  content: markdownToHtml(draft.markdown),
})

/** Text pad -> sheet, seeding the first column from the pad's text. */
export const toSheetMode = (draft: PadDraft): PadDraft => ({
  ...draft,
  kind: 'sheet',
  markdownMode: false,
  sheet: draft.sheet ?? textToSheet(htmlToText(draft.content)),
})

/** Sheet -> text pad, flattening cells into readable HTML. */
export const toPadMode = (draft: PadDraft): PadDraft => ({
  ...draft,
  kind: 'pad',
  sheet: null,
  content: draft.sheet ? sheetToHtml(draft.sheet) : draft.content,
  markdown: '',
  markdownMode: false,
})
