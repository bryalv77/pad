import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import {
  Download,
  Film,
  Pause,
  Play,
  Plus,
  Scissors,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadBlob, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

type FilterPreset = 'none' | 'cinema' | 'noir' | 'warm' | 'vivid'
type CaptionPos = 'top' | 'center' | 'bottom'

interface LocalVideoClip {
  id: string
  name: string
  url: string
}

interface SavedCut {
  id: string
  name: string
  sourceName: string
  inTime: number
  outTime: number
  filter: FilterPreset
  caption: string
  captionPos: CaptionPos
  rate: number
}

interface CaptureVideoElement extends HTMLVideoElement {
  captureStream?: () => MediaStream
}

const FILTER_MAP: Record<FilterPreset, { label: string; css: string }> = {
  none: { label: 'None', css: 'none' },
  cinema: { label: 'Cinema', css: 'contrast(118%) saturate(88%) brightness(95%)' },
  noir: { label: 'Noir', css: 'grayscale(100%) contrast(135%) brightness(92%)' },
  warm: { label: 'Warm', css: 'sepia(32%) saturate(125%) brightness(104%)' },
  vivid: { label: 'Vivid', css: 'saturate(155%) contrast(112%) brightness(104%)' },
}

const RATES: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5, 2]

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00.0'
  const mins = Math.floor(sec / 60)
  const rem = sec % 60
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`
}

export default function VideoStudioApp() {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const rafRef = useRef<number | null>(null)
  const clipsRef = useRef<LocalVideoClip[]>([])

  const [clips, setClips] = useState<LocalVideoClip[]>([])
  const [activeClipId, setActiveClipId] = useState<string | null>(null)

  const [duration, setDuration] = useState(0)
  const [currentTime, setCurrentTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [trimIn, setTrimIn] = useState(0)
  const [trimOut, setTrimOut] = useState(0)

  const [filter, setFilter] = useState<FilterPreset>('none')
  const [caption, setCaption] = useState('')
  const [captionPos, setCaptionPos] = useState<CaptionPos>('bottom')
  const [playbackRate, setPlaybackRate] = useState(1)
  const [cutName, setCutName] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportProgress, setExportProgress] = useState(0)

  const [cuts, setCuts] = useAppState<SavedCut[]>('video-studio', 'cuts', [])

  const activeClip = clips.find((c) => c.id === activeClipId) ?? null

  useEffect(() => {
    clipsRef.current = clips
  }, [clips])

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop()
      }
      for (const c of clipsRef.current) {
        URL.revokeObjectURL(c.url)
      }
    }
  }, [])

  const applyRate = (rate: number) => {
    setPlaybackRate(rate)
    if (videoRef.current) {
      videoRef.current.playbackRate = rate
    }
  }

  const handleImportFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files
    if (!fileList || fileList.length === 0) return
    const nextClips: LocalVideoClip[] = []
    for (let i = 0; i < fileList.length; i += 1) {
      const f = fileList.item(i)
      if (!f) continue
      nextClips.push({
        id: uid('clip'),
        name: f.name,
        url: URL.createObjectURL(f),
      })
    }
    e.target.value = ''
    if (nextClips.length === 0) return
    setClips((prev) => [...prev, ...nextClips])
    if (!activeClipId) {
      setActiveClipId(nextClips[0].id)
    }
    toast.success(`Imported ${nextClips.length} video clip${nextClips.length > 1 ? 's' : ''}`)
  }

  const handleLoadedMetadata = () => {
    const v = videoRef.current
    if (!v) return
    const dur = Number.isFinite(v.duration) ? v.duration : 0
    setDuration(dur)
    setTrimIn(0)
    setTrimOut(dur)
    setCurrentTime(0)
    v.playbackRate = playbackRate
  }

  const handleTimeUpdate = () => {
    const v = videoRef.current
    if (!v) return
    setCurrentTime(v.currentTime)
    if (!exporting && trimOut > trimIn && v.currentTime >= trimOut) {
      v.pause()
      v.currentTime = trimIn
      setPlaying(false)
    }
  }

  const togglePlay = () => {
    const v = videoRef.current
    if (!v || !activeClip) return
    if (v.paused) {
      if (v.currentTime < trimIn || v.currentTime >= trimOut - 0.05) {
        v.currentTime = trimIn
      }
      v.playbackRate = playbackRate
      void v.play().then(() => setPlaying(true)).catch(() => toast.error('Playback blocked'))
    } else {
      v.pause()
      setPlaying(false)
    }
  }

  const seekTo = (t: number) => {
    const v = videoRef.current
    if (!v) return
    const clamped = Math.max(0, Math.min(duration, t))
    v.currentTime = clamped
    setCurrentTime(clamped)
  }

  const handleSaveCut = () => {
    if (!activeClip || duration <= 0) {
      toast.error('Import a video clip first')
      return
    }
    const next: SavedCut = {
      id: uid('cut'),
      name: cutName.trim() || `Cut ${cuts.length + 1}`,
      sourceName: activeClip.name,
      inTime: Number(trimIn.toFixed(2)),
      outTime: Number(trimOut.toFixed(2)),
      filter,
      caption,
      captionPos,
      rate: playbackRate,
    }
    setCuts((prev) => [next, ...prev])
    setCutName('')
    toast.success(`Saved cut "${next.name}"`)
  }

  const loadCut = (cut: SavedCut) => {
    setTrimIn(Math.min(cut.inTime, duration || cut.inTime))
    setTrimOut(duration > 0 ? Math.min(cut.outTime, duration) : cut.outTime)
    setFilter(cut.filter)
    setCaption(cut.caption)
    setCaptionPos(cut.captionPos)
    applyRate(cut.rate)
    if (videoRef.current) {
      videoRef.current.currentTime = Math.min(cut.inTime, duration || cut.inTime)
    }
    toast.success(`Applied cut "${cut.name}"`)
  }

  const stopExport = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop()
    }
    if (videoRef.current) {
      videoRef.current.pause()
    }
    setPlaying(false)
    setExporting(false)
  }, [])

  const handleExportWebm = () => {
    const v = videoRef.current as CaptureVideoElement | null
    if (!v || !activeClip || duration <= 0) {
      toast.error('Import a video clip before exporting')
      return
    }
    if (typeof MediaRecorder === 'undefined') {
      toast.error('WebM export is not supported in this browser (MediaRecorder unavailable)')
      return
    }

    const mimeCandidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m))
    if (!mimeType) {
      toast.error('WebM recording codec is not supported in this browser')
      return
    }

    const canvas = document.createElement('canvas')
    const w = v.videoWidth || 1280
    const h = v.videoHeight || 720
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx || typeof canvas.captureStream !== 'function') {
      toast.error('Canvas stream capture is not supported in this browser')
      return
    }

    const stream = canvas.captureStream(30)
    if (typeof v.captureStream === 'function') {
      const audioTracks = v.captureStream().getAudioTracks()
      for (const track of audioTracks) {
        stream.addTrack(track)
      }
    }

    const chunks: Blob[] = []
    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(stream, { mimeType })
    } catch {
      toast.error('Could not initialize MediaRecorder for WebM export')
      return
    }

    recorderRef.current = recorder
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data)
    }
    recorder.onstop = () => {
      if (chunks.length > 0) {
        const blob = new Blob(chunks, { type: 'video/webm' })
        const base = activeClip.name.replace(/\.[^.]+$/, '')
        downloadBlob(`${base}-edit.webm`, blob)
        toast.success('Exported WebM video')
      }
      setExporting(false)
      setExportProgress(0)
    }

    const start = trimIn
    const end = trimOut > trimIn ? trimOut : duration
    const total = Math.max(0.1, end - start)

    v.currentTime = start
    v.playbackRate = playbackRate
    setExporting(true)
    setExportProgress(0)
    recorder.start(200)

    const drawFrame = () => {
      ctx.save()
      ctx.filter = FILTER_MAP[filter].css
      ctx.drawImage(v, 0, 0, w, h)
      ctx.restore()

      if (caption.trim()) {
        const fontPx = Math.max(22, Math.round(h * 0.055))
        ctx.save()
        ctx.font = `700 ${fontPx}px system-ui, -apple-system, sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        const textW = ctx.measureText(caption).width
        const y =
          captionPos === 'top' ? h * 0.12 : captionPos === 'center' ? h * 0.5 : h * 0.88
        ctx.fillStyle = 'rgba(0, 0, 0, 0.58)'
        ctx.fillRect(w / 2 - textW / 2 - 20, y - fontPx * 0.75, textW + 40, fontPx * 1.5)
        ctx.fillStyle = '#ffffff'
        ctx.fillText(caption, w / 2, y)
        ctx.restore()
      }

      const pct = Math.min(100, Math.max(0, ((v.currentTime - start) / total) * 100))
      setExportProgress(Math.round(pct))

      if (v.currentTime >= end || v.ended) {
        stopExport()
        return
      }
      rafRef.current = requestAnimationFrame(drawFrame)
    }

    void v
      .play()
      .then(() => {
        setPlaying(true)
        rafRef.current = requestAnimationFrame(drawFrame)
      })
      .catch(() => {
        stopExport()
        toast.error('Could not start video playback for export')
      })
  }

  return (
    <WorkspaceFrame
      title="Video Studio"
      subtitle="Trim clips, add live captions & color grades, adjust playback speed, save cuts, and export WebM."
      actions={
        <>
          <StatusPill label={`${cuts.length} saved cuts`} tone="info" />
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            multiple
            onChange={handleImportFiles}
            className="hidden"
          />
          <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
            <Upload className="size-3.5" />
            Import Video
          </Button>
          {exporting ? (
            <Button variant="destructive" size="sm" onClick={stopExport}>
              <Square className="size-3.5" />
              Cancel ({exportProgress}%)
            </Button>
          ) : (
            <Button size="sm" onClick={handleExportWebm} disabled={!activeClip}>
              <Download className="size-3.5" />
              Export WebM
            </Button>
          )}
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_310px]">
        {/* Left: Preview + Timeline */}
        <div className="flex flex-col gap-4">
          <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl border bg-black">
            {activeClip ? (
              <>
                <video
                  ref={videoRef}
                  src={activeClip.url}
                  onLoadedMetadata={handleLoadedMetadata}
                  onTimeUpdate={handleTimeUpdate}
                  onEnded={() => setPlaying(false)}
                  style={{ filter: FILTER_MAP[filter].css }}
                  className="h-full w-full object-contain"
                />
                {caption.trim() && (
                  <div
                    className={`pointer-events-none absolute inset-x-4 flex justify-center ${
                      captionPos === 'top'
                        ? 'top-5'
                        : captionPos === 'center'
                          ? 'top-1/2 -translate-y-1/2'
                          : 'bottom-6'
                    }`}
                  >
                    <span className="rounded-md bg-black/65 px-4 py-1.5 text-center text-lg font-bold text-white shadow">
                      {caption}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center gap-3 p-6 text-center text-zinc-400">
                <Film className="size-10 opacity-60" />
                <p className="text-sm font-medium text-zinc-200">No video loaded</p>
                <p className="max-w-xs text-xs">
                  Import a local MP4, WebM, or MOV file to preview, trim, grade, and export.
                </p>
                <Button size="sm" variant="secondary" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="size-3.5" />
                  Choose Video File
                </Button>
              </div>
            )}
          </div>

          {/* Transport + Timeline Trim */}
          <div className="space-y-4 rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="icon-sm"
                  onClick={() => seekTo(trimIn)}
                  disabled={!activeClip}
                  title="Jump to Trim In"
                >
                  <SkipBack className="size-3.5" />
                </Button>
                <Button size="sm" onClick={togglePlay} disabled={!activeClip || exporting}>
                  {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                  {playing ? 'Pause' : 'Play'}
                </Button>
                <Button
                  variant="outline"
                  size="icon-sm"
                  onClick={() => seekTo(trimOut)}
                  disabled={!activeClip}
                  title="Jump to Trim Out"
                >
                  <SkipForward className="size-3.5" />
                </Button>
              </div>

              <div className="font-mono text-xs text-muted-foreground">
                {formatTime(currentTime)} / {formatTime(duration)}
                {duration > 0 && (
                  <span className="ml-2 text-foreground">
                    (Selection: {formatTime(Math.max(0, trimOut - trimIn))})
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                {RATES.map((rate) => (
                  <Button
                    key={rate}
                    variant={playbackRate === rate ? 'default' : 'outline'}
                    size="xs"
                    onClick={() => applyRate(rate)}
                  >
                    {rate}x
                  </Button>
                ))}
              </div>
            </div>

            {/* Scrubber */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Playhead Scrubber</span>
                <span>{formatTime(currentTime)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={duration || 1}
                step={0.05}
                value={currentTime}
                disabled={!activeClip}
                onChange={(e) => seekTo(Number(e.target.value))}
                className="w-full accent-primary"
              />
            </div>

            {/* Trim In / Out Sliders */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <Label htmlFor="trim-in">Trim In</Label>
                  <span className="font-mono text-muted-foreground">{formatTime(trimIn)}</span>
                </div>
                <input
                  id="trim-in"
                  type="range"
                  min={0}
                  max={duration || 1}
                  step={0.05}
                  value={trimIn}
                  disabled={!activeClip}
                  onChange={(e) => {
                    const next = Math.min(Number(e.target.value), Math.max(0, trimOut - 0.1))
                    setTrimIn(next)
                    if (currentTime < next) seekTo(next)
                  }}
                  className="w-full accent-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <Label htmlFor="trim-out">Trim Out</Label>
                  <span className="font-mono text-muted-foreground">{formatTime(trimOut)}</span>
                </div>
                <input
                  id="trim-out"
                  type="range"
                  min={0}
                  max={duration || 1}
                  step={0.05}
                  value={trimOut}
                  disabled={!activeClip}
                  onChange={(e) => {
                    const next = Math.max(Number(e.target.value), Math.min(duration, trimIn + 0.1))
                    setTrimOut(next)
                    if (currentTime > next) seekTo(next)
                  }}
                  className="w-full accent-amber-500"
                />
              </div>
            </div>

            {/* Visual Trim Range */}
            {duration > 0 && (
              <div className="relative h-3 overflow-hidden rounded-full bg-muted">
                <div
                  className="absolute inset-y-0 bg-primary/35"
                  style={{
                    left: `${(trimIn / duration) * 100}%`,
                    width: `${Math.max(1, ((trimOut - trimIn) / duration) * 100)}%`,
                  }}
                />
                <div
                  className="absolute inset-y-0 w-0.5 bg-primary"
                  style={{ left: `${(currentTime / duration) * 100}%` }}
                />
              </div>
            )}

            {/* Media Bin */}
            {clips.length > 0 && (
              <div className="space-y-1.5 border-t pt-3">
                <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                  Imported Clips ({clips.length})
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {clips.map((clip) => (
                    <Button
                      key={clip.id}
                      variant={clip.id === activeClipId ? 'default' : 'outline'}
                      size="xs"
                      onClick={() => {
                        setActiveClipId(clip.id)
                        setPlaying(false)
                      }}
                    >
                      <Film className="size-3" />
                      {clip.name}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Grading, Captions & Cut List */}
        <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
          <div className="space-y-2">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              Color Filter Preset
            </Label>
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(FILTER_MAP) as FilterPreset[]).map((key) => (
                <Button
                  key={key}
                  variant={filter === key ? 'default' : 'outline'}
                  size="xs"
                  onClick={() => setFilter(key)}
                >
                  {FILTER_MAP[key].label}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t pt-3">
            <Label htmlFor="video-caption" className="text-xs uppercase tracking-wider text-muted-foreground">
              Caption Overlay
            </Label>
            <Input
              id="video-caption"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Live title or subtitle..."
            />
            <div className="grid grid-cols-3 gap-1.5">
              {(['top', 'center', 'bottom'] as const).map((pos) => (
                <Button
                  key={pos}
                  variant={captionPos === pos ? 'secondary' : 'outline'}
                  size="xs"
                  onClick={() => setCaptionPos(pos)}
                  className="capitalize"
                >
                  {pos}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t pt-3">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              Save Clip Cut
            </Label>
            <div className="flex gap-1.5">
              <Input
                value={cutName}
                onChange={(e) => setCutName(e.target.value)}
                placeholder="Cut label (e.g. Intro Hook)"
              />
              <Button size="sm" onClick={handleSaveCut} disabled={!activeClip}>
                <Plus className="size-3.5" />
                Add
              </Button>
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-2 border-t pt-3">
            <div className="flex items-center justify-between">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Clip Cut List
              </Label>
              <Scissors className="size-3.5 text-muted-foreground" />
            </div>
            <div className="flex max-h-72 flex-col gap-1.5 overflow-y-auto">
              {cuts.map((cut) => (
                <div
                  key={cut.id}
                  className="flex items-center justify-between gap-2 rounded-lg border bg-muted/30 p-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => loadCut(cut)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate font-medium">{cut.name}</p>
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      {formatTime(cut.inTime)} – {formatTime(cut.outTime)} · {cut.rate}x · {cut.filter}
                    </p>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => setCuts((prev) => prev.filter((c) => c.id !== cut.id))}
                    title="Delete cut"
                  >
                    <Trash2 className="size-3 text-destructive" />
                  </Button>
                </div>
              ))}
              {cuts.length === 0 && (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No saved cuts yet. Trim a clip and click Add to build your cut list.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </WorkspaceFrame>
  )
}
