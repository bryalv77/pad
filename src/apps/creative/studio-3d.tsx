import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react'
import {
  Box,
  Copy,
  Download,
  Eye,
  EyeOff,
  Grid3x3,
  Layers,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadTextFile, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

type PrimitiveKind = 'cube' | 'pyramid' | 'octahedron' | 'cylinder' | 'torus' | 'plane'
type RenderMode = 'shaded' | 'wireframe'

interface Vec3 {
  x: number
  y: number
  z: number
}

interface SceneObject {
  id: string
  name: string
  kind: PrimitiveKind
  position: Vec3
  rotation: Vec3 // degrees
  scale: Vec3
  color: string
  visible: boolean
}

interface MeshGeometry {
  vertices: Vec3[]
  faces: Array<[number, number, number]>
}

interface CameraState {
  yaw: number
  pitch: number
  distance: number
}

const INITIAL_CAMERA: CameraState = {
  yaw: 0.72,
  pitch: 0.45,
  distance: 9.5,
}

const INITIAL_SCENE: SceneObject[] = [
  {
    id: 'obj_cube',
    name: 'Hero Cube',
    kind: 'cube',
    position: { x: 0, y: 0.75, z: 0 },
    rotation: { x: 0, y: 25, z: 0 },
    scale: { x: 1.5, y: 1.5, z: 1.5 },
    color: '#6366f1',
    visible: true,
  },
  {
    id: 'obj_torus',
    name: 'Ring Torus',
    kind: 'torus',
    position: { x: 2.6, y: 1.0, z: -0.6 },
    rotation: { x: 55, y: 20, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    color: '#f59e0b',
    visible: true,
  },
  {
    id: 'obj_pyramid',
    name: 'Pyramid',
    kind: 'pyramid',
    position: { x: -2.4, y: 0.8, z: 0.6 },
    rotation: { x: 0, y: 15, z: 0 },
    scale: { x: 1.3, y: 1.6, z: 1.3 },
    color: '#10b981',
    visible: true,
  },
]

function buildPrimitiveGeometry(kind: PrimitiveKind): MeshGeometry {
  if (kind === 'cube') {
    const v: Vec3[] = [
      { x: -0.5, y: -0.5, z: -0.5 },
      { x: 0.5, y: -0.5, z: -0.5 },
      { x: 0.5, y: 0.5, z: -0.5 },
      { x: -0.5, y: 0.5, z: -0.5 },
      { x: -0.5, y: -0.5, z: 0.5 },
      { x: 0.5, y: -0.5, z: 0.5 },
      { x: 0.5, y: 0.5, z: 0.5 },
      { x: -0.5, y: 0.5, z: 0.5 },
    ]
    const f: Array<[number, number, number]> = [
      [4, 5, 6], [4, 6, 7], // front (+z)
      [1, 0, 3], [1, 3, 2], // back (-z)
      [7, 6, 2], [7, 2, 3], // top (+y)
      [0, 1, 5], [0, 5, 4], // bottom (-y)
      [5, 1, 2], [5, 2, 6], // right (+x)
      [0, 4, 7], [0, 7, 3], // left (-x)
    ]
    return { vertices: v, faces: f }
  }

  if (kind === 'pyramid') {
    const v: Vec3[] = [
      { x: -0.5, y: -0.5, z: -0.5 },
      { x: 0.5, y: -0.5, z: -0.5 },
      { x: 0.5, y: -0.5, z: 0.5 },
      { x: -0.5, y: -0.5, z: 0.5 },
      { x: 0, y: 0.5, z: 0 },
    ]
    const f: Array<[number, number, number]> = [
      [0, 1, 2], [0, 2, 3],
      [3, 2, 4],
      [2, 1, 4],
      [1, 0, 4],
      [0, 3, 4],
    ]
    return { vertices: v, faces: f }
  }

  if (kind === 'octahedron') {
    const v: Vec3[] = [
      { x: 0, y: 0.7, z: 0 },
      { x: 0, y: -0.7, z: 0 },
      { x: 0.65, y: 0, z: 0 },
      { x: 0, y: 0, z: 0.65 },
      { x: -0.65, y: 0, z: 0 },
      { x: 0, y: 0, z: -0.65 },
    ]
    const f: Array<[number, number, number]> = [
      [0, 3, 2], [0, 4, 3], [0, 5, 4], [0, 2, 5],
      [1, 2, 3], [1, 3, 4], [1, 4, 5], [1, 5, 2],
    ]
    return { vertices: v, faces: f }
  }

  if (kind === 'cylinder') {
    const segs = 16
    const vertices: Vec3[] = [
      { x: 0, y: 0.5, z: 0 }, // 0 top center
      { x: 0, y: -0.5, z: 0 }, // 1 bottom center
    ]
    const faces: Array<[number, number, number]> = []
    for (let i = 0; i < segs; i += 1) {
      const a = (i / segs) * Math.PI * 2
      const x = Math.cos(a) * 0.5
      const z = Math.sin(a) * 0.5
      vertices.push({ x, y: 0.5, z }) // 2 + i*2
      vertices.push({ x, y: -0.5, z }) // 3 + i*2
    }
    for (let i = 0; i < segs; i += 1) {
      const next = (i + 1) % segs
      const t0 = 2 + i * 2
      const b0 = 3 + i * 2
      const t1 = 2 + next * 2
      const b1 = 3 + next * 2
      faces.push([0, t1, t0])
      faces.push([1, b0, b1])
      faces.push([t0, t1, b1])
      faces.push([t0, b1, b0])
    }
    return { vertices, faces }
  }

  if (kind === 'torus') {
    const majorSegs = 16
    const minorSegs = 10
    const R = 0.68
    const r = 0.24
    const vertices: Vec3[] = []
    const faces: Array<[number, number, number]> = []
    for (let i = 0; i < majorSegs; i += 1) {
      const u = (i / majorSegs) * Math.PI * 2
      const cu = Math.cos(u)
      const su = Math.sin(u)
      for (let j = 0; j < minorSegs; j += 1) {
        const v = (j / minorSegs) * Math.PI * 2
        const cv = Math.cos(v)
        const sv = Math.sin(v)
        vertices.push({
          x: (R + r * cv) * cu,
          y: r * sv,
          z: (R + r * cv) * su,
        })
      }
    }
    for (let i = 0; i < majorSegs; i += 1) {
      const iNext = (i + 1) % majorSegs
      for (let j = 0; j < minorSegs; j += 1) {
        const jNext = (j + 1) % minorSegs
        const a = i * minorSegs + j
        const b = iNext * minorSegs + j
        const c = iNext * minorSegs + jNext
        const d = i * minorSegs + jNext
        faces.push([a, b, c])
        faces.push([a, c, d])
      }
    }
    return { vertices, faces }
  }

  // plane
  return {
    vertices: [
      { x: -1, y: 0, z: -1 },
      { x: 1, y: 0, z: -1 },
      { x: 1, y: 0, z: 1 },
      { x: -1, y: 0, z: 1 },
    ],
    faces: [
      [0, 3, 2],
      [0, 2, 1],
      [0, 2, 3],
      [0, 1, 2],
    ],
  }
}

const GEOM_CACHE: Record<PrimitiveKind, MeshGeometry> = {
  cube: buildPrimitiveGeometry('cube'),
  pyramid: buildPrimitiveGeometry('pyramid'),
  octahedron: buildPrimitiveGeometry('octahedron'),
  cylinder: buildPrimitiveGeometry('cylinder'),
  torus: buildPrimitiveGeometry('torus'),
  plane: buildPrimitiveGeometry('plane'),
}

function transformPoint(p: Vec3, obj: SceneObject): Vec3 {
  let x = p.x * obj.scale.x
  let y = p.y * obj.scale.y
  let z = p.z * obj.scale.z

  const rx = (obj.rotation.x * Math.PI) / 180
  const ry = (obj.rotation.y * Math.PI) / 180
  const rz = (obj.rotation.z * Math.PI) / 180

  // Rotate X
  const cx = Math.cos(rx)
  const sx = Math.sin(rx)
  const y1 = y * cx - z * sx
  const z1 = y * sx + z * cx
  y = y1
  z = z1

  // Rotate Y
  const cy = Math.cos(ry)
  const sy = Math.sin(ry)
  const x2 = x * cy + z * sy
  const z2 = -x * sy + z * cy
  x = x2
  z = z2

  // Rotate Z
  const cz = Math.cos(rz)
  const sz = Math.sin(rz)
  const x3 = x * cz - y * sz
  const y3 = x * sz + y * cz

  return {
    x: x3 + obj.position.x,
    y: y3 + obj.position.y,
    z: z + obj.position.z,
  }
}

function worldToView(p: Vec3, cam: CameraState): Vec3 {
  const cy = Math.cos(-cam.yaw)
  const sy = Math.sin(-cam.yaw)
  const x1 = p.x * cy + p.z * sy
  const z1 = -p.x * sy + p.z * cy

  const cp = Math.cos(-cam.pitch)
  const sp = Math.sin(-cam.pitch)
  const y2 = p.y * cp - z1 * sp
  const z2 = p.y * sp + z1 * cp

  return { x: x1, y: y2, z: z2 + cam.distance }
}

function projectPoint(v: Vec3, width: number, height: number): { x: number; y: number; z: number } | null {
  if (v.z <= 0.15) return null
  const fov = Math.min(width, height) * 0.95
  return {
    x: width / 2 + (v.x * fov) / v.z,
    y: height / 2 - (v.y * fov) / v.z,
    z: v.z,
  }
}

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return [120, 130, 220]
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ]
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1
  return { x: v.x / len, y: v.y / len, z: v.z / len }
}

