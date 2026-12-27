import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react'
import {
  Box,
  Download,
  Eye,
  EyeOff,
  Layers,
  RotateCcw,
  Sliders,
} from 'lucide-react'
import { toast } from 'sonner'
import { MetricTile, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadTextFile } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'

type MaterialId = 'aluminum' | 'steel' | 'pla' | 'abs'
type RenderMode = 'shaded' | 'wireframe' | 'xray'

interface ParametricParams {
  width: number
  height: number
  depth: number
  boreDiameter: number
  wallThickness: number
  chamfer: number
}

interface FeatureFlags {
  baseBox: boolean
  throughHole: boolean
  boss: boolean
  flange: boolean
}

interface ParametricDoc {
  params: ParametricParams
  features: FeatureFlags
  material: MaterialId
  renderMode: RenderMode
}

interface Vec3 {
  x: number
  y: number
  z: number
}

interface Triangle {
  a: Vec3
  b: Vec3
  c: Vec3
  color: string
  feature: keyof FeatureFlags
}

interface MaterialSpec {
  id: MaterialId
  name: string
  densityGCm3: number
  colorHex: string
}

const MATERIALS: readonly MaterialSpec[] = [
  { id: 'aluminum', name: 'Aluminum 6061', densityGCm3: 2.7, colorHex: '#94a3b8' },
  { id: 'steel', name: 'Stainless Steel 304', densityGCm3: 7.93, colorHex: '#64748b' },
  { id: 'pla', name: 'PLA Filament', densityGCm3: 1.24, colorHex: '#38bdf8' },
  { id: 'abs', name: 'ABS Polymer', densityGCm3: 1.04, colorHex: '#f59e0b' },
]

const INITIAL_DOC: ParametricDoc = {
  params: {
    width: 84,
    height: 28,
    depth: 64,
    boreDiameter: 24,
    wallThickness: 9,
    chamfer: 5,
  },
  features: {
    baseBox: true,
    throughHole: true,
    boss: true,
    flange: true,
  },
  material: 'aluminum',
  renderMode: 'shaded',
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  }
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z)
  if (len === 0) return { x: 0, y: 1, z: 0 }
  return { x: v.x / len, y: v.y / len, z: v.z / len }
}

function triangleNormal(t: Triangle): Vec3 {
  return normalize(cross(sub(t.b, t.a), sub(t.c, t.a)))
}

function addQuad(
  tris: Triangle[],
  p0: Vec3,
  p1: Vec3,
  p2: Vec3,
  p3: Vec3,
  color: string,
  feature: keyof FeatureFlags,
): void {
  tris.push({ a: p0, b: p1, c: p2, color, feature })
  tris.push({ a: p0, b: p2, c: p3, color, feature })
}

function addBoxMesh(
  tris: Triangle[],
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  color: string,
  feature: keyof FeatureFlags,
): void {
  const x0 = cx - w / 2
  const x1 = cx + w / 2
  const y0 = cy
  const y1 = cy + h
  const z0 = cz - d / 2
  const z1 = cz + d / 2

  const p000: Vec3 = { x: x0, y: y0, z: z0 }
  const p100: Vec3 = { x: x1, y: y0, z: z0 }
  const p110: Vec3 = { x: x1, y: y1, z: z0 }
  const p010: Vec3 = { x: x0, y: y1, z: z0 }
  const p001: Vec3 = { x: x0, y: y0, z: z1 }
  const p101: Vec3 = { x: x1, y: y0, z: z1 }
  const p111: Vec3 = { x: x1, y: y1, z: z1 }
  const p011: Vec3 = { x: x0, y: y1, z: z1 }

  // Outward CCW winding when viewed from outside
  addQuad(tris, p001, p101, p111, p011, color, feature) // +Z front
  addQuad(tris, p100, p000, p010, p110, color, feature) // -Z back
  addQuad(tris, p101, p100, p110, p111, color, feature) // +X right
  addQuad(tris, p000, p001, p011, p010, color, feature) // -X left
  addQuad(tris, p011, p111, p110, p010, color, feature) // +Y top
  addQuad(tris, p000, p100, p101, p001, color, feature) // -Y bottom
}

