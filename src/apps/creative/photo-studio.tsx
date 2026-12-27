import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, PointerEvent as ReactPointerEvent } from 'react'
import {
  Brush,
  Circle,
  Download,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  RotateCw,
  SlidersHorizontal,
  Square,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react'
import { toast } from 'sonner'
import { StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadBlob } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type ToolId = 'brush' | 'eraser' | 'rect' | 'circle' | 'text'

interface FilterState {
  brightness: number
  contrast: number
  saturation: number
  blur: number
  grayscale: number
  sepia: number
}

interface Point {
  x: number
  y: number
}

const DEFAULT_FILTERS: FilterState = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  blur: 0,
  grayscale: 0,
  sepia: 0,
}

const MAX_UNDO = 15

const CANVAS_PRESETS: ReadonlyArray<{ label: string; width: number; height: number }> = [
  { label: '960 × 600', width: 960, height: 600 },
  { label: '1080 × 1080', width: 1080, height: 1080 },
  { label: '1280 × 720', width: 1280, height: 720 },
]

function buildCssFilter(f: FilterState): string {
  return [
    `brightness(${f.brightness}%)`,
    `contrast(${f.contrast}%)`,
    `saturate(${f.saturation}%)`,
    `blur(${f.blur}px)`,
    `grayscale(${f.grayscale}%)`,
    `sepia(${f.sepia}%)`,
  ].join(' ')
}