const LIGHT_DIR = normalize({ x: 0.55, y: 0.85, z: 0.45 })

export default function Studio3DApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const orbitRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null)

  const [objects, setObjects, meta] = useAppState<SceneObject[]>(
    'studio-3d',
    'scene',
    INITIAL_SCENE,
  )
  const [selectedId, setSelectedId] = useState<string | null>(INITIAL_SCENE[0]?.id ?? null)
  const [camera, setCamera] = useState<CameraState>(INITIAL_CAMERA)
  const [renderMode, setRenderMode] = useState<RenderMode>('shaded')
  const [showGrid, setShowGrid] = useState(true)

  const selected = objects.find((o) => o.id === selectedId) ?? null

  const renderViewport = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = window.devicePixelRatio || 1
    const rect = canvas.getBoundingClientRect()
    const w = Math.max(320, Math.round(rect.width))
    const h = Math.max(320, Math.round(rect.height))

    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.save()
    ctx.scale(dpr, dpr)

    // Viewport gradient background
    const bg = ctx.createLinearGradient(0, 0, 0, h)
    bg.addColorStop(0, '#0f172a')
    bg.addColorStop(1, '#1e293b')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)

    const drawSegment = (a: Vec3, b: Vec3, stroke: string, lineWidth = 1) => {
      const pa = projectPoint(worldToView(a, camera), w, h)
      const pb = projectPoint(worldToView(b, camera), w, h)
      if (!pa || !pb) return
      ctx.strokeStyle = stroke
      ctx.lineWidth = lineWidth
      ctx.beginPath()
      ctx.moveTo(pa.x, pa.y)
      ctx.lineTo(pb.x, pb.y)
      ctx.stroke()
    }

    // Ground Reference Grid + World Axes
    if (showGrid) {
      const half = 6
      for (let i = -half; i <= half; i += 1) {
        const tone = i === 0 ? 'rgba(148, 163, 184, 0.35)' : 'rgba(148, 163, 184, 0.14)'
        drawSegment({ x: i, y: 0, z: -half }, { x: i, y: 0, z: half }, tone, 1)
        drawSegment({ x: -half, y: 0, z: i }, { x: half, y: 0, z: i }, tone, 1)
      }
      drawSegment({ x: 0, y: 0, z: 0 }, { x: 2.2, y: 0, z: 0 }, '#ef4444', 2)
      drawSegment({ x: 0, y: 0, z: 0 }, { x: 0, y: 2.2, z: 0 }, '#22c55e', 2)
      drawSegment({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 2.2 }, '#3b82f6', 2)
    }

    interface RenderTri {
      p0: { x: number; y: number }
      p1: { x: number; y: number }
      p2: { x: number; y: number }
      depth: number
      fill: string
      stroke: string
      selected: boolean
    }

    const triangles: RenderTri[] = []

    for (const obj of objects) {
      if (!obj.visible) continue
      const geom = GEOM_CACHE[obj.kind]
      const worldVerts = geom.vertices.map((v) => transformPoint(v, obj))
      const viewVerts = worldVerts.map((v) => worldToView(v, camera))
      const projVerts = viewVerts.map((v) => projectPoint(v, w, h))
      const [baseR, baseG, baseB] = parseHexColor(obj.color)
      const isSelected = obj.id === selectedId

      for (const [i0, i1, i2] of geom.faces) {
        const p0 = projVerts[i0]
        const p1 = projVerts[i1]
        const p2 = projVerts[i2]
        if (!p0 || !p1 || !p2) continue

        const w0 = worldVerts[i0]
        const w1 = worldVerts[i1]
        const w2 = worldVerts[i2]

        // World-space face normal for directional lighting
        const ux = w1.x - w0.x
        const uy = w1.y - w0.y
        const uz = w1.z - w0.z
        const vx = w2.x - w0.x
        const vy = w2.y - w0.y
        const vz = w2.z - w0.z
        const n = normalize({
          x: uy * vz - uz * vy,
          y: uz * vx - ux * vz,
          z: ux * vy - uy * vx,
        })

        // Screen-space winding backface culling (skip for double-sided plane or wireframe)
        const cross2d = (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x)
        if (renderMode === 'shaded' && obj.kind !== 'plane' && cross2d > 0) {
          continue
        }

        const diff = Math.max(0, n.x * LIGHT_DIR.x + n.y * LIGHT_DIR.y + n.z * LIGHT_DIR.z)
        const shade = 0.28 + 0.72 * diff
        const r = Math.min(255, Math.round(baseR * shade))
        const g = Math.min(255, Math.round(baseG * shade))
        const b = Math.min(255, Math.round(baseB * shade))

        triangles.push({
          p0,
          p1,
          p2,
          depth: (p0.z + p1.z + p2.z) / 3,
          fill: `rgb(${r}, ${g}, ${b})`,
          stroke: isSelected ? '#f8fafc' : obj.color,
          selected: isSelected,
        })
      }
    }

    // Painter's algorithm: far to near
    triangles.sort((a, b) => b.depth - a.depth)

    for (const tri of triangles) {
      ctx.beginPath()
      ctx.moveTo(tri.p0.x, tri.p0.y)
      ctx.lineTo(tri.p1.x, tri.p1.y)
      ctx.lineTo(tri.p2.x, tri.p2.y)
      ctx.closePath()

      if (renderMode === 'shaded') {
        ctx.fillStyle = tri.fill
        ctx.fill()
        ctx.strokeStyle = tri.selected ? 'rgba(255,255,255,0.45)' : 'rgba(15,23,42,0.22)'
        ctx.lineWidth = tri.selected ? 1.1 : 0.6
        ctx.stroke()
      } else {
        ctx.strokeStyle = tri.stroke
        ctx.lineWidth = tri.selected ? 1.5 : 1
        ctx.stroke()
      }
    }

    // HUD Hint
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)'
    ctx.font = '500 11px ui-monospace, SFMono-Regular, monospace'
    ctx.fillText(
      `Drag to orbit · Scroll to zoom · ${renderMode.toUpperCase()} · ${triangles.length} tris`,
      12,
      h - 12,
    )

    ctx.restore()
  }, [camera, objects, renderMode, selectedId, showGrid])

  useEffect(() => {
    renderViewport()
  }, [renderViewport])

  useEffect(() => {
    const onResize = () => renderViewport()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [renderViewport])

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    orbitRef.current = {
      x: e.clientX,
      y: e.clientY,
      yaw: camera.yaw,
      pitch: camera.pitch,
    }
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const start = orbitRef.current
    if (!start) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    setCamera((prev) => ({
      ...prev,
      yaw: start.yaw + dx * 0.008,
      pitch: Math.max(-1.4, Math.min(1.4, start.pitch + dy * 0.008)),
    }))
  }

  const handlePointerUp = () => {
    orbitRef.current = null
  }

  const handleWheel = (e: ReactWheelEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    setCamera((prev) => ({
      ...prev,
      distance: Math.max(2.5, Math.min(28, prev.distance + e.deltaY * 0.008)),
    }))
  }

  const addPrimitive = (kind: PrimitiveKind) => {
    const palette = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#06b6d4', '#8b5cf6']
    const idx = objects.length
    const angle = idx * 1.15
    const radius = idx === 0 ? 0 : Math.min(3.2, 1.2 + idx * 0.25)
    const next: SceneObject = {
      id: uid('obj'),
      name: `${kind.charAt(0).toUpperCase() + kind.slice(1)} ${idx + 1}`,
      kind,
      position: {
        x: Number((Math.cos(angle) * radius).toFixed(1)),
        y: kind === 'plane' ? 0 : 0.75,
        z: Number((Math.sin(angle) * radius).toFixed(1)),
      },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      color: palette[idx % palette.length],
      visible: true,
    }
    setObjects((prev) => [...prev, next])
    setSelectedId(next.id)
  }

  const updateSelected = (updater: (obj: SceneObject) => SceneObject) => {
    if (!selectedId) return
    setObjects((prev) => prev.map((o) => (o.id === selectedId ? updater(o) : o)))
  }

  const duplicateSelected = () => {
    if (!selected) return
    const copy: SceneObject = {
      ...selected,
      id: uid('obj'),
      name: `${selected.name} Copy`,
      position: {
        x: Number((selected.position.x + 1.2).toFixed(2)),
        y: selected.position.y,
        z: selected.position.z,
      },
      rotation: { ...selected.rotation },
      scale: { ...selected.scale },
    }
    setObjects((prev) => [...prev, copy])
    setSelectedId(copy.id)
  }

  const deleteSelected = () => {
    if (!selectedId) return
    setObjects((prev) => prev.filter((o) => o.id !== selectedId))
    setSelectedId(null)
  }

  const handleExportObj = () => {
    const lines: string[] = [
      '# Pad 3D Studio - Wavefront OBJ Export',
      `# Objects: ${objects.filter((o) => o.visible).length}`,
      '',
    ]
    let vertexOffset = 1

    for (const obj of objects) {
      if (!obj.visible) continue
      const safeName = obj.name.replace(/\s+/g, '_')
      lines.push(`o ${safeName}`)
      const geom = GEOM_CACHE[obj.kind]
      for (const v of geom.vertices) {
        const wv = transformPoint(v, obj)
        lines.push(`v ${wv.x.toFixed(4)} ${wv.y.toFixed(4)} ${wv.z.toFixed(4)}`)
      }
      for (const [a, b, c] of geom.faces) {
        lines.push(`f ${a + vertexOffset} ${b + vertexOffset} ${c + vertexOffset}`)
      }
      lines.push('')
      vertexOffset += geom.vertices.length
    }

    downloadTextFile('studio-3d-scene.obj', lines.join('\n'), 'text/plain;charset=utf-8')
    toast.success('Exported Wavefront .obj scene')
  }

  const primitives: readonly PrimitiveKind[] = [
    'cube',
    'pyramid',
    'octahedron',
    'cylinder',
    'torus',
    'plane',
  ]

  return (
    <WorkspaceFrame
      title="3D Studio"
      subtitle="Interactive 3D viewport with perspective orbit camera, shaded/wireframe lighting, primitives, and Wavefront .obj export."
      actions={
        <>
          <StatusPill label={`${objects.length} objects`} tone="info" />
          <Button
            variant={renderMode === 'shaded' ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => setRenderMode((m) => (m === 'shaded' ? 'wireframe' : 'shaded'))}
          >
            <Box className="size-3.5" />
            {renderMode === 'shaded' ? 'Shaded' : 'Wireframe'}
          </Button>
          <Button
            variant={showGrid ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => setShowGrid((g) => !g)}
          >
            <Grid3x3 className="size-3.5" />
            Grid
          </Button>
          <Button variant="outline" size="sm" onClick={() => setCamera(INITIAL_CAMERA)}>
            <RotateCcw className="size-3.5" />
            Reset Cam
          </Button>
          <Button variant="outline" size="sm" onClick={meta.reset}>
            Reset Scene
          </Button>
          <Button size="sm" onClick={handleExportObj} disabled={objects.length === 0}>
            <Download className="size-3.5" />
            Export .OBJ
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_1fr_270px]">
        {/* Left: Add Primitives + Scene Hierarchy */}
        <div className="flex flex-col gap-4 rounded-xl border bg-card p-3.5">
          <div className="space-y-2">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              Add Primitive
            </Label>
            <div className="grid grid-cols-2 gap-1.5">
              {primitives.map((kind) => (
                <Button
                  key={kind}
                  variant="outline"
                  size="xs"
                  onClick={() => addPrimitive(kind)}
                  className="justify-start capitalize"
                >
                  <Plus className="size-3" />
                  {kind}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-2 border-t pt-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Layers className="size-3.5 text-muted-foreground" />
                <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                  Hierarchy
                </Label>
              </div>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={duplicateSelected}
                  disabled={!selected}
                  title="Duplicate"
                >
                  <Copy className="size-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={deleteSelected}
                  disabled={!selected}
                  title="Delete"
                >
                  <Trash2 className="size-3 text-destructive" />
                </Button>
              </div>
            </div>

            <div className="flex max-h-72 flex-col gap-1 overflow-y-auto">
              {objects.map((obj) => (
                <div
                  key={obj.id}
                  className={`flex items-center justify-between rounded-md px-2 py-1.5 text-xs ${
                    obj.id === selectedId
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-muted text-foreground'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(obj.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-full border border-white/40"
                      style={{ backgroundColor: obj.color }}
                    />
                    <span className="truncate font-medium">{obj.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setObjects((prev) =>
                        prev.map((o) => (o.id === obj.id ? { ...o, visible: !o.visible } : o)),
                      )
                    }
                    className="ml-1 opacity-75 hover:opacity-100"
                    title={obj.visible ? 'Hide' : 'Show'}
                  >
                    {obj.visible ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                  </button>
                </div>
              ))}
              {objects.length === 0 && (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  Scene is empty. Add a primitive above.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Center 3D Viewport */}
        <div className="overflow-hidden rounded-xl border bg-slate-950 shadow-sm">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            className="h-[520px] w-full cursor-grab touch-none active:cursor-grabbing"
          />
        </div>

        {/* Right Transform & Material Inspector */}
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
          <span className="text-sm font-semibold">Transform Inspector</span>
          {selected ? (
            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <Label htmlFor="obj-name" className="text-xs">
                  Name
                </Label>
                <Input
                  id="obj-name"
                  value={selected.name}
                  onChange={(e) => updateSelected((o) => ({ ...o, name: e.target.value }))}
                />
              </div>

              <div className="flex items-center justify-between">
                <Label htmlFor="obj-color" className="text-xs">
                  Material Color
                </Label>
                <input
                  id="obj-color"
                  type="color"
                  value={selected.color}
                  onChange={(e) => updateSelected((o) => ({ ...o, color: e.target.value }))}
                  className="h-7 w-12 cursor-pointer rounded border bg-transparent"
                />
              </div>

              {(
                [
                  { prop: 'position', label: 'Position', step: 0.2 },
                  { prop: 'rotation', label: 'Rotation (°)', step: 5 },
                  { prop: 'scale', label: 'Scale', step: 0.1 },
                ] as const
              ).map(({ prop, label, step }) => (
                <div key={prop} className="space-y-1.5 border-t pt-2.5">
                  <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                    {label}
                  </Label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['x', 'y', 'z'] as const).map((axis) => (
                      <div key={axis} className="space-y-0.5">
                        <span className="text-[10px] font-semibold uppercase text-muted-foreground">
                          {axis}
                        </span>
                        <Input
                          type="number"
                          step={step}
                          value={selected[prop][axis]}
                          onChange={(e) => {
                            const val = Number(e.target.value)
                            if (!Number.isFinite(val)) return
                            updateSelected((o) => ({
                              ...o,
                              [prop]: {
                                ...o[prop],
                                [axis]: prop === 'scale' ? Math.max(0.05, val) : val,
                              },
                            }))
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-muted-foreground">
              Select an object in the scene hierarchy to edit its transform and color.
            </p>
          )}
        </div>
      </div>
    </WorkspaceFrame>
  )
}