function chamferedRectPoint(angle: number, halfW: number, halfD: number, chamfer: number): { x: number; z: number } {
  const c = Math.max(0, Math.min(chamfer, Math.min(halfW, halfD) * 0.45))
  const dx = Math.cos(angle)
  const dz = Math.sin(angle)
  const tx = Math.abs(dx) > 1e-6 ? halfW / Math.abs(dx) : Infinity
  const tz = Math.abs(dz) > 1e-6 ? halfD / Math.abs(dz) : Infinity
  let t = Math.min(tx, tz)
  if (c > 0) {
    const diagLimit = halfW + halfD - c
    const td = diagLimit / (Math.abs(dx) + Math.abs(dz))
    t = Math.min(t, td)
  }
  return { x: dx * t, z: dz * t }
}

function buildPartMesh(doc: ParametricDoc): {
  triangles: Triangle[]
  bbox: { x: number; y: number; z: number }
  volumeMm3: number
  surfaceAreaMm2: number
} {
  const { params, features } = doc
  const tris: Triangle[] = []
  const mat = MATERIALS.find((m) => m.id === doc.material) ?? MATERIALS[0]

  const halfW = params.width / 2
  const halfD = params.depth / 2
  const maxBoreR = Math.max(2, Math.min(halfW, halfD) - Math.max(2, params.wallThickness * 0.5))
  const boreR = Math.min(params.boreDiameter / 2, maxBoreR)
  const segments = 32

  // 1. Base Box (chamfered vertical corners + optional concentric through-hole)
  if (features.baseBox) {
    const outerLoop: { x: number; z: number }[] = []
    const innerLoop: { x: number; z: number }[] = []

    for (let i = 0; i < segments; i += 1) {
      const a = (i / segments) * Math.PI * 2
      outerLoop.push(chamferedRectPoint(a, halfW, halfD, params.chamfer))
      innerLoop.push({ x: Math.cos(a) * boreR, z: Math.sin(a) * boreR })
    }

    for (let i = 0; i < segments; i += 1) {
      const next = (i + 1) % segments
      const o0 = outerLoop[i]
      const o1 = outerLoop[next]

      // Outer side wall (CCW outward in XZ where +Y is up -> going from o1 to o0 gives outward normal)
      const ob0: Vec3 = { x: o0.x, y: 0, z: o0.z }
      const ob1: Vec3 = { x: o1.x, y: 0, z: o1.z }
      const ot0: Vec3 = { x: o0.x, y: params.height, z: o0.z }
      const ot1: Vec3 = { x: o1.x, y: params.height, z: o1.z }
      addQuad(tris, ob1, ob0, ot0, ot1, mat.colorHex, 'baseBox')

      if (features.throughHole) {
        const i0 = innerLoop[i]
        const i1 = innerLoop[next]
        const ib0: Vec3 = { x: i0.x, y: 0, z: i0.z }
        const ib1: Vec3 = { x: i1.x, y: 0, z: i1.z }
        const it0: Vec3 = { x: i0.x, y: params.height, z: i0.z }
        const it1: Vec3 = { x: i1.x, y: params.height, z: i1.z }

        // Top annular ring (+Y normal)
        addQuad(tris, it0, it1, ot1, ot0, mat.colorHex, 'baseBox')
        // Bottom annular ring (-Y normal)
        addQuad(tris, ob0, ob1, ib1, ib0, mat.colorHex, 'baseBox')
        // Inner cylindrical bore wall (inward-facing toward center)
        addQuad(tris, ib0, ib1, it1, it0, '#334155', 'throughHole')
      } else {
        const topCenter: Vec3 = { x: 0, y: params.height, z: 0 }
        const botCenter: Vec3 = { x: 0, y: 0, z: 0 }
        tris.push({ a: topCenter, b: ot1, c: ot0, color: mat.colorHex, feature: 'baseBox' })
        tris.push({ a: botCenter, b: ob0, c: ob1, color: mat.colorHex, feature: 'baseBox' })
      }
    }
  } else if (features.throughHole) {
    // Standalone sleeve if base box is disabled
    const outerR = boreR + params.wallThickness
    for (let i = 0; i < segments; i += 1) {
      const a0 = (i / segments) * Math.PI * 2
      const a1 = ((i + 1) / segments) * Math.PI * 2
      const ob0: Vec3 = { x: Math.cos(a0) * outerR, y: 0, z: Math.sin(a0) * outerR }
      const ob1: Vec3 = { x: Math.cos(a1) * outerR, y: 0, z: Math.sin(a1) * outerR }
      const ot0: Vec3 = { x: Math.cos(a0) * outerR, y: params.height, z: Math.sin(a0) * outerR }
      const ot1: Vec3 = { x: Math.cos(a1) * outerR, y: params.height, z: Math.sin(a1) * outerR }
      const ib0: Vec3 = { x: Math.cos(a0) * boreR, y: 0, z: Math.sin(a0) * boreR }
      const ib1: Vec3 = { x: Math.cos(a1) * boreR, y: 0, z: Math.sin(a1) * boreR }
      const it0: Vec3 = { x: Math.cos(a0) * boreR, y: params.height, z: Math.sin(a0) * boreR }
      const it1: Vec3 = { x: Math.cos(a1) * boreR, y: params.height, z: Math.sin(a1) * boreR }

      addQuad(tris, ob1, ob0, ot0, ot1, mat.colorHex, 'throughHole')
      addQuad(tris, ib0, ib1, it1, it0, '#334155', 'throughHole')
      addQuad(tris, it0, it1, ot1, ot0, mat.colorHex, 'throughHole')
      addQuad(tris, ob0, ob1, ib1, ib0, mat.colorHex, 'throughHole')
    }
  }

  // 2. Boss feature (raised cylindrical collar on top face)
  const bossHeight = Math.max(6, Math.round(params.wallThickness * 1.4))
  if (features.boss) {
    const bossOuterR = Math.min(Math.min(halfW, halfD) - 2, boreR + params.wallThickness)
    const y0 = features.baseBox ? params.height : 0
    const y1 = y0 + bossHeight
    const bossColor = '#38bdf8'

    for (let i = 0; i < segments; i += 1) {
      const a0 = (i / segments) * Math.PI * 2
      const a1 = ((i + 1) / segments) * Math.PI * 2
      const ob0: Vec3 = { x: Math.cos(a0) * bossOuterR, y: y0, z: Math.sin(a0) * bossOuterR }
      const ob1: Vec3 = { x: Math.cos(a1) * bossOuterR, y: y0, z: Math.sin(a1) * bossOuterR }
      const ot0: Vec3 = { x: Math.cos(a0) * bossOuterR, y: y1, z: Math.sin(a0) * bossOuterR }
      const ot1: Vec3 = { x: Math.cos(a1) * bossOuterR, y: y1, z: Math.sin(a1) * bossOuterR }
      addQuad(tris, ob1, ob0, ot0, ot1, bossColor, 'boss')

      if (features.throughHole) {
        const ib0: Vec3 = { x: Math.cos(a0) * boreR, y: y0, z: Math.sin(a0) * boreR }
        const ib1: Vec3 = { x: Math.cos(a1) * boreR, y: y0, z: Math.sin(a1) * boreR }
        const it0: Vec3 = { x: Math.cos(a0) * boreR, y: y1, z: Math.sin(a0) * boreR }
        const it1: Vec3 = { x: Math.cos(a1) * boreR, y: y1, z: Math.sin(a1) * boreR }
        addQuad(tris, it0, it1, ot1, ot0, bossColor, 'boss')
        addQuad(tris, ob0, ob1, ib1, ib0, bossColor, 'boss')
        addQuad(tris, ib0, ib1, it1, it0, '#1e3a5f', 'boss')
      } else {
        const topC: Vec3 = { x: 0, y: y1, z: 0 }
        const botC: Vec3 = { x: 0, y: y0, z: 0 }
        tris.push({ a: topC, b: ot1, c: ot0, color: bossColor, feature: 'boss' })
        tris.push({ a: botC, b: ob0, c: ob1, color: bossColor, feature: 'boss' })
      }
    }
  }

  // 3. Flange feature (symmetric side mounting ears along +/-X)
  const flangeExt = Math.max(8, Math.round(params.wallThickness * 1.8))
  const flangeH = Math.min(params.height * 0.55, Math.max(5, params.wallThickness))
  const flangeD = Math.max(14, params.depth - params.chamfer * 2)
  if (features.flange) {
    const flangeColor = '#10b981'
    addBoxMesh(tris, -(halfW + flangeExt / 2), 0, 0, flangeExt, flangeH, flangeD, flangeColor, 'flange')
    addBoxMesh(tris, halfW + flangeExt / 2, 0, 0, flangeExt, flangeH, flangeD, flangeColor, 'flange')
  }

  // Compute exact bounding box, signed volume (mm³), and surface area (mm²) directly from mesh
  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity
  let signedVol6 = 0
  let area2 = 0

  for (const t of tris) {
    for (const v of [t.a, t.b, t.c]) {
      minX = Math.min(minX, v.x)
      minY = Math.min(minY, v.y)
      minZ = Math.min(minZ, v.z)
      maxX = Math.max(maxX, v.x)
      maxY = Math.max(maxY, v.y)
      maxZ = Math.max(maxZ, v.z)
    }
    signedVol6 += dot(t.a, cross(t.b, t.c))
    const cr = cross(sub(t.b, t.a), sub(t.c, t.a))
    area2 += Math.hypot(cr.x, cr.y, cr.z)
  }

  const bbox =
    tris.length > 0
      ? { x: maxX - minX, y: maxY - minY, z: maxZ - minZ }
      : { x: 0, y: 0, z: 0 }

  return {
    triangles: tris,
    bbox,
    volumeMm3: Math.abs(signedVol6) / 6,
    surfaceAreaMm2: area2 / 2,
  }
}

