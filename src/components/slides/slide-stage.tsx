import { BarChart3, ImagePlus, Network, Table as TableIcon } from 'lucide-react'
import type { CSSProperties } from 'react'
import { isQuickInsertSlot, placeholderPromptFor } from '@/lib/slides/layouts'
import { getShapeDef } from '@/lib/slides/shapes'
import { resolveTheme } from '@/lib/slides/themes'
import {
  SLIDE_DIMENSIONS,
  slideFontStack,
  type BackgroundPattern,
  type ChartSpec,
  type ElementLink,
  type ResolvedTheme,
  type Slide,
  type SlideElement,
  type SlidesData,
  type SmartArtSpec,
} from '@/lib/slides/types'

function formatFormulaDisplay(raw: string): string {
  return raw
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\delta/g, 'δ')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\theta/g, 'θ')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\mu/g, 'μ')
    .replace(/\\pi/g, 'π')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\Sigma/g, 'Σ')
    .replace(/\\omega/g, 'ω')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\sum/g, '∑')
    .replace(/\\prod/g, '∏')
    .replace(/\\int/g, '∫')
    .replace(/\\infty/g, '∞')
    .replace(/\\sqrt/g, '√')
    .replace(/\\pm/g, '±')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\cdot/g, '·')
    .replace(/\\approx/g, '≈')
    .replace(/\\neq|!=/g, '≠')
    .replace(/\\leq|<=/g, '≤')
    .replace(/\\geq|>=/g, '≥')
    .replace(/\\rightarrow|->/g, '→')
    .replace(/\\leftarrow|<-/g, '←')
    .replace(/\^2/g, '²')
    .replace(/\^3/g, '³')
    .replace(/\^n/g, 'ⁿ')
    .replace(/_0/g, '₀')
    .replace(/_1/g, '₁')
    .replace(/_2/g, '₂')
    .replace(/_i/g, 'ᵢ')
    .replace(/_n/g, 'ₙ')
}

function patternSvgUrl(pattern: BackgroundPattern, color: string): string {
  const c = encodeURIComponent(color)
  let body = ''
  if (pattern === 'dots') body = `<circle cx='4' cy='4' r='1.5' fill='${c}'/>`
  else if (pattern === 'grid') body = `<path d='M 20 0 L 0 0 0 20' fill='none' stroke='${c}' stroke-width='0.8'/>`
  else if (pattern === 'diagonal') body = `<path d='M 0 20 L 20 0 M -5 5 L 5 -5 M 15 25 L 25 15' stroke='${c}' stroke-width='1'/>`
  else if (pattern === 'cross') body = `<path d='M 8 4 V 12 M 4 8 H 12' stroke='${c}' stroke-width='1.2'/>`
  else if (pattern === 'waves') body = `<path d='M 0 10 Q 5 4 10 10 T 20 10' fill='none' stroke='${c}' stroke-width='1'/>`
  else if (pattern === 'diamonds') body = `<path d='M 10 2 L 18 10 L 10 18 L 2 10 Z' fill='none' stroke='${c}' stroke-width='0.9'/>`
  else if (pattern === 'stripes') body = `<rect width='8' height='20' fill='${c}' fill-opacity='0.35'/>`
  else body = `<polygon points='10,1 19,6 19,15 10,20 1,15 1,6' fill='none' stroke='${c}' stroke-width='0.8'/>`
  return `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='20' height='20'>${body}</svg>")`
}

