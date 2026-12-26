import {
  SLIDE_DIMENSIONS,
  type PlaceholderRole,
  type ResolvedTheme,
  type Slide,
  type SlideAspect,
  type SlideElement,
  type SlideLayoutId,
} from '@/lib/slides/types'

export interface LayoutDefinition {
  id: SlideLayoutId
  name: string
  description: string
  /** Relative rectangles (0..1) used for layout gallery thumbnails and element generation. */
  slots: {
    role: PlaceholderRole
    prompt: string
    x: number
    y: number
    w: number
    h: number
    fontSize: number
    bold?: boolean
    italic?: boolean
    align?: 'left' | 'center' | 'right'
    vAlign?: 'top' | 'middle' | 'bottom'
    listStyle?: 'none' | 'bullet'
    isAccent?: boolean
    isMuted?: boolean
    quickInsert?: boolean
  }[]
}

export const SLIDE_LAYOUTS: LayoutDefinition[] = [
  {
    id: 'title',
    name: 'Title Slide',
    description: 'Centered title and subtitle for opening slides',
    slots: [
      {
        role: 'title',
        prompt: 'Click to add title',
        x: 0.08,
        y: 0.28,
        w: 0.84,
        h: 0.24,
        fontSize: 48,
        bold: true,
        align: 'center',
        vAlign: 'bottom',
      },
      {
        role: 'subtitle',
        prompt: 'Click to add subtitle',
        x: 0.14,
        y: 0.55,
        w: 0.72,
        h: 0.16,
        fontSize: 22,
        align: 'center',
        vAlign: 'top',
        isMuted: true,
      },
    ],
  },
  {
    id: 'titleContent',
    name: 'Title & Content',
    description: 'Slide title with a spacious content body',
    slots: [
      {
        role: 'title',
        prompt: 'Click to add title',
        x: 0.06,
        y: 0.07,
        w: 0.88,
        h: 0.15,
        fontSize: 34,
        bold: true,
        align: 'left',
        vAlign: 'middle',
      },
      {
        role: 'body',
        prompt: 'Click to add text',
        x: 0.06,
        y: 0.25,
        w: 0.88,
        h: 0.65,
        fontSize: 20,
        align: 'left',
        vAlign: 'top',
        listStyle: 'bullet',
        quickInsert: true,
      },
    ],
  },
  {
    id: 'section',
    name: 'Section Header',
    description: 'Bold section divider with optional subtitle',
    slots: [
      {
        role: 'title',
        prompt: 'Section title',
        x: 0.08,
        y: 0.36,
        w: 0.84,
        h: 0.2,
        fontSize: 44,
        bold: true,
        align: 'left',
        vAlign: 'bottom',
        isAccent: true,
      },
      {
        role: 'subtitle',
        prompt: 'Section description',
        x: 0.08,
        y: 0.58,
        w: 0.72,
        h: 0.14,
        fontSize: 20,
        align: 'left',
        vAlign: 'top',
        isMuted: true,
      },
    ],
  },
  {
    id: 'twoContent',
    name: 'Two Content',
    description: 'Title with two side-by-side content columns',
    slots: [
      {
        role: 'title',
        prompt: 'Click to add title',
        x: 0.06,
        y: 0.07,
        w: 0.88,
        h: 0.14,
        fontSize: 34,
        bold: true,
        align: 'left',
        vAlign: 'middle',
      },
      {
        role: 'body',
        prompt: 'Click to add left content',
        x: 0.06,
        y: 0.25,
        w: 0.42,
        h: 0.65,
        fontSize: 19,
        align: 'left',
        vAlign: 'top',
        listStyle: 'bullet',
        quickInsert: true,
      },
      {
        role: 'body2',
        prompt: 'Click to add right content',
        x: 0.52,
        y: 0.25,
        w: 0.42,
        h: 0.65,
        fontSize: 19,
        align: 'left',
        vAlign: 'top',
        listStyle: 'bullet',
        quickInsert: true,
      },
    ],
  },
  {
    id: 'comparison',
    name: 'Comparison',
    description: 'Two columns with individual headings',
    slots: [
      {
        role: 'title',
        prompt: 'Click to add title',
        x: 0.06,
        y: 0.06,
        w: 0.88,
        h: 0.13,
        fontSize: 34,
        bold: true,
        align: 'left',
        vAlign: 'middle',
      },
      {
        role: 'header1',
        prompt: 'Option A',
        x: 0.06,
        y: 0.22,
        w: 0.42,
        h: 0.09,
        fontSize: 22,
        bold: true,
        align: 'left',
        vAlign: 'middle',
        isAccent: true,
      },
      {
        role: 'header2',
        prompt: 'Option B',
        x: 0.52,
        y: 0.22,
        w: 0.42,
        h: 0.09,
        fontSize: 22,
        bold: true,
        align: 'left',
        vAlign: 'middle',
        isAccent: true,
      },
      {
        role: 'body',
        prompt: 'Click to add points',
        x: 0.06,
        y: 0.33,
        w: 0.42,
        h: 0.57,
        fontSize: 18,
        align: 'left',
        vAlign: 'top',
        listStyle: 'bullet',
        quickInsert: true,
      },
      {
        role: 'body2',
        prompt: 'Click to add points',
        x: 0.52,
        y: 0.33,
        w: 0.42,
        h: 0.57,
        fontSize: 18,
        align: 'left',
        vAlign: 'top',
        listStyle: 'bullet',
        quickInsert: true,
      },
    ],
  },
  {
    id: 'titleOnly',
    name: 'Title Only',
    description: 'Top title with open space below',
    slots: [
      {
        role: 'title',
        prompt: 'Click to add title',
        x: 0.06,
        y: 0.07,
        w: 0.88,
        h: 0.15,
        fontSize: 36,
        bold: true,
        align: 'left',
        vAlign: 'middle',
      },
    ],
  },
  {
    id: 'blank',
    name: 'Blank',
    description: 'Empty canvas for custom compositions',
    slots: [],
  },
  {
    id: 'captionContent',
    name: 'Content with Caption',
    description: 'Left commentary with right visual/content slot',
    slots: [
      {
        role: 'title',
        prompt: 'Click to add title',
        x: 0.06,
        y: 0.12,
        w: 0.32,
        h: 0.2,
        fontSize: 30,
        bold: true,
        align: 'left',
        vAlign: 'top',
      },
      {
        role: 'caption',
        prompt: 'Click to add caption or notes',
        x: 0.06,
        y: 0.35,
        w: 0.32,
        h: 0.52,
        fontSize: 17,
        align: 'left',
        vAlign: 'top',
        isMuted: true,
      },
      {
        role: 'body',
        prompt: 'Click to add content, chart, or table',
        x: 0.42,
        y: 0.1,
        w: 0.52,
        h: 0.8,
        fontSize: 19,
        align: 'left',
        vAlign: 'top',
        quickInsert: true,
      },
    ],
  },
  {
    id: 'pictureCaption',
    name: 'Visual Showcase',
    description: 'Large visual area above a title and caption',
    slots: [
      {
        role: 'body',
        prompt: 'Drop an image or insert a visual',
        x: 0.06,
        y: 0.07,
        w: 0.88,
        h: 0.58,
        fontSize: 18,
        align: 'center',
        vAlign: 'middle',
        quickInsert: true,
      },
      {
        role: 'title',
        prompt: 'Click to add title',
        x: 0.06,
        y: 0.69,
        w: 0.88,
        h: 0.11,
        fontSize: 28,
        bold: true,
        align: 'left',
        vAlign: 'middle',
      },
      {
        role: 'caption',
        prompt: 'Click to add caption',
        x: 0.06,
        y: 0.81,
        w: 0.88,
        h: 0.1,
        fontSize: 16,
        align: 'left',
        vAlign: 'top',
        isMuted: true,
      },
    ],
  },
  {
    id: 'bigNumber',
    name: 'Big Metric',
    description: 'High-impact KPI figure with supporting explanation',
    slots: [
      {
        role: 'metric',
        prompt: '94%',
        x: 0.08,
        y: 0.18,
        w: 0.84,
        h: 0.34,
        fontSize: 96,
        bold: true,
        align: 'center',
        vAlign: 'middle',
        isAccent: true,
      },
      {
        role: 'title',
        prompt: 'Key metric headline',
        x: 0.12,
        y: 0.54,
        w: 0.76,
        h: 0.13,
        fontSize: 28,
        bold: true,
        align: 'center',
        vAlign: 'middle',
      },
      {
        role: 'subtitle',
        prompt: 'Supporting context or source',
        x: 0.16,
        y: 0.68,
        w: 0.68,
        h: 0.14,
        fontSize: 18,
        align: 'center',
        vAlign: 'top',
        isMuted: true,
      },
    ],
  },
  {
    id: 'quote',
    name: 'Quote',
    description: 'Centered quotation with attribution',
    slots: [
      {
        role: 'title',
        prompt: '“Insert a memorable quote or thesis statement.”',
        x: 0.1,
        y: 0.24,
        w: 0.8,
        h: 0.36,
        fontSize: 34,
        italic: true,
        align: 'center',
        vAlign: 'middle',
      },
      {
        role: 'subtitle',
        prompt: '— Speaker Name, Role',
        x: 0.2,
        y: 0.64,
        w: 0.6,
        h: 0.12,
        fontSize: 20,
        align: 'center',
        vAlign: 'top',
        isAccent: true,
      },
    ],
  },
]

