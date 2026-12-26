export type ShapeCategory =
  | 'basic'
  | 'flowchart'
  | 'architecture'
  | 'service'
  | 'bpmn'
  | 'uml'
  | 'wireframe'

export interface ShapeSpec {
  id: string
  name: string
  category: ShapeCategory
  keywords: string[]
  defaultW?: number
  defaultH?: number
  /** Draws the shape outline inside the local box [0, 0, w, h] onto Canvas 2D. */
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  /** Returns SVG markup (elements inside a 0 0 w h viewBox) for vector export & library previews. */
  svg: (w: number, h: number, fill: string, stroke: string, sw: number, dash: string) => string
}

export const SHAPE_CATEGORIES: { id: ShapeCategory; name: string }[] = [
  { id: 'basic', name: 'Basic' },
  { id: 'flowchart', name: 'Flowchart' },
  { id: 'architecture', name: 'Architecture' },
  { id: 'service', name: 'Service & Journey' },
  { id: 'bpmn', name: 'BPMN' },
  { id: 'uml', name: 'UML' },
  { id: 'wireframe', name: 'Wireframe' },
]

function polygonPts(pts: [number, number][], w: number, h: number): [number, number][] {
  return pts.map(([px, py]) => [px * w, py * h])
}

function drawPoly(ctx: CanvasRenderingContext2D, pts: [number, number][], w: number, h: number) {
  const scaled = polygonPts(pts, w, h)
  ctx.beginPath()
  scaled.forEach(([x, y], idx) => {
    if (idx === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
}

function svgPoly(pts: [number, number][], w: number, h: number, fill: string, stroke: string, sw: number, dash: string) {
  const p = polygonPts(pts, w, h)
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ')
  return `<polygon points="${p}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`
}

function makePolyShape(
  id: string,
  name: string,
  category: ShapeCategory,
  keywords: string[],
  pts: [number, number][],
  defaultW = 160,
  defaultH = 110,
): ShapeSpec {
  return {
    id,
    name,
    category,
    keywords,
    defaultW,
    defaultH,
    draw: (ctx, w, h) => drawPoly(ctx, pts, w, h),
    svg: (w, h, fill, stroke, sw, dash) => svgPoly(pts, w, h, fill, stroke, sw, dash),
  }
}

function drawRoundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.lineTo(x + w - rad, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad)
  ctx.lineTo(x + w, y + h - rad)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h)
  ctx.lineTo(x + rad, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad)
  ctx.lineTo(x, y + rad)
  ctx.quadraticCurveTo(x, y, x + rad, y)
  ctx.closePath()
}

function starPoints(points: number, innerRatio: number): [number, number][] {
  const res: [number, number][] = []
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? 0.5 : 0.5 * innerRatio
    const a = (i * Math.PI) / points - Math.PI / 2
    res.push([0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r])
  }
  return res
}

function regularPoly(sides: number, startAngle = -Math.PI / 2): [number, number][] {
  const res: [number, number][] = []
  for (let i = 0; i < sides; i++) {
    const a = startAngle + (i * 2 * Math.PI) / sides
    res.push([0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5])
  }
  return res
}