function slideBackgroundStyle(slide: Slide, theme: ResolvedTheme): CSSProperties {
  const bg = slide.background
  if (bg?.kind === 'solid' && bg.color) {
    return { backgroundColor: bg.color }
  }
  if (bg?.kind === 'gradient' && bg.gradient) {
    const g = bg.gradient
    return {
      background:
        g.type === 'radial'
          ? `radial-gradient(circle, ${g.from}, ${g.to})`
          : `linear-gradient(${g.angle ?? 135}deg, ${g.from}, ${g.to})`,
    }
  }
  if (bg?.kind === 'pattern' && bg.pattern) {
    return {
      backgroundColor: bg.color || theme.bg,
      backgroundImage: patternSvgUrl(bg.pattern, bg.patternColor || `${theme.muted}33`),
    }
  }
  if (bg?.kind === 'image' && bg.imageSrc) {
    return {
      backgroundColor: theme.bg,
      backgroundImage: `url(${bg.imageSrc})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    }
  }
  if (theme.bgGradient) {
    return {
      background: `linear-gradient(${theme.bgGradient.angle}deg, ${theme.bgGradient.from}, ${theme.bgGradient.to})`,
    }
  }
  return { backgroundColor: theme.bg }
}

function ChartView({ chart, theme, w, h }: { chart: ChartSpec; theme: ResolvedTheme; w: number; h: number }) {
  const padL = 44
  const padR = 16
  const padT = chart.title ? 34 : 16
  const padB = chart.showLegend ? 46 : 28
  const pw = Math.max(60, w - padL - padR)
  const ph = Math.max(50, h - padT - padB)
  const allVals = chart.series.flatMap((s) => s.values)
  const maxVal = Math.max(1, ...allVals)
  const colors = chart.series.map((s, i) => s.color || theme.accents[i % theme.accents.length])

  if (chart.kind === 'pie' || chart.kind === 'donut') {
    const values = chart.series[0]?.values ?? []
    const total = Math.max(1, values.reduce((a, b) => a + Math.max(0, b), 0))
    const cx = w / 2
    const cy = padT + ph / 2
    const r = Math.max(24, Math.min(pw, ph) / 2 - 6)
    const innerR = chart.kind === 'donut' ? r * 0.52 : 0
    const slices = values.reduce<
      { d: string; color: string; pct: number; lx: number; ly: number; label: string; end: number }[]
    >((list, v, idx) => {
      const val = Math.max(0, v)
      const angle = (val / total) * Math.PI * 2
      const start = list.length ? list[list.length - 1].end : -Math.PI / 2
      const end = start + angle
      const large = angle > Math.PI ? 1 : 0
      const x1 = cx + r * Math.cos(start)
      const y1 = cy + r * Math.sin(start)
      const x2 = cx + r * Math.cos(end)
      const y2 = cy + r * Math.sin(end)
      const color = theme.accents[idx % theme.accents.length]
      let d = ''
      if (innerR > 0) {
        const ix1 = cx + innerR * Math.cos(end)
        const iy1 = cy + innerR * Math.sin(end)
        const ix2 = cx + innerR * Math.cos(start)
        const iy2 = cy + innerR * Math.sin(start)
        d = `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${innerR} ${innerR} 0 ${large} 0 ${ix2} ${iy2} Z`
      } else {
        d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`
      }
      const mid = (start + end) / 2
      const lx = cx + r * 0.72 * Math.cos(mid)
      const ly = cy + r * 0.72 * Math.sin(mid)
      list.push({ d, color, pct: Math.round((val / total) * 100), lx, ly, label: chart.categories[idx] ?? `Item ${idx + 1}`, end })
      return list
    }, [])

    return (
      <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} className="block select-none">
        {chart.title && (
          <text x={w / 2} y={22} textAnchor="middle" fill={theme.text} fontSize={14} fontWeight={600}>
            {chart.title}
          </text>
        )}
        {slices.map((s, idx) => (
          <g key={idx}>
            <path d={s.d} fill={s.color} stroke={theme.bg} strokeWidth={1.5} />
            {chart.showValues && s.pct >= 8 && (
              <text x={s.lx} y={s.ly} textAnchor="middle" dominantBaseline="middle" fill="#ffffff" fontSize={11} fontWeight={600}>
                {s.pct}%
              </text>
            )}
          </g>
        ))}
        {chart.showLegend && (
          <g transform={`translate(16, ${h - 16})`}>
            {slices.map((s, idx) => (
              <g key={idx} transform={`translate(${idx * Math.min(115, (w - 32) / Math.max(1, slices.length))}, 0)`}>
                <rect width={10} height={10} y={-8} rx={2} fill={s.color} />
                <text x={14} y={0} fill={theme.muted} fontSize={11}>
                  {s.label.slice(0, 12)}
                </text>
              </g>
            ))}
          </g>
        )}
      </svg>
    )
  }

  const catCount = Math.max(1, chart.categories.length)
  const sCount = Math.max(1, chart.series.length)

  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} className="block select-none">
      {chart.title && (
        <text x={w / 2} y={22} textAnchor="middle" fill={theme.text} fontSize={14} fontWeight={600}>
          {chart.title}
        </text>
      )}
      {/* Gridlines */}
      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const gy = padT + ph * (1 - t)
        return (
          <g key={t}>
            <line x1={padL} y1={gy} x2={padL + pw} y2={gy} stroke={theme.muted} strokeOpacity={0.2} strokeWidth={1} />
            <text x={padL - 6} y={gy + 3} textAnchor="end" fill={theme.muted} fontSize={10}>
              {Math.round(maxVal * t)}
            </text>
          </g>
        )
      })}

      {chart.kind === 'column' &&
        chart.categories.map((cat, ci) => {
          const groupW = pw / catCount
          const barW = Math.max(8, (groupW - 14) / sCount)
          return (
            <g key={ci}>
              {chart.series.map((s, si) => {
                const v = s.values[ci] ?? 0
                const bh = (Math.max(0, v) / maxVal) * ph
                const bx = padL + ci * groupW + 7 + si * barW
                const by = padT + ph - bh
                return (
                  <g key={si}>
                    <rect x={bx} y={by} width={Math.max(4, barW - 3)} height={bh} rx={3} fill={colors[si]} />
                    {chart.showValues && (
                      <text x={bx + barW / 2 - 1} y={by - 4} textAnchor="middle" fill={theme.text} fontSize={10}>
                        {v}
                      </text>
                    )}
                  </g>
                )
              })}
              <text x={padL + ci * groupW + groupW / 2} y={padT + ph + 15} textAnchor="middle" fill={theme.muted} fontSize={11}>
                {cat.slice(0, 10)}
              </text>
            </g>
          )
        })}

      {chart.kind === 'bar' &&
        chart.categories.map((cat, ci) => {
          const groupH = ph / catCount
          const barH = Math.max(6, (groupH - 8) / sCount)
          return (
            <g key={ci}>
              {chart.series.map((s, si) => {
                const v = s.values[ci] ?? 0
                const bw = (Math.max(0, v) / maxVal) * pw
                const by = padT + ci * groupH + 4 + si * barH
                return <rect key={si} x={padL} y={by} width={bw} height={Math.max(4, barH - 2)} rx={3} fill={colors[si]} />
              })}
              <text x={padL - 6} y={padT + ci * groupH + groupH / 2 + 3} textAnchor="end" fill={theme.muted} fontSize={10}>
                {cat.slice(0, 6)}
              </text>
            </g>
          )
        })}

      {(chart.kind === 'line' || chart.kind === 'area' || chart.kind === 'scatter') && (
        <>
          {chart.series.map((s, si) => {
            const pts = chart.categories.map((_, ci) => {
              const x = padL + (catCount === 1 ? pw / 2 : (ci / (catCount - 1)) * pw)
              const y = padT + ph - (Math.max(0, s.values[ci] ?? 0) / maxVal) * ph
              return { x, y, v: s.values[ci] ?? 0 }
            })
            const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
            const areaPath = `${linePath} L ${pts[pts.length - 1]?.x ?? padL} ${padT + ph} L ${pts[0]?.x ?? padL} ${padT + ph} Z`
            return (
              <g key={si}>
                {chart.kind === 'area' && <path d={areaPath} fill={colors[si]} fillOpacity={0.22} />}
                {chart.kind !== 'scatter' && (
                  <path d={linePath} fill="none" stroke={colors[si]} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
                )}
                {pts.map((p, idx) => (
                  <g key={idx}>
                    <circle cx={p.x} cy={p.y} r={chart.kind === 'scatter' ? 5.5 : 4} fill={colors[si]} stroke={theme.bg} strokeWidth={1.5} />
                    {chart.showValues && (
                      <text x={p.x} y={p.y - 8} textAnchor="middle" fill={theme.text} fontSize={10}>
                        {p.v}
                      </text>
                    )}
                  </g>
                ))}
              </g>
            )
          })}
          {chart.categories.map((cat, ci) => {
            const x = padL + (catCount === 1 ? pw / 2 : (ci / (catCount - 1)) * pw)
            return (
              <text key={ci} x={x} y={padT + ph + 15} textAnchor="middle" fill={theme.muted} fontSize={11}>
                {cat.slice(0, 10)}
              </text>
            )
          })}
        </>
      )}

      {chart.showLegend && (
        <g transform={`translate(${padL}, ${h - 14})`}>
          {chart.series.map((s, si) => (
            <g key={si} transform={`translate(${si * 105}, 0)`}>
              <rect width={10} height={10} y={-8} rx={2} fill={colors[si]} />
              <text x={14} y={0} fill={theme.muted} fontSize={11}>
                {s.name.slice(0, 12)}
              </text>
            </g>
          ))}
        </g>
      )}
    </svg>
  )
}

