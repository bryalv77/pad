import { useCallback, useMemo, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import {
  Calculator,
  Cable,
  Cpu,
  Download,
  MousePointer2,
  RotateCcw,
  RotateCw,
  Table2,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { MetricTile, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadTextFile, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

type ComponentKind =
  | 'resistor'
  | 'capacitor'
  | 'inductor'
  | 'diode'
  | 'led'
  | 'npn'
  | 'opamp'
  | 'vsource'
  | 'ground'
  | 'switch'

type RotationDeg = 0 | 90 | 180 | 270
type EditorTool = 'select' | 'wire' | 'place'
type ViewMode = 'schematic' | 'pcb'
type SideTab = 'bom' | 'calc'

interface GridPoint {
  gx: number
  gy: number
}

interface CircuitComponent {
  id: string
  kind: ComponentKind
  designator: string
  value: string
  gx: number
  gy: number
  rotation: RotationDeg
}

interface CircuitWire {
  id: string
  points: GridPoint[]
}

interface CircuitDoc {
  components: CircuitComponent[]
  wires: CircuitWire[]
  viewMode: ViewMode
}

interface ComponentMeta {
  kind: ComponentKind
  label: string
  prefix: string
  defaultValue: string
  pins: readonly GridPoint[]
}

const GRID = 24
const COLS = 32
const ROWS = 22

const COMPONENT_CATALOG: readonly ComponentMeta[] = [
  { kind: 'resistor', label: 'Resistor', prefix: 'R', defaultValue: '10kΩ', pins: [{ gx: -2, gy: 0 }, { gx: 2, gy: 0 }] },
  { kind: 'capacitor', label: 'Capacitor', prefix: 'C', defaultValue: '100nF', pins: [{ gx: -2, gy: 0 }, { gx: 2, gy: 0 }] },
  { kind: 'inductor', label: 'Inductor', prefix: 'L', defaultValue: '10mH', pins: [{ gx: -2, gy: 0 }, { gx: 2, gy: 0 }] },
  { kind: 'diode', label: 'Diode', prefix: 'D', defaultValue: '1N4148', pins: [{ gx: -2, gy: 0 }, { gx: 2, gy: 0 }] },
  { kind: 'led', label: 'LED', prefix: 'LED', defaultValue: 'Red 2V', pins: [{ gx: -2, gy: 0 }, { gx: 2, gy: 0 }] },
  { kind: 'npn', label: 'NPN BJT', prefix: 'Q', defaultValue: '2N2222', pins: [{ gx: -2, gy: 0 }, { gx: 1, gy: -2 }, { gx: 1, gy: 2 }] },
  { kind: 'opamp', label: 'Op-Amp / IC', prefix: 'U', defaultValue: 'LM358', pins: [{ gx: -2, gy: -1 }, { gx: -2, gy: 1 }, { gx: 2, gy: 0 }] },
  { kind: 'vsource', label: 'DC Source', prefix: 'V', defaultValue: '5V', pins: [{ gx: 0, gy: -2 }, { gx: 0, gy: 2 }] },
  { kind: 'ground', label: 'Ground', prefix: 'GND', defaultValue: '0V', pins: [{ gx: 0, gy: -1 }] },
  { kind: 'switch', label: 'Switch', prefix: 'SW', defaultValue: 'SPST', pins: [{ gx: -2, gy: 0 }, { gx: 2, gy: 0 }] },
]

const CATALOG_MAP = new Map<ComponentKind, ComponentMeta>(COMPONENT_CATALOG.map((c) => [c.kind, c]))

const INITIAL_DOC: CircuitDoc = {
  viewMode: 'schematic',
  components: [
    { id: 'c_v1', kind: 'vsource', designator: 'V1', value: '5V', gx: 5, gy: 10, rotation: 0 },
    { id: 'c_sw1', kind: 'switch', designator: 'SW1', value: 'SPST', gx: 9, gy: 6, rotation: 0 },
    { id: 'c_r1', kind: 'resistor', designator: 'R1', value: '1kΩ', gx: 15, gy: 6, rotation: 0 },
    { id: 'c_c1', kind: 'capacitor', designator: 'C1', value: '100nF', gx: 19, gy: 10, rotation: 90 },
    { id: 'c_r2', kind: 'resistor', designator: 'R2', value: '330Ω', gx: 23, gy: 6, rotation: 0 },
    { id: 'c_led1', kind: 'led', designator: 'LED1', value: 'Red 2V', gx: 27, gy: 10, rotation: 90 },
    { id: 'c_gnd1', kind: 'ground', designator: 'GND1', value: '0V', gx: 5, gy: 15, rotation: 0 },
    { id: 'c_gnd2', kind: 'ground', designator: 'GND2', value: '0V', gx: 19, gy: 15, rotation: 0 },
    { id: 'c_gnd3', kind: 'ground', designator: 'GND3', value: '0V', gx: 27, gy: 15, rotation: 0 },
  ],
  wires: [
    { id: 'w1', points: [{ gx: 5, gy: 8 }, { gx: 5, gy: 6 }, { gx: 7, gy: 6 }] },
    { id: 'w2', points: [{ gx: 11, gy: 6 }, { gx: 13, gy: 6 }] },
    { id: 'w3', points: [{ gx: 17, gy: 6 }, { gx: 19, gy: 6 }, { gx: 19, gy: 8 }] },
    { id: 'w4', points: [{ gx: 19, gy: 6 }, { gx: 21, gy: 6 }] },
    { id: 'w5', points: [{ gx: 25, gy: 6 }, { gx: 27, gy: 6 }, { gx: 27, gy: 8 }] },
    { id: 'w6', points: [{ gx: 5, gy: 12 }, { gx: 5, gy: 14 }] },
    { id: 'w7', points: [{ gx: 19, gy: 12 }, { gx: 19, gy: 14 }] },
    { id: 'w8', points: [{ gx: 27, gy: 12 }, { gx: 27, gy: 14 }] },
    { id: 'w9', points: [{ gx: 5, gy: 14 }, { gx: 27, gy: 14 }] },
  ],
}

function rotatePin(pin: GridPoint, rotation: RotationDeg): GridPoint {
  if (rotation === 90) return { gx: -pin.gy, gy: pin.gx }
  if (rotation === 180) return { gx: -pin.gx, gy: -pin.gy }
  if (rotation === 270) return { gx: pin.gy, gy: -pin.gx }
  return pin
}

function getWorldPins(comp: CircuitComponent): GridPoint[] {
  const meta = CATALOG_MAP.get(comp.kind)
  if (!meta) return []
  return meta.pins.map((p) => {
    const r = rotatePin(p, comp.rotation)
    return { gx: comp.gx + r.gx, gy: comp.gy + r.gy }
  })
}

function routeOrthogonal(a: GridPoint, b: GridPoint): GridPoint[] {
  if (a.gx === b.gx || a.gy === b.gy) return [a, b]
  return [a, { gx: b.gx, gy: a.gy }, b]
}

function renderSymbolPaths(kind: ComponentKind, stroke: string): React.ReactNode {
  switch (kind) {
    case 'resistor':
      return (
        <g stroke={stroke} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M -48 0 L -26 0 L -21 -9 L -13 9 L -5 -9 L 3 9 L 11 -9 L 19 9 L 24 0 L 48 0" />
        </g>
      )
    case 'capacitor':
      return (
        <g stroke={stroke} strokeWidth="2" fill="none" strokeLinecap="round">
          <line x1="-48" y1="0" x2="-6" y2="0" />
          <line x1="-6" y1="-15" x2="-6" y2="15" strokeWidth="2.6" />
          <line x1="6" y1="-15" x2="6" y2="15" strokeWidth="2.6" />
          <line x1="6" y1="0" x2="48" y2="0" />
        </g>
      )
    case 'inductor':
      return (
        <g stroke={stroke} strokeWidth="2" fill="none" strokeLinecap="round">
          <path d="M -48 0 L -24 0 A 6 8 0 0 1 -12 0 A 6 8 0 0 1 0 0 A 6 8 0 0 1 12 0 A 6 8 0 0 1 24 0 L 48 0" />
        </g>
      )
    case 'diode':
      return (
        <g stroke={stroke} strokeWidth="2" fill="none" strokeLinejoin="round">
          <line x1="-48" y1="0" x2="-10" y2="0" />
          <polygon points="-10,-12 10,0 -10,12" fill="rgba(56,189,248,0.18)" />
          <line x1="10" y1="-12" x2="10" y2="12" strokeWidth="2.5" />
          <line x1="10" y1="0" x2="48" y2="0" />
        </g>
      )
    case 'led':
      return (
        <g stroke={stroke} strokeWidth="2" fill="none" strokeLinejoin="round">
          <line x1="-48" y1="0" x2="-10" y2="0" />
          <polygon points="-10,-12 10,0 -10,12" fill="rgba(244,63,94,0.28)" />
          <line x1="10" y1="-12" x2="10" y2="12" strokeWidth="2.5" />
          <line x1="10" y1="0" x2="48" y2="0" />
          <path d="M 0 -15 L 9 -24 M 6 -24 L 9 -24 L 9 -21" stroke="#f43f5e" strokeWidth="1.6" />
          <path d="M 8 -13 L 17 -22 M 14 -22 L 17 -22 L 17 -19" stroke="#f43f5e" strokeWidth="1.6" />
        </g>
      )
    case 'npn':
      return (
        <g stroke={stroke} strokeWidth="2" fill="none" strokeLinecap="round">
          <circle cx="4" cy="0" r="20" strokeOpacity="0.55" />
          <line x1="-48" y1="0" x2="-4" y2="0" />
          <line x1="-4" y1="-13" x2="-4" y2="13" strokeWidth="2.8" />
          <line x1="-4" y1="-6" x2="24" y2="-24" />
          <line x1="24" y1="-24" x2="24" y2="-48" />
          <line x1="-4" y1="6" x2="24" y2="24" />
          <line x1="24" y1="24" x2="24" y2="48" />
          <polygon points="10,11 19,20 7,19" fill={stroke} stroke="none" />
        </g>
      )
    case 'opamp':
      return (
        <g stroke={stroke} strokeWidth="2" fill="none" strokeLinejoin="round">
          <polygon points="-24,-28 24,0 -24,28" fill="rgba(167,139,250,0.12)" />
          <line x1="-48" y1="-24" x2="-24" y2="-24" />
          <line x1="-48" y1="24" x2="-24" y2="24" />
          <line x1="24" y1="0" x2="48" y2="0" />
          <text x="-19" y="-11" fill={stroke} stroke="none" fontSize="11" fontFamily="monospace">+</text>
          <text x="-19" y="18" fill={stroke} stroke="none" fontSize="12" fontFamily="monospace">−</text>
        </g>
      )
    case 'vsource':
      return (
        <g stroke={stroke} strokeWidth="2" fill="none">
          <line x1="0" y1="-48" x2="0" y2="-20" />
          <circle cx="0" cy="0" r="20" fill="rgba(245,158,11,0.12)" />
          <line x1="0" y1="20" x2="0" y2="48" />
          <path d="M -5 -7 L 5 -7 M 0 -12 L 0 -2" strokeWidth="1.8" />
          <line x1="-5" y1="9" x2="5" y2="9" strokeWidth="1.8" />
        </g>
      )
    case 'ground':
      return (
        <g stroke={stroke} strokeWidth="2" fill="none" strokeLinecap="round">
          <line x1="0" y1="-24" x2="0" y2="0" />
          <line x1="-16" y1="0" x2="16" y2="0" />
          <line x1="-10" y1="6" x2="10" y2="6" />
          <line x1="-4" y1="12" x2="4" y2="12" />
        </g>
      )
    case 'switch':
      return (
        <g stroke={stroke} strokeWidth="2" fill="none" strokeLinecap="round">
          <line x1="-48" y1="0" x2="-14" y2="0" />
          <circle cx="-12" cy="0" r="3" fill={stroke} />
          <line x1="-10" y1="-2" x2="14" y2="-13" />
          <circle cx="14" cy="0" r="3" fill={stroke} />
          <line x1="16" y1="0" x2="48" y2="0" />
        </g>
      )
  }
}

function buildCircuitSvg(doc: CircuitDoc): string {
  const width = COLS * GRID
  const height = ROWS * GRID
  const bg = doc.viewMode === 'pcb' ? '#07271c' : '#0f172a'
  const wireColor = doc.viewMode === 'pcb' ? '#f59e0b' : '#22c55e'
  const compColor = doc.viewMode === 'pcb' ? '#e2e8f0' : '#38bdf8'

  const wireSvg = doc.wires
    .map((w) => {
      const pts = w.points.map((p) => `${p.gx * GRID},${p.gy * GRID}`).join(' ')
      return `  <polyline points="${pts}" fill="none" stroke="${wireColor}" stroke-width="${doc.viewMode === 'pcb' ? 3.5 : 2}" stroke-linecap="round" stroke-linejoin="round" />`
    })
    .join('\n')

  const compSvg = doc.components
    .map((c) => {
      const x = c.gx * GRID
      const y = c.gy * GRID
      return [
        `  <g transform="translate(${x}, ${y})">`,
        `    <rect x="-20" y="-12" width="40" height="24" rx="4" fill="none" stroke="${compColor}" stroke-width="1.6" transform="rotate(${c.rotation})" />`,
        `    <text x="0" y="-18" fill="#f8fafc" font-family="monospace" font-size="11" text-anchor="middle">${c.designator}</text>`,
        `    <text x="0" y="28" fill="#94a3b8" font-family="monospace" font-size="10" text-anchor="middle">${c.value}</text>`,
        '  </g>',
      ].join('\n')
    })
    .join('\n')

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `  <rect width="${width}" height="${height}" fill="${bg}" />`,
    wireSvg,
    compSvg,
    '</svg>',
  ].join('\n')
}

export default function CircuitsApp() {
  const [doc, setDoc, { saving, synced, reset }] = useAppState<CircuitDoc>(
    'engineering-circuits',
    'schematic',
    INITIAL_DOC,
  )
  const [tool, setTool] = useState<EditorTool>('select')
  const [placeKind, setPlaceKind] = useState<ComponentKind>('resistor')
  const [selectedCompId, setSelectedCompId] = useState<string | null>('c_r1')
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null)
  const [wireStart, setWireStart] = useState<GridPoint | null>(null)
  const [hoverGrid, setHoverGrid] = useState<GridPoint>({ gx: 12, gy: 10 })
  const [sideTab, setSideTab] = useState<SideTab>('bom')

  // Built-in electronics calculators state
  const [ohmV, setOhmV] = useState('5')
  const [ohmR, setOhmR] = useState('1000')
  const [divVin, setDivVin] = useState('12')
  const [divR1, setDivR1] = useState('10000')
  const [divR2, setDivR2] = useState('4700')
  const [rcR, setRcR] = useState('1000')
  const [rcCnf, setRcCnf] = useState('100')

  const svgRef = useRef<SVGSVGElement | null>(null)
  const draggingCompRef = useRef<string | null>(null)

  const selectedComp = useMemo(
    () => doc.components.find((c) => c.id === selectedCompId) ?? null,
    [doc.components, selectedCompId],
  )

  const toGridPoint = useCallback((e: ReactMouseEvent<SVGSVGElement>): GridPoint => {
    const svg = svgRef.current
    if (!svg) return { gx: 0, gy: 0 }
    const rect = svg.getBoundingClientRect()
    const scaleX = (COLS * GRID) / rect.width
    const scaleY = (ROWS * GRID) / rect.height
    const gx = Math.max(1, Math.min(COLS - 1, Math.round(((e.clientX - rect.left) * scaleX) / GRID)))
    const gy = Math.max(1, Math.min(ROWS - 1, Math.round(((e.clientY - rect.top) * scaleY) / GRID)))
    return { gx, gy }
  }, [])

  const nextDesignator = useCallback(
    (kind: ComponentKind): string => {
      const prefix = CATALOG_MAP.get(kind)?.prefix ?? 'X'
      const nums = doc.components
        .filter((c) => c.designator.startsWith(prefix))
        .map((c) => Number.parseInt(c.designator.slice(prefix.length), 10))
        .filter((n) => Number.isFinite(n))
      const maxNum = nums.length > 0 ? Math.max(...nums) : 0
      return `${prefix}${maxNum + 1}`
    },
    [doc.components],
  )

  const handleCanvasMouseDown = useCallback(
    (e: ReactMouseEvent<SVGSVGElement>) => {
      if (e.button !== 0) return
      const pt = toGridPoint(e)

      if (tool === 'place') {
        const meta = CATALOG_MAP.get(placeKind)
        if (!meta) return
        const created: CircuitComponent = {
          id: uid('comp'),
          kind: placeKind,
          designator: nextDesignator(placeKind),
          value: meta.defaultValue,
          gx: pt.gx,
          gy: pt.gy,
          rotation: 0,
        }
        setDoc((prev) => ({ ...prev, components: [...prev.components, created] }))
        setSelectedCompId(created.id)
        setSelectedWireId(null)
        return
      }

      if (tool === 'wire') {
        if (!wireStart) {
          setWireStart(pt)
          return
        }
        if (wireStart.gx !== pt.gx || wireStart.gy !== pt.gy) {
          const newWire: CircuitWire = {
            id: uid('wire'),
            points: routeOrthogonal(wireStart, pt),
          }
          setDoc((prev) => ({ ...prev, wires: [...prev.wires, newWire] }))
          setSelectedWireId(newWire.id)
          setSelectedCompId(null)
        }
        setWireStart(null)
        return
      }

      // Select tool
      const hitComp = doc.components.find(
        (c) => Math.abs(c.gx - pt.gx) <= 1 && Math.abs(c.gy - pt.gy) <= 1,
      )
      if (hitComp) {
        setSelectedCompId(hitComp.id)
        setSelectedWireId(null)
        draggingCompRef.current = hitComp.id
        return
      }

      setSelectedCompId(null)
      setSelectedWireId(null)
    },
    [tool, placeKind, wireStart, toGridPoint, nextDesignator, doc.components, setDoc],
  )

  const handleCanvasMouseMove = useCallback(
    (e: ReactMouseEvent<SVGSVGElement>) => {
      const pt = toGridPoint(e)
      setHoverGrid(pt)
      if (draggingCompRef.current) {
        const dragId = draggingCompRef.current
        setDoc((prev) => ({
          ...prev,
          components: prev.components.map((c) => (c.id === dragId ? { ...c, gx: pt.gx, gy: pt.gy } : c)),
        }))
      }
    },
    [toGridPoint, setDoc],
  )

  const handleCanvasMouseUp = useCallback(() => {
    draggingCompRef.current = null
  }, [])

  const handleRotateSelected = useCallback(() => {
    if (!selectedCompId) return
    setDoc((prev) => ({
      ...prev,
      components: prev.components.map((c) =>
        c.id === selectedCompId ? { ...c, rotation: ((c.rotation + 90) % 360) as RotationDeg } : c,
      ),
    }))
  }, [selectedCompId, setDoc])

  const handleDeleteSelected = useCallback(() => {
    if (selectedCompId) {
      setDoc((prev) => ({ ...prev, components: prev.components.filter((c) => c.id !== selectedCompId) }))
      setSelectedCompId(null)
    } else if (selectedWireId) {
      setDoc((prev) => ({ ...prev, wires: prev.wires.filter((w) => w.id !== selectedWireId) }))
      setSelectedWireId(null)
    }
  }, [selectedCompId, selectedWireId, setDoc])

  // Bill of Materials aggregation
  const bomRows = useMemo(() => {
    const groups = new Map<string, { kind: ComponentKind; label: string; value: string; designators: string[] }>()
    for (const c of doc.components) {
      const key = `${c.kind}::${c.value.trim()}`
      const existing = groups.get(key)
      if (existing) {
        existing.designators.push(c.designator)
      } else {
        groups.set(key, {
          kind: c.kind,
          label: CATALOG_MAP.get(c.kind)?.label ?? c.kind,
          value: c.value,
          designators: [c.designator],
        })
      }
    }
    return Array.from(groups.values()).sort((a, b) => a.label.localeCompare(b.label))
  }, [doc.components])

  // Junction dots where 3+ wire endpoints/vertices or pins overlap
  const junctions = useMemo(() => {
    const counts = new Map<string, { gx: number; gy: number; count: number }>()
    for (const w of doc.wires) {
      for (const p of w.points) {
        const k = `${p.gx},${p.gy}`
        const cur = counts.get(k)
        if (cur) cur.count += 1
        else counts.set(k, { gx: p.gx, gy: p.gy, count: 1 })
      }
    }
    return Array.from(counts.values()).filter((n) => n.count >= 2)
  }, [doc.wires])

  // Calculator results
  const calc = useMemo(() => {
    const v = Number(ohmV) || 0
    const r = Math.max(0.001, Number(ohmR) || 0)
    const iMa = (v / r) * 1000
    const pMw = v * iMa

    const vin = Number(divVin) || 0
    const r1 = Math.max(0, Number(divR1) || 0)
    const r2 = Math.max(0, Number(divR2) || 0)
    const vout = r1 + r2 > 0 ? vin * (r2 / (r1 + r2)) : 0
    const divCurrentMa = r1 + r2 > 0 ? (vin / (r1 + r2)) * 1000 : 0

    const rOhm = Math.max(0.001, Number(rcR) || 0)
    const cFarads = Math.max(1e-15, (Number(rcCnf) || 0) * 1e-9)
    const fcHz = 1 / (2 * Math.PI * rOhm * cFarads)
    const tauMs = rOhm * cFarads * 1000

    return { iMa, pMw, vout, divCurrentMa, fcHz, tauMs }
  }, [ohmV, ohmR, divVin, divR1, divR2, rcR, rcCnf])

  const handleExportSvg = useCallback(() => {
    downloadTextFile('schematic.svg', buildCircuitSvg(doc), 'image/svg+xml;charset=utf-8')
    toast.success('Exported SVG schematic (schematic.svg)')
  }, [doc])

  const handleExportJson = useCallback(() => {
    const payload = {
      format: 'pad-circuit-v1',
      exportedAt: new Date().toISOString(),
      components: doc.components,
      wires: doc.wires,
      bom: bomRows.map((row) => ({
        part: row.label,
        value: row.value,
        qty: row.designators.length,
        designators: row.designators,
      })),
    }
    downloadTextFile('circuit-netlist.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8')
    toast.success('Exported circuit JSON & BOM (circuit-netlist.json)')
  }, [doc, bomRows])

  const isPcb = doc.viewMode === 'pcb'
  const totalPins = useMemo(
    () => doc.components.reduce((acc, c) => acc + (CATALOG_MAP.get(c.kind)?.pins.length ?? 0), 0),
    [doc.components],
  )

  return (
    <WorkspaceFrame
      title="Circuits Schematic & PCB"
      subtitle="Interactive electronic schematic capture, orthogonal wire routing, live BOM, and RF/DC calculators"
      actions={
        <>
          <StatusPill
            label={saving ? 'Saving…' : synced ? 'Synced' : 'Local Schematic'}
            tone={synced ? 'success' : 'neutral'}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setDoc((prev) => ({
                ...prev,
                viewMode: prev.viewMode === 'schematic' ? 'pcb' : 'schematic',
              }))
            }
          >
            <Cpu className="size-3.5" />
            {isPcb ? 'Schematic View' : 'PCB Copper View'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              reset()
              setWireStart(null)
              toast.success('Reset to RC Filter + LED sample')
            }}
          >
            <RotateCcw className="size-3.5" />
            Sample
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportSvg}>
            <Download className="size-3.5" />
            SVG
          </Button>
          <Button size="sm" onClick={handleExportJson}>
            <Download className="size-3.5" />
            Export JSON
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Components" value={doc.components.length} sub={`${bomRows.length} unique BOM lines`} />
        <MetricTile label="Routed Wires" value={doc.wires.length} sub={`${junctions.length} net junctions`} />
        <MetricTile label="Total Pins" value={totalPins} sub="Grid-snapped terminals" />
        <MetricTile
          label="RC Cutoff (Calc)"
          value={calc.fcHz >= 1000 ? `${(calc.fcHz / 1000).toFixed(2)} kHz` : `${calc.fcHz.toFixed(1)} Hz`}
          sub={`τ = ${calc.tauMs.toFixed(3)} ms`}
          tone="positive"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        {/* Left: Schematic / PCB Grid Canvas */}
        <div className="flex flex-col overflow-hidden rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant={tool === 'select' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => {
                  setTool('select')
                  setWireStart(null)
                }}
              >
                <MousePointer2 className="size-3.5" />
                Select / Move
              </Button>
              <Button
                variant={tool === 'wire' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => {
                  setTool('wire')
                  setWireStart(null)
                }}
              >
                <Cable className="size-3.5" />
                Wire Route
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleRotateSelected}
                disabled={!selectedComp}
              >
                <RotateCw className="size-3.5" />
                Rotate 90°
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleDeleteSelected}
                disabled={!selectedComp && !selectedWireId}
              >
                <Trash2 className="size-3.5" />
                Delete
              </Button>
            </div>
            <span className="font-mono text-xs text-muted-foreground">
              Grid ({hoverGrid.gx}, {hoverGrid.gy})
            </span>
          </div>

          {/* Component Palette Strip */}
          <div className="flex flex-wrap items-center gap-1 border-b bg-background px-3 py-2">
            <span className="mr-1 text-xs font-medium text-muted-foreground">Place:</span>
            {COMPONENT_CATALOG.map((item) => {
              const active = tool === 'place' && placeKind === item.kind
              return (
                <button
                  key={item.kind}
                  type="button"
                  onClick={() => {
                    setPlaceKind(item.kind)
                    setTool('place')
                    setWireStart(null)
                  }}
                  className={cn(
                    'rounded-md border px-2 py-1 text-xs font-medium transition-colors',
                    active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-muted/40 text-foreground hover:bg-muted',
                  )}
                >
                  {item.label}
                </button>
              )
            })}
          </div>

          <div
            className={cn(
              'relative w-full overflow-auto select-none',
              isPcb ? 'bg-[#07271c]' : 'bg-slate-950',
            )}
          >
            <svg
              ref={svgRef}
              viewBox={`0 0 ${COLS * GRID} ${ROWS * GRID}`}
              className="block h-[500px] w-full cursor-crosshair"
              onMouseDown={handleCanvasMouseDown}
              onMouseMove={handleCanvasMouseMove}
              onMouseUp={handleCanvasMouseUp}
              onMouseLeave={handleCanvasMouseUp}
              onContextMenu={(e) => {
                e.preventDefault()
                setWireStart(null)
              }}
            >
              {/* Schematic Dot Grid */}
              <defs>
                <pattern id="circuit-grid" width={GRID} height={GRID} patternUnits="userSpaceOnUse">
                  <circle
                    cx={0}
                    cy={0}
                    r={1}
                    fill={isPcb ? 'rgba(16,185,129,0.28)' : 'rgba(148,163,184,0.25)'}
                  />
                </pattern>
              </defs>
              <rect width={COLS * GRID} height={ROWS * GRID} fill="url(#circuit-grid)" />

              {/* Wires */}
              {doc.wires.map((wire) => {
                const selected = wire.id === selectedWireId
                const pts = wire.points.map((p) => `${p.gx * GRID},${p.gy * GRID}`).join(' ')
                return (
                  <polyline
                    key={wire.id}
                    points={pts}
                    fill="none"
                    stroke={selected ? '#ffffff' : isPcb ? '#f59e0b' : '#22c55e'}
                    strokeWidth={selected ? 4 : isPcb ? 3.5 : 2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="cursor-pointer"
                    onMouseDown={(e) => {
                      if (tool === 'select') {
                        e.stopPropagation()
                        setSelectedWireId(wire.id)
                        setSelectedCompId(null)
                      }
                    }}
                  />
                )
              })}

              {/* Wire Junction Dots */}
              {junctions.map((j) => (
                <circle
                  key={`${j.gx}-${j.gy}`}
                  cx={j.gx * GRID}
                  cy={j.gy * GRID}
                  r={isPcb ? 4.5 : 3.5}
                  fill={isPcb ? '#fbbf24' : '#22c55e'}
                  stroke={isPcb ? '#07271c' : 'none'}
                  strokeWidth={1}
                />
              ))}

              {/* Active wire routing preview */}
              {tool === 'wire' && wireStart && (
                <polyline
                  points={routeOrthogonal(wireStart, hoverGrid)
                    .map((p) => `${p.gx * GRID},${p.gy * GRID}`)
                    .join(' ')}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                />
              )}

              {/* Components */}
              {doc.components.map((comp) => {
                const selected = comp.id === selectedCompId
                const x = comp.gx * GRID
                const y = comp.gy * GRID
                const pins = getWorldPins(comp)
                const strokeColor = selected ? '#ffffff' : isPcb ? '#e2e8f0' : '#38bdf8'

                return (
                  <g key={comp.id}>
                    <g transform={`translate(${x}, ${y})`}>
                      {selected && (
                        <rect
                          x={-34}
                          y={-28}
                          width={68}
                          height={56}
                          rx={6}
                          fill="rgba(56,189,248,0.12)"
                          stroke="#38bdf8"
                          strokeWidth={1.2}
                          strokeDasharray="4 3"
                        />
                      )}
                      <g transform={`rotate(${comp.rotation})`}>
                        {renderSymbolPaths(comp.kind, strokeColor)}
                      </g>
                      <text
                        x={0}
                        y={-22}
                        fill={isPcb ? '#fde68a' : '#f8fafc'}
                        fontSize={11}
                        fontWeight={600}
                        fontFamily="ui-monospace, monospace"
                        textAnchor="middle"
                      >
                        {comp.designator}
                      </text>
                      <text
                        x={0}
                        y={32}
                        fill="#94a3b8"
                        fontSize={10}
                        fontFamily="ui-monospace, monospace"
                        textAnchor="middle"
                      >
                        {comp.value}
                      </text>
                    </g>

                    {/* Pin pads */}
                    {pins.map((pin, idx) => (
                      <circle
                        key={`${comp.id}-p-${idx}`}
                        cx={pin.gx * GRID}
                        cy={pin.gy * GRID}
                        r={isPcb ? 4.5 : 3.2}
                        fill={isPcb ? '#d97706' : '#0f172a'}
                        stroke={isPcb ? '#fde68a' : '#38bdf8'}
                        strokeWidth={1.5}
                      />
                    ))}
                  </g>
                )
              })}

              {/* Hover snap cursor */}
              <circle
                cx={hoverGrid.gx * GRID}
                cy={hoverGrid.gy * GRID}
                r={4.5}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={1.2}
                opacity={0.75}
                pointerEvents="none"
              />
            </svg>

            {tool === 'wire' && (
              <div className="pointer-events-none absolute bottom-3 left-3 rounded-md border border-sky-500/40 bg-slate-900/90 px-2.5 py-1 text-xs text-sky-200">
                {wireStart
                  ? 'Click destination pin/grid node to complete orthogonal trace (right-click to cancel)'
                  : 'Click starting pin or grid node to route a wire'}
              </div>
            )}
          </div>
        </div>

        {/* Right: Selected Component Editor + BOM / Calculators */}
        <div className="flex flex-col gap-4">
          {/* Component Inspector */}
          <div className="rounded-xl border bg-card p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-sm font-semibold">Component Properties</span>
              {selectedComp && (
                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] uppercase">
                  {CATALOG_MAP.get(selectedComp.kind)?.label}
                </span>
              )}
            </div>

            {!selectedComp ? (
              <p className="text-xs text-muted-foreground">
                Click any component on the schematic to edit its designator, value, or rotation. Drag to reposition on
                the grid.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <Label className="text-xs text-muted-foreground">Designator</Label>
                  <Input
                    value={selectedComp.designator}
                    onChange={(e) =>
                      setDoc((prev) => ({
                        ...prev,
                        components: prev.components.map((c) =>
                          c.id === selectedComp.id ? { ...c, designator: e.target.value } : c,
                        ),
                      }))
                    }
                    className="mt-1 font-mono"
                  />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Value</Label>
                  <Input
                    value={selectedComp.value}
                    onChange={(e) =>
                      setDoc((prev) => ({
                        ...prev,
                        components: prev.components.map((c) =>
                          c.id === selectedComp.id ? { ...c, value: e.target.value } : c,
                        ),
                      }))
                    }
                    className="mt-1 font-mono"
                  />
                </div>
                <div className="col-span-2 flex items-center justify-between rounded-md bg-muted/50 px-2.5 py-1.5 text-xs">
                  <span className="text-muted-foreground">
                    Pos ({selectedComp.gx}, {selectedComp.gy}) · Rot {selectedComp.rotation}°
                  </span>
                  <Button variant="outline" size="xs" onClick={handleRotateSelected}>
                    <RotateCw className="size-3" />
                    Rotate
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* BOM & Electronics Calculator Tabs */}
          <div className="flex flex-1 flex-col rounded-xl border bg-card p-3.5">
            <div className="mb-3 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
              <button
                type="button"
                onClick={() => setSideTab('bom')}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors',
                  sideTab === 'bom' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground',
                )}
              >
                <Table2 className="size-3.5" />
                Live BOM ({bomRows.length})
              </button>
              <button
                type="button"
                onClick={() => setSideTab('calc')}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors',
                  sideTab === 'calc' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground',
                )}
              >
                <Calculator className="size-3.5" />
                Calculators
              </button>
            </div>

            {sideTab === 'bom' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="py-1.5 font-medium">Part</th>
                      <th className="py-1.5 font-medium">Value</th>
                      <th className="py-1.5 font-medium">Qty</th>
                      <th className="py-1.5 font-medium">Refs</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bomRows.map((row) => (
                      <tr key={`${row.kind}-${row.value}`} className="border-b last:border-0">
                        <td className="py-1.5 font-medium">{row.label}</td>
                        <td className="py-1.5 font-mono text-muted-foreground">{row.value}</td>
                        <td className="py-1.5 font-mono">{row.designators.length}</td>
                        <td className="py-1.5 font-mono text-muted-foreground">{row.designators.join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex flex-col gap-3 text-xs">
                {/* Ohm's Law */}
                <div className="rounded-lg border bg-muted/30 p-2.5">
                  <p className="mb-2 font-semibold">Ohm&apos;s Law (V = I · R)</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-[11px] text-muted-foreground">Voltage (V)</Label>
                      <Input type="number" value={ohmV} onChange={(e) => setOhmV(e.target.value)} className="h-7 font-mono text-xs" />
                    </div>
                    <div>
                      <Label className="text-[11px] text-muted-foreground">Resistance (Ω)</Label>
                      <Input type="number" value={ohmR} onChange={(e) => setOhmR(e.target.value)} className="h-7 font-mono text-xs" />
                    </div>
                  </div>
                  <p className="mt-2 font-mono text-emerald-600 dark:text-emerald-400">
                    I = {calc.iMa.toFixed(2)} mA · P = {calc.pMw.toFixed(1)} mW
                  </p>
                </div>

                {/* Voltage Divider */}
                <div className="rounded-lg border bg-muted/30 p-2.5">
                  <p className="mb-2 font-semibold">Voltage Divider</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <Label className="text-[11px] text-muted-foreground">Vin (V)</Label>
                      <Input type="number" value={divVin} onChange={(e) => setDivVin(e.target.value)} className="h-7 font-mono text-xs" />
                    </div>
                    <div>
                      <Label className="text-[11px] text-muted-foreground">R1 (Ω)</Label>
                      <Input type="number" value={divR1} onChange={(e) => setDivR1(e.target.value)} className="h-7 font-mono text-xs" />
                    </div>
                    <div>
                      <Label className="text-[11px] text-muted-foreground">R2 (Ω)</Label>
                      <Input type="number" value={divR2} onChange={(e) => setDivR2(e.target.value)} className="h-7 font-mono text-xs" />
                    </div>
                  </div>
                  <p className="mt-2 font-mono text-sky-600 dark:text-sky-400">
                    Vout = {calc.vout.toFixed(2)} V · I = {calc.divCurrentMa.toFixed(2)} mA
                  </p>
                </div>

                {/* RC Cutoff */}
                <div className="rounded-lg border bg-muted/30 p-2.5">
                  <p className="mb-2 font-semibold">RC Cutoff Frequency</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-[11px] text-muted-foreground">R (Ω)</Label>
                      <Input type="number" value={rcR} onChange={(e) => setRcR(e.target.value)} className="h-7 font-mono text-xs" />
                    </div>
                    <div>
                      <Label className="text-[11px] text-muted-foreground">C (nF)</Label>
                      <Input type="number" value={rcCnf} onChange={(e) => setRcCnf(e.target.value)} className="h-7 font-mono text-xs" />
                    </div>
                  </div>
                  <p className="mt-2 font-mono text-amber-600 dark:text-amber-400">
                    fc = {calc.fcHz >= 1000 ? `${(calc.fcHz / 1000).toFixed(2)} kHz` : `${calc.fcHz.toFixed(1)} Hz`} · τ ={' '}
                    {calc.tauMs.toFixed(3)} ms
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </WorkspaceFrame>
  )
}
