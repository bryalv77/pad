import { describe, expect, it } from 'vitest'
import { applyLayoutToSlide, resetSlidePlaceholders } from '@/lib/slides/layouts'
import {
  alignSlideElements,
  applyThemeToDeck,
  checkDeckAccessibility,
  computeSmartSnap,
  createSlide,
  createSlideElement,
  emptySlidesDeck,
  findInDeck,
  normalizeSlides,
  replaceInDeck,
  resizeDeckAspect,
  serializeSlides,
  slidesFromOutline,
  slidesToHtml,
  slideUid,
  STARTER_DECKS,
  textToSlides,
} from '@/lib/slides/model'
import { deckToPptxBytes, pptxBytesToDeck } from '@/lib/slides/pptx-io'
import { resolveTheme } from '@/lib/slides/themes'

describe('slides model, layouts, themes and utilities', () => {
  it('creates an empty deck with a title slide and round-trips through JSON serialization', () => {
    const deck = emptySlidesDeck('16:9', 'swiss')
    expect(deck.slides).toHaveLength(1)
    expect(deck.slides[0].layout).toBe('title')
    const raw = serializeSlides(deck)
    const hydrated = normalizeSlides(raw)
    expect(hydrated.version).toBe(1)
    expect(hydrated.aspect).toBe('16:9')
    expect(hydrated.slides).toHaveLength(1)
  })

  it('re-maps placeholder content when switching layouts and restores geometry on reset', () => {
    const theme = resolveTheme('swiss', 0)
    const slide = createSlide('title', '16:9', theme, {
      title: 'Product Vision',
      subtitle: '2026 Roadmap',
    })
    const twoCol = applyLayoutToSlide(slide, 'twoContent', '16:9', theme, slideUid)
    expect(twoCol.layout).toBe('twoContent')
    expect(twoCol.elements.find((e) => e.placeholder === 'title')?.text).toBe('Product Vision')
    // Subtitle does not exist in twoContent, so it is preserved as a free element rather than lost
    expect(twoCol.elements.some((e) => e.text === '2026 Roadmap')).toBe(true)

    const moved = {
      ...twoCol,
      elements: twoCol.elements.map((e) => (e.placeholder === 'title' ? { ...e, x: 400 } : e)),
    }
    const reset = resetSlidePlaceholders(moved, '16:9', theme, slideUid)
    expect(reset.elements.find((e) => e.placeholder === 'title')?.x).not.toBe(400)
  })

  it('scales slide elements proportionally when changing slide aspect ratio', () => {
    const deck = emptySlidesDeck('16:9', 'swiss')
    const beforeW = deck.slides[0].elements[0].w
    const resized = resizeDeckAspect(deck, '4:3')
    expect(resized.aspect).toBe('4:3')
    expect(resized.slides[0].elements[0].w).toBe(beforeW)
    expect(resized.slides[0].elements[0].y).toBeGreaterThan(deck.slides[0].elements[0].y)
  })

  it('applies themes & variants and updates themed colors and fonts', () => {
    const deck = emptySlidesDeck('16:9', 'swiss')
    const styled = applyThemeToDeck(deck, 'midnight', 2)
    expect(styled.themeId).toBe('midnight')
    expect(styled.variantIdx).toBe(2)
    const resolved = resolveTheme('midnight', 2)
    expect(styled.slides[0].elements[0].textColor).toBe(resolved.text)
  })

  it('generates slides from a Markdown outline and converts to/from HTML', () => {
    const theme = resolveTheme('swiss', 0)
    const slides = slidesFromOutline('# Opening\n- Subtitle\n\n# Metrics\n- ARR +40%\n- NPS 72', '16:9', theme)
    expect(slides).toHaveLength(2)
    expect(slides[0].layout).toBe('title')
    expect(slides[1].layout).toBe('titleContent')
    expect(slides[1].elements.find((e) => e.placeholder === 'body')?.text).toContain('ARR +40%')

    const seeded = textToSlides('<h1>Headline</h1><p>First point</p><p>Second point</p>')
    const html = slidesToHtml(seeded)
    expect(html).toContain('Headline')
    expect(html).toContain('First point')
    expect(html).toContain('Second point')
  })

  it('finds and replaces text across elements, tables, and speaker notes', () => {
    const deck = STARTER_DECKS[1].build('16:9')
    deck.slides[0].notes = 'Review Revenue targets carefully.'
    const matches = findInDeck(deck, 'Revenue', false)
    expect(matches.length).toBeGreaterThanOrEqual(2)

    const { deck: updated, count } = replaceInDeck(deck, 'Revenue', 'ARR', true)
    expect(count).toBeGreaterThanOrEqual(2)
    expect(updated.slides[0].notes).toContain('ARR')
    expect(findInDeck(updated, 'Revenue', true)).toHaveLength(0)
  })

  it('aligns objects to slide or selection and computes smart snap guides', () => {
    const theme = resolveTheme('swiss', 0)
    const a = createSlideElement('shape', '16:9', theme, { x: 40, y: 50, w: 100, h: 60 })
    const b = createSlideElement('shape', '16:9', theme, { x: 300, y: 120, w: 100, h: 60 })

    const centered = alignSlideElements([a], new Set([a.id]), 'center', '16:9')
    expect(centered[0].x).toBe(430)

    const alignedLeft = alignSlideElements([a, b], new Set([a.id, b.id]), 'left', '16:9')
    expect(alignedLeft[1].x).toBe(40)

    const snap = computeSmartSnap({ x: 303, y: 242, w: 100, h: 60 }, [b], '16:9', 6)
    expect(snap.x).toBe(300)
    expect(snap.guides.some((g) => g.axis === 'x' && g.pos === 300)).toBe(true)
  })

  it('flags missing slide titles and missing image alt text in accessibility audit', () => {
    const deck = emptySlidesDeck('16:9', 'swiss')
    const theme = resolveTheme('swiss', 0)
    deck.slides[0].elements.push(createSlideElement('image', '16:9', theme, { src: 'data:image/png;base64,AA==', altText: '' }))
    const issues = checkDeckAccessibility(deck)
    expect(issues.some((i) => i.id.startsWith('title-'))).toBe(true)
    expect(issues.some((i) => i.id.startsWith('alt-'))).toBe(true)
  })
})

