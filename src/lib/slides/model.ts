import { htmlToText } from '@/lib/sheet'
import { applyLayoutToSlide, buildLayoutElements } from '@/lib/slides/layouts'
import { resolveTheme, SLIDE_THEMES } from '@/lib/slides/themes'
import {
  SLIDE_DIMENSIONS,
  type ChartKind,
  type ChartSpec,
  type ResolvedTheme,
  type ShapePreset,
  type Slide,
  type SlideAnimation,
  type SlideAspect,
  type SlideBackground,
  type SlideComment,
  type SlideElement,
  type SlideElementType,
  type SlideLayoutId,
  type SlideMasterConfig,
  type SlidesData,
  type SlideSection,
  type SlideTransition,
  type SmartArtLayout,
} from '@/lib/slides/types'

export const MAX_SLIDES = 200
export const MAX_ELEMENTS_PER_SLIDE = 200

export function slideUid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 12)
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

export function defaultMaster(): SlideMasterConfig {
  return {
    showSlideNumber: true,
    showDate: false,
    dateText: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    showFooter: false,
    footerText: '',
    hideOnTitleSlide: true,
    showGraphics: true,
    accentBar: 'top',
  }
}

export function createSlide(
  layout: SlideLayoutId,
  aspect: SlideAspect,
  theme: ResolvedTheme,
  initialValues?: Parameters<typeof buildLayoutElements>[4],
): Slide {
  return {
    id: slideUid(),
    layout,
    elements: buildLayoutElements(layout, aspect, theme, slideUid, initialValues),
    notes: '',
    animations: [],
    comments: [],
  }
}

export function emptySlidesDeck(aspect: SlideAspect = '16:9', themeId = 'swiss'): SlidesData {
  const theme = resolveTheme(themeId, 0)
  return {
    version: 1,
    aspect,
    themeId,
    variantIdx: 0,
    master: { ...defaultMaster(), accentBar: theme.accentBar },
    sections: [],
    slides: [createSlide('title', aspect, theme)],
    customShows: [],
    showSettings: {
      loop: false,
      useTimings: false,
      showSubtitles: false,
      mode: 'speaker',
      penColor: '#ef4444',
      laserColor: '#ef4444',
    },
    grid: { visible: false, snap: true, guides: true, rulers: false, size: 20 },
  }
}

export function createSlideElement(
  type: SlideElementType,
  aspect: SlideAspect,
  theme: ResolvedTheme,
  extra: Partial<SlideElement> = {},
): SlideElement {
  const { w, h } = SLIDE_DIMENSIONS[aspect]
  const cx = Math.round(w / 2)
  const cy = Math.round(h / 2)

  const defaults: Record<SlideElementType, Partial<SlideElement>> = {
    text: {
      name: 'Text Box',
      x: cx - 180,
      y: cy - 45,
      w: 360,
      h: 90,
      text: 'Text box',
      fontFamily: theme.bodyFont,
      fontSize: 22,
      textColor: theme.text,
      textAlign: 'left',
      verticalAlign: 'top',
      lineHeight: 1.35,
      padding: 10,
    },
    shape: {
      name: 'Shape',
      x: cx - 100,
      y: cy - 70,
      w: 200,
      h: 140,
      shape: 'roundRect' as ShapePreset,
      fill: theme.accents[0],
      strokeColor: 'transparent',
      strokeWidth: 0,
      cornerRadius: 12,
      text: '',
      fontFamily: theme.bodyFont,
      fontSize: 18,
      textColor: '#ffffff',
      textAlign: 'center',
      verticalAlign: 'middle',
      padding: 12,
    },
    line: {
      name: 'Line',
      x: cx - 120,
      y: cy,
      w: 240,
      h: 24,
      strokeColor: theme.accents[0],
      strokeWidth: 3,
      strokeStyle: 'solid',
      startHead: 'none',
      endHead: 'arrow',
    },
    image: {
      name: 'Picture',
      x: cx - 180,
      y: cy - 120,
      w: 360,
      h: 240,
      altText: '',
    },
    table: {
      name: 'Table',
      x: cx - 260,
      y: cy - 110,
      w: 520,
      h: 220,
      fontFamily: theme.bodyFont,
      fontSize: 15,
      textColor: theme.text,
      strokeColor: theme.muted,
      table: {
        headerRow: true,
        bandedRows: true,
        cells: [
          ['Metric', 'Q1', 'Q2', 'Q3'],
          ['Revenue', '$120k', '$148k', '$192k'],
          ['Users', '4,200', '6,100', '9,400'],
          ['Retention', '89%', '91%', '94%'],
        ],
      },
    },
    chart: {
      name: 'Chart',
      x: cx - 250,
      y: cy - 145,
      w: 500,
      h: 290,
      fill: theme.surface,
      cornerRadius: 10,
      chart: defaultChartSpec('column', theme),
    },
    smartart: {
      name: 'SmartArt',
      x: cx - 320,
      y: cy - 115,
      w: 640,
      h: 230,
      smartart: {
        layout: 'process' as SmartArtLayout,
        items: [
          { id: slideUid(), title: 'Discover', detail: 'Research user needs' },
          { id: slideUid(), title: 'Design', detail: 'Prototype & validate' },
          { id: slideUid(), title: 'Deliver', detail: 'Ship & measure impact' },
        ],
      },
    },
    ink: {
      name: 'Ink Drawing',
      x: cx - 60,
      y: cy - 30,
      w: 120,
      h: 60,
      strokeColor: theme.accents[0],
      strokeWidth: 4,
      opacity: 1,
      inkMode: 'pen',
      points: [[0, 30], [120, 30]],
    },
    equation: {
      name: 'Equation',
      x: cx - 170,
      y: cy - 42,
      w: 340,
      h: 84,
      formula: 'E = mc^2',
      fontSize: 30,
      textColor: theme.text,
      fill: theme.surface,
      cornerRadius: 8,
    },
    action: {
      name: 'Action Button',
      x: cx - 95,
      y: cy - 26,
      w: 190,
      h: 52,
      shape: 'roundRect',
      fill: theme.accents[0],
      text: 'Next Slide →',
      fontFamily: theme.bodyFont,
      fontSize: 16,
      bold: true,
      textColor: '#ffffff',
      textAlign: 'center',
      verticalAlign: 'middle',
      cornerRadius: 16,
      link: { kind: 'action', action: 'next' },
    },
  }

  return {
    id: slideUid(),
    type,
    x: cx - 100,
    y: cy - 60,
    w: 200,
    h: 120,
    ...defaults[type],
    ...extra,
  }
}