function SmartArtView({ spec, theme }: { spec: SmartArtSpec; theme: ResolvedTheme }) {
  const items = spec.items
  if (!items.length) return null

  if (spec.layout === 'list') {
    return (
      <div className="flex h-full w-full flex-col justify-between gap-2 p-1">
        {items.map((it, idx) => (
          <div
            key={it.id}
            className="flex flex-1 items-center gap-3 rounded-lg px-3.5 py-2"
            style={{ backgroundColor: theme.surface, borderLeft: `5px solid ${theme.accents[idx % theme.accents.length]}` }}
          >
            <span
              className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
              style={{ backgroundColor: theme.accents[idx % theme.accents.length] }}
            >
              {idx + 1}
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold" style={{ color: theme.text }}>{it.title}</div>
              {it.detail && <div className="truncate text-xs" style={{ color: theme.muted }}>{it.detail}</div>}
            </div>
          </div>
        ))}
      </div>
    )
  }

  if (spec.layout === 'pyramid') {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-1">
        {items.map((it, idx) => {
          const widthPct = 36 + ((idx + 1) / items.length) * 64
          return (
            <div
              key={it.id}
              className="flex flex-1 flex-col items-center justify-center rounded-md px-3 text-center text-white"
              style={{ width: `${widthPct}%`, backgroundColor: theme.accents[idx % theme.accents.length] }}
            >
              <div className="text-sm font-semibold leading-tight">{it.title}</div>
              {it.detail && <div className="text-[11px] opacity-90">{it.detail}</div>}
            </div>
          )
        })}
      </div>
    )
  }

  if (spec.layout === 'matrix') {
    return (
      <div className="grid h-full w-full grid-cols-2 gap-2.5 p-1">
        {items.slice(0, 4).map((it, idx) => (
          <div
            key={it.id}
            className="flex flex-col justify-center rounded-xl p-3 text-white shadow-sm"
            style={{ backgroundColor: theme.accents[idx % theme.accents.length] }}
          >
            <div className="text-sm font-bold">{it.title}</div>
            {it.detail && <div className="mt-0.5 text-xs opacity-90">{it.detail}</div>}
          </div>
        ))}
      </div>
    )
  }

  if (spec.layout === 'cycle') {
    const n = items.length
    return (
      <div className="relative h-full w-full">
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 400 220">
          <ellipse cx="200" cy="110" rx="135" ry="74" fill="none" stroke={theme.muted} strokeOpacity={0.35} strokeWidth={2.5} strokeDasharray="6 4" />
        </svg>
        {items.map((it, idx) => {
          const angle = -Math.PI / 2 + (idx / n) * Math.PI * 2
          const left = 50 + 34 * Math.cos(angle)
          const top = 50 + 34 * Math.sin(angle)
          return (
            <div
              key={it.id}
              className="absolute flex w-32 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-xl px-2.5 py-2 text-center text-white shadow"
              style={{ left: `${left}%`, top: `${top}%`, backgroundColor: theme.accents[idx % theme.accents.length] }}
            >
              <div className="text-xs font-bold leading-tight">{it.title}</div>
              {it.detail && <div className="mt-0.5 text-[10px] leading-tight opacity-90">{it.detail}</div>}
            </div>
          )
        })}
      </div>
    )
  }

  if (spec.layout === 'hierarchy') {
    const [root, ...children] = items
    return (
      <div className="flex h-full w-full flex-col items-center justify-between gap-2 p-1">
        <div
          className="flex w-48 flex-col items-center justify-center rounded-xl px-3 py-2.5 text-center text-white shadow"
          style={{ backgroundColor: theme.accents[0] }}
        >
          <div className="text-sm font-bold">{root.title}</div>
          {root.detail && <div className="text-[11px] opacity-90">{root.detail}</div>}
        </div>
        <div className="h-4 w-0.5" style={{ backgroundColor: theme.muted }} />
        <div className="flex w-full flex-1 items-stretch justify-center gap-2.5">
          {children.map((it, idx) => (
            <div
              key={it.id}
              className="flex flex-1 flex-col items-center justify-center rounded-xl px-2.5 py-2 text-center text-white"
              style={{ backgroundColor: theme.accents[(idx + 1) % theme.accents.length] }}
            >
              <div className="text-xs font-bold">{it.title}</div>
              {it.detail && <div className="mt-0.5 text-[11px] opacity-90">{it.detail}</div>}
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (spec.layout === 'timeline') {
    return (
      <div className="relative flex h-full w-full items-center justify-between gap-2 px-2">
        <div className="absolute right-6 left-6 top-1/2 h-1 -translate-y-1/2 rounded-full" style={{ backgroundColor: `${theme.muted}44` }} />
        {items.map((it, idx) => (
          <div key={it.id} className="relative z-10 flex flex-1 flex-col items-center text-center">
            <div
              className="mb-2 flex size-9 items-center justify-center rounded-full text-xs font-bold text-white shadow"
              style={{ backgroundColor: theme.accents[idx % theme.accents.length] }}
            >
              {idx + 1}
            </div>
            <div className="rounded-lg px-2 py-1.5" style={{ backgroundColor: theme.surface }}>
              <div className="text-xs font-bold" style={{ color: theme.text }}>{it.title}</div>
              {it.detail && <div className="mt-0.5 text-[11px]" style={{ color: theme.muted }}>{it.detail}</div>}
            </div>
          </div>
        ))}
      </div>
    )
  }

  if (spec.layout === 'chevron') {
    return (
      <div className="flex h-full w-full items-stretch gap-1 p-1">
        {items.map((it, idx) => (
          <div
            key={it.id}
            className="flex flex-1 flex-col items-center justify-center px-5 py-2 text-center text-white"
            style={{
              backgroundColor: theme.accents[idx % theme.accents.length],
              clipPath:
                idx === 0
                  ? 'polygon(0% 0%, 88% 0%, 100% 50%, 88% 100%, 0% 100%)'
                  : 'polygon(0% 0%, 88% 0%, 100% 50%, 88% 100%, 0% 100%, 12% 50%)',
            }}
          >
            <div className="text-sm font-bold leading-tight">{it.title}</div>
            {it.detail && <div className="mt-1 text-xs leading-snug opacity-90">{it.detail}</div>}
          </div>
        ))}
      </div>
    )
  }

  // Default: 'process'
  return (
    <div className="flex h-full w-full items-center gap-2 p-1">
      {items.map((it, idx) => (
        <div key={it.id} className="flex h-full flex-1 items-center gap-2">
          <div
            className="flex h-full flex-1 flex-col items-center justify-center rounded-xl p-3 text-center text-white shadow-sm"
            style={{ backgroundColor: theme.accents[idx % theme.accents.length] }}
          >
            <div className="text-sm font-bold leading-tight">{it.title}</div>
            {it.detail && <div className="mt-1 text-xs leading-snug opacity-90">{it.detail}</div>}
          </div>
          {idx < items.length - 1 && (
            <span className="text-lg font-bold" style={{ color: theme.muted }}>
              →
            </span>
          )}
        </div>
      ))}
    </div>
  )
}

export interface SlideStageProps {
  deck: SlidesData
  slide: Slide
  slideIndex: number
  /** Editor mode renders empty placeholder guides & quick-insert buttons. */
  interactive?: boolean
  /** Map of elementId -> inline animation style/class for Presenter Mode. */
  elementAnimState?: Record<string, { visible: boolean; className?: string; style?: CSSProperties }>
  /** Highlighted element ids (e.g. Find matches). */
  matchedIds?: ReadonlySet<string>
  editingId?: string | null
  onQuickInsert?: (elementId: string, kind: 'table' | 'chart' | 'smartart' | 'image') => void
  onLinkActivate?: (link: ElementLink) => void
  onCellChange?: (elementId: string, row: number, col: number, value: string) => void
  /** Optional wrapper renderer for editor selection/drag interactions. */
  renderOverlay?: (el: SlideElement) => React.ReactNode
}

export function SlideStage({
  deck,
  slide,
  slideIndex,
  interactive = false,
  elementAnimState,
  matchedIds,
  editingId,
  onQuickInsert,
  onLinkActivate,
  onCellChange,
  renderOverlay,
}: SlideStageProps) {
  const { w, h } = SLIDE_DIMENSIONS[deck.aspect]
  const theme = resolveTheme(deck.themeId, deck.variantIdx, deck.customTheme)
  const bgStyle = slideBackgroundStyle(slide, theme)
  const isTitle = slide.layout === 'title'

  return (
    <div
      className="relative overflow-hidden select-none"
      style={{
        width: w,
        height: h,
        fontFamily: slideFontStack(theme.bodyFont),
        color: theme.text,
        ...bgStyle,
      }}
    >
      {/* Master accent graphic */}
      {deck.master.showGraphics && !slide.hideMasterGraphics && deck.master.accentBar !== 'none' && (
        <>
          {deck.master.accentBar === 'top' && (
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1.5" style={{ backgroundColor: theme.accents[0] }} />
          )}
          {deck.master.accentBar === 'bottom' && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5" style={{ backgroundColor: theme.accents[0] }} />
          )}
          {deck.master.accentBar === 'left' && (
            <div className="pointer-events-none absolute inset-y-0 left-0 w-2" style={{ backgroundColor: theme.accents[0] }} />
          )}
          {deck.master.accentBar === 'corner' && (
            <svg className="pointer-events-none absolute top-0 right-0 h-28 w-28" viewBox="0 0 100 100">
              <polygon points="0,0 100,0 100,100" fill={theme.accents[0]} fillOpacity={0.18} />
            </svg>
          )}
        </>
      )}

      {/* Slide elements */}
      {slide.elements.map((el) => {
        if (el.hidden) return null
        const anim = elementAnimState?.[el.id]
        if (anim && !anim.visible) return null

        const isEditing = editingId === el.id
        const isMatched = matchedIds?.has(el.id)
        const transformParts: string[] = []
        if (el.rotation) transformParts.push(`rotate(${el.rotation}deg)`)
        if (el.flipH) transformParts.push('scaleX(-1)')
        if (el.flipV) transformParts.push('scaleY(-1)')

        const containerStyle: CSSProperties = {
          position: 'absolute',
          left: el.x,
          top: el.y,
          width: el.w,
          height: el.h,
          opacity: el.opacity ?? 1,
          transform: transformParts.length ? transformParts.join(' ') : undefined,
          filter: el.shadow ? 'drop-shadow(0 6px 14px rgba(0,0,0,0.2))' : undefined,
          ...anim?.style,
        }

        const handlePresentationClick = () => {
          if (!interactive && el.link && onLinkActivate) {
            onLinkActivate(el.link)
          }
        }

        return (
          <div
            key={el.id}
            data-slide-el={el.id}
            className={`${anim?.className ?? ''} ${!interactive && el.link ? 'cursor-pointer' : ''} ${isMatched ? 'ring-2 ring-amber-400 ring-offset-2' : ''}`}
            style={containerStyle}
            onClick={handlePresentationClick}
          >
            {el.type === 'text' && (
              <TextElementView
                el={el}
                slide={slide}
                theme={theme}
                interactive={interactive}
                isEditing={isEditing}
                onQuickInsert={onQuickInsert}
              />
            )}

            {(el.type === 'shape' || el.type === 'action') && (
              <ShapeElementView el={el} theme={theme} isEditing={isEditing} />
            )}

            {el.type === 'line' && <LineElementView el={el} theme={theme} />}

            {el.type === 'image' && <ImageElementView el={el} theme={theme} />}

            {el.type === 'table' && el.table && (
              <TableElementView
                el={el}
                theme={theme}
                interactive={interactive}
                onCellChange={onCellChange}
              />
            )}

            {el.type === 'chart' && el.chart && (
              <div
                className="h-full w-full overflow-hidden"
                style={{
                  backgroundColor: el.fill || theme.surface,
                  borderRadius: el.cornerRadius ?? 10,
                  border: el.strokeWidth ? `${el.strokeWidth}px ${el.strokeStyle ?? 'solid'} ${el.strokeColor ?? 'transparent'}` : undefined,
                }}
              >
                <ChartView chart={el.chart} theme={theme} w={el.w} h={el.h} />
              </div>
            )}

            {el.type === 'smartart' && el.smartart && <SmartArtView spec={el.smartart} theme={theme} />}

            {el.type === 'ink' && el.points && el.points.length > 1 && (
              <svg width="100%" height="100%" viewBox={`0 0 ${el.w} ${el.h}`} className="overflow-visible">
                <polyline
                  points={el.points.map(([px, py]) => `${px},${py}`).join(' ')}
                  fill="none"
                  stroke={el.strokeColor || theme.accents[0]}
                  strokeWidth={el.strokeWidth ?? 4}
                  strokeOpacity={el.inkMode === 'highlighter' ? 0.42 : el.inkMode === 'pencil' ? 0.78 : 1}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}

            {el.type === 'equation' && (
              <div
                className="flex h-full w-full items-center justify-center px-3 text-center"
                style={{
                  backgroundColor: el.fill || theme.surface,
                  borderRadius: el.cornerRadius ?? 8,
                  color: el.textColor || theme.text,
                  fontSize: el.fontSize ?? 28,
                  fontFamily: "Georgia, 'Cambria Math', 'Times New Roman', serif",
                  fontStyle: 'italic',
                  border: el.strokeWidth ? `${el.strokeWidth}px solid ${el.strokeColor ?? theme.muted}` : `1px solid ${theme.muted}33`,
                }}
              >
                {!isEditing && formatFormulaDisplay(el.formula || el.text || 'E = mc^2')}
              </div>
            )}

            {renderOverlay?.(el)}
          </div>
        )
      })}

      {/* Master Footer / Date / Slide Number */}
      {!(deck.master.hideOnTitleSlide && isTitle) && (
        <div
          className="pointer-events-none absolute inset-x-6 bottom-2.5 flex items-center justify-between text-xs"
          style={{ color: theme.muted }}
        >
          <span>{deck.master.showDate ? deck.master.dateText : ''}</span>
          <span>{deck.master.showFooter ? deck.master.footerText : ''}</span>
          <span>{deck.master.showSlideNumber ? slideIndex + 1 : ''}</span>
        </div>
      )}
    </div>
  )
}

function TextElementView({
  el,
  slide,
  theme,
  interactive,
  isEditing,
  onQuickInsert,
}: {
  el: SlideElement
  slide: Slide
  theme: ResolvedTheme
  interactive: boolean
  isEditing: boolean
  onQuickInsert?: (elementId: string, kind: 'table' | 'chart' | 'smartart' | 'image') => void
}) {
  const isEmpty = !(el.text ?? '').trim()
  const showPlaceholder = interactive && isEmpty && !isEditing && Boolean(el.placeholder)
  const justify =
    el.verticalAlign === 'middle' ? 'justify-center' : el.verticalAlign === 'bottom' ? 'justify-end' : 'justify-start'
  const lines = (el.text ?? '').split('\n')

  return (
    <div
      className={`flex h-full w-full flex-col overflow-hidden ${justify}`}
      style={{
        backgroundColor: el.fill && el.fill !== 'transparent' ? el.fill : undefined,
        borderRadius: el.cornerRadius ?? 0,
        border: el.strokeWidth && el.strokeColor && el.strokeColor !== 'transparent'
          ? `${el.strokeWidth}px ${el.strokeStyle ?? 'solid'} ${el.strokeColor}`
          : showPlaceholder
            ? `1.5px dashed ${theme.muted}55`
            : undefined,
        padding: el.padding ?? 10,
        fontFamily: slideFontStack(el.fontFamily ?? theme.bodyFont),
        fontSize: el.fontSize ?? 20,
        fontWeight: el.bold ? 700 : 400,
        fontStyle: el.italic ? 'italic' : 'normal',
        textDecoration: [el.underline ? 'underline' : '', el.strike ? 'line-through' : ''].filter(Boolean).join(' ') || undefined,
        color: el.textColor || theme.text,
        textAlign: el.textAlign ?? 'left',
        lineHeight: el.lineHeight ?? 1.35,
      }}
    >
      {isEditing ? null : showPlaceholder ? (
        <div className="flex flex-col items-center justify-center gap-3 text-center opacity-55">
          <span>{placeholderPromptFor(slide.layout, el.placeholder)}</span>
          {onQuickInsert && isQuickInsertSlot(slide.layout, el.placeholder) && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5" onMouseDown={(e) => e.stopPropagation()}>
              <button
                type="button"
                title="Insert table"
                onClick={(e) => {
                  e.stopPropagation()
                  onQuickInsert(el.id, 'table')
                }}
                className="flex items-center gap-1 rounded-md border border-current/25 bg-black/5 px-2 py-1 text-xs font-medium hover:bg-black/10"
              >
                <TableIcon className="size-3.5" /> Table
              </button>
              <button
                type="button"
                title="Insert chart"
                onClick={(e) => {
                  e.stopPropagation()
                  onQuickInsert(el.id, 'chart')
                }}
                className="flex items-center gap-1 rounded-md border border-current/25 bg-black/5 px-2 py-1 text-xs font-medium hover:bg-black/10"
              >
                <BarChart3 className="size-3.5" /> Chart
              </button>
              <button
                type="button"
                title="Insert SmartArt"
                onClick={(e) => {
                  e.stopPropagation()
                  onQuickInsert(el.id, 'smartart')
                }}
                className="flex items-center gap-1 rounded-md border border-current/25 bg-black/5 px-2 py-1 text-xs font-medium hover:bg-black/10"
              >
                <Network className="size-3.5" /> SmartArt
              </button>
              <button
                type="button"
                title="Insert picture"
                onClick={(e) => {
                  e.stopPropagation()
                  onQuickInsert(el.id, 'image')
                }}
                className="flex items-center gap-1 rounded-md border border-current/25 bg-black/5 px-2 py-1 text-xs font-medium hover:bg-black/10"
              >
                <ImagePlus className="size-3.5" /> Picture
              </button>
            </div>
          )}
        </div>
      ) : !isEmpty ? (
        <div className="w-full break-words">
          {lines.map((line, idx) => (
            <div
              key={idx}
              style={{
                marginBottom: idx < lines.length - 1 ? el.paragraphSpacing ?? 6 : 0,
                backgroundColor: el.highlightColor || undefined,
              }}
            >
              {el.listStyle === 'bullet' && line.trim() ? '• ' : el.listStyle === 'number' && line.trim() ? `${idx + 1}. ` : ''}
              <span className={el.link ? 'underline decoration-dotted underline-offset-4' : ''}>{line || '\u00A0'}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function ShapeElementView({ el, theme, isEditing }: { el: SlideElement; theme: ResolvedTheme; isEditing: boolean }) {
  const def = getShapeDef(el.shape)
  const gradId = `sg-${el.id}`
  const dash = el.strokeStyle === 'dashed' ? '4 2.5' : el.strokeStyle === 'dotted' ? '1.5 2' : undefined
  const justify =
    el.verticalAlign === 'top' ? 'justify-start' : el.verticalAlign === 'bottom' ? 'justify-end' : 'justify-center'

  return (
    <div className="relative h-full w-full">
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" className="block">
        {el.gradient && (
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={el.gradient.from} />
              <stop offset="100%" stopColor={el.gradient.to} />
            </linearGradient>
          </defs>
        )}
        <path
          d={def.path(el.cornerRadius)}
          fill={el.gradient ? `url(#${gradId})` : el.fill || theme.accents[0]}
          stroke={el.strokeWidth && el.strokeColor && el.strokeColor !== 'transparent' ? el.strokeColor : 'none'}
          strokeWidth={el.strokeWidth ? (el.strokeWidth * 100) / Math.max(el.w, el.h, 1) : 0}
          strokeDasharray={dash}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {!isEditing && el.text?.trim() && (
        <div
          className={`pointer-events-none absolute inset-0 flex flex-col overflow-hidden whitespace-pre-wrap break-words ${justify}`}
          style={{
            padding: el.padding ?? 12,
            fontFamily: slideFontStack(el.fontFamily ?? theme.bodyFont),
            fontSize: el.fontSize ?? 18,
            fontWeight: el.bold ? 700 : 500,
            fontStyle: el.italic ? 'italic' : 'normal',
            textDecoration: [el.underline ? 'underline' : '', el.strike ? 'line-through' : ''].filter(Boolean).join(' ') || undefined,
            color: el.textColor || '#ffffff',
            textAlign: el.textAlign ?? 'center',
            lineHeight: el.lineHeight ?? 1.3,
          }}
        >
          {el.text}
        </div>
      )}
    </div>
  )
}

function LineElementView({ el, theme }: { el: SlideElement; theme: ResolvedTheme }) {
  const color = el.strokeColor || theme.accents[0]
  const sw = el.strokeWidth ?? 3
  const cy = el.h / 2
  const dash = el.strokeStyle === 'dashed' ? '10 6' : el.strokeStyle === 'dotted' ? '3 5' : undefined
  const mStart = el.startHead && el.startHead !== 'none' ? `ms-${el.id}` : undefined
  const mEnd = el.endHead && el.endHead !== 'none' ? `me-${el.id}` : undefined

  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${el.w} ${el.h}`} className="overflow-visible">
      <defs>
        {mStart && (
          <marker id={mStart} markerWidth="10" markerHeight="10" refX="5" refY="5" orient="auto">
            {el.startHead === 'circle' ? (
              <circle cx="5" cy="5" r="3.5" fill={color} />
            ) : el.startHead === 'diamond' ? (
              <polygon points="5,1 9,5 5,9 1,5" fill={color} />
            ) : (
              <polygon points="9,1 1,5 9,9" fill={color} />
            )}
          </marker>
        )}
        {mEnd && (
          <marker id={mEnd} markerWidth="10" markerHeight="10" refX="5" refY="5" orient="auto">
            {el.endHead === 'circle' ? (
              <circle cx="5" cy="5" r="3.5" fill={color} />
            ) : el.endHead === 'diamond' ? (
              <polygon points="5,1 9,5 5,9 1,5" fill={color} />
            ) : (
              <polygon points="1,1 9,5 1,9" fill={color} />
            )}
          </marker>
        )}
      </defs>
      <line
        x1={mStart ? 10 : 2}
        y1={cy}
        x2={mEnd ? el.w - 10 : el.w - 2}
        y2={cy}
        stroke={color}
        strokeWidth={sw}
        strokeDasharray={dash}
        strokeLinecap="round"
        markerStart={mStart ? `url(#${mStart})` : undefined}
        markerEnd={mEnd ? `url(#${mEnd})` : undefined}
      />
    </svg>
  )
}

function ImageElementView({ el, theme }: { el: SlideElement; theme: ResolvedTheme }) {
  const f = el.filters
  const filterStr = f
    ? `brightness(${f.brightness ?? 100}%) contrast(${f.contrast ?? 100}%) grayscale(${f.grayscale ?? 0}%) blur(${f.blur ?? 0}px)`
    : undefined
  const c = el.crop
  const clipPath = c && (c.top || c.right || c.bottom || c.left)
    ? `inset(${c.top}% ${c.right}% ${c.bottom}% ${c.left}%)`
    : undefined

  return (
    <div
      className="h-full w-full overflow-hidden"
      style={{
        borderRadius: el.cornerRadius ?? 0,
        border: el.strokeWidth && el.strokeColor && el.strokeColor !== 'transparent'
          ? `${el.strokeWidth}px ${el.strokeStyle ?? 'solid'} ${el.strokeColor}`
          : undefined,
        backgroundColor: theme.surface,
      }}
    >
      {el.src ? (
        <img
          src={el.src}
          alt={el.altText || el.name || 'Slide image'}
          draggable={false}
          className="h-full w-full object-cover"
          style={{ filter: filterStr, clipPath }}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-xs opacity-60">Empty Picture</div>
      )}
    </div>
  )
}

function TableElementView({
  el,
  theme,
  interactive,
  onCellChange,
}: {
  el: SlideElement
  theme: ResolvedTheme
  interactive: boolean
  onCellChange?: (elementId: string, row: number, col: number, value: string) => void
}) {
  const table = el.table!
  return (
    <table
      className="h-full w-full table-fixed border-collapse overflow-hidden"
      style={{
        fontFamily: slideFontStack(el.fontFamily ?? theme.bodyFont),
        fontSize: el.fontSize ?? 14,
      }}
    >
      <tbody>
        {table.cells.map((row, ri) => {
          const isHeader = table.headerRow && ri === 0
          const isBanded = table.bandedRows && ri > 0 && ri % 2 === 1
          return (
            <tr key={ri}>
              {row.map((cell, ci) => {
                const customBg = table.cellFills?.[`${ri},${ci}`]
                const bg = customBg || (isHeader ? theme.accents[0] : isBanded ? theme.surface : theme.bg)
                const fg = isHeader ? '#ffffff' : el.textColor || theme.text
                const align = table.cellAligns?.[`${ri},${ci}`] ?? 'left'
                return (
                  <td
                    key={ci}
                    className="border p-1.5 align-middle"
                    style={{
                      backgroundColor: bg,
                      color: fg,
                      borderColor: `${theme.muted}40`,
                      fontWeight: isHeader ? 600 : 400,
                      textAlign: align,
                    }}
                  >
                    {interactive && onCellChange ? (
                      <input
                        type="text"
                        aria-label={`Table cell row ${ri + 1} column ${ci + 1}`}
                        value={cell}
                        onMouseDown={(e) => e.stopPropagation()}
                        onChange={(e) => onCellChange(el.id, ri, ci, e.target.value)}
                        className="w-full bg-transparent outline-none focus:ring-1 focus:ring-ring"
                        style={{ color: fg, textAlign: align, fontWeight: isHeader ? 600 : 400 }}
                      />
                    ) : (
                      <span className="block truncate">{cell}</span>
                    )}
                  </td>
                )
              })}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