export function getLayoutDef(id: SlideLayoutId): LayoutDefinition {
  return SLIDE_LAYOUTS.find((l) => l.id === id) ?? SLIDE_LAYOUTS[1]
}

export function buildLayoutElements(
  layoutId: SlideLayoutId,
  aspect: SlideAspect,
  theme: ResolvedTheme,
  uid: () => string,
  initialValues?: Partial<Record<PlaceholderRole, string>>,
): SlideElement[] {
  const { w, h } = SLIDE_DIMENSIONS[aspect]
  const def = getLayoutDef(layoutId)
  return def.slots.map((slot) => ({
    id: uid(),
    type: 'text',
    name: slot.role.charAt(0).toUpperCase() + slot.role.slice(1),
    placeholder: slot.role,
    x: Math.round(slot.x * w),
    y: Math.round(slot.y * h),
    w: Math.round(slot.w * w),
    h: Math.round(slot.h * h),
    text: initialValues?.[slot.role] ?? '',
    fontFamily: slot.role === 'title' || slot.role === 'metric' || slot.role === 'header1' || slot.role === 'header2'
      ? theme.headingFont
      : theme.bodyFont,
    fontSize: slot.fontSize,
    bold: slot.bold,
    italic: slot.italic,
    textColor: slot.isAccent ? theme.accents[0] : slot.isMuted ? theme.muted : theme.text,
    textAlign: slot.align ?? 'left',
    verticalAlign: slot.vAlign ?? 'top',
    listStyle: slot.listStyle ?? 'none',
    lineHeight: 1.35,
    padding: 10,
  }))
}

