import type { ShapePreset } from '@/lib/slides/types'

export interface ShapeDefinition {
  id: ShapePreset
  label: string
  category: 'basic' | 'arrows' | 'stars' | 'callouts'
  /** OOXML prstGeom preset name for PPTX export. */
  ooxml: string
  /** SVG path or geometry rendered in a 0..100 x 0..100 viewBox. */
  path: (cornerRadius?: number) => string
}

function roundedRectPath(r = 12): string {
  const rad = Math.max(0, Math.min(45, r))
  if (rad <= 0) return 'M 0 0 H 100 V 100 H 0 Z'
  return `M ${rad} 0 H ${100 - rad} Q 100 0 100 ${rad} V ${100 - rad} Q 100 100 ${100 - rad} 100 H ${rad} Q 0 100 0 ${100 - rad} V ${rad} Q 0 0 ${rad} 0 Z`
}

function regularPolygon(sides: number, startDeg = -90): string {
  const pts: string[] = []
  for (let i = 0; i < sides; i++) {
    const a = ((startDeg + (i * 360) / sides) * Math.PI) / 180
    const x = +(50 + 49 * Math.cos(a)).toFixed(2)
    const y = +(50 + 49 * Math.sin(a)).toFixed(2)
    pts.push(`${i === 0 ? 'M' : 'L'} ${x} ${y}`)
  }
  return `${pts.join(' ')} Z`
}

function starPolygon(points: number, innerRatio = 0.42): string {
  const pts: string[] = []
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? 49 : 49 * innerRatio
    const a = ((-90 + (i * 180) / points) * Math.PI) / 180
    const x = +(50 + r * Math.cos(a)).toFixed(2)
    const y = +(50 + r * Math.sin(a)).toFixed(2)
    pts.push(`${i === 0 ? 'M' : 'L'} ${x} ${y}`)
  }
  return `${pts.join(' ')} Z`
}