export function defaultChartSpec(kind: ChartKind, theme: ResolvedTheme): ChartSpec {
  if (kind === 'pie' || kind === 'donut') {
    return {
      kind,
      title: 'Market Share',
      categories: ['North America', 'Europe', 'APAC', 'LATAM'],
      series: [{ name: 'Share', values: [42, 28, 20, 10], color: theme.accents[0] }],
      showLegend: true,
      showValues: true,
    }
  }
  return {
    kind,
    title: 'Quarterly Growth',
    categories: ['Q1', 'Q2', 'Q3', 'Q4'],
    series: [
      { name: '2025', values: [32, 48, 61, 78], color: theme.accents[0] },
      { name: '2026', values: [45, 66, 84, 108], color: theme.accents[1] ?? '#0ea5e9' },
    ],
    showLegend: true,
    showValues: false,
  }
}

/** Scales every element across all slides proportionally when changing slide aspect ratio. */
export function resizeDeckAspect(deck: SlidesData, nextAspect: SlideAspect): SlidesData {
  if (deck.aspect === nextAspect) return deck
  const prev = SLIDE_DIMENSIONS[deck.aspect]
  const next = SLIDE_DIMENSIONS[nextAspect]
  const scale = Math.min(next.w / prev.w, next.h / prev.h)
  const dx = (next.w - prev.w * scale) / 2
  const dy = (next.h - prev.h * scale) / 2

  return {
    ...deck,
    aspect: nextAspect,
    slides: deck.slides.map((slide) => ({
      ...slide,
      elements: slide.elements.map((el) => ({
        ...el,
        x: Math.round(el.x * scale + dx),
        y: Math.round(el.y * scale + dy),
        w: Math.max(12, Math.round(el.w * scale)),
        h: Math.max(12, Math.round(el.h * scale)),
        ...(el.points
          ? { points: el.points.map(([px, py]) => [Math.round(px * scale * 10) / 10, Math.round(py * scale * 10) / 10] as [number, number]) }
          : {}),
      })),
    })),
  }
}

/** Applies a theme/variant to the whole deck (or only selected slide ids), updating placeholder text colors & fonts. */
export function applyThemeToDeck(
  deck: SlidesData,
  themeId: string,
  variantIdx = 0,
): SlidesData {
  const prevTheme = resolveTheme(deck.themeId, deck.variantIdx, deck.customTheme)
  const nextTheme = resolveTheme(themeId, variantIdx)

  const remapColor = (color: string | undefined): string | undefined => {
    if (!color) return color
    const lc = color.toLowerCase()
    if (lc === prevTheme.text.toLowerCase()) return nextTheme.text
    if (lc === prevTheme.muted.toLowerCase()) return nextTheme.muted
    if (lc === prevTheme.surface.toLowerCase()) return nextTheme.surface
    const accIdx = prevTheme.accents.findIndex((a) => a.toLowerCase() === lc)
    if (accIdx >= 0) return nextTheme.accents[accIdx % nextTheme.accents.length]
    return color
  }

  return {
    ...deck,
    themeId,
    variantIdx,
    customTheme: undefined,
    master: { ...deck.master, accentBar: nextTheme.accentBar },
    slides: deck.slides.map((slide) => ({
      ...slide,
      elements: slide.elements.map((el) => {
        const isHeading = el.placeholder === 'title' || el.placeholder === 'metric' || el.placeholder === 'header1' || el.placeholder === 'header2'
        return {
          ...el,
          fontFamily:
            el.fontFamily === prevTheme.headingFont || isHeading
              ? nextTheme.headingFont
              : el.fontFamily === prevTheme.bodyFont
                ? nextTheme.bodyFont
                : el.fontFamily,
          textColor: remapColor(el.textColor),
          fill: remapColor(el.fill),
          strokeColor: remapColor(el.strokeColor),
          ...(el.chart
            ? {
                chart: {
                  ...el.chart,
                  series: el.chart.series.map((s, idx) => ({
                    ...s,
                    color: nextTheme.accents[idx % nextTheme.accents.length],
                  })),
                },
              }
            : {}),
        }
      }),
    })),
  }
}

/** Starter decks inspired by HeyPuter Presentation's built-in multi-slide decks. */
export interface StarterDeckDef {
  id: string
  name: string
  description: string
  themeId: string
  variantIdx: number
  build: (aspect?: SlideAspect) => SlidesData
}

