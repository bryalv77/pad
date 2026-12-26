import { X } from 'lucide-react'
import type { CellValue } from '@/lib/formula'
import { extractChartData, type ChartDataset, type ChartType, type SheetChart } from '@/lib/sheet'

const SERIES_COLORS = ['#2563eb', '#16a34a', '#ea580c', '#7c3aed', '#db2777', '#0891b2', '#ca8a04']

function BarChartSvg({ data }: { data: ChartDataset }) {
  const W = 340
  const H = 170
  const pad = { top: 14, right: 12, bottom: 26, left: 36 }
  const plotW = W - pad.left - pad.right
  const plotH = H - pad.top - pad.bottom
  const allVals = data.series.flatMap((s) => s.values)
  const maxVal = Math.max(1, ...allVals, 0)
  const groupW = plotW / Math.max(1, data.labels.length)
  const barW = Math.max(6, Math.min(28, (groupW - 8) / Math.max(1, data.series.length)))

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-44 w-full" role="img" aria-label="Bar chart">
      {[0, 0.5, 1].map((t) => {
        const y = pad.top + plotH * (1 - t)
        return (
          <g key={t}>
            <line x1={pad.left} y1={y} x2={W - pad.right} y2={y} stroke="currentColor" strokeOpacity="0.12" />
            <text x={pad.left - 4} y={y + 3} textAnchor="end" fontSize="9" fill="currentColor" opacity="0.6">
              {Math.round(maxVal * t)}
            </text>
          </g>
        )
      })}
      {data.labels.map((label, gi) => {
        const gx = pad.left + gi * groupW + (groupW - barW * data.series.length) / 2
        return (
          <g key={gi}>
            {data.series.map((s, si) => {
              const v = Math.max(0, s.values[gi] ?? 0)
              const h = (v / maxVal) * plotH
              const x = gx + si * barW
              const y = pad.top + plotH - h
              return (
                <rect
                  key={si}
                  x={x}
                  y={y}
                  width={Math.max(2, barW - 2)}
                  height={h}
                  rx="2"
                  fill={SERIES_COLORS[si % SERIES_COLORS.length]}
                >
                  <title>{`${label} · ${s.name}: ${s.values[gi]}`}</title>
                </rect>
              )
            })}
            <text
              x={pad.left + gi * groupW + groupW / 2}
              y={H - 8}
              textAnchor="middle"
              fontSize="9"
              fill="currentColor"
              opacity="0.7"
            >
              {label.slice(0, 10)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function LineChartSvg({ data }: { data: ChartDataset }) {
  const W = 340
  const H = 170
  const pad = { top: 14, right: 14, bottom: 26, left: 36 }
  const plotW = W - pad.left - pad.right
  const plotH = H - pad.top - pad.bottom
  const allVals = data.series.flatMap((s) => s.values)
  const minVal = Math.min(0, ...allVals)
  const maxVal = Math.max(1, ...allVals)
  const span = maxVal - minVal || 1
  const count = Math.max(1, data.labels.length)
  const xAt = (i: number) => pad.left + (count === 1 ? plotW / 2 : (i / (count - 1)) * plotW)
  const yAt = (v: number) => pad.top + plotH - ((v - minVal) / span) * plotH

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-44 w-full" role="img" aria-label="Line chart">
      {[0, 0.5, 1].map((t) => {
        const val = minVal + span * t
        const y = yAt(val)
        return (
          <g key={t}>
            <line x1={pad.left} y1={y} x2={W - pad.right} y2={y} stroke="currentColor" strokeOpacity="0.12" />
            <text x={pad.left - 4} y={y + 3} textAnchor="end" fontSize="9" fill="currentColor" opacity="0.6">
              {Math.round(val)}
            </text>
          </g>
        )
      })}
      {data.series.map((s, si) => {
        const color = SERIES_COLORS[si % SERIES_COLORS.length]
        const points = s.values.map((v, i) => `${xAt(i)},${yAt(v)}`).join(' ')
        return (
          <g key={si}>
            <polyline fill="none" stroke={color} strokeWidth="2" points={points} />
            {s.values.map((v, i) => (
              <circle key={i} cx={xAt(i)} cy={yAt(v)} r="3" fill={color}>
                <title>{`${data.labels[i]} · ${s.name}: ${v}`}</title>
              </circle>
            ))}
          </g>
        )
      })}
      {data.labels.map((label, i) => (
        <text key={i} x={xAt(i)} y={H - 8} textAnchor="middle" fontSize="9" fill="currentColor" opacity="0.7">
          {label.slice(0, 10)}
        </text>
      ))}
    </svg>
  )
}

function DonutChartSvg({ data }: { data: ChartDataset }) {
  const first = data.series[0]?.values ?? []
  const positive = first.map((v) => Math.max(0, v))
  const total = positive.reduce((a, b) => a + b, 0)
  const r = 52
  const circumference = 2 * Math.PI * r

  if (total <= 0) {
    return <p className="py-12 text-center text-xs text-muted-foreground">Add positive numbers to render donut chart</p>
  }

  const segments = positive.reduce<Array<{ v: number; len: number; dashOffset: number }>>((acc, v) => {
    const prev = acc.at(-1)
    const start = prev ? -prev.dashOffset + prev.len : 0
    acc.push({ v, len: (v / total) * circumference, dashOffset: -start })
    return acc
  }, [])

  return (
    <div className="flex items-center justify-center gap-4">
      <svg viewBox="0 0 150 150" className="size-40 shrink-0" role="img" aria-label="Donut chart">
        <g transform="rotate(-90 75 75)">
          {segments.map(({ v, len, dashOffset }, i) => (
            <circle
              key={i}
              cx="75"
              cy="75"
              r={r}
              fill="none"
              stroke={SERIES_COLORS[i % SERIES_COLORS.length]}
              strokeWidth="22"
              strokeDasharray={`${len} ${circumference - len}`}
              strokeDashoffset={dashOffset}
            >
              <title>{`${data.labels[i]}: ${v} (${Math.round((v / total) * 100)}%)`}</title>
            </circle>
          ))}
        </g>
        <text x="75" y="79" textAnchor="middle" fontSize="13" fontWeight="600" fill="currentColor">
          {Math.round(total)}
        </text>
      </svg>
      <div className="flex flex-col gap-1 text-[11px]">
        {data.labels.slice(0, 6).map((label, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: SERIES_COLORS[i % SERIES_COLORS.length] }} />
            <span className="max-w-28 truncate text-muted-foreground">{label}</span>
            <span className="font-mono font-medium">{positive[i] ?? 0}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

interface Props {
  charts: SheetChart[]
  computed: Record<string, CellValue>
  onUpdate: (id: string, patch: Partial<Omit<SheetChart, 'id'>>) => void
  onDelete: (id: string) => void
}

export function SheetCharts({ charts, computed, onUpdate, onDelete }: Props) {
  if (!charts.length) return null
  return (
    <div className="grid gap-3 border-t bg-muted/20 p-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Sheet charts">
      {charts.map((chart) => {
        const data = extractChartData(chart.range, computed)
        return (
          <div key={chart.id} className="flex flex-col rounded-lg border bg-card p-3 shadow-xs">
            <div className="mb-2 flex items-center gap-2">
              <input
                aria-label="Chart title"
                value={chart.title ?? ''}
                placeholder={`Chart (${chart.range})`}
                onChange={(e) => onUpdate(chart.id, { title: e.target.value })}
                className="min-w-0 flex-1 bg-transparent text-xs font-medium outline-none focus:underline"
              />
              <select
                aria-label="Chart type"
                value={chart.type}
                onChange={(e) => onUpdate(chart.id, { type: e.target.value as ChartType })}
                className="h-6 rounded border border-input bg-transparent px-1 text-[11px]"
              >
                <option value="bar">Bar</option>
                <option value="line">Line</option>
                <option value="donut">Donut</option>
              </select>
              <button
                type="button"
                aria-label="Remove chart"
                onClick={() => onDelete(chart.id)}
                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>
            {data.labels.length === 0 || data.series.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">No chartable data in {chart.range}</p>
            ) : chart.type === 'bar' ? (
              <BarChartSvg data={data} />
            ) : chart.type === 'line' ? (
              <LineChartSvg data={data} />
            ) : (
              <DonutChartSvg data={data} />
            )}
            {chart.type !== 'donut' && data.series.length > 1 && (
              <div className="mt-1 flex flex-wrap gap-2 text-[10px] text-muted-foreground">
                {data.series.map((s, idx) => (
                  <span key={idx} className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-full" style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }} />
                    {s.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
