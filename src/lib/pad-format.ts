import { DEFAULT_FONT, isFontId, type FontId } from '@/lib/fonts'
import { htmlToMarkdown, markdownToHtml } from '@/lib/markdown'
import { htmlToText, normalizeSheet, sheetToHtml, textToSheet, type SheetData } from '@/lib/sheet'
import { normalizeSlides, slidesToHtml, textToSlides } from '@/lib/slides/model'
import type { SlidesData } from '@/lib/slides/types'
import { normalizeWhiteboard, textToWhiteboard, whiteboardToHtml } from '@/lib/whiteboard/model'
import type { WhiteboardData } from '@/lib/whiteboard/types'

export type PadKind = 'pad' | 'sheet' | 'whiteboard' | 'slides'

export interface PadDraft {
  content: string
  markdown: string
  font: FontId
  markdownMode: boolean
  kind: PadKind
  sheet: SheetData | null
  board: WhiteboardData | null
  slides: SlidesData | null
}

type StoredPad = Partial<Omit<PadDraft, 'board' | 'slides'>> & {
  board?: WhiteboardData | string | null
  slides?: SlidesData | string | null
}

export const defaultDraft = (): PadDraft => ({
  content: '',
  markdown: '',
  font: DEFAULT_FONT,
  markdownMode: false,
  kind: 'pad',
  sheet: null,
  board: null,
  slides: null,
})

const normalizeKind = (kind: unknown): PadKind =>
  kind === 'sheet'
    ? 'sheet'
    : kind === 'whiteboard'
      ? 'whiteboard'
      : kind === 'slides'
        ? 'slides'
        : 'pad'

/** Normalize stored pad data, including pads created before fonts, markdown, sheets, whiteboards or slides existed. */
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
    slides: kind === 'slides' ? normalizeSlides(pad.slides) : null,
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

function draftToSourceHtml(draft: PadDraft): string {
  if (draft.kind === 'sheet' && draft.sheet) return sheetToHtml(draft.sheet)
  if (draft.kind === 'whiteboard' && draft.board) return whiteboardToHtml(draft.board)
  if (draft.kind === 'slides' && draft.slides) return slidesToHtml(draft.slides)
  return draft.content
}

/** Any mode -> sheet, seeding the first column from the current mode's text. */
export const toSheetMode = (draft: PadDraft): PadDraft => ({
  ...draft,
  kind: 'sheet',
  markdownMode: false,
  sheet: draft.sheet ?? textToSheet(htmlToText(draftToSourceHtml(draft))),
  board: null,
  slides: null,
})

/** Any mode -> whiteboard, seeding sticky notes from existing text. */
export const toWhiteboardMode = (draft: PadDraft): PadDraft => ({
  ...draft,
  kind: 'whiteboard',
  markdownMode: false,
  sheet: null,
  board: draft.board ?? textToWhiteboard(draftToSourceHtml(draft)),
  slides: null,
})

/** Any mode -> slides, seeding a title and content slides from existing text. */
export const toSlidesMode = (draft: PadDraft): PadDraft => ({
  ...draft,
  kind: 'slides',
  markdownMode: false,
  sheet: null,
  board: null,
  slides: draft.slides ?? textToSlides(draftToSourceHtml(draft)),
})

/** Sheet, whiteboard or slides -> text pad, flattening items/cells/slides into readable HTML. */
export const toPadMode = (draft: PadDraft): PadDraft => ({
  ...draft,
  kind: 'pad',
  sheet: null,
  board: null,
  slides: null,
  content: draftToSourceHtml(draft),
  markdown: '',
  markdownMode: false,
})