export const STARTER_DECKS: StarterDeckDef[] = [
  {
    id: 'product-pitch',
    name: 'Product Pitch',
    description: '5-slide investor & launch deck with metrics, chart, and roadmap',
    themeId: 'midnight',
    variantIdx: 0,
    build: (aspect = '16:9') => {
      const theme = resolveTheme('midnight', 0)
      const s1 = createSlide('title', aspect, theme, {
        title: 'Launch Next-Gen Workflows',
        subtitle: 'Faster collaboration from draft to boardroom · Q4 Product Pitch',
      })
      s1.notes = 'Welcome everyone! Today we walk through the core opportunity, traction, and roadmap.'

      const s2 = createSlide('twoContent', aspect, theme, {
        title: 'The Problem & Our Solution',
        body: 'Teams juggle 6+ disconnected tools\nFormatting slides eats hours every week\nVersion drift breaks executive reviews',
        body2: 'Instant browser-native workspace\nReal-time sync with zero sign-up friction\nNative .pptx compatibility out of the box',
      })
      s2.transition = { type: 'push', durationMs: 450, direction: 'left' }

      const s3 = createSlide('bigNumber', aspect, theme, {
        metric: '3.4×',
        title: 'Faster deck turnaround across product teams',
        subtitle: 'Measured across 1,200 collaborative sessions in Q3',
      })
      s3.transition = { type: 'zoom', durationMs: 500 }

      const s4 = createSlide('titleOnly', aspect, theme, {
        title: 'Quarterly Adoption Trajectory',
      })
      s4.elements.push(
        createSlideElement('chart', aspect, theme, {
          x: 80,
          y: 135,
          w: 800,
          h: 350,
          chart: defaultChartSpec('column', theme),
        }),
      )
      s4.transition = { type: 'fade', durationMs: 450 }

      const s5 = createSlide('titleOnly', aspect, theme, {
        title: 'Execution Roadmap',
      })
      s5.elements.push(
        createSlideElement('smartart', aspect, theme, {
          x: 60,
          y: 165,
          w: 840,
          h: 250,
          smartart: {
            layout: 'chevron',
            items: [
              { id: slideUid(), title: 'Phase 1 · Core', detail: 'Docs, Sheets, Board & Slides' },
              { id: slideUid(), title: 'Phase 2 · Scale', detail: 'Enterprise PPTX & Themes' },
              { id: slideUid(), title: 'Phase 3 · Present', detail: 'Live Presenter View & Ink' },
            ],
          },
        }),
      )
      s5.transition = { type: 'wipe', durationMs: 450, direction: 'left' }

      return {
        ...emptySlidesDeck(aspect, 'midnight'),
        slides: [s1, s2, s3, s4, s5],
      }
    },
  },
  {
    id: 'quarterly-review',
    name: 'Quarterly Business Review',
    description: 'Clean executive QBR with KPIs, comparison table, and takeaways',
    themeId: 'swiss',
    variantIdx: 1,
    build: (aspect = '16:9') => {
      const theme = resolveTheme('swiss', 1)
      const s1 = createSlide('title', aspect, theme, {
        title: 'Q4 Executive Review',
        subtitle: 'Growth, Revenue & Strategic Priorities',
      })
      const s2 = createSlide('titleOnly', aspect, theme, {
        title: 'Key Performance Summary',
      })
      s2.elements.push(
        createSlideElement('table', aspect, theme, {
          x: 64,
          y: 140,
          w: 832,
          h: 310,
        }),
      )
      const s3 = createSlide('comparison', aspect, theme, {
        title: 'Highlights vs. Focus Areas',
        header1: 'What Worked',
        header2: 'Next Quarter Focus',
        body: 'Net revenue retention reached 118%\nEnterprise onboarding time cut in half\nZero P0 downtime events',
        body2: 'Expand EMEA partner channel\nShip mobile companion experience\nAutomate quarterly reporting',
      })
      const s4 = createSlide('quote', aspect, theme, {
        title: '“Simplicity is the ultimate multiplier for high-velocity teams.”',
        subtitle: '— Product Leadership Team',
      })
      return {
        ...emptySlidesDeck(aspect, 'swiss'),
        variantIdx: 1,
        slides: [s1, s2, s3, s4],
      }
    },
  },
  {
    id: 'editorial-story',
    name: 'Editorial Keynote',
    description: 'Warm serif narrative deck with section break & visual showcase',
    themeId: 'editorial',
    variantIdx: 0,
    build: (aspect = '16:9') => {
      const theme = resolveTheme('editorial', 0)
      const s1 = createSlide('title', aspect, theme, {
        title: 'Designing Calm Software',
        subtitle: 'Principles for focused, durable digital tools',
      })
      const s2 = createSlide('section', aspect, theme, {
        title: '01 · Craft & Clarity',
        subtitle: 'Why every pixel should earn its place on screen',
      })
      const s3 = createSlide('titleContent', aspect, theme, {
        title: 'Three Guiding Principles',
        body: 'Respect attention — keep chrome quiet until needed\nSpeed is a feature — respond inside a single frame\nOwn your files — open formats outlast platforms',
      })
      const s4 = createSlide('titleOnly', aspect, theme, {
        title: 'Our Design Loop',
      })
      s4.elements.push(
        createSlideElement('smartart', aspect, theme, {
          x: 110,
          y: 145,
          w: 740,
          h: 320,
          smartart: {
            layout: 'cycle',
            items: [
              { id: slideUid(), title: 'Observe', detail: 'Watch real workflows' },
              { id: slideUid(), title: 'Simplify', detail: 'Remove friction' },
              { id: slideUid(), title: 'Build', detail: 'Polish details' },
              { id: slideUid(), title: 'Learn', detail: 'Measure outcomes' },
            ],
          },
        }),
      )
      return {
        ...emptySlidesDeck(aspect, 'editorial'),
        slides: [s1, s2, s3, s4],
      }
    },
  },
]

/** Builds slides from a Markdown / plain-text outline (top-level lines -> titles, indented/bullets -> body). */
export function slidesFromOutline(
  outline: string,
  aspect: SlideAspect,
  theme: ResolvedTheme,
): Slide[] {
  const lines = outline.replace(/\r\n/g, '\n').split('\n')
  const entries: { title: string; bullets: string[] }[] = []

  for (const raw of lines) {
    if (!raw.trim()) continue
    const headingMatch = /^#{1,3}\s+(.+)$/.exec(raw.trim())
    const isBullet = /^(\s{2,}|\t+|[-*•]\s+|\d+[.)]\s+)/.test(raw)
    const cleaned = raw
      .trim()
      .replace(/^#{1,3}\s+/, '')
      .replace(/^([-*•]|\d+[.)])\s+/, '')
      .trim()
    if (!cleaned) continue

    if (headingMatch || (!isBullet && !entries.length) || (!isBullet && !raw.startsWith(' ') && !raw.startsWith('\t'))) {
      entries.push({ title: cleaned, bullets: [] })
    } else {
      if (!entries.length) entries.push({ title: 'Slide 1', bullets: [] })
      entries[entries.length - 1].bullets.push(cleaned)
    }
  }

  if (!entries.length) return [createSlide('title', aspect, theme)]

  return entries.slice(0, MAX_SLIDES).map((entry, idx) => {
    if (idx === 0 && entry.bullets.length <= 1) {
      return createSlide('title', aspect, theme, {
        title: entry.title,
        subtitle: entry.bullets[0] ?? '',
      })
    }
    return createSlide('titleContent', aspect, theme, {
      title: entry.title,
      body: entry.bullets.join('\n'),
    })
  })
}

