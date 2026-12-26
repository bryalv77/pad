import { DEFAULT_FONT, isFontId, type FontId } from '@/lib/fonts'
import { htmlToMarkdown, markdownToHtml } from '@/lib/markdown'
import { htmlToText, normalizeSheet, sheetToHtml, textToSheet, type SheetData } from '@/lib/sheet'
import { normalizeWhiteboard, textToWhiteboard, whiteboardToHtml } from '@/lib/whiteboard/model'
import type { WhiteboardData } from '@/lib/whiteboard/types'

export type PadKind = 'pad' | 'sheet' | 'whiteboard'

export interface PadDraft {
  content: string
  markdown: string
  font: FontId
  markdownMode: boolean
  kind: PadKind
  sheet: SheetData | null
  board: WhiteboardData | null
}

type StoredPad = Partial<Omit<PadDraft, 'board'>> & {
  board?: WhiteboardData | string | null
}

export const defaultDraft = (): PadDraft => ({
  content: '',
  markdown: '',
  font: DEFAULT_FONT,
  markdownMode: false,
  kind: 'pad',
  sheet: null,
  board: null,
})

const normalizeKind = (kind: unknown): PadKind =>
  kind === 'sheet' ? 'sheet' : kind === 'whiteboard' ? 'whiteboard' : 'pad'

/** Normalize stored pad data, including pads created before fonts, markdown, sheets or whiteboards existed. */
export const draftFromPad = (pad: StoredPad): PadDraft => {
  const kind = normalizeKind(pad.kind)
  return {
    content: typeof pad.content === 'string' ? pad.content : '',
    markdown: typeof pad.markdown === 'string' ? pad.markdown : '',
    font: isFontId(pad.font) ? pad.font : DEFAULT_FONT,
    markdownMode: kind === 'pad' ? Boolean(pad.markdownMode) : false,
    kind,
    sheet: kind === 'sheet' ? normalizeSheet(pad.sheet) : null,
    board: kind === 'whiteboard' ? normalizeWhiteboard(pad.board) : null,
  }
}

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

/** Any mode -> sheet, seeding the first column from the pad's or board's text. */
export const toSheetMode = (draft: PadDraft): PadDraft => {
  const sourceHtml = draft.kind === 'whiteboard' && draft.board ? whiteboardToHtml(draft.board) : draft.content
  return {
    ...draft,
    kind: 'sheet',
    markdownMode: false,
    sheet: draft.sheet ?? textToSheet(htmlToText(sourceHtml)),
    board: null,
  }
}

/** Any mode -> whiteboard, seeding sticky notes from existing pad/sheet text. */
export const toWhiteboardMode = (draft: PadDraft): PadDraft => {
  const sourceHtml = draft.kind === 'sheet' && draft.sheet ? sheetToHtml(draft.sheet) : draft.content
  return {
    ...draft,
    kind: 'whiteboard',
    markdownMode: false,
    sheet: null,
    board: draft.board ?? textToWhiteboard(sourceHtml),
  }
}

/** Sheet or whiteboard -> text pad, flattening items/cells into readable HTML. */
export const toPadMode = (draft: PadDraft): PadDraft => ({
  ...draft,
  kind: 'pad',
  sheet: null,
  board: null,
  content:
    draft.kind === 'sheet' && draft.sheet
      ? sheetToHtml(draft.sheet)
      : draft.kind === 'whiteboard' && draft.board
        ? whiteboardToHtml(draft.board)
        : draft.content,
  markdown: '',
  markdownMode: false,
})