function buildAsciiStl(triangles: readonly Triangle[]): string {
  const lines: string[] = ['solid parametric_part']
  for (const t of triangles) {
    const n = triangleNormal(t)
    lines.push(
      `  facet normal ${n.x.toFixed(6)} ${n.y.toFixed(6)} ${n.z.toFixed(6)}`,
      '    outer loop',
      `      vertex ${t.a.x.toFixed(4)} ${t.a.y.toFixed(4)} ${t.a.z.toFixed(4)}`,
      `      vertex ${t.b.x.toFixed(4)} ${t.b.y.toFixed(4)} ${t.b.z.toFixed(4)}`,
      `      vertex ${t.c.x.toFixed(4)} ${t.c.y.toFixed(4)} ${t.c.z.toFixed(4)}`,
      '    endloop',
      '  endfacet',
    )
  }
  lines.push('endsolid parametric_part')
  return `${lines.join('\n')}\n`
}

function buildObj(triangles: readonly Triangle[]): string {
  const lines: string[] = [
    '# Pad Parametric 3D Export (units: mm)',
    'o parametric_part',
  ]
  for (const t of triangles) {
    lines.push(
      `v ${t.a.x.toFixed(4)} ${t.a.y.toFixed(4)} ${t.a.z.toFixed(4)}`,
      `v ${t.b.x.toFixed(4)} ${t.b.y.toFixed(4)} ${t.b.z.toFixed(4)}`,
      `v ${t.c.x.toFixed(4)} ${t.c.y.toFixed(4)} ${t.c.z.toFixed(4)}`,
    )
  }
  for (const t of triangles) {
    const n = triangleNormal(t)
    lines.push(`vn ${n.x.toFixed(6)} ${n.y.toFixed(6)} ${n.z.toFixed(6)}`)
  }
  for (let i = 0; i < triangles.length; i += 1) {
    const v1 = i * 3 + 1
    const v2 = i * 3 + 2
    const v3 = i * 3 + 3
    const vn = i + 1
    lines.push(`f ${v1}//${vn} ${v2}//${vn} ${v3}//${vn}`)
  }
  return `${lines.join('\n')}\n`
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '')
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)))
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)))
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)))
  return `rgb(${r}, ${g}, ${b})`
}