/** Seeds a new Slides deck from existing Pad/Sheet/Whiteboard HTML content. */
export function textToSlides(html: string): SlidesData {
  const deck = emptySlidesDeck()
  const theme = resolveTheme(deck.themeId, deck.variantIdx)
  const plain = htmlToText(html).trim()
  if (!plain) return deck

  const lines = plain
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  if (!lines.length) return deck
  if (lines.length <= 2) {
    deck.slides = [
      createSlide('title', deck.aspect, theme, {
        title: lines[0],
        subtitle: lines[1] ?? '',
      }),
    ]
    return deck
  }

  // First line becomes Title slide; remaining lines grouped into content slides of 5 bullets each
  const slides: Slide[] = [
    createSlide('title', deck.aspect, theme, {
      title: lines[0],
      subtitle: `${lines.length - 1} key points`,
    }),
  ]
  const rest = lines.slice(1)
  for (let i = 0; i < rest.length && slides.length < 20; i += 5) {
    const chunk = rest.slice(i, i + 5)
    slides.push(
      createSlide('titleContent', deck.aspect, theme, {
        title: i === 0 ? 'Overview' : `Key Points (${Math.floor(i / 5) + 1})`,
        body: chunk.join('\n'),
      }),
    )
  }
  deck.slides = slides
  return deck
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Flattens a Slides deck into structured readable HTML when switching back to Pad mode. */
export function slidesToHtml(deck: SlidesData): string {
  const parts: string[] = []
  deck.slides.forEach((slide, idx) => {
    let emittedHeading = false
    for (const el of slide.elements) {
      if (el.type === 'text' && el.text?.trim()) {
        const text = el.text.trim()
        if (!emittedHeading && (el.placeholder === 'title' || el.placeholder === 'metric')) {
          parts.push(`<h2>${escapeHtml(text)}</h2>`)
          emittedHeading = true
        } else if (el.listStyle === 'bullet' || el.listStyle === 'number') {
          const tag = el.listStyle === 'number' ? 'ol' : 'ul'
          const items = text
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
            .map((l) => `<li>${escapeHtml(l)}</li>`)
            .join('')
          if (items) parts.push(`<${tag}>${items}</${tag}>`)
        } else {
          for (const line of text.split('\n')) {
            if (line.trim()) parts.push(`<p>${escapeHtml(line.trim())}</p>`)
          }
        }
      } else if (el.type === 'shape' && el.text?.trim()) {
        parts.push(`<p>${escapeHtml(el.text.trim())}</p>`)
      } else if (el.type === 'table' && el.table?.cells.length) {
        const rows = el.table.cells
          .map((row, ri) => {
            const tag = ri === 0 && el.table?.headerRow ? 'th' : 'td'
            return `<tr>${row.map((c) => `<${tag}>${escapeHtml(c)}</${tag}>`).join('')}</tr>`
          })
          .join('')
        parts.push(`<table>${rows}</table>`)
      } else if (el.type === 'smartart' && el.smartart?.items.length) {
        const items = el.smartart.items
          .map((it) => `<li>${escapeHtml(it.title)}${it.detail ? `: ${escapeHtml(it.detail)}` : ''}</li>`)
          .join('')
        parts.push(`<ul>${items}</ul>`)
      }
    }
    if (!emittedHeading && slide.notes?.trim()) {
      parts.push(`<h2>Slide ${idx + 1}</h2>`)
    }
    if (slide.notes?.trim()) {
      parts.push(`<blockquote>${escapeHtml(slide.notes.trim())}</blockquote>`)
    }
  })
  return parts.join('')
}

/** Extracts title & body summary of a slide for Outline view & accessibility checker. */
export function getSlideTitle(slide: Slide, fallbackIndex?: number): string {
  const titleEl =
    slide.elements.find((e) => e.placeholder === 'title' && e.text?.trim()) ??
    slide.elements.find((e) => e.type === 'text' && e.text?.trim())
  if (titleEl?.text?.trim()) return titleEl.text.trim().split('\n')[0].slice(0, 120)
  return fallbackIndex !== undefined ? `Slide ${fallbackIndex + 1}` : 'Untitled slide'
}

export interface AccessibilityIssue {
  id: string
  slideIndex: number
  slideId: string
  elementId?: string
  severity: 'warning' | 'info'
  message: string
  fixLabel?: string
}

/** Runs an accessibility audit across the deck (inspired by HeyPuter's Accessibility Checker). */
export function checkDeckAccessibility(deck: SlidesData): AccessibilityIssue[] {
  const issues: AccessibilityIssue[] = []
  deck.slides.forEach((slide, idx) => {
    const hasTitle = slide.elements.some(
      (el) => (el.placeholder === 'title' || (el.fontSize ?? 0) >= 28) && (el.text ?? '').trim().length > 0,
    )
    if (!hasTitle) {
      issues.push({
        id: `title-${slide.id}`,
        slideIndex: idx,
        slideId: slide.id,
        severity: 'warning',
        message: `Slide ${idx + 1} is missing a visible title.`,
        fixLabel: 'Add title',
      })
    }
    for (const el of slide.elements) {
      if (el.type === 'image' && !(el.altText ?? '').trim()) {
        issues.push({
          id: `alt-${el.id}`,
          slideIndex: idx,
          slideId: slide.id,
          elementId: el.id,
          severity: 'warning',
          message: `Slide ${idx + 1}: Image "${el.name || 'Picture'}" has no alternative text.`,
          fixLabel: 'Add alt text',
        })
      }
      if ((el.type === 'text' || el.type === 'shape') && el.text?.trim() && (el.fontSize ?? 18) < 12) {
        issues.push({
          id: `size-${el.id}`,
          slideIndex: idx,
          slideId: slide.id,
          elementId: el.id,
          severity: 'info',
          message: `Slide ${idx + 1}: Text size (${el.fontSize}pt) may be hard to read when projected.`,
          fixLabel: 'Set 14pt',
        })
      }
    }
  })
  return issues
}

/** Finds all text matches across slides (including text boxes, shapes, table cells, SmartArt, and speaker notes). */
export interface SlideSearchMatch {
  slideIndex: number
  slideId: string
  elementId?: string
  location: 'element' | 'table' | 'notes'
  row?: number
  col?: number
  preview: string
}

export function findInDeck(deck: SlidesData, query: string, matchCase = false): SlideSearchMatch[] {
  if (!query) return []
  const needle = matchCase ? query : query.toLowerCase()
  const matches: SlideSearchMatch[] = []

  const includes = (hay: string | undefined) => {
    if (!hay) return false
    return (matchCase ? hay : hay.toLowerCase()).includes(needle)
  }

  deck.slides.forEach((slide, slideIndex) => {
    for (const el of slide.elements) {
      if (el.text && includes(el.text)) {
        matches.push({ slideIndex, slideId: slide.id, elementId: el.id, location: 'element', preview: el.text.slice(0, 80) })
      }
      if (el.table) {
        el.table.cells.forEach((row, r) => {
          row.forEach((cell, c) => {
            if (includes(cell)) {
              matches.push({ slideIndex, slideId: slide.id, elementId: el.id, location: 'table', row: r, col: c, preview: cell.slice(0, 80) })
            }
          })
        })
      }
    }
    if (slide.notes && includes(slide.notes)) {
      matches.push({ slideIndex, slideId: slide.id, location: 'notes', preview: slide.notes.slice(0, 80) })
    }
  })
  return matches
}

export function replaceInDeck(
  deck: SlidesData,
  query: string,
  replacement: string,
  matchCase = false,
  targetMatch?: SlideSearchMatch,
): { deck: SlidesData; count: number } {
  if (!query) return { deck, count: 0 }
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const regex = new RegExp(escaped, matchCase ? (targetMatch ? '' : 'g') : targetMatch ? 'i' : 'gi')
  let count = 0

  const replaceText = (text: string): string => {
    let localReplaced = false
    const out = text.replace(regex, () => {
      count++
      localReplaced = true
      return replacement
    })
    return localReplaced ? out : text
  }

  const nextSlides = deck.slides.map((slide) => {
    if (targetMatch && slide.id !== targetMatch.slideId) return slide
    let slideChanged = false
    const nextElements = slide.elements.map((el) => {
      if (targetMatch && targetMatch.elementId !== el.id) return el
      let nextEl = el
      if ((!targetMatch || targetMatch.location === 'element') && el.text) {
        const updated = replaceText(el.text)
        if (updated !== el.text) {
          nextEl = { ...nextEl, text: updated }
          slideChanged = true
        }
      }
      if ((!targetMatch || targetMatch.location === 'table') && el.table) {
        let tableChanged = false
        const cells = el.table.cells.map((row, ri) =>
          row.map((cell, ci) => {
            if (targetMatch && (targetMatch.row !== ri || targetMatch.col !== ci)) return cell
            const updated = replaceText(cell)
            if (updated !== cell) tableChanged = true
            return updated
          }),
        )
        if (tableChanged) {
          nextEl = { ...nextEl, table: { ...el.table, cells } }
          slideChanged = true
        }
      }
      return nextEl
    })

    let nextNotes = slide.notes
    if ((!targetMatch || targetMatch.location === 'notes') && slide.notes) {
      const updated = replaceText(slide.notes)
      if (updated !== slide.notes) {
        nextNotes = updated
        slideChanged = true
      }
    }

    return slideChanged ? { ...slide, elements: nextElements, notes: nextNotes } : slide
  })

  return count ? { deck: { ...deck, slides: nextSlides }, count } : { deck, count: 0 }
}

/** Smart alignment & distribution helpers (single object aligns to slide; multi aligns to selection bounds). */
export type SlideAlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'distributeH' | 'distributeV'

export function alignSlideElements(
  elements: SlideElement[],
  ids: ReadonlySet<string>,
  mode: SlideAlignMode,
  aspect: SlideAspect,
): SlideElement[] {
  const selected = elements.filter((e) => ids.has(e.id) && !e.locked)
  if (!selected.length) return elements
  const { w: sw, h: sh } = SLIDE_DIMENSIONS[aspect]

  if (selected.length === 1) {
    const el = selected[0]
    let x = el.x
    let y = el.y
    if (mode === 'left') x = 0
    else if (mode === 'center') x = Math.round((sw - el.w) / 2)
    else if (mode === 'right') x = sw - el.w
    else if (mode === 'top') y = 0
    else if (mode === 'middle') y = Math.round((sh - el.h) / 2)
    else if (mode === 'bottom') y = sh - el.h
    return elements.map((item) => (item.id === el.id ? { ...item, x, y } : item))
  }

  const minX = Math.min(...selected.map((e) => e.x))
  const maxX = Math.max(...selected.map((e) => e.x + e.w))
  const minY = Math.min(...selected.map((e) => e.y))
  const maxY = Math.max(...selected.map((e) => e.y + e.h))

  const posMap = new Map<string, { x: number; y: number }>()
  if (mode === 'distributeH' && selected.length >= 3) {
    const sorted = [...selected].sort((a, b) => a.x - b.x)
    const totalW = sorted.reduce((acc, e) => acc + e.w, 0)
    const gap = (maxX - minX - totalW) / (sorted.length - 1)
    let cursor = minX
    for (const e of sorted) {
      posMap.set(e.id, { x: Math.round(cursor), y: e.y })
      cursor += e.w + gap
    }
  } else if (mode === 'distributeV' && selected.length >= 3) {
    const sorted = [...selected].sort((a, b) => a.y - b.y)
    const totalH = sorted.reduce((acc, e) => acc + e.h, 0)
    const gap = (maxY - minY - totalH) / (sorted.length - 1)
    let cursor = minY
    for (const e of sorted) {
      posMap.set(e.id, { x: e.x, y: Math.round(cursor) })
      cursor += e.h + gap
    }
  } else {
    for (const e of selected) {
      let x = e.x
      let y = e.y
      if (mode === 'left') x = minX
      else if (mode === 'center') x = Math.round((minX + maxX - e.w) / 2)
      else if (mode === 'right') x = maxX - e.w
      else if (mode === 'top') y = minY
      else if (mode === 'middle') y = Math.round((minY + maxY - e.h) / 2)
      else if (mode === 'bottom') y = maxY - e.h
      posMap.set(e.id, { x, y })
    }
  }

  return elements.map((item) => {
    const pos = posMap.get(item.id)
    return pos ? { ...item, ...pos } : item
  })
}

export type SnapGuide = { axis: 'x' | 'y'; pos: number }

/** Computes smart snap guides against slide edges/center and sibling edges/centers. */
export function computeSmartSnap(
  moving: { x: number; y: number; w: number; h: number },
  siblings: SlideElement[],
  aspect: SlideAspect,
  threshold = 6,
): { x: number; y: number; guides: SnapGuide[] } {
  const { w: sw, h: sh } = SLIDE_DIMENSIONS[aspect]
  const xTargets = [0, sw / 2, sw]
  const yTargets = [0, sh / 2, sh]

  for (const s of siblings) {
    xTargets.push(s.x, s.x + s.w / 2, s.x + s.w)
    yTargets.push(s.y, s.y + s.h / 2, s.y + s.h)
  }

  let bestDx = threshold + 1
  let snappedX = moving.x
  let guideX: number | null = null
  const xPoints = [
    { offset: 0, val: moving.x },
    { offset: moving.w / 2, val: moving.x + moving.w / 2 },
    { offset: moving.w, val: moving.x + moving.w },
  ]
  for (const pt of xPoints) {
    for (const target of xTargets) {
      const diff = Math.abs(pt.val - target)
      if (diff < bestDx) {
        bestDx = diff
        snappedX = Math.round(target - pt.offset)
        guideX = target
      }
    }
  }

  let bestDy = threshold + 1
  let snappedY = moving.y
  let guideY: number | null = null
  const yPoints = [
    { offset: 0, val: moving.y },
    { offset: moving.h / 2, val: moving.y + moving.h / 2 },
    { offset: moving.h, val: moving.y + moving.h },
  ]
  for (const pt of yPoints) {
    for (const target of yTargets) {
      const diff = Math.abs(pt.val - target)
      if (diff < bestDy) {
        bestDy = diff
        snappedY = Math.round(target - pt.offset)
        guideY = target
      }
    }
  }

  const guides: SnapGuide[] = []
  if (guideX !== null && bestDx <= threshold) guides.push({ axis: 'x', pos: guideX })
  if (guideY !== null && bestDy <= threshold) guides.push({ axis: 'y', pos: guideY })

  return { x: snappedX, y: snappedY, guides }
}

const num = (v: unknown, fallback: number, min = -10000, max = 10000) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback

const VALID_ASPECTS = new Set<string>(['16:9', '16:10', '4:3'])
const VALID_ELEM_TYPES = new Set<string>([
  'text', 'shape', 'line', 'image', 'table', 'chart', 'smartart', 'ink', 'equation', 'action',
])
const VALID_LAYOUTS = new Set<string>([
  'title', 'titleContent', 'section', 'twoContent', 'comparison', 'titleOnly',
  'blank', 'captionContent', 'pictureCaption', 'bigNumber', 'quote',
])

function normalizeElement(raw: unknown): SlideElement | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.type !== 'string' || !VALID_ELEM_TYPES.has(r.type)) return null

  const el: SlideElement = {
    id: typeof r.id === 'string' && r.id ? r.id.slice(0, 48) : slideUid(),
    type: r.type as SlideElementType,
    x: num(r.x, 40),
    y: num(r.y, 40),
    w: Math.max(8, num(r.w, 200, 8, 4000)),
    h: Math.max(8, num(r.h, 80, 8, 4000)),
  }

  if (typeof r.name === 'string') el.name = r.name.slice(0, 80)
  if (typeof r.rotation === 'number' && Number.isFinite(r.rotation)) el.rotation = ((r.rotation % 360) + 360) % 360
  if (typeof r.opacity === 'number') el.opacity = num(r.opacity, 1, 0.05, 1)
  if (r.locked === true) el.locked = true
  if (r.hidden === true) el.hidden = true
  if (typeof r.groupId === 'string' && r.groupId) el.groupId = r.groupId.slice(0, 48)
  if (r.flipH === true) el.flipH = true
  if (r.flipV === true) el.flipV = true
  if (r.shadow === true) el.shadow = true
  if (typeof r.altText === 'string') el.altText = r.altText.slice(0, 300)
  if (typeof r.placeholder === 'string') el.placeholder = r.placeholder as SlideElement['placeholder']
  if (typeof r.text === 'string') el.text = r.text.slice(0, 20000)
  if (typeof r.fontFamily === 'string') el.fontFamily = r.fontFamily as SlideElement['fontFamily']
  if (typeof r.fontSize === 'number') el.fontSize = num(r.fontSize, 20, 8, 180)
  if (r.bold === true) el.bold = true
  if (r.italic === true) el.italic = true
  if (r.underline === true) el.underline = true
  if (r.strike === true) el.strike = true
  if (typeof r.textColor === 'string') el.textColor = r.textColor.slice(0, 32)
  if (typeof r.highlightColor === 'string') el.highlightColor = r.highlightColor.slice(0, 32)
  if (r.textAlign === 'left' || r.textAlign === 'center' || r.textAlign === 'right' || r.textAlign === 'justify') {
    el.textAlign = r.textAlign
  }
  if (r.verticalAlign === 'top' || r.verticalAlign === 'middle' || r.verticalAlign === 'bottom') {
    el.verticalAlign = r.verticalAlign
  }
  if (r.listStyle === 'none' || r.listStyle === 'bullet' || r.listStyle === 'number') {
    el.listStyle = r.listStyle
  }
  if (typeof r.lineHeight === 'number') el.lineHeight = num(r.lineHeight, 1.35, 0.8, 3)
  if (typeof r.paragraphSpacing === 'number') el.paragraphSpacing = num(r.paragraphSpacing, 6, 0, 48)
  if (typeof r.padding === 'number') el.padding = num(r.padding, 10, 0, 64)
  if (typeof r.shape === 'string') el.shape = r.shape as ShapePreset
  if (typeof r.fill === 'string') el.fill = r.fill.slice(0, 40)
  if (r.gradient && typeof r.gradient === 'object') {
    const g = r.gradient as Record<string, unknown>
    if (typeof g.from === 'string' && typeof g.to === 'string') {
      el.gradient = {
        type: g.type === 'radial' ? 'radial' : 'linear',
        angle: num(g.angle, 135, 0, 360),
        from: g.from.slice(0, 32),
        to: g.to.slice(0, 32),
      }
    }
  }
  if (typeof r.strokeColor === 'string') el.strokeColor = r.strokeColor.slice(0, 40)
  if (typeof r.strokeWidth === 'number') el.strokeWidth = num(r.strokeWidth, 2, 0, 24)
  if (r.strokeStyle === 'solid' || r.strokeStyle === 'dashed' || r.strokeStyle === 'dotted') {
    el.strokeStyle = r.strokeStyle
  }
  if (typeof r.cornerRadius === 'number') el.cornerRadius = num(r.cornerRadius, 0, 0, 100)
  if (typeof r.startHead === 'string') el.startHead = r.startHead as SlideElement['startHead']
  if (typeof r.endHead === 'string') el.endHead = r.endHead as SlideElement['endHead']
  if (typeof r.src === 'string' && (r.src.startsWith('data:image/') || r.src.startsWith('https://'))) {
    el.src = r.src
  }
  if (r.crop && typeof r.crop === 'object') {
    const c = r.crop as Record<string, unknown>
    el.crop = {
      top: num(c.top, 0, 0, 45),
      right: num(c.right, 0, 0, 45),
      bottom: num(c.bottom, 0, 0, 45),
      left: num(c.left, 0, 0, 45),
    }
  }
  if (r.filters && typeof r.filters === 'object') {
    const f = r.filters as Record<string, unknown>
    el.filters = {
      brightness: num(f.brightness, 100, 40, 180),
      contrast: num(f.contrast, 100, 40, 180),
      grayscale: num(f.grayscale, 0, 0, 100),
      blur: num(f.blur, 0, 0, 10),
    }
  }
  if (r.link && typeof r.link === 'object') {
    const lk = r.link as Record<string, unknown>
    if (lk.kind === 'url' && typeof lk.url === 'string' && /^(https?:|mailto:|tel:)/i.test(lk.url)) {
      el.link = { kind: 'url', url: lk.url.slice(0, 2000) }
    } else if (lk.kind === 'slide' && typeof lk.slideIndex === 'number') {
      el.link = { kind: 'slide', slideIndex: Math.max(0, Math.floor(lk.slideIndex)) }
    } else if (lk.kind === 'action' && typeof lk.action === 'string') {
      el.link = { kind: 'action', action: lk.action as 'next' | 'prev' | 'first' | 'last' | 'end' }
    }
  }
  if (r.table && typeof r.table === 'object') {
    const t = r.table as Record<string, unknown>
    if (Array.isArray(t.cells)) {
      const cells = t.cells
        .slice(0, 20)
        .filter(Array.isArray)
        .map((row) => (row as unknown[]).slice(0, 12).map((c) => String(c ?? '').slice(0, 500)))
      if (cells.length) {
        el.table = {
          cells,
          headerRow: t.headerRow !== false,
          bandedRows: t.bandedRows !== false,
          ...(t.cellFills && typeof t.cellFills === 'object' ? { cellFills: t.cellFills as Record<string, string> } : {}),
          ...(t.cellAligns && typeof t.cellAligns === 'object'
            ? { cellAligns: t.cellAligns as Record<string, 'left' | 'center' | 'right' | 'justify'> }
            : {}),
        }
      }
    }
  }
  if (r.chart && typeof r.chart === 'object') {
    const ch = r.chart as Record<string, unknown>
    if (Array.isArray(ch.categories) && Array.isArray(ch.series)) {
      el.chart = {
        kind: (typeof ch.kind === 'string' ? ch.kind : 'column') as ChartKind,
        title: typeof ch.title === 'string' ? ch.title.slice(0, 100) : '',
        categories: ch.categories.slice(0, 24).map((c) => String(c ?? '').slice(0, 40)),
        series: ch.series
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
          .slice(0, 8)
          .map((s) => ({
            name: typeof s.name === 'string' ? s.name.slice(0, 40) : 'Series',
            values: Array.isArray(s.values) ? s.values.slice(0, 24).map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)) : [],
            ...(typeof s.color === 'string' ? { color: s.color.slice(0, 32) } : {}),
          })),
        showLegend: ch.showLegend !== false,
        showValues: Boolean(ch.showValues),
      }
    }
  }
  if (r.smartart && typeof r.smartart === 'object') {
    const sa = r.smartart as Record<string, unknown>
    if (Array.isArray(sa.items)) {
      el.smartart = {
        layout: (typeof sa.layout === 'string' ? sa.layout : 'process') as SmartArtLayout,
        items: sa.items
          .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
          .slice(0, 12)
          .map((it) => ({
            id: typeof it.id === 'string' ? it.id : slideUid(),
            title: typeof it.title === 'string' ? it.title.slice(0, 100) : 'Item',
            ...(typeof it.detail === 'string' ? { detail: it.detail.slice(0, 200) } : {}),
          })),
      }
    }
  }
  if (Array.isArray(r.points)) {
    const pts: [number, number][] = []
    for (const p of r.points.slice(0, 2000)) {
      if (Array.isArray(p) && p.length >= 2 && typeof p[0] === 'number' && typeof p[1] === 'number') {
        pts.push([Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10])
      }
    }
    if (pts.length) el.points = pts
  }
  if (r.inkMode === 'pen' || r.inkMode === 'highlighter' || r.inkMode === 'pencil') el.inkMode = r.inkMode
  if (typeof r.formula === 'string') el.formula = r.formula.slice(0, 500)

  return el
}