export const SLIDE_SHAPES: ShapeDefinition[] = [
  {
    id: 'rect',
    label: 'Rectangle',
    category: 'basic',
    ooxml: 'rect',
    path: () => 'M 0 0 H 100 V 100 H 0 Z',
  },
  {
    id: 'roundRect',
    label: 'Rounded Rectangle',
    category: 'basic',
    ooxml: 'roundRect',
    path: (r) => roundedRectPath(r ?? 14),
  },
  {
    id: 'ellipse',
    label: 'Circle / Oval',
    category: 'basic',
    ooxml: 'ellipse',
    path: () => 'M 50 1 A 49 49 0 1 0 50 99 A 49 49 0 1 0 50 1 Z',
  },
  {
    id: 'triangle',
    label: 'Triangle',
    category: 'basic',
    ooxml: 'triangle',
    path: () => 'M 50 2 L 98 98 L 2 98 Z',
  },
  {
    id: 'rightTriangle',
    label: 'Right Triangle',
    category: 'basic',
    ooxml: 'rtTriangle',
    path: () => 'M 2 2 L 98 98 L 2 98 Z',
  },
  {
    id: 'diamond',
    label: 'Diamond',
    category: 'basic',
    ooxml: 'diamond',
    path: () => 'M 50 2 L 98 50 L 50 98 L 2 50 Z',
  },
  {
    id: 'parallelogram',
    label: 'Parallelogram',
    category: 'basic',
    ooxml: 'parallelogram',
    path: () => 'M 18 4 L 98 4 L 82 96 L 2 96 Z',
  },
  {
    id: 'pentagon',
    label: 'Pentagon',
    category: 'basic',
    ooxml: 'pentagon',
    path: () => regularPolygon(5),
  },
  {
    id: 'hexagon',
    label: 'Hexagon',
    category: 'basic',
    ooxml: 'hexagon',
    path: () => regularPolygon(6, 0),
  },
  {
    id: 'octagon',
    label: 'Octagon',
    category: 'basic',
    ooxml: 'octagon',
    path: () => regularPolygon(8, 22.5),
  },
  {
    id: 'plus',
    label: 'Cross / Plus',
    category: 'basic',
    ooxml: 'plus',
    path: () => 'M 34 2 H 66 V 34 H 98 V 66 H 66 V 98 H 34 V 66 H 2 V 34 H 34 Z',
  },
  {
    id: 'cylinder',
    label: 'Cylinder',
    category: 'basic',
    ooxml: 'can',
    path: () =>
      'M 8 18 C 8 6 92 6 92 18 V 82 C 92 94 8 94 8 82 Z M 8 18 C 8 30 92 30 92 18',
  },
  {
    id: 'arrowRight',
    label: 'Arrow Right',
    category: 'arrows',
    ooxml: 'rightArrow',
    path: () => 'M 2 28 H 60 V 8 L 98 50 L 60 92 V 72 H 2 Z',
  },
  {
    id: 'arrowLeft',
    label: 'Arrow Left',
    category: 'arrows',
    ooxml: 'leftArrow',
    path: () => 'M 98 28 H 40 V 8 L 2 50 L 40 92 V 72 H 98 Z',
  },
  {
    id: 'arrowUp',
    label: 'Arrow Up',
    category: 'arrows',
    ooxml: 'upArrow',
    path: () => 'M 28 98 V 40 H 8 L 50 2 L 92 40 H 72 V 98 Z',
  },
  {
    id: 'arrowDown',
    label: 'Arrow Down',
    category: 'arrows',
    ooxml: 'downArrow',
    path: () => 'M 28 2 V 60 H 8 L 50 98 L 92 60 H 72 V 2 Z',
  },
  {
    id: 'chevron',
    label: 'Chevron',
    category: 'arrows',
    ooxml: 'chevron',
    path: () => 'M 2 8 H 74 L 98 50 L 74 92 H 2 L 26 50 Z',
  },
  {
    id: 'star5',
    label: '5-Point Star',
    category: 'stars',
    ooxml: 'star5',
    path: () => starPolygon(5, 0.4),
  },
  {
    id: 'star8',
    label: '8-Point Star',
    category: 'stars',
    ooxml: 'star8',
    path: () => starPolygon(8, 0.52),
  },
  {
    id: 'heart',
    label: 'Heart',
    category: 'stars',
    ooxml: 'heart',
    path: () =>
      'M 50 92 C 20 72 4 50 4 30 C 4 14 16 4 30 4 C 40 4 47 10 50 18 C 53 10 60 4 70 4 C 84 4 96 14 96 30 C 96 50 80 72 50 92 Z',
  },
  {
    id: 'cloud',
    label: 'Cloud',
    category: 'callouts',
    ooxml: 'cloud',
    path: () =>
      'M 25 82 C 11 82 3 72 3 60 C 3 50 10 42 19 40 C 21 24 34 14 50 14 C 65 14 78 23 81 37 C 91 39 97 48 97 59 C 97 72 88 82 74 82 Z',
  },
  {
    id: 'callout',
    label: 'Speech Bubble',
    category: 'callouts',
    ooxml: 'wedgeRoundRectCallout',
    path: () =>
      'M 12 6 H 88 Q 96 6 96 14 V 66 Q 96 74 88 74 H 38 L 16 96 L 22 74 H 12 Q 4 74 4 66 V 14 Q 4 6 12 6 Z',
  },
]

export const SHAPE_MAP = new Map<ShapePreset, ShapeDefinition>(SLIDE_SHAPES.map((s) => [s.id, s]))

export function getShapeDef(preset?: ShapePreset): ShapeDefinition {
  return (preset && SHAPE_MAP.get(preset)) || SLIDE_SHAPES[0]
}

export function ooxmlToShapePreset(prst: string | null): ShapePreset {
  if (!prst) return 'rect'
  const match = SLIDE_SHAPES.find((s) => s.ooxml.toLowerCase() === prst.toLowerCase())
  if (match) return match.id
  if (prst.includes('round')) return 'roundRect'
  if (prst.includes('ellipse') || prst.includes('oval')) return 'ellipse'
  if (prst.includes('arrow')) return 'arrowRight'
  if (prst.includes('callout')) return 'callout'
  return 'rect'
}