export default function PhotoStudioApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const previewRef = useRef<HTMLCanvasElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>({
    width: 960,
    height: 600,
  })
  const [tool, setTool] = useState<ToolId>('brush')
  const [color, setColor] = useState('#2563eb')
  const [brushSize, setBrushSize] = useState(8)
  const [fillShape, setFillShape] = useState(false)
  const [stampText, setStampText] = useState('Pad Studio')
  const [fontSize, setFontSize] = useState(36)
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS)
  const [undoCount, setUndoCount] = useState(0)

  const undoStackRef = useRef<ImageData[]>([])
  const drawingRef = useRef(false)
  const startPointRef = useRef<Point | null>(null)
  const lastPointRef = useRef<Point | null>(null)
  const initializedRef = useRef(false)

  const pushSnapshot = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const stack = undoStackRef.current
    stack.push(snap)
    if (stack.length > MAX_UNDO) {
      stack.shift()
    }
    setUndoCount(stack.length)
  }, [])

  const fillBlankCanvas = useCallback((width: number, height: number, fillWhite: boolean) => {
    const canvas = canvasRef.current
    const preview = previewRef.current
    if (!canvas || !preview) return
    canvas.width = width
    canvas.height = height
    preview.width = width
    preview.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    ctx.clearRect(0, 0, width, height)
    if (fillWhite) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
    }
  }, [])

  useEffect(() => {
    if (initializedRef.current) return
    initializedRef.current = true
    fillBlankCanvas(960, 600, true)
  }, [fillBlankCanvas])

  const handleUndo = useCallback(() => {
    const stack = undoStackRef.current
    if (stack.length === 0) return
    const prev = stack.pop()
    if (!prev) return
    const canvas = canvasRef.current
    const preview = previewRef.current
    if (!canvas || !preview) return
    canvas.width = prev.width
    canvas.height = prev.height
    preview.width = prev.width
    preview.height = prev.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    ctx.putImageData(prev, 0, 0)
    setCanvasSize({ width: prev.width, height: prev.height })
    setUndoCount(stack.length)
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        const target = e.target as HTMLElement | null
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
        e.preventDefault()
        handleUndo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleUndo])

  const getCanvasPoint = (e: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    }
  }

  const clearPreview = () => {
    const preview = previewRef.current
    if (!preview) return
    const pctx = preview.getContext('2d')
    pctx?.clearRect(0, 0, preview.width, preview.height)
  }

  const drawShape = (
    ctx: CanvasRenderingContext2D,
    kind: 'rect' | 'circle',
    start: Point,
    end: Point,
  ) => {
    ctx.save()
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = brushSize
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    if (kind === 'rect') {
      const x = Math.min(start.x, end.x)
      const y = Math.min(start.y, end.y)
      const w = Math.abs(end.x - start.x)
      const h = Math.abs(end.y - start.y)
      if (fillShape) {
        ctx.fillRect(x, y, w, h)
      } else {
        ctx.strokeRect(x, y, w, h)
      }
    } else {
      const cx = (start.x + end.x) / 2
      const cy = (start.y + end.y) / 2
      const rx = Math.abs(end.x - start.x) / 2
      const ry = Math.abs(end.y - start.y) / 2
      ctx.beginPath()
      ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2)
      if (fillShape) {
        ctx.fill()
      } else {
        ctx.stroke()
      }
    }
    ctx.restore()
  }

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return

    const pt = getCanvasPoint(e)

    if (tool === 'text') {
      if (!stampText.trim()) {
        toast.error('Enter text before stamping')
        return
      }
      pushSnapshot()
      ctx.save()
      ctx.fillStyle = color
      ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`
      ctx.textBaseline = 'middle'
      ctx.fillText(stampText, pt.x, pt.y)
      ctx.restore()
      return
    }

    e.currentTarget.setPointerCapture(e.pointerId)
    pushSnapshot()
    drawingRef.current = true
    startPointRef.current = pt
    lastPointRef.current = pt

    if (tool === 'brush' || tool === 'eraser') {
      ctx.save()
      ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over'
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(pt.x, pt.y, brushSize / 2, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return
    const pt = getCanvasPoint(e)

    if (tool === 'brush' || tool === 'eraser') {
      const canvas = canvasRef.current
      const last = lastPointRef.current
      if (!canvas || !last) return
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return
      ctx.save()
      ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over'
      ctx.strokeStyle = color
      ctx.lineWidth = brushSize
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      ctx.moveTo(last.x, last.y)
      ctx.lineTo(pt.x, pt.y)
      ctx.stroke()
      ctx.restore()
      lastPointRef.current = pt
      return
    }

    if ((tool === 'rect' || tool === 'circle') && startPointRef.current) {
      const preview = previewRef.current
      if (!preview) return
      const pctx = preview.getContext('2d')
      if (!pctx) return
      pctx.clearRect(0, 0, preview.width, preview.height)
      drawShape(pctx, tool, startPointRef.current, pt)
    }
  }

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return
    drawingRef.current = false
    const pt = getCanvasPoint(e)

    if ((tool === 'rect' || tool === 'circle') && startPointRef.current) {
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d', { willReadFrequently: true })
      if (ctx) {
        drawShape(ctx, tool, startPointRef.current, pt)
      }
      clearPreview()
    }

    startPointRef.current = null
    lastPointRef.current = null
  }

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const maxDim = 1600
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
      const width = Math.max(1, Math.round(img.width * scale))
      const height = Math.max(1, Math.round(img.height * scale))

      const canvas = canvasRef.current
      const preview = previewRef.current
      if (canvas && preview) {
        pushSnapshot()
        canvas.width = width
        canvas.height = height
        preview.width = width
        preview.height = height
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (ctx) {
          ctx.clearRect(0, 0, width, height)
          ctx.drawImage(img, 0, 0, width, height)
        }
        setCanvasSize({ width, height })
        setFilters(DEFAULT_FILTERS)
        toast.success(`Loaded ${file.name} (${width}×${height})`)
      }
      URL.revokeObjectURL(url)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      toast.error('Could not load image file')
    }
    img.src = url
  }

  const handleNewCanvas = (width: number, height: number) => {
    pushSnapshot()
    fillBlankCanvas(width, height, true)
    setCanvasSize({ width, height })
    setFilters(DEFAULT_FILTERS)
    toast.success(`New blank canvas (${width}×${height})`)
  }

  const handleRotate90 = () => {
    const canvas = canvasRef.current
    const preview = previewRef.current
    if (!canvas || !preview) return
    pushSnapshot()

    const temp = document.createElement('canvas')
    temp.width = canvas.height
    temp.height = canvas.width
    const tctx = temp.getContext('2d')
    if (!tctx) return
    tctx.translate(temp.width / 2, temp.height / 2)
    tctx.rotate(Math.PI / 2)
    tctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2)

    canvas.width = temp.width
    canvas.height = temp.height
    preview.width = temp.width
    preview.height = temp.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx?.drawImage(temp, 0, 0)
    setCanvasSize({ width: temp.width, height: temp.height })
  }

  const handleFlip = (axis: 'h' | 'v') => {
    const canvas = canvasRef.current
    if (!canvas) return
    pushSnapshot()

    const temp = document.createElement('canvas')
    temp.width = canvas.width
    temp.height = canvas.height
    const tctx = temp.getContext('2d')
    if (!tctx) return
    tctx.translate(axis === 'h' ? temp.width : 0, axis === 'v' ? temp.height : 0)
    tctx.scale(axis === 'h' ? -1 : 1, axis === 'v' ? -1 : 1)
    tctx.drawImage(canvas, 0, 0)

    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(temp, 0, 0)
  }

  const handleBakeFilters = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    pushSnapshot()

    const temp = document.createElement('canvas')
    temp.width = canvas.width
    temp.height = canvas.height
    const tctx = temp.getContext('2d')
    if (!tctx) return
    tctx.filter = buildCssFilter(filters)
    tctx.drawImage(canvas, 0, 0)

    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(temp, 0, 0)
    setFilters(DEFAULT_FILTERS)
    toast.success('Filters baked into image')
  }

  const handleExport = (format: 'png' | 'jpeg') => {
    const canvas = canvasRef.current
    if (!canvas) return

    const out = document.createElement('canvas')
    out.width = canvas.width
    out.height = canvas.height
    const octx = out.getContext('2d')
    if (!octx) return

    if (format === 'jpeg') {
      octx.fillStyle = '#ffffff'
      octx.fillRect(0, 0, out.width, out.height)
    }
    octx.filter = buildCssFilter(filters)
    octx.drawImage(canvas, 0, 0)

    const mime = format === 'png' ? 'image/png' : 'image/jpeg'
    out.toBlob(
      (blob) => {
        if (!blob) {
          toast.error('Failed to export image')
          return
        }
        downloadBlob(`photo-studio.${format}`, blob)
        toast.success(`Exported ${format.toUpperCase()}`)
      },
      mime,
      format === 'jpeg' ? 0.92 : undefined,
    )
  }

  const filterCss = buildCssFilter(filters)

  const tools: ReadonlyArray<{ id: ToolId; label: string; icon: typeof Brush }> = [
    { id: 'brush', label: 'Brush', icon: Brush },
    { id: 'eraser', label: 'Eraser', icon: Eraser },
    { id: 'rect', label: 'Rect', icon: Square },
    { id: 'circle', label: 'Circle', icon: Circle },
    { id: 'text', label: 'Text', icon: Type },
  ]

  return (
    <WorkspaceFrame
      title="Photo Studio"
      subtitle="Raster canvas editor with brushes, shapes, text stamps, live filters, transforms, and PNG/JPEG export."
      actions={
        <>
          <StatusPill label={`${canvasSize.width} × ${canvasSize.height}px`} tone="info" />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
            className="hidden"
          />
          <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
            <ImagePlus className="size-3.5" />
            Upload Image
          </Button>
          <Button variant="outline" size="sm" onClick={handleUndo} disabled={undoCount === 0}>
            <Undo2 className="size-3.5" />
            Undo ({undoCount})
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExport('jpeg')}>
            <Download className="size-3.5" />
            JPEG
          </Button>
          <Button size="sm" onClick={() => handleExport('png')}>
            <Download className="size-3.5" />
            Export PNG
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr_260px]">
        {/* Left Tools Panel */}
        <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
          <div className="space-y-2">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Tools</Label>
            <div className="grid grid-cols-2 gap-1.5">
              {tools.map(({ id, label, icon: Icon }) => (
                <Button
                  key={id}
                  variant={tool === id ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setTool(id)}
                  className="justify-start"
                >
                  <Icon className="size-3.5" />
                  {label}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-3 border-t pt-3">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="photo-color">Color</Label>
              <input
                id="photo-color"
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-7 w-12 cursor-pointer rounded border bg-transparent p-0.5"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <Label htmlFor="photo-size">Stroke / Brush Size</Label>
                <span className="font-mono text-muted-foreground">{brushSize}px</span>
              </div>
              <input
                id="photo-size"
                type="range"
                min={1}
                max={80}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-full accent-primary"
              />
            </div>

            {(tool === 'rect' || tool === 'circle') && (
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={fillShape}
                  onChange={(e) => setFillShape(e.target.checked)}
                  className="accent-primary"
                />
                Fill Shape
              </label>
            )}

            {tool === 'text' && (
              <div className="space-y-2 rounded-lg border bg-muted/30 p-2.5">
                <div className="space-y-1">
                  <Label htmlFor="photo-text" className="text-xs">
                    Text Stamp (click canvas)
                  </Label>
                  <Input
                    id="photo-text"
                    value={stampText}
                    onChange={(e) => setStampText(e.target.value)}
                    placeholder="Type stamp text..."
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span>Font Size</span>
                    <span className="font-mono text-muted-foreground">{fontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={120}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t pt-3">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              Transform
            </Label>
            <div className="grid grid-cols-3 gap-1.5">
              <Button variant="outline" size="sm" onClick={handleRotate90} title="Rotate 90°">
                <RotateCw className="size-3.5" />
                90°
              </Button>
              <Button variant="outline" size="sm" onClick={() => handleFlip('h')} title="Flip Horizontal">
                <FlipHorizontal2 className="size-3.5" />
                Flip H
              </Button>
              <Button variant="outline" size="sm" onClick={() => handleFlip('v')} title="Flip Vertical">
                <FlipVertical2 className="size-3.5" />
                Flip V
              </Button>
            </div>
          </div>

          <div className="space-y-2 border-t pt-3">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              Blank Canvas
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {CANVAS_PRESETS.map((preset) => (
                <Button
                  key={preset.label}
                  variant="outline"
                  size="xs"
                  onClick={() => handleNewCanvas(preset.width, preset.height)}
                >
                  {preset.label}
                </Button>
              ))}
              <Button
                variant="destructive"
                size="xs"
                onClick={() => handleNewCanvas(canvasSize.width, canvasSize.height)}
              >
                <Trash2 className="size-3" />
                Clear
              </Button>
            </div>
          </div>
        </div>

        {/* Center Canvas Viewport */}
        <div className="flex min-h-[460px] items-center justify-center overflow-auto rounded-xl border bg-muted/40 p-4">
          <div
            className="relative max-w-full overflow-hidden rounded-md border shadow-md"
            style={{
              backgroundImage:
                'linear-gradient(45deg, #d4d4d8 25%, transparent 25%), linear-gradient(-45deg, #d4d4d8 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #d4d4d8 75%), linear-gradient(-45deg, transparent 75%, #d4d4d8 75%)',
              backgroundSize: '16px 16px',
              backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
              backgroundColor: '#f4f4f5',
            }}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ filter: filterCss }}
              className="block max-h-[68vh] max-w-full cursor-crosshair touch-none"
            />
            <canvas
              ref={previewRef}
              style={{ filter: filterCss }}
              className="pointer-events-none absolute inset-0 h-full w-full"
            />
          </div>
        </div>

        {/* Right Filter Panel */}
        <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="size-4 text-muted-foreground" />
              <span className="text-sm font-semibold">Live Filters</span>
            </div>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setFilters(DEFAULT_FILTERS)}
            >
              Reset
            </Button>
          </div>

          <div className="space-y-3">
            {(
              [
                { key: 'brightness', label: 'Brightness', min: 0, max: 200, unit: '%' },
                { key: 'contrast', label: 'Contrast', min: 0, max: 200, unit: '%' },
                { key: 'saturation', label: 'Saturation', min: 0, max: 200, unit: '%' },
                { key: 'blur', label: 'Blur', min: 0, max: 20, unit: 'px' },
                { key: 'grayscale', label: 'Grayscale', min: 0, max: 100, unit: '%' },
                { key: 'sepia', label: 'Sepia', min: 0, max: 100, unit: '%' },
              ] as const
            ).map((item) => (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <Label htmlFor={`filter-${item.key}`}>{item.label}</Label>
                  <span className="font-mono text-muted-foreground">
                    {filters[item.key]}
                    {item.unit}
                  </span>
                </div>
                <input
                  id={`filter-${item.key}`}
                  type="range"
                  min={item.min}
                  max={item.max}
                  value={filters[item.key]}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      [item.key]: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-primary"
                />
              </div>
            ))}
          </div>

          <Button variant="secondary" size="sm" onClick={handleBakeFilters} className="mt-auto">
            Bake Filters into Layer
          </Button>
        </div>
      </div>
    </WorkspaceFrame>
  )
}