export const SHAPE_SPECS: ShapeSpec[] = [
  // Basic
  {
    id: 'rounded-rect',
    name: 'Rounded Rectangle',
    category: 'basic',
    keywords: ['box', 'card', 'pill', 'rectangle'],
    defaultW: 180,
    defaultH: 100,
    draw: (ctx, w, h) => {
      drawRoundedRectPath(ctx, 0, 0, w, h, Math.min(w, h) * 0.2)
      ctx.fill()
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) => {
      const r = (Math.min(w, h) * 0.2).toFixed(1)
      return `<rect x="0" y="0" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`
    },
  },
  {
    id: 'pill',
    name: 'Stadium / Pill',
    category: 'basic',
    keywords: ['capsule', 'start', 'end', 'terminator', 'button'],
    defaultW: 180,
    defaultH: 64,
    draw: (ctx, w, h) => {
      drawRoundedRectPath(ctx, 0, 0, w, h, Math.min(w, h) / 2)
      ctx.fill()
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) => {
      const r = (Math.min(w, h) / 2).toFixed(1)
      return `<rect x="0" y="0" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`
    },
  },
  makePolyShape('diamond', 'Diamond / Decision', 'basic', ['rhombus', 'decision', 'branch', 'if'], [
    [0.5, 0],
    [1, 0.5],
    [0.5, 1],
    [0, 0.5],
  ], 150, 120),
  makePolyShape('triangle', 'Triangle', 'basic', ['pyramid', 'delta'], [
    [0.5, 0],
    [1, 1],
    [0, 1],
  ], 140, 120),
  makePolyShape('triangle-down', 'Inverted Triangle', 'basic', ['funnel', 'merge'], [
    [0, 0],
    [1, 0],
    [0.5, 1],
  ], 140, 120),
  makePolyShape('parallelogram', 'Parallelogram', 'basic', ['input', 'output', 'data', 'skew'], [
    [0.18, 0],
    [1, 0],
    [0.82, 1],
    [0, 1],
  ]),
  makePolyShape('trapezoid', 'Trapezoid', 'basic', ['manual', 'operation'], [
    [0.15, 0],
    [0.85, 0],
    [1, 1],
    [0, 1],
  ]),
  makePolyShape('pentagon', 'Pentagon', 'basic', ['polygon', '5'], regularPoly(5), 130, 130),
  makePolyShape('hexagon', 'Hexagon', 'basic', ['preparation', 'polygon', '6'], regularPoly(6, 0), 150, 120),
  makePolyShape('octagon', 'Octagon', 'basic', ['stop', 'polygon', '8'], regularPoly(8, Math.PI / 8), 130, 130),
  makePolyShape('star', 'Star', 'basic', ['favorite', 'highlight', 'rating'], starPoints(5, 0.42), 130, 130),
  makePolyShape('arrow-right', 'Right Arrow', 'basic', ['chevron', 'direction', 'next', 'flow'], [
    [0, 0.28],
    [0.65, 0.28],
    [0.65, 0],
    [1, 0.5],
    [0.65, 1],
    [0.65, 0.72],
    [0, 0.72],
  ], 170, 90),
  makePolyShape('arrow-left', 'Left Arrow', 'basic', ['back', 'previous', 'direction'], [
    [1, 0.28],
    [0.35, 0.28],
    [0.35, 0],
    [0, 0.5],
    [0.35, 1],
    [0.35, 0.72],
    [1, 0.72],
  ], 170, 90),
  makePolyShape('chevron', 'Chevron Step', 'basic', ['process', 'stage', 'phase'], [
    [0, 0],
    [0.8, 0],
    [1, 0.5],
    [0.8, 1],
    [0, 1],
    [0.2, 0.5],
  ], 180, 90),
  makePolyShape('callout', 'Speech Bubble', 'basic', ['comment', 'quote', 'dialog', 'chat'], [
    [0, 0],
    [1, 0],
    [1, 0.78],
    [0.38, 0.78],
    [0.18, 1],
    [0.22, 0.78],
    [0, 0.78],
  ], 190, 120),
  makePolyShape('plus', 'Cross / Plus', 'basic', ['add', 'medical', 'junction'], [
    [0.35, 0],
    [0.65, 0],
    [0.65, 0.35],
    [1, 0.35],
    [1, 0.65],
    [0.65, 0.65],
    [0.65, 1],
    [0.35, 1],
    [0.35, 0.65],
    [0, 0.65],
    [0, 0.35],
    [0.35, 0.35],
  ], 110, 110),

  // Flowchart
  {
    id: 'document',
    name: 'Document',
    category: 'flowchart',
    keywords: ['file', 'report', 'paper', 'wave'],
    defaultW: 170,
    defaultH: 110,
    draw: (ctx, w, h) => {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(w, 0)
      ctx.lineTo(w, h * 0.84)
      ctx.bezierCurveTo(w * 0.72, h * 0.7, w * 0.28, h * 1.06, 0, h * 0.88)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `<path d="M0,0 L${w},0 L${w},${(h * 0.84).toFixed(1)} C${(w * 0.72).toFixed(1)},${(h * 0.7).toFixed(1)} ${(w * 0.28).toFixed(1)},${(h * 1.06).toFixed(1)} 0,${(h * 0.88).toFixed(1)} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`,
  },
  {
    id: 'predefined-process',
    name: 'Predefined Process',
    category: 'flowchart',
    keywords: ['subroutine', 'function', 'module'],
    defaultW: 180,
    defaultH: 100,
    draw: (ctx, w, h) => {
      ctx.beginPath()
      ctx.rect(0, 0, w, h)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(w * 0.12, 0)
      ctx.lineTo(w * 0.12, h)
      ctx.moveTo(w * 0.88, 0)
      ctx.lineTo(w * 0.88, h)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `<rect x="0" y="0" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><line x1="${(w * 0.12).toFixed(1)}" y1="0" x2="${(w * 0.12).toFixed(1)}" y2="${h}" stroke="${stroke}" stroke-width="${sw}"/><line x1="${(w * 0.88).toFixed(1)}" y1="0" x2="${(w * 0.88).toFixed(1)}" y2="${h}" stroke="${stroke}" stroke-width="${sw}"/>`,
  },
  {
    id: 'database',
    name: 'Database / Cylinder',
    category: 'flowchart',
    keywords: ['db', 'storage', 'sql', 'postgres', 'cylinder'],
    defaultW: 140,
    defaultH: 130,
    draw: (ctx, w, h) => {
      const ry = Math.min(h * 0.16, 22)
      ctx.beginPath()
      ctx.ellipse(w / 2, ry, w / 2, ry, 0, Math.PI, 0, false)
      ctx.lineTo(w, h - ry)
      ctx.ellipse(w / 2, h - ry, w / 2, ry, 0, 0, Math.PI, false)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.ellipse(w / 2, ry, w / 2, ry, 0, 0, Math.PI, false)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) => {
      const ry = Math.min(h * 0.16, 22)
      const rx = w / 2
      return `<path d="M0,${ry} A${rx},${ry} 0 0,1 ${w},${ry} L${w},${h - ry} A${rx},${ry} 0 0,1 0,${h - ry} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><ellipse cx="${rx}" cy="${ry}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`
    },
  },
  {
    id: 'delay',
    name: 'Delay / Wait',
    category: 'flowchart',
    keywords: ['pause', 'timer', 'd-shape'],
    defaultW: 160,
    defaultH: 90,
    draw: (ctx, w, h) => {
      const r = h / 2
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(Math.max(0, w - r), 0)
      ctx.arc(Math.max(0, w - r), r, r, -Math.PI / 2, Math.PI / 2)
      ctx.lineTo(0, h)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) => {
      const r = h / 2
      const x = Math.max(0, w - r)
      return `<path d="M0,0 L${x},0 A${r},${r} 0 0,1 ${x},${h} L0,${h} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`
    },
  },
  makePolyShape('manual-input', 'Manual Input', 'flowchart', ['keyboard', 'form'], [
    [0, 0.22],
    [1, 0],
    [1, 1],
    [0, 1],
  ]),
  makePolyShape('display', 'Display', 'flowchart', ['screen', 'output'], [
    [0.18, 0],
    [0.86, 0],
    [1, 0.5],
    [0.86, 1],
    [0.18, 1],
    [0, 0.5],
  ]),
  makePolyShape('off-page', 'Off-page Connector', 'flowchart', ['link', 'jump', 'page'], [
    [0, 0],
    [1, 0],
    [1, 0.7],
    [0.5, 1],
    [0, 0.7],
  ], 110, 110),
  {
    id: 'internal-storage',
    name: 'Internal Storage',
    category: 'flowchart',
    keywords: ['memory', 'ram', 'cache'],
    defaultW: 150,
    defaultH: 110,
    draw: (ctx, w, h) => {
      ctx.beginPath()
      ctx.rect(0, 0, w, h)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(w * 0.16, 0)
      ctx.lineTo(w * 0.16, h)
      ctx.moveTo(0, h * 0.22)
      ctx.lineTo(w, h * 0.22)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `<rect x="0" y="0" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><line x1="${(w * 0.16).toFixed(1)}" y1="0" x2="${(w * 0.16).toFixed(1)}" y2="${h}" stroke="${stroke}" stroke-width="${sw}"/><line x1="0" y1="${(h * 0.22).toFixed(1)}" x2="${w}" y2="${(h * 0.22).toFixed(1)}" stroke="${stroke}" stroke-width="${sw}"/>`,
  },

  // Architecture & Data Flow
  {
    id: 'cloud',
    name: 'Cloud',
    category: 'architecture',
    keywords: ['aws', 'gcp', 'internet', 'network', 'saas'],
    defaultW: 190,
    defaultH: 120,
    draw: (ctx, w, h) => {
      ctx.beginPath()
      ctx.moveTo(w * 0.25, h * 0.82)
      ctx.bezierCurveTo(w * 0.02, h * 0.82, w * 0.02, h * 0.48, w * 0.22, h * 0.44)
      ctx.bezierCurveTo(w * 0.22, h * 0.12, w * 0.56, h * 0.06, w * 0.64, h * 0.3)
      ctx.bezierCurveTo(w * 0.82, h * 0.22, w * 0.98, h * 0.42, w * 0.9, h * 0.62)
      ctx.bezierCurveTo(w * 0.98, h * 0.78, w * 0.84, h * 0.86, w * 0.72, h * 0.82)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `<path d="M${(w * 0.25).toFixed(1)},${(h * 0.82).toFixed(1)} C${(w * 0.02).toFixed(1)},${(h * 0.82).toFixed(1)} ${(w * 0.02).toFixed(1)},${(h * 0.48).toFixed(1)} ${(w * 0.22).toFixed(1)},${(h * 0.44).toFixed(1)} C${(w * 0.22).toFixed(1)},${(h * 0.12).toFixed(1)} ${(w * 0.56).toFixed(1)},${(h * 0.06).toFixed(1)} ${(w * 0.64).toFixed(1)},${(h * 0.3).toFixed(1)} C${(w * 0.82).toFixed(1)},${(h * 0.22).toFixed(1)} ${(w * 0.98).toFixed(1)},${(h * 0.42).toFixed(1)} ${(w * 0.9).toFixed(1)},${(h * 0.62).toFixed(1)} C${(w * 0.98).toFixed(1)},${(h * 0.78).toFixed(1)} ${(w * 0.84).toFixed(1)},${(h * 0.86).toFixed(1)} ${(w * 0.72).toFixed(1)},${(h * 0.82).toFixed(1)} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`,
  },
  {
    id: 'server',
    name: 'Server / Node',
    category: 'architecture',
    keywords: ['backend', 'host', 'rack', 'compute', 'api'],
    defaultW: 150,
    defaultH: 130,
    draw: (ctx, w, h) => {
      drawRoundedRectPath(ctx, 0, 0, w, h, 10)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, h * 0.33)
      ctx.lineTo(w, h * 0.33)
      ctx.moveTo(0, h * 0.66)
      ctx.lineTo(w, h * 0.66)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `<rect x="0" y="0" width="${w}" height="${h}" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><line x1="0" y1="${(h * 0.33).toFixed(1)}" x2="${w}" y2="${(h * 0.33).toFixed(1)}" stroke="${stroke}" stroke-width="${sw}"/><line x1="0" y1="${(h * 0.66).toFixed(1)}" x2="${w}" y2="${(h * 0.66).toFixed(1)}" stroke="${stroke}" stroke-width="${sw}"/>`,
  },
  {
    id: 'queue',
    name: 'Message Queue',
    category: 'architecture',
    keywords: ['kafka', 'sqs', 'broker', 'stream', 'pipe'],
    defaultW: 180,
    defaultH: 84,
    draw: (ctx, w, h) => {
      const rx = Math.min(w * 0.12, 18)
      ctx.beginPath()
      ctx.ellipse(rx, h / 2, rx, h / 2, 0, Math.PI / 2, (3 * Math.PI) / 2, false)
      ctx.lineTo(w - rx, 0)
      ctx.ellipse(w - rx, h / 2, rx, h / 2, 0, -Math.PI / 2, Math.PI / 2, false)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.ellipse(w - rx, h / 2, rx, h / 2, 0, Math.PI / 2, (3 * Math.PI) / 2, false)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) => {
      const rx = Math.min(w * 0.12, 18)
      const ry = h / 2
      return `<path d="M${rx},0 L${w - rx},0 A${rx},${ry} 0 0,1 ${w - rx},${h} L${rx},${h} A${rx},${ry} 0 0,1 ${rx},0 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><ellipse cx="${w - rx}" cy="${ry}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`
    },
  },
  {
    id: 'data-store',
    name: 'Data Store (DFD)',
    category: 'architecture',
    keywords: ['dfd', 'table', 'bucket', 'store'],
    defaultW: 170,
    defaultH: 80,
    draw: (ctx, w, h) => {
      ctx.fillRect(0, 0, w, h)
      ctx.beginPath()
      ctx.moveTo(w, 0)
      ctx.lineTo(0, 0)
      ctx.lineTo(0, h)
      ctx.lineTo(w, h)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `<rect x="0" y="0" width="${w}" height="${h}" fill="${fill}" stroke="none"/><polyline points="${w},0 0,0 0,${h} ${w},${h}" fill="none" stroke="${stroke}" stroke-width="${sw}"${dash}/>`,
  },
  {
    id: 'browser',
    name: 'Browser Window',
    category: 'architecture',
    keywords: ['web', 'client', 'frontend', 'app', 'window'],
    defaultW: 220,
    defaultH: 150,
    draw: (ctx, w, h) => {
      drawRoundedRectPath(ctx, 0, 0, w, h, 8)
      ctx.fill()
      ctx.stroke()
      const bar = Math.min(28, h * 0.22)
      ctx.beginPath()
      ctx.moveTo(0, bar)
      ctx.lineTo(w, bar)
      ctx.stroke()
      for (let i = 0; i < 3; i++) {
        ctx.beginPath()
        ctx.arc(12 + i * 10, bar / 2, 3, 0, Math.PI * 2)
        ctx.stroke()
      }
    },
    svg: (w, h, fill, stroke, sw, dash) => {
      const bar = Math.min(28, h * 0.22).toFixed(1)
      const cy = (Number(bar) / 2).toFixed(1)
      return `<rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><line x1="0" y1="${bar}" x2="${w}" y2="${bar}" stroke="${stroke}" stroke-width="${sw}"/><circle cx="12" cy="${cy}" r="3" fill="none" stroke="${stroke}" stroke-width="1.2"/><circle cx="22" cy="${cy}" r="3" fill="none" stroke="${stroke}" stroke-width="1.2"/><circle cx="32" cy="${cy}" r="3" fill="none" stroke="${stroke}" stroke-width="1.2"/>`
    },
  },
  {
    id: 'mobile',
    name: 'Mobile Device',
    category: 'architecture',
    keywords: ['phone', 'ios', 'android', 'app'],
    defaultW: 110,
    defaultH: 190,
    draw: (ctx, w, h) => {
      drawRoundedRectPath(ctx, 0, 0, w, h, 14)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(w * 0.35, 10)
      ctx.lineTo(w * 0.65, 10)
      ctx.moveTo(w * 0.38, h - 10)
      ctx.lineTo(w * 0.62, h - 10)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `<rect x="0" y="0" width="${w}" height="${h}" rx="14" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><line x1="${(w * 0.35).toFixed(1)}" y1="10" x2="${(w * 0.65).toFixed(1)}" y2="10" stroke="${stroke}" stroke-width="${sw}"/><line x1="${(w * 0.38).toFixed(1)}" y1="${h - 10}" x2="${(w * 0.62).toFixed(1)}" y2="${h - 10}" stroke="${stroke}" stroke-width="${sw}"/>`,
  },

  // Service & Journey
  {
    id: 'actor',
    name: 'User / Actor',
    category: 'service',
    keywords: ['person', 'customer', 'persona', 'uml', 'stakeholder'],
    defaultW: 90,
    defaultH: 140,
    draw: (ctx, w, h) => {
      const cx = w / 2
      const r = Math.min(w * 0.22, h * 0.14)
      ctx.beginPath()
      ctx.arc(cx, r + 4, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(cx, r * 2 + 4)
      ctx.lineTo(cx, h * 0.62)
      ctx.moveTo(w * 0.16, h * 0.38)
      ctx.lineTo(w * 0.84, h * 0.38)
      ctx.moveTo(cx, h * 0.62)
      ctx.lineTo(w * 0.22, h * 0.94)
      ctx.moveTo(cx, h * 0.62)
      ctx.lineTo(w * 0.78, h * 0.94)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) => {
      const cx = w / 2
      const r = Math.min(w * 0.22, h * 0.14)
      return `<circle cx="${cx}" cy="${r + 4}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><path d="M${cx},${r * 2 + 4} L${cx},${h * 0.62} M${w * 0.16},${h * 0.38} L${w * 0.84},${h * 0.38} M${cx},${h * 0.62} L${w * 0.22},${h * 0.94} M${cx},${h * 0.62} L${w * 0.78},${h * 0.94}" fill="none" stroke="${stroke}" stroke-width="${sw}"/>`
    },
  },
  {
    id: 'touchpoint',
    name: 'Touchpoint',
    category: 'service',
    keywords: ['journey', 'stage', 'blueprint', 'interaction'],
    defaultW: 170,
    defaultH: 90,
    draw: (ctx, w, h) => {
      drawRoundedRectPath(ctx, 0, 0, w, h, 12)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(14, 14, 5, 0, Math.PI * 2)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `<rect x="0" y="0" width="${w}" height="${h}" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><circle cx="14" cy="14" r="5" fill="none" stroke="${stroke}" stroke-width="${sw}"/>`,
  },
  makePolyShape('pain-point', 'Pain Point', 'service', ['alert', 'warning', 'issue', 'risk'], [
    [0.5, 0],
    [1, 0.96],
    [0, 0.96],
  ], 130, 115),

  // BPMN
  {
    id: 'bpmn-start',
    name: 'BPMN Start Event',
    category: 'bpmn',
    keywords: ['event', 'trigger', 'circle'],
    defaultW: 72,
    defaultH: 72,
    draw: (ctx, w, h) => {
      ctx.beginPath()
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`,
  },
  {
    id: 'bpmn-intermediate',
    name: 'BPMN Intermediate Event',
    category: 'bpmn',
    keywords: ['event', 'double', 'ring'],
    defaultW: 72,
    defaultH: 72,
    draw: (ctx, w, h) => {
      ctx.beginPath()
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.ellipse(w / 2, h / 2, Math.max(2, w / 2 - 5), Math.max(2, h / 2 - 5), 0, 0, Math.PI * 2)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><ellipse cx="${w / 2}" cy="${h / 2}" rx="${Math.max(2, w / 2 - 5)}" ry="${Math.max(2, h / 2 - 5)}" fill="none" stroke="${stroke}" stroke-width="${sw}"/>`,
  },
  {
    id: 'bpmn-end',
    name: 'BPMN End Event',
    category: 'bpmn',
    keywords: ['event', 'finish', 'stop'],
    defaultW: 72,
    defaultH: 72,
    draw: (ctx, w, h) => {
      const prev = ctx.lineWidth
      ctx.lineWidth = Math.max(prev * 2, 4)
      ctx.beginPath()
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.lineWidth = prev
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${Math.max(sw * 2, 4)}"${dash}/>`,
  },
  {
    id: 'bpmn-gateway-xor',
    name: 'BPMN Exclusive Gateway',
    category: 'bpmn',
    keywords: ['xor', 'decision', 'diamond', 'branch'],
    defaultW: 96,
    defaultH: 96,
    draw: (ctx, w, h) => {
      drawPoly(ctx, [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], w, h)
      ctx.beginPath()
      ctx.moveTo(w * 0.34, h * 0.34)
      ctx.lineTo(w * 0.66, h * 0.66)
      ctx.moveTo(w * 0.66, h * 0.34)
      ctx.lineTo(w * 0.34, h * 0.66)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `${svgPoly([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], w, h, fill, stroke, sw, dash)}<line x1="${w * 0.34}" y1="${h * 0.34}" x2="${w * 0.66}" y2="${h * 0.66}" stroke="${stroke}" stroke-width="${sw}"/><line x1="${w * 0.66}" y1="${h * 0.34}" x2="${w * 0.34}" y2="${h * 0.66}" stroke="${stroke}" stroke-width="${sw}"/>`,
  },
  {
    id: 'bpmn-gateway-and',
    name: 'BPMN Parallel Gateway',
    category: 'bpmn',
    keywords: ['and', 'parallel', 'fork', 'join'],
    defaultW: 96,
    defaultH: 96,
    draw: (ctx, w, h) => {
      drawPoly(ctx, [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], w, h)
      ctx.beginPath()
      ctx.moveTo(w * 0.5, h * 0.28)
      ctx.lineTo(w * 0.5, h * 0.72)
      ctx.moveTo(w * 0.28, h * 0.5)
      ctx.lineTo(w * 0.72, h * 0.5)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `${svgPoly([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], w, h, fill, stroke, sw, dash)}<line x1="${w * 0.5}" y1="${h * 0.28}" x2="${w * 0.5}" y2="${h * 0.72}" stroke="${stroke}" stroke-width="${sw}"/><line x1="${w * 0.28}" y1="${h * 0.5}" x2="${w * 0.72}" y2="${h * 0.5}" stroke="${stroke}" stroke-width="${sw}"/>`,
  },

  // UML
  {
    id: 'uml-class',
    name: 'UML Class',
    category: 'uml',
    keywords: ['class', 'entity', 'model', 'object', 'erd'],
    defaultW: 190,
    defaultH: 140,
    draw: (ctx, w, h) => {
      ctx.beginPath()
      ctx.rect(0, 0, w, h)
      ctx.fill()
      ctx.stroke()
      const header = Math.min(34, h * 0.28)
      ctx.beginPath()
      ctx.moveTo(0, header)
      ctx.lineTo(w, header)
      ctx.moveTo(0, h * 0.64)
      ctx.lineTo(w, h * 0.64)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) => {
      const header = Math.min(34, h * 0.28)
      return `<rect x="0" y="0" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><line x1="0" y1="${header}" x2="${w}" y2="${header}" stroke="${stroke}" stroke-width="${sw}"/><line x1="0" y1="${h * 0.64}" x2="${w}" y2="${h * 0.64}" stroke="${stroke}" stroke-width="${sw}"/>`
    },
  },
  {
    id: 'uml-package',
    name: 'UML Package / Folder',
    category: 'uml',
    keywords: ['folder', 'module', 'namespace', 'group'],
    defaultW: 190,
    defaultH: 130,
    draw: (ctx, w, h) => {
      const tabW = w * 0.42
      const tabH = Math.min(26, h * 0.22)
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(tabW, 0)
      ctx.lineTo(tabW + 10, tabH)
      ctx.lineTo(w, tabH)
      ctx.lineTo(w, h)
      ctx.lineTo(0, h)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, tabH)
      ctx.lineTo(tabW + 10, tabH)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) => {
      const tabW = w * 0.42
      const tabH = Math.min(26, h * 0.22)
      return `<path d="M0,0 L${tabW},0 L${tabW + 10},${tabH} L${w},${tabH} L${w},${h} L0,${h} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><line x1="0" y1="${tabH}" x2="${tabW + 10}" y2="${tabH}" stroke="${stroke}" stroke-width="${sw}"/>`
    },
  },
  {
    id: 'uml-note',
    name: 'Folded Note',
    category: 'uml',
    keywords: ['comment', 'annotation', 'dogear'],
    defaultW: 170,
    defaultH: 110,
    draw: (ctx, w, h) => {
      const f = Math.min(22, w * 0.2, h * 0.25)
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(w - f, 0)
      ctx.lineTo(w, f)
      ctx.lineTo(w, h)
      ctx.lineTo(0, h)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(w - f, 0)
      ctx.lineTo(w - f, f)
      ctx.lineTo(w, f)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) => {
      const f = Math.min(22, w * 0.2, h * 0.25)
      return `<path d="M0,0 L${w - f},0 L${w},${f} L${w},${h} L0,${h} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><polyline points="${w - f},0 ${w - f},${f} ${w},${f}" fill="none" stroke="${stroke}" stroke-width="${sw}"/>`
    },
  },

  // Wireframe
  {
    id: 'wf-button',
    name: 'UI Button',
    category: 'wireframe',
    keywords: ['cta', 'submit', 'action', 'control'],
    defaultW: 140,
    defaultH: 44,
    draw: (ctx, w, h) => {
      drawRoundedRectPath(ctx, 0, 0, w, h, 8)
      ctx.fill()
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `<rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`,
  },
  {
    id: 'wf-input',
    name: 'Text Input',
    category: 'wireframe',
    keywords: ['field', 'form', 'textbox', 'search'],
    defaultW: 220,
    defaultH: 44,
    draw: (ctx, w, h) => {
      drawRoundedRectPath(ctx, 0, 0, w, h, 6)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(12, h * 0.3)
      ctx.lineTo(12, h * 0.7)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `<rect x="0" y="0" width="${w}" height="${h}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><line x1="12" y1="${h * 0.3}" x2="12" y2="${h * 0.7}" stroke="${stroke}" stroke-width="${sw}"/>`,
  },
  {
    id: 'wf-image',
    name: 'Image Placeholder',
    category: 'wireframe',
    keywords: ['photo', 'media', 'hero', 'thumbnail'],
    defaultW: 200,
    defaultH: 130,
    draw: (ctx, w, h) => {
      ctx.beginPath()
      ctx.rect(0, 0, w, h)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(w, h)
      ctx.moveTo(w, 0)
      ctx.lineTo(0, h)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) =>
      `<rect x="0" y="0" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><line x1="0" y1="0" x2="${w}" y2="${h}" stroke="${stroke}" stroke-width="1" opacity="0.45"/><line x1="${w}" y1="0" x2="0" y2="${h}" stroke="${stroke}" stroke-width="1" opacity="0.45"/>`,
  },
  {
    id: 'wf-card',
    name: 'UI Card',
    category: 'wireframe',
    keywords: ['panel', 'container', 'modal', 'tile'],
    defaultW: 220,
    defaultH: 150,
    draw: (ctx, w, h) => {
      drawRoundedRectPath(ctx, 0, 0, w, h, 10)
      ctx.fill()
      ctx.stroke()
      const header = Math.min(34, h * 0.25)
      ctx.beginPath()
      ctx.moveTo(0, header)
      ctx.lineTo(w, header)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) => {
      const header = Math.min(34, h * 0.25)
      return `<rect x="0" y="0" width="${w}" height="${h}" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><line x1="0" y1="${header}" x2="${w}" y2="${header}" stroke="${stroke}" stroke-width="${sw}"/>`
    },
  },
  {
    id: 'wf-toggle',
    name: 'Toggle Switch',
    category: 'wireframe',
    keywords: ['switch', 'boolean', 'setting'],
    defaultW: 72,
    defaultH: 38,
    draw: (ctx, w, h) => {
      const r = h / 2
      drawRoundedRectPath(ctx, 0, 0, w, h, r)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(w - r, r, Math.max(4, r - 5), 0, Math.PI * 2)
      ctx.stroke()
    },
    svg: (w, h, fill, stroke, sw, dash) => {
      const r = h / 2
      return `<rect x="0" y="0" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/><circle cx="${w - r}" cy="${r}" r="${Math.max(4, r - 5)}" fill="${stroke}"/>`
    },
  },
]

const SHAPE_MAP = new Map<string, ShapeSpec>(SHAPE_SPECS.map((s) => [s.id, s]))

export function getShapeSpec(id?: string): ShapeSpec | undefined {
  return id ? SHAPE_MAP.get(id) : undefined
}

export function searchShapes(query: string, category?: ShapeCategory | ''): ShapeSpec[] {
  const q = query.trim().toLowerCase()
  return SHAPE_SPECS.filter((s) => {
    if (category && s.category !== category) return false
    if (!q) return true
    return (
      s.name.toLowerCase().includes(q) ||
      s.id.toLowerCase().includes(q) ||
      s.keywords.some((k) => k.toLowerCase().includes(q))
    )
  })
}
