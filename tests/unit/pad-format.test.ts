import { describe, expect, it } from 'vitest'
import { DEFAULT_FONT } from '@/lib/fonts'
import { setCell } from '@/lib/sheet'
import {
  draftFromPad,
  toMarkdownMode,
  toPadMode,
  toPdfMode,
  toRichMode,
  toSheetMode,
  toSlidesMode,
  toWhiteboardMode,
} from '@/lib/pad-format'

describe('pad format', () => {
  it('fills in defaults for pads saved before fonts and markdown existed', () => {
    const draft = draftFromPad({ content: '<p>old pad</p>' })
    expect(draft).toEqual({
      content: '<p>old pad</p>',
      markdown: '',
      font: DEFAULT_FONT,
      markdownMode: false,
      kind: 'pad',
      sheet: null,
      board: null,
      slides: null,
      pdf: null,
    })
  })

  it('keeps a valid stored font and markdown', () => {
    const draft = draftFromPad({ content: '<h1>Hi</h1>', markdown: '# Hi', font: 'georgia', markdownMode: true })
    expect(draft.font).toBe('georgia')
    expect(draft.markdown).toBe('# Hi')
    expect(draft.markdownMode).toBe(true)
  })

  it('falls back to the default font for corrupt stored values', () => {
    expect(draftFromPad({ content: '', font: 'wingdings' }).font).toBe(DEFAULT_FONT)
  })

  it('converts rich html to markdown when switching to markdown mode', () => {
    const draft = draftFromPad({ content: '<h1>Title</h1><p><strong>Bold</strong></p>' })
    const next = toMarkdownMode(draft)
    expect(next.markdownMode).toBe(true)
    expect(next.markdown).toContain('# Title')
    expect(next.markdown).toContain('**Bold**')
    expect(next.content).toBe(draft.content)
  })

  it('converts markdown to html when switching back to rich mode', () => {
    const draft = draftFromPad({ content: '', markdown: '# Title\n\nHello' })
    const next = toRichMode(draft)
    expect(next.markdownMode).toBe(false)
    expect(next.content).toContain('<h1>Title</h1>')
    expect(next.content).toContain('Hello')
    expect(next.markdown).toBe(draft.markdown)
  })

  it('round-trips content through both modes without losing text', () => {
    const original = draftFromPad({ content: '<h1>Notes</h1><ul><li>one</li><li>two</li></ul>' })
    const markdown = toMarkdownMode(original)
    const rich = toRichMode(markdown)
    expect(rich.content).toContain('Notes')
    expect(rich.content).toContain('one')
    expect(rich.content).toContain('two')
  })

  it('turns a pad into a sheet, seeding lines into cells', () => {
    const draft = draftFromPad({ content: '<p>first</p><p>second</p>' })
    const sheet = toSheetMode(draft)
    expect(sheet.kind).toBe('sheet')
    expect(sheet.sheet?.cells.A1).toBe('first')
    expect(sheet.sheet?.cells.A2).toBe('second')
  })

  it('turns a sheet back into a pad, keeping its values', () => {
    const draft = draftFromPad({ content: '' })
    const sheet = toSheetMode(draft)
    const withValue = { ...sheet, sheet: setCell(sheet.sheet!, 'A1', 'Hello') }
    const pad = toPadMode(withValue)
    expect(pad.kind).toBe('pad')
    expect(pad.sheet).toBeNull()
    expect(pad.content).toContain('Hello')
    expect(pad.content).not.toContain('A1:')
    expect(pad.markdownMode).toBe(false)
    expect(pad.markdown).toBe('')
  })

  it('converts a pad into a whiteboard and flattens board text back into a pad', () => {
    const draft = draftFromPad({ content: '<p>Idea one</p><p>Idea two</p>' })
    const wb = toWhiteboardMode(draft)
    expect(wb.kind).toBe('whiteboard')
    expect(wb.sheet).toBeNull()
    expect(wb.board?.items).toHaveLength(2)
    expect(wb.board?.items[0].text).toBe('Idea one')
    expect(wb.board?.items[1].text).toBe('Idea two')

    const back = toPadMode(wb)
    expect(back.kind).toBe('pad')
    expect(back.board).toBeNull()
    expect(back.content).toContain('Idea one')
    expect(back.content).toContain('Idea two')
  })

  it('hydrates whiteboard drafts from serialized JSON strings', () => {
    const draft = draftFromPad({
      kind: 'whiteboard',
      board: JSON.stringify({
        version: 1,
        items: [{ id: 'n1', type: 'note', x: 10, y: 20, w: 180, h: 160, color: '#f6e7a4', text: 'Saved note' }],
      }),
    })
    expect(draft.kind).toBe('whiteboard')
    expect(draft.board?.items).toHaveLength(1)
    expect(draft.board?.items[0].text).toBe('Saved note')
  })

  it('converts a pad into slides and flattens slides back into a pad', () => {
    const draft = draftFromPad({ content: '<h1>Quarterly Plan</h1><p>Grow users</p><p>Launch Slides</p>' })
    const deckDraft = toSlidesMode(draft)
    expect(deckDraft.kind).toBe('slides')
    expect(deckDraft.sheet).toBeNull()
    expect(deckDraft.board).toBeNull()
    expect(deckDraft.slides?.slides.length).toBeGreaterThanOrEqual(2)

    const back = toPadMode(deckDraft)
    expect(back.kind).toBe('pad')
    expect(back.slides).toBeNull()
    expect(back.content).toContain('Quarterly Plan')
    expect(back.content).toContain('Launch Slides')
  })

  it('hydrates slides drafts from serialized JSON strings', () => {
    const draft = draftFromPad({
      kind: 'slides',
      slides: JSON.stringify({
        version: 1,
        aspect: '16:9',
        themeId: 'midnight',
        variantIdx: 1,
        slides: [{ id: 's1', layout: 'title', elements: [{ id: 'e1', type: 'text', x: 50, y: 50, w: 400, h: 80, text: 'Deck Title' }] }],
      }),
    })
    expect(draft.kind).toBe('slides')
    expect(draft.slides?.themeId).toBe('midnight')
    expect(draft.slides?.slides[0].elements[0].text).toBe('Deck Title')
  })

  it('switches into pdf mode and hydrates serialized pdf metadata', () => {
    const draft = draftFromPad({ content: '<p>Notes</p>' })
    const pdfDraft = toPdfMode(draft)
    expect(pdfDraft.kind).toBe('pdf')
    expect(pdfDraft.sheet).toBeNull()
    expect(pdfDraft.board).toBeNull()
    expect(pdfDraft.slides).toBeNull()
    expect(pdfDraft.pdf).toEqual({
      activePath: null,
      fileName: 'Untitled.pdf',
      size: 0,
      updatedAt: 0,
    })

    const hydrated = draftFromPad({
      kind: 'pdf',
      pdf: JSON.stringify({
        activePath: 'pads/my-pad/report.pdf',
        fileName: 'report.pdf',
        size: 4096,
        updatedAt: 1700000000000,
      }),
    })
    expect(hydrated.kind).toBe('pdf')
    expect(hydrated.pdf?.activePath).toBe('pads/my-pad/report.pdf')
    expect(hydrated.pdf?.fileName).toBe('report.pdf')

    const back = toPadMode(hydrated)
    expect(back.kind).toBe('pad')
    expect(back.pdf).toBeNull()
    expect(back.content).toContain('report.pdf')
  })
})