function normalizeSlide(raw: unknown): Slide | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const id = typeof r.id === 'string' && r.id ? r.id.slice(0, 48) : slideUid()
  const layout: SlideLayoutId =
    typeof r.layout === 'string' && VALID_LAYOUTS.has(r.layout) ? (r.layout as SlideLayoutId) : 'blank'

  const elements: SlideElement[] = []
  if (Array.isArray(r.elements)) {
    for (const entry of r.elements.slice(0, MAX_ELEMENTS_PER_SLIDE)) {
      const normalized = normalizeElement(entry)
      if (normalized) elements.push(normalized)
    }
  }

  let background: SlideBackground | undefined
  if (r.background && typeof r.background === 'object') {
    const bg = r.background as Record<string, unknown>
    if (bg.kind === 'solid' || bg.kind === 'gradient' || bg.kind === 'pattern' || bg.kind === 'image' || bg.kind === 'inherit') {
      background = {
        kind: bg.kind,
        ...(typeof bg.color === 'string' ? { color: bg.color.slice(0, 32) } : {}),
        ...(bg.gradient && typeof bg.gradient === 'object' ? { gradient: bg.gradient as SlideBackground['gradient'] } : {}),
        ...(typeof bg.pattern === 'string' ? { pattern: bg.pattern as SlideBackground['pattern'] } : {}),
        ...(typeof bg.patternColor === 'string' ? { patternColor: bg.patternColor.slice(0, 32) } : {}),
        ...(typeof bg.imageSrc === 'string' && (bg.imageSrc.startsWith('data:image/') || bg.imageSrc.startsWith('https://'))
          ? { imageSrc: bg.imageSrc }
          : {}),
        ...(typeof bg.opacity === 'number' ? { opacity: num(bg.opacity, 1, 0.1, 1) } : {}),
      }
    }
  }

  let transition: SlideTransition | undefined
  if (r.transition && typeof r.transition === 'object') {
    const tr = r.transition as Record<string, unknown>
    if (typeof tr.type === 'string') {
      transition = {
        type: tr.type as SlideTransition['type'],
        durationMs: num(tr.durationMs, 450, 100, 4000),
        ...(tr.direction === 'left' || tr.direction === 'right' || tr.direction === 'up' || tr.direction === 'down'
          ? { direction: tr.direction }
          : {}),
        ...(typeof tr.autoAdvanceSec === 'number' && tr.autoAdvanceSec > 0
          ? { autoAdvanceSec: num(tr.autoAdvanceSec, 5, 1, 300) }
          : {}),
      }
    }
  }

  const animations: SlideAnimation[] = Array.isArray(r.animations)
    ? r.animations
        .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
        .slice(0, 80)
        .map((a) => ({
          id: typeof a.id === 'string' ? a.id : slideUid(),
          elementId: typeof a.elementId === 'string' ? a.elementId : '',
          category: (a.category === 'emphasis' || a.category === 'exit' ? a.category : 'entrance') as SlideAnimation['category'],
          effect: (typeof a.effect === 'string' ? a.effect : 'fadeIn') as SlideAnimation['effect'],
          trigger: (a.trigger === 'withPrevious' || a.trigger === 'afterPrevious' ? a.trigger : 'onClick') as SlideAnimation['trigger'],
          durationMs: num(a.durationMs, 500, 100, 5000),
          delayMs: num(a.delayMs, 0, 0, 10000),
          ...(a.direction === 'left' || a.direction === 'right' || a.direction === 'up' || a.direction === 'down'
            ? { direction: a.direction as SlideAnimation['direction'] }
            : {}),
        }))
        .filter((a) => Boolean(a.elementId))
    : []

  const comments: SlideComment[] = Array.isArray(r.comments)
    ? r.comments
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object' && typeof (c as Record<string, unknown>).text === 'string'))
        .slice(0, 60)
        .map((c) => ({
          id: typeof c.id === 'string' ? c.id : slideUid(),
          author: typeof c.author === 'string' ? c.author.slice(0, 40) : 'Guest',
          text: (c.text as string).slice(0, 2000),
          createdAt: typeof c.createdAt === 'number' ? c.createdAt : Date.now(),
          ...(c.resolved === true ? { resolved: true } : {}),
          ...(typeof c.x === 'number' ? { x: num(c.x, 0) } : {}),
          ...(typeof c.y === 'number' ? { y: num(c.y, 0) } : {}),
          ...(Array.isArray(c.replies)
            ? {
                replies: c.replies
                  .filter((rp): rp is Record<string, unknown> => Boolean(rp && typeof rp === 'object'))
                  .slice(0, 30)
                  .map((rp) => ({
                    id: typeof rp.id === 'string' ? rp.id : slideUid(),
                    author: typeof rp.author === 'string' ? rp.author.slice(0, 40) : 'Guest',
                    text: typeof rp.text === 'string' ? rp.text.slice(0, 1000) : '',
                    createdAt: typeof rp.createdAt === 'number' ? rp.createdAt : Date.now(),
                  })),
              }
            : {}),
        }))
    : []

  return {
    id,
    layout,
    ...(r.hidden === true ? { hidden: true } : {}),
    ...(r.hideMasterGraphics === true ? { hideMasterGraphics: true } : {}),
    ...(background ? { background } : {}),
    ...(transition ? { transition } : {}),
    notes: typeof r.notes === 'string' ? r.notes.slice(0, 10000) : '',
    elements,
    ...(animations.length ? { animations } : {}),
    ...(comments.length ? { comments } : {}),
  }
}