describe('real .pptx export and import round-trip', () => {
  it('exports a multi-slide deck with text, shapes, tables, transitions and notes to valid PPTX and imports it back', () => {
    const deck = STARTER_DECKS[0].build('16:9')
    const theme = resolveTheme(deck.themeId, deck.variantIdx)
    deck.slides[1].elements.push(createSlideElement('table', '16:9', theme))
    deck.slides[1].elements.push(createSlideElement('shape', '16:9', theme, { shape: 'star5', text: 'Featured' }))
    deck.slides[0].notes = 'Opening speaker cue'

    const bytes = deckToPptxBytes(deck)
    expect(bytes[0]).toBe(0x50) // 'P'
    expect(bytes[1]).toBe(0x4b) // 'K'

    const imported = pptxBytesToDeck(bytes)
    expect(imported.aspect).toBe('16:9')
    expect(imported.slides).toHaveLength(deck.slides.length)
    expect(imported.slides[0].notes).toBe('Opening speaker cue')
    expect(imported.slides[0].elements.some((e) => (e.text ?? '').includes('Launch Next-Gen Workflows'))).toBe(true)
    expect(imported.slides[1].elements.some((e) => e.type === 'table')).toBe(true)
    expect(imported.slides[1].elements.some((e) => e.type === 'shape' && e.shape === 'star5' && e.text === 'Featured')).toBe(true)
    expect(imported.slides[1].transition?.type).toBe('push')
  })

  it('rejects non-ZIP / legacy files with a clear error', () => {
    expect(() => pptxBytesToDeck(new Uint8Array([1, 2, 3, 4]))).toThrow(/Invalid \.pptx/)
  })
})