export default function ParametricApp() {
  const [doc, setDoc, { saving, synced, reset }] = useAppState<ParametricDoc>(
    'engineering-parametric',
    'part',
    INITIAL_DOC,
  )
  const [camera, setCamera] = useState({ yaw: 0.68, pitch: 0.48, distance: 230 })
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const dragRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null)

  const mesh = useMemo(() => buildPartMesh(doc), [doc])
  const material = useMemo(
    () => MATERIALS.find((m) => m.id === doc.material) ?? MATERIALS[0],
    [doc.material],
  )

  const volumeCm3 = mesh.volumeMm3 / 1000
  const massGrams = volumeCm3 * material.densityGCm3
  const surfaceAreaCm2 = mesh.surfaceAreaMm2 / 100

  // Render real-time interactive 3D wireframe/shaded viewport
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (width === 0 || height === 0) return

    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, 0, height)
    bg.addColorStop(0, '#0b1220')
    bg.addColorStop(1, '#111827')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    const cosY = Math.cos(camera.yaw)
    const sinY = Math.sin(camera.yaw)
    const cosP = Math.cos(camera.pitch)
    const sinP = Math.sin(camera.pitch)
    const centerY = doc.params.height * 0.45
    const focal = Math.min(width, height) * 1.15

    const project = (p: Vec3): { x: number; y: number; z: number } => {
      const px = p.x
      const py = p.y - centerY
      const pz = p.z
      const x1 = px * cosY - pz * sinY
      const z1 = px * sinY + pz * cosY
      const y2 = py * cosP - z1 * sinP
      const z2 = py * sinP + z1 * cosP + camera.distance
      const denom = Math.max(12, z2)
      return {
        x: width / 2 + (x1 * focal) / denom,
        y: height / 2 - (y2 * focal) / denom,
        z: z2,
      }
    }

    // Ground reference grid (Y = 0)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)'
    ctx.lineWidth = 1
    for (let g = -100; g <= 100; g += 20) {
      const a = project({ x: g, y: 0, z: -100 })
      const b = project({ x: g, y: 0, z: 100 })
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()

      const c = project({ x: -100, y: 0, z: g })
      const d = project({ x: 100, y: 0, z: g })
      ctx.beginPath()
      ctx.moveTo(c.x, c.y)
      ctx.lineTo(d.x, d.y)
      ctx.stroke()
    }

    // Origin triad
    const o = project({ x: 0, y: 0, z: 0 })
    const axes: { end: Vec3; color: string; label: string }[] = [
      { end: { x: 45, y: 0, z: 0 }, color: '#ef4444', label: 'X' },
      { end: { x: 0, y: 45, z: 0 }, color: '#22c55e', label: 'Y' },
      { end: { x: 0, y: 0, z: 45 }, color: '#3b82f6', label: 'Z' },
    ]
    for (const ax of axes) {
      const ep = project(ax.end)
      ctx.strokeStyle = ax.color
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(o.x, o.y)
      ctx.lineTo(ep.x, ep.y)
      ctx.stroke()
      ctx.fillStyle = ax.color
      ctx.font = '600 11px ui-monospace, monospace'
      ctx.fillText(ax.label, ep.x + 4, ep.y + 4)
    }

    // Sort triangles back-to-front (painter's algorithm)
    const lightDir = normalize({ x: 0.45, y: 0.78, z: 0.42 })
    const renderTris = mesh.triangles.map((t) => {
      const pa = project(t.a)
      const pb = project(t.b)
      const pc = project(t.c)
      const n = triangleNormal(t)
      const diffuse = Math.max(0, dot(n, lightDir))
      const intensity = 0.34 + 0.66 * diffuse
      const depth = (pa.z + pb.z + pc.z) / 3
      return { pa, pb, pc, depth, intensity, color: t.color }
    })
    renderTris.sort((u, v) => v.depth - u.depth)

    for (const rt of renderTris) {
      ctx.beginPath()
      ctx.moveTo(rt.pa.x, rt.pa.y)
      ctx.lineTo(rt.pb.x, rt.pb.y)
      ctx.lineTo(rt.pc.x, rt.pc.y)
      ctx.closePath()

      if (doc.renderMode === 'shaded') {
        ctx.fillStyle = shadeHex(rt.color, rt.intensity)
        ctx.fill()
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)'
        ctx.lineWidth = 0.7
        ctx.stroke()
      } else if (doc.renderMode === 'xray') {
        ctx.fillStyle = shadeHex(rt.color, rt.intensity)
        ctx.globalAlpha = 0.25
        ctx.fill()
        ctx.globalAlpha = 1
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)'
        ctx.lineWidth = 0.8
        ctx.stroke()
      } else {
        ctx.strokeStyle = rt.color
        ctx.lineWidth = 0.9
        ctx.stroke()
      }
    }
  }, [mesh.triangles, camera, doc.renderMode, doc.params.height])

  const handlePointerDown = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { x: e.clientX, y: e.clientY, yaw: camera.yaw, pitch: camera.pitch }
  }, [camera.yaw, camera.pitch])

  const handlePointerMove = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return
    const dx = e.clientX - dragRef.current.x
    const dy = e.clientY - dragRef.current.y
    setCamera((prev) => ({
      ...prev,
      yaw: (dragRef.current?.yaw ?? prev.yaw) + dx * 0.0085,
      pitch: Math.max(-1.45, Math.min(1.45, (dragRef.current?.pitch ?? prev.pitch) + dy * 0.0085)),
    }))
  }, [])

  const handlePointerUp = useCallback(() => {
    dragRef.current = null
  }, [])

  const handleWheel = useCallback((e: ReactWheelEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    setCamera((prev) => ({
      ...prev,
      distance: Math.max(95, Math.min(480, prev.distance + e.deltaY * 0.2)),
    }))
  }, [])

  const updateParam = useCallback(
    (key: keyof ParametricParams, value: number) => {
      setDoc((prev) => ({
        ...prev,
        params: { ...prev.params, [key]: value },
      }))
    },
    [setDoc],
  )

  const toggleFeature = useCallback(
    (key: keyof FeatureFlags) => {
      setDoc((prev) => ({
        ...prev,
        features: { ...prev.features, [key]: !prev.features[key] },
      }))
    },
    [setDoc],
  )

  const handleExportStl = useCallback(() => {
    downloadTextFile('parametric-part.stl', buildAsciiStl(mesh.triangles), 'model/stl;charset=utf-8')
    toast.success('Exported ASCII STL (parametric-part.stl)')
  }, [mesh.triangles])

  const handleExportObj = useCallback(() => {
    downloadTextFile('parametric-part.obj', buildObj(mesh.triangles), 'text/plain;charset=utf-8')
    toast.success('Exported Wavefront OBJ (parametric-part.obj)')
  }, [mesh.triangles])

  const paramSliders: {
    key: keyof ParametricParams
    label: string
    min: number
    max: number
    step: number
    unit: string
  }[] = [
    { key: 'width', label: 'Width (X)', min: 24, max: 160, step: 2, unit: 'mm' },
    { key: 'height', label: 'Height (Y)', min: 10, max: 90, step: 1, unit: 'mm' },
    { key: 'depth', label: 'Depth (Z)', min: 24, max: 160, step: 2, unit: 'mm' },
    { key: 'boreDiameter', label: 'Bore Diameter', min: 6, max: 70, step: 1, unit: 'mm' },
    { key: 'wallThickness', label: 'Wall Thickness', min: 3, max: 24, step: 1, unit: 'mm' },
    { key: 'chamfer', label: 'Corner Chamfer', min: 0, max: 18, step: 1, unit: 'mm' },
  ]

  const featureItems: { key: keyof FeatureFlags; label: string; spec: string }[] = [
    {
      key: 'baseBox',
      label: 'Base Box',
      spec: `${doc.params.width} × ${doc.params.height} × ${doc.params.depth} mm`,
    },
    {
      key: 'throughHole',
      label: 'Through-Hole Cylinder',
      spec: `Ø ${doc.params.boreDiameter} mm vertical bore`,
    },
    {
      key: 'boss',
      label: 'Cylindrical Boss',
      spec: `+${Math.max(6, Math.round(doc.params.wallThickness * 1.4))} mm collar`,
    },
    {
      key: 'flange',
      label: 'Side Mounting Flanges',
      spec: `2× ${Math.max(8, Math.round(doc.params.wallThickness * 1.8))} mm ears`,
    },
  ]

  return (
    <WorkspaceFrame
      title="Parametric 3D Modeler"
      subtitle="Feature-driven mechanical CAD with live mass properties and ASCII STL / OBJ export"
      actions={
        <>
          <StatusPill
            label={saving ? 'Saving…' : synced ? 'Synced' : 'Local Part'}
            tone={synced ? 'success' : 'neutral'}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              reset()
              setCamera({ yaw: 0.68, pitch: 0.48, distance: 230 })
              toast.success('Reset part parameters')
            }}
          >
            <RotateCcw className="size-3.5" />
            Reset
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportObj}>
            <Download className="size-3.5" />
            Export OBJ
          </Button>
          <Button size="sm" onClick={handleExportStl}>
            <Download className="size-3.5" />
            Export STL
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile
          label="Bounding Box"
          value={`${mesh.bbox.x.toFixed(0)} × ${mesh.bbox.y.toFixed(0)} × ${mesh.bbox.z.toFixed(0)}`}
          sub="X × Y × Z (mm)"
        />
        <MetricTile
          label="Part Volume"
          value={`${volumeCm3.toFixed(2)} cm³`}
          sub={`Surface ${surfaceAreaCm2.toFixed(1)} cm²`}
        />
        <MetricTile
          label="Estimated Mass"
          value={massGrams >= 1000 ? `${(massGrams / 1000).toFixed(2)} kg` : `${massGrams.toFixed(1)} g`}
          sub={`${material.name} (${material.densityGCm3} g/cm³)`}
          tone="positive"
        />
        <MetricTile
          label="Mesh Facets"
          value={mesh.triangles.length}
          sub="Watertight STL triangles"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[290px_1fr]">
        {/* Left: Named Parameters + Feature Tree */}
        <div className="flex flex-col gap-4">
          <div className="rounded-xl border bg-card p-3.5">
            <div className="mb-3 flex items-center gap-1.5 text-sm font-semibold">
              <Sliders className="size-4 text-primary" />
              Named Parameters
            </div>
            <div className="flex flex-col gap-3">
              {paramSliders.map((p) => {
                const value = doc.params[p.key]
                return (
                  <div key={p.key} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs text-muted-foreground">{p.label}</Label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          min={p.min}
                          max={p.max}
                          step={p.step}
                          value={value}
                          onChange={(e) => {
                            const next = Number(e.target.value)
                            if (Number.isFinite(next)) {
                              updateParam(p.key, Math.max(p.min, Math.min(p.max, next)))
                            }
                          }}
                          className="h-6 w-16 px-1.5 text-right font-mono text-xs"
                        />
                        <span className="text-[11px] text-muted-foreground">{p.unit}</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={p.min}
                      max={p.max}
                      step={p.step}
                      value={value}
                      onChange={(e) => updateParam(p.key, Number(e.target.value))}
                      className="h-1.5 w-full cursor-pointer accent-primary"
                    />
                  </div>
                )
              })}
            </div>
          </div>

          <div className="rounded-xl border bg-card p-3.5">
            <div className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold">
              <Layers className="size-4 text-primary" />
              Feature Tree
            </div>
            <div className="flex flex-col gap-1.5">
              {featureItems.map((item) => {
                const enabled = doc.features[item.key]
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleFeature(item.key)}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors',
                      enabled ? 'border-primary/40 bg-primary/5' : 'border-border bg-muted/30 opacity-60',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">{item.label}</p>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">{item.spec}</p>
                    </div>
                    {enabled ? (
                      <Eye className="size-3.5 shrink-0 text-primary" />
                    ) : (
                      <EyeOff className="size-3.5 shrink-0 text-muted-foreground" />
                    )}
                  </button>
                )
              })}
            </div>

            <div className="mt-3 border-t pt-3">
              <Label className="mb-1.5 text-xs text-muted-foreground">Material</Label>
              <div className="grid grid-cols-2 gap-1.5">
                {MATERIALS.map((mat) => (
                  <button
                    key={mat.id}
                    type="button"
                    onClick={() => setDoc((prev) => ({ ...prev, material: mat.id }))}
                    className={cn(
                      'flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors',
                      doc.material === mat.id
                        ? 'border-primary bg-primary/10 text-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: mat.colorHex }} />
                    <span className="truncate">{mat.name.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Interactive Orbitable 3D Viewport */}
        <div className="flex flex-col overflow-hidden rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <Box className="size-4 text-primary" />
              <span className="text-xs font-medium">3D Viewport — Drag to orbit · Scroll to zoom</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['shaded', 'wireframe', 'xray'] as const).map((mode) => (
                <Button
                  key={mode}
                  variant={doc.renderMode === mode ? 'default' : 'outline'}
                  size="xs"
                  onClick={() => setDoc((prev) => ({ ...prev, renderMode: mode }))}
                  className="capitalize"
                >
                  {mode === 'xray' ? 'X-Ray' : mode}
                </Button>
              ))}
              <div className="mx-1 h-4 w-px bg-border" />
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setCamera({ yaw: 0.68, pitch: 0.48, distance: 230 })}
              >
                Iso
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setCamera({ yaw: 0, pitch: 1.42, distance: 230 })}
              >
                Top
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setCamera({ yaw: 0, pitch: 0.02, distance: 230 })}
              >
                Front
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setCamera({ yaw: Math.PI / 2, pitch: 0.02, distance: 230 })}
              >
                Right
              </Button>
            </div>
          </div>

          <div className="relative h-[540px] w-full">
            <canvas
              ref={canvasRef}
              className="h-full w-full cursor-grab active:cursor-grabbing"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
            />
            <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-2">
              <div className="rounded-md border border-slate-700 bg-slate-900/90 px-2.5 py-1 font-mono text-xs text-slate-200">
                Yaw {Math.round((camera.yaw * 180) / Math.PI)}° · Pitch {Math.round((camera.pitch * 180) / Math.PI)}°
              </div>
              <div className="rounded-md border border-slate-700 bg-slate-900/90 px-2.5 py-1 font-mono text-xs text-sky-300">
                {material.name} · {massGrams.toFixed(1)} g
              </div>
            </div>
          </div>
        </div>
      </div>
    </WorkspaceFrame>
  )
}