export function normalizeSlides(raw: unknown): SlidesData {
  if (!raw) return emptySlidesDeck()
  let parsed = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      return emptySlidesDeck()
    }
  }
  if (!parsed || typeof parsed !== 'object') return emptySlidesDeck()
  const src = parsed as Record<string, unknown>

  const aspect: SlideAspect =
    typeof src.aspect === 'string' && VALID_ASPECTS.has(src.aspect) ? (src.aspect as SlideAspect) : '16:9'
  const themeId =
    typeof src.themeId === 'string' && SLIDE_THEMES.some((t) => t.id === src.themeId) ? src.themeId : 'swiss'
  const variantIdx = typeof src.variantIdx === 'number' ? Math.max(0, Math.min(3, Math.floor(src.variantIdx))) : 0

  const slides: Slide[] = []
  if (Array.isArray(src.slides)) {
    for (const s of src.slides.slice(0, MAX_SLIDES)) {
      const normalized = normalizeSlide(s)
      if (normalized) slides.push(normalized)
    }
  }
  const theme = resolveTheme(themeId, variantIdx)
  if (!slides.length) slides.push(createSlide('title', aspect, theme))

  const sections: SlideSection[] = Array.isArray(src.sections)
    ? src.sections
        .filter((sec): sec is Record<string, unknown> => Boolean(sec && typeof sec === 'object'))
        .slice(0, 30)
        .map((sec) => ({
          id: typeof sec.id === 'string' ? sec.id : slideUid(),
          name: typeof sec.name === 'string' ? sec.name.slice(0, 60) : 'Section',
          startSlideId: typeof sec.startSlideId === 'string' ? sec.startSlideId : slides[0].id,
          ...(sec.collapsed === true ? { collapsed: true } : {}),
        }))
    : []

  const masterRaw = (src.master && typeof src.master === 'object' ? src.master : {}) as Record<string, unknown>
  const master: SlideMasterConfig = {
    showSlideNumber: masterRaw.showSlideNumber !== false,
    showDate: Boolean(masterRaw.showDate),
    dateText: typeof masterRaw.dateText === 'string' ? masterRaw.dateText.slice(0, 60) : defaultMaster().dateText,
    showFooter: Boolean(masterRaw.showFooter),
    footerText: typeof masterRaw.footerText === 'string' ? masterRaw.footerText.slice(0, 120) : '',
    hideOnTitleSlide: masterRaw.hideOnTitleSlide !== false,
    showGraphics: masterRaw.showGraphics !== false,
    accentBar:
      masterRaw.accentBar === 'top' ||
      masterRaw.accentBar === 'left' ||
      masterRaw.accentBar === 'bottom' ||
      masterRaw.accentBar === 'corner' ||
      masterRaw.accentBar === 'none'
        ? masterRaw.accentBar
        : theme.accentBar,
  }

  const gridRaw = (src.grid && typeof src.grid === 'object' ? src.grid : {}) as Record<string, unknown>

  return {
    version: 1,
    aspect,
    themeId,
    variantIdx,
    ...(src.customTheme && typeof src.customTheme === 'object'
      ? { customTheme: src.customTheme as SlidesData['customTheme'] }
      : {}),
    master,
    sections,
    slides,
    ...(Array.isArray(src.customShows) ? { customShows: src.customShows as SlidesData['customShows'] } : { customShows: [] }),
    ...(src.showSettings && typeof src.showSettings === 'object'
      ? { showSettings: src.showSettings as SlidesData['showSettings'] }
      : { showSettings: emptySlidesDeck().showSettings }),
    grid: {
      visible: Boolean(gridRaw.visible),
      snap: gridRaw.snap !== false,
      guides: gridRaw.guides !== false,
      rulers: Boolean(gridRaw.rulers),
      size: num(gridRaw.size, 20, 8, 80),
    },
  }
}

export function serializeSlides(deck: SlidesData): string {
  return JSON.stringify(deck)
}

export { applyLayoutToSlide }