/** Re-maps existing placeholder content onto a new layout while preserving custom non-placeholder objects. */
export function applyLayoutToSlide(
  slide: Slide,
  layoutId: SlideLayoutId,
  aspect: SlideAspect,
  theme: ResolvedTheme,
  uid: () => string,
): Slide {
  const existingByRole = new Map<PlaceholderRole, SlideElement>()
  const freeElements: SlideElement[] = []

  for (const el of slide.elements) {
    if (el.placeholder && !existingByRole.has(el.placeholder)) {
      existingByRole.set(el.placeholder, el)
    } else {
      freeElements.push(el)
    }
  }

  const nextPlaceholders = buildLayoutElements(layoutId, aspect, theme, uid)
  const usedRoles = new Set<PlaceholderRole>()

  const mapped = nextPlaceholders.map((slotEl) => {
    const role = slotEl.placeholder!
    const matched = existingByRole.get(role)
    if (matched) {
      usedRoles.add(role)
      if (matched.type === 'text') {
        return { ...slotEl, id: matched.id, text: matched.text ?? '' }
      }
      // A table, image, chart, or smartart was placed in this placeholder slot: move it into the new slot geometry!
      return { ...matched, x: slotEl.x, y: slotEl.y, w: slotEl.w, h: slotEl.h, placeholder: role }
    }
    return slotEl
  })

  // Keep any non-empty old placeholders whose role doesn't exist in the new layout so text is never lost.
  const leftovers: SlideElement[] = []
  for (const [role, el] of existingByRole.entries()) {
    if (!usedRoles.has(role) && (el.type !== 'text' || (el.text ?? '').trim().length > 0)) {
      leftovers.push({ ...el, placeholder: undefined })
    }
  }

  return {
    ...slide,
    layout: layoutId,
    elements: [...mapped, ...leftovers, ...freeElements],
  }
}

/** Resets placeholder elements back to the current layout's default position, size, and theme typography. */
export function resetSlidePlaceholders(
  slide: Slide,
  aspect: SlideAspect,
  theme: ResolvedTheme,
  uid: () => string,
): Slide {
  return applyLayoutToSlide(slide, slide.layout, aspect, theme, uid)
}

export function placeholderPromptFor(layoutId: SlideLayoutId, role?: PlaceholderRole): string {
  if (!role) return 'Click to add text'
  const def = getLayoutDef(layoutId)
  return def.slots.find((s) => s.role === role)?.prompt ?? 'Click to add text'
}

export function isQuickInsertSlot(layoutId: SlideLayoutId, role?: PlaceholderRole): boolean {
  if (!role) return false
  const def = getLayoutDef(layoutId)
  return Boolean(def.slots.find((s) => s.role === role)?.quickInsert)
}
