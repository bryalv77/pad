import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, MouseEvent as ReactMouseEvent } from 'react'
import {
  Activity,
  ArrowLeftRight,
  Download,
  Mic,
  Play,
  Scissors,
  Sparkles,
  Square,
  TrendingDown,
  TrendingUp,
  Undo2,
  Upload,
  Volume2,
} from 'lucide-react'
import { toast } from 'sonner'
import { StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadBlob } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'

type TonePreset = 'sine440' | 'chord' | 'sweep'

function cloneAudioBuffer(ctx: AudioContext, src: AudioBuffer): AudioBuffer {
  const copy = ctx.createBuffer(src.numberOfChannels, src.length, src.sampleRate)
  for (let ch = 0; ch < src.numberOfChannels; ch += 1) {
    copy.copyToChannel(new Float32Array(src.getChannelData(ch)), ch)
  }
  return copy
}

function encodeWavPcm16(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels
  const sampleRate = buffer.sampleRate
  const numFrames = buffer.length
  const bytesPerSample = 2
  const blockAlign = numChannels * bytesPerSample
  const dataSize = numFrames * blockAlign
  const arrayBuffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(arrayBuffer)

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i))
    }
  }

  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true) // PCM chunk size
  view.setUint16(20, 1, true) // Linear PCM format
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * blockAlign, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true) // 16 bits per sample
  writeStr(36, 'data')
  view.setUint32(40, dataSize, true)

  const channels: Float32Array[] = []
  for (let ch = 0; ch < numChannels; ch += 1) {
    channels.push(buffer.getChannelData(ch))
  }

  let offset = 44
  for (let i = 0; i < numFrames; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]))
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
      offset += 2
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' })
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0.00s'
  return `${sec.toFixed(2)}s`
}

export default function AudioStudioApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const micStreamRef = useRef<MediaStream | null>(null)
  const rafRef = useRef<number | null>(null)
  const playStartCtxTimeRef = useRef(0)
  const playStartOffsetRef = useRef(0)
  const playStopOffsetRef = useRef(0)
  const undoStackRef = useRef<AudioBuffer[]>([])

  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null)
  const [trackName, setTrackName] = useState('No Audio Loaded')
  const [playhead, setPlayhead] = useState(0)
  const [trimIn, setTrimIn] = useState(0)
  const [trimOut, setTrimOut] = useState(0)
  const [gainDb, setGainDb] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [recording, setRecording] = useState(false)
  const [undoCount, setUndoCount] = useState(0)
  const [version, setVersion] = useState(0)

  const getAudioContext = useCallback((): AudioContext => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContext()
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume()
    }
    return audioCtxRef.current
  }, [])

  const stopPlayback = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.onended = null
        sourceNodeRef.current.stop()
        sourceNodeRef.current.disconnect()
      } catch {
        // already stopped
      }
      sourceNodeRef.current = null
    }
    setPlaying(false)
  }, [])

  useEffect(() => {
    return () => {
      stopPlayback()
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop()
      }
      if (micStreamRef.current) {
        for (const track of micStreamRef.current.getTracks()) track.stop()
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close()
      }
    }
  }, [stopPlayback])

  const drawWaveform = useCallback(
    (buf: AudioBuffer | null, currentPos: number, inSec: number, outSec: number) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const dpr = window.devicePixelRatio || 1
      const rect = canvas.getBoundingClientRect()
      const width = Math.max(300, Math.round(rect.width))
      const height = Math.max(180, Math.round(rect.height))

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr)
        canvas.height = Math.round(height * dpr)
      }

      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.save()
      ctx.scale(dpr, dpr)

      // Background
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(0, 0, width, height)

      // Subtle center & quarter grid lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)'
      ctx.lineWidth = 1
      for (const frac of [0.25, 0.5, 0.75]) {
        const y = Math.round(height * frac) + 0.5
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
        ctx.stroke()
      }

      if (!buf || buf.length === 0) {
        ctx.fillStyle = '#94a3b8'
        ctx.font = '500 13px system-ui, -apple-system, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('Record microphone, import audio (.wav/.mp3/.ogg), or generate a test tone', width / 2, height / 2)
        ctx.restore()
        return
      }

      const dur = buf.duration
      const inX = (inSec / dur) * width
      const outX = (outSec / dur) * width

      // Trim selection highlight
      ctx.fillStyle = 'rgba(59, 130, 246, 0.18)'
      ctx.fillRect(inX, 0, Math.max(1, outX - inX), height)

      // Dim outside trim selection
      ctx.fillStyle = 'rgba(2, 6, 23, 0.48)'
      ctx.fillRect(0, 0, inX, height)
      ctx.fillRect(outX, 0, Math.max(0, width - outX), height)

      // Waveform peaks
      const data = buf.getChannelData(0)
      const step = Math.max(1, Math.floor(data.length / width))
      const midY = height / 2
      const amp = height * 0.44

      ctx.fillStyle = '#38bdf8'
      for (let x = 0; x < width; x += 1) {
        const start = x * step
        let min = 1
        let max = -1
        for (let j = 0; j < step && start + j < data.length; j += 1) {
          const v = data[start + j]
          if (v < min) min = v
          if (v > max) max = v
        }
        const yTop = midY - max * amp
        const yBot = midY - min * amp
        ctx.fillRect(x, yTop, 1, Math.max(1.5, yBot - yTop))
      }

      // Trim In marker (green)
      ctx.strokeStyle = '#22c55e'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(inX, 0)
      ctx.lineTo(inX, height)
      ctx.stroke()

      // Trim Out marker (amber)
      ctx.strokeStyle = '#f59e0b'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(outX, 0)
      ctx.lineTo(outX, height)
      ctx.stroke()

      // Playhead (rose)
      const headX = Math.max(0, Math.min(width, (currentPos / dur) * width))
      ctx.strokeStyle = '#f43f5e'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(headX, 0)
      ctx.lineTo(headX, height)
      ctx.stroke()

      ctx.restore()
    },
    [],
  )

  useEffect(() => {
    drawWaveform(audioBuffer, playhead, trimIn, trimOut)
  }, [audioBuffer, playhead, trimIn, trimOut, version, drawWaveform])

  const loadNewBuffer = (buf: AudioBuffer, name: string) => {
    stopPlayback()
    undoStackRef.current = []
    setUndoCount(0)
    setAudioBuffer(buf)
    setTrackName(name)
    setPlayhead(0)
    setTrimIn(0)
    setTrimOut(buf.duration)
    setVersion((v) => v + 1)
  }

  const pushUndo = (buf: AudioBuffer) => {
    const ctx = getAudioContext()
    undoStackRef.current.push(cloneAudioBuffer(ctx, buf))
    if (undoStackRef.current.length > 12) {
      undoStackRef.current.shift()
    }
    setUndoCount(undoStackRef.current.length)
  }

  const handleUndo = () => {
    const prev = undoStackRef.current.pop()
    if (!prev) return
    stopPlayback()
    setAudioBuffer(prev)
    setTrimIn(0)
    setTrimOut(prev.duration)
    setPlayhead(0)
    setUndoCount(undoStackRef.current.length)
    setVersion((v) => v + 1)
    toast.success('Reverted last audio edit')
  }

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const ctx = getAudioContext()
      const arrayBuf = await file.arrayBuffer()
      const decoded = await ctx.decodeAudioData(arrayBuf)
      loadNewBuffer(decoded, file.name)
      toast.success(`Loaded ${file.name} (${formatSec(decoded.duration)})`)
    } catch {
      toast.error('Could not decode audio file')
    }
  }

  const handleGenerateTone = (preset: TonePreset) => {
    const ctx = getAudioContext()
    const sr = ctx.sampleRate
    const seconds = 3
    const len = sr * seconds
    const buf = ctx.createBuffer(1, len, sr)
    const ch = buf.getChannelData(0)

    for (let i = 0; i < len; i += 1) {
      const t = i / sr
      const env = Math.min(1, t / 0.04) * Math.min(1, (seconds - t) / 0.08)
      if (preset === 'sine440') {
        ch[i] = Math.sin(2 * Math.PI * 440 * t) * 0.55 * env
      } else if (preset === 'chord') {
        const s =
          Math.sin(2 * Math.PI * 261.63 * t) * 0.35 +
          Math.sin(2 * Math.PI * 329.63 * t) * 0.3 +
          Math.sin(2 * Math.PI * 392.0 * t) * 0.25 +
          Math.sin(2 * Math.PI * 523.25 * t) * 0.2
        ch[i] = s * 0.65 * env
      } else {
        const freq = 180 + (t / seconds) * 900
        ch[i] = Math.sin(2 * Math.PI * freq * t) * 0.5 * env
      }
    }

    const label =
      preset === 'sine440' ? 'Test Tone 440Hz' : preset === 'chord' ? 'C Major Pad Tone' : 'Frequency Sweep'
    loadNewBuffer(buf, label)
    toast.success(`Generated ${label} (${seconds}s)`)
  }

  const handleToggleRecord = async () => {
    if (recording) {
      recorderRef.current?.stop()
      setRecording(false)
      return
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast.error('Microphone recording is not supported in this browser')
      return
    }

    try {
      stopPlayback()
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      micStreamRef.current = stream
      const chunks: Blob[] = []
      const recorder = new MediaRecorder(stream)
      recorderRef.current = recorder

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data)
      }
      recorder.onstop = async () => {
        for (const track of stream.getTracks()) track.stop()
        micStreamRef.current = null
        if (chunks.length === 0) return
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
          const ctx = getAudioContext()
          const decoded = await ctx.decodeAudioData(await blob.arrayBuffer())
          loadNewBuffer(decoded, `Mic Recording (${formatSec(decoded.duration)})`)
          toast.success('Recording captured into waveform editor')
        } catch {
          toast.error('Failed to decode recorded audio')
        }
      }

      recorder.start()
      setRecording(true)
      toast.info('Recording from microphone...')
    } catch {
      toast.error('Microphone permission denied or unavailable')
    }
  }

  const handlePlay = () => {
    if (!audioBuffer) return
    if (playing) {
      stopPlayback()
      return
    }

    const ctx = getAudioContext()
    const startSec =
      playhead >= trimIn && playhead < trimOut - 0.02 ? playhead : trimIn
    const stopSec = trimOut > startSec ? trimOut : audioBuffer.duration
    const playDuration = Math.max(0.01, stopSec - startSec)

    const source = ctx.createBufferSource()
    source.buffer = audioBuffer
    source.connect(ctx.destination)
    sourceNodeRef.current = source

    playStartCtxTimeRef.current = ctx.currentTime
    playStartOffsetRef.current = startSec
    playStopOffsetRef.current = stopSec

    source.onended = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
      sourceNodeRef.current = null
      setPlaying(false)
      setPlayhead(trimIn)
    }

    source.start(0, startSec, playDuration)
    setPlaying(true)

    const tick = () => {
      const elapsed = ctx.currentTime - playStartCtxTimeRef.current
      const pos = Math.min(playStopOffsetRef.current, playStartOffsetRef.current + elapsed)
      setPlayhead(pos)
      if (pos < playStopOffsetRef.current && sourceNodeRef.current) {
        rafRef.current = requestAnimationFrame(tick)
      }
    }
    rafRef.current = requestAnimationFrame(tick)
  }

  const applyDsp = (name: string, fn: (ctx: AudioContext, buf: AudioBuffer) => AudioBuffer) => {
    if (!audioBuffer) return
    stopPlayback()
    const ctx = getAudioContext()
    pushUndo(audioBuffer)
    const next = fn(ctx, cloneAudioBuffer(ctx, audioBuffer))
    setAudioBuffer(next)
    setTrimIn((prev) => Math.min(prev, next.duration))
    setTrimOut((prev) => Math.min(prev > 0 ? prev : next.duration, next.duration))
    setVersion((v) => v + 1)
    toast.success(`Applied ${name}`)
  }

  const handleApplyGain = () => {
    const mult = Math.pow(10, gainDb / 20)
    applyDsp(`Gain (${gainDb > 0 ? '+' : ''}${gainDb} dB)`, (_ctx, buf) => {
      for (let ch = 0; ch < buf.numberOfChannels; ch += 1) {
        const data = buf.getChannelData(ch)
        for (let i = 0; i < data.length; i += 1) {
          data[i] = Math.max(-1, Math.min(1, data[i] * mult))
        }
      }
      return buf
    })
  }

  const handleFadeIn = () => {
    applyDsp('Fade In', (_ctx, buf) => {
      const startIdx = Math.floor(trimIn * buf.sampleRate)
      const endIdx = Math.min(buf.length, Math.floor(trimOut * buf.sampleRate))
      const span = Math.max(1, endIdx - startIdx)
      for (let ch = 0; ch < buf.numberOfChannels; ch += 1) {
        const data = buf.getChannelData(ch)
        for (let i = 0; i < span; i += 1) {
          data[startIdx + i] *= i / span
        }
      }
      return buf
    })
  }

  const handleFadeOut = () => {
    applyDsp('Fade Out', (_ctx, buf) => {
      const startIdx = Math.floor(trimIn * buf.sampleRate)
      const endIdx = Math.min(buf.length, Math.floor(trimOut * buf.sampleRate))
      const span = Math.max(1, endIdx - startIdx)
      for (let ch = 0; ch < buf.numberOfChannels; ch += 1) {
        const data = buf.getChannelData(ch)
        for (let i = 0; i < span; i += 1) {
          data[startIdx + i] *= 1 - i / span
        }
      }
      return buf
    })
  }

  const handleNormalize = () => {
    applyDsp('Normalize (-0.5 dB)', (_ctx, buf) => {
      let peak = 0
      for (let ch = 0; ch < buf.numberOfChannels; ch += 1) {
        const data = buf.getChannelData(ch)
        for (let i = 0; i < data.length; i += 1) {
          const abs = Math.abs(data[i])
          if (abs > peak) peak = abs
        }
      }
      if (peak > 0.0001) {
        const scale = 0.944 / peak
        for (let ch = 0; ch < buf.numberOfChannels; ch += 1) {
          const data = buf.getChannelData(ch)
          for (let i = 0; i < data.length; i += 1) {
            data[i] = Math.max(-1, Math.min(1, data[i] * scale))
          }
        }
      }
      return buf
    })
  }

  const handleReverse = () => {
    applyDsp('Reverse', (_ctx, buf) => {
      for (let ch = 0; ch < buf.numberOfChannels; ch += 1) {
        buf.getChannelData(ch).reverse()
      }
      return buf
    })
  }

  const handleTrimToSelection = () => {
    if (!audioBuffer) return
    const startIdx = Math.max(0, Math.floor(trimIn * audioBuffer.sampleRate))
    const endIdx = Math.min(audioBuffer.length, Math.floor(trimOut * audioBuffer.sampleRate))
    const newLen = endIdx - startIdx
    if (newLen < 64) {
      toast.error('Selection is too short to trim')
      return
    }
    stopPlayback()
    const ctx = getAudioContext()
    pushUndo(audioBuffer)
    const trimmed = ctx.createBuffer(audioBuffer.numberOfChannels, newLen, audioBuffer.sampleRate)
    for (let ch = 0; ch < audioBuffer.numberOfChannels; ch += 1) {
      const slice = audioBuffer.getChannelData(ch).slice(startIdx, endIdx)
      trimmed.copyToChannel(slice, ch)
    }
    setAudioBuffer(trimmed)
    setTrimIn(0)
    setTrimOut(trimmed.duration)
    setPlayhead(0)
    setVersion((v) => v + 1)
    toast.success(`Trimmed to ${formatSec(trimmed.duration)}`)
  }

  const handleExportWav = () => {
    if (!audioBuffer) {
      toast.error('No audio buffer to export')
      return
    }
    const wavBlob = encodeWavPcm16(audioBuffer)
    const safeName = trackName.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'audio-studio'
    downloadBlob(`${safeName}.wav`, wavBlob)
    toast.success('Exported 16-bit PCM WAV')
  }

  const handleCanvasClick = (e: ReactMouseEvent<HTMLCanvasElement>) => {
    if (!audioBuffer || !canvasRef.current) return
    const rect = canvasRef.current.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    const sec = ratio * audioBuffer.duration
    setPlayhead(sec)
  }

  const duration = audioBuffer?.duration ?? 0

  return (
    <WorkspaceFrame
      title="Audio Studio"
      subtitle="Web Audio waveform editor with microphone recording, audio import, DSP effects, trimming, and PCM WAV export."
      actions={
        <>
          <StatusPill
            label={
              audioBuffer
                ? `${audioBuffer.numberOfChannels}ch · ${audioBuffer.sampleRate}Hz · ${formatSec(duration)}`
                : 'Empty Session'
            }
            tone={recording ? 'danger' : audioBuffer ? 'success' : 'neutral'}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.wav,.mp3,.ogg"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />
          <Button
            variant={recording ? 'destructive' : 'outline'}
            size="sm"
            onClick={() => void handleToggleRecord()}
          >
            <Mic className="size-3.5" />
            {recording ? 'Stop Recording' : 'Record Mic'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
            <Upload className="size-3.5" />
            Import Audio
          </Button>
          <Button variant="outline" size="sm" onClick={handleUndo} disabled={undoCount === 0}>
            <Undo2 className="size-3.5" />
            Undo ({undoCount})
          </Button>
          <Button size="sm" onClick={handleExportWav} disabled={!audioBuffer}>
            <Download className="size-3.5" />
            Export WAV
          </Button>
        </>
      }
    >
      {/* Waveform Canvas Card */}
      <div className="space-y-4 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={handlePlay} disabled={!audioBuffer}>
              {playing ? <Square className="size-3.5" /> : <Play className="size-3.5" />}
              {playing ? 'Stop' : 'Play Selection'}
            </Button>
            <span className="text-sm font-medium">{trackName}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-muted-foreground">Generate:</span>
            <Button variant="outline" size="xs" onClick={() => handleGenerateTone('sine440')}>
              <Activity className="size-3" />
              440Hz Tone
            </Button>
            <Button variant="outline" size="xs" onClick={() => handleGenerateTone('chord')}>
              <Sparkles className="size-3" />
              C Major Chord
            </Button>
            <Button variant="outline" size="xs" onClick={() => handleGenerateTone('sweep')}>
              Sweep
            </Button>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="h-52 w-full cursor-pointer rounded-lg border"
        />

        {/* Trim Markers & Readout */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <Label htmlFor="audio-trim-in" className="text-emerald-600 dark:text-emerald-400">
                Trim In Marker
              </Label>
              <span className="font-mono text-muted-foreground">{formatSec(trimIn)}</span>
            </div>
            <input
              id="audio-trim-in"
              type="range"
              min={0}
              max={duration || 1}
              step={0.01}
              value={trimIn}
              disabled={!audioBuffer}
              onChange={(e) => {
                const next = Math.min(Number(e.target.value), Math.max(0, trimOut - 0.05))
                setTrimIn(next)
                if (playhead < next) setPlayhead(next)
              }}
              className="w-full accent-emerald-500"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <Label htmlFor="audio-trim-out" className="text-amber-600 dark:text-amber-400">
                Trim Out Marker
              </Label>
              <span className="font-mono text-muted-foreground">{formatSec(trimOut)}</span>
            </div>
            <input
              id="audio-trim-out"
              type="range"
              min={0}
              max={duration || 1}
              step={0.01}
              value={trimOut}
              disabled={!audioBuffer}
              onChange={(e) => {
                const next = Math.max(Number(e.target.value), Math.min(duration, trimIn + 0.05))
                setTrimOut(next)
                if (playhead > next) setPlayhead(next)
              }}
              className="w-full accent-amber-500"
            />
          </div>

          <div className="flex flex-col justify-center rounded-lg border bg-muted/30 px-3 py-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Playhead</span>
              <span className="font-mono font-medium">{formatSec(playhead)}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-muted-foreground">Selection Length</span>
              <span className="font-mono font-medium">{formatSec(Math.max(0, trimOut - trimIn))}</span>
            </div>
          </div>
        </div>
      </div>

      {/* DSP Processing Rack */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex items-center gap-1.5 text-sm font-semibold">
            <Volume2 className="size-4 text-muted-foreground" />
            Gain & Dynamics
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <Label htmlFor="audio-gain">Gain Adjustment</Label>
              <span className="font-mono text-muted-foreground">
                {gainDb > 0 ? `+${gainDb}` : gainDb} dB
              </span>
            </div>
            <input
              id="audio-gain"
              type="range"
              min={-18}
              max={18}
              step={1}
              value={gainDb}
              onChange={(e) => setGainDb(Number(e.target.value))}
              className="w-full accent-primary"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={handleApplyGain} disabled={!audioBuffer}>
              Apply Gain
            </Button>
            <Button size="sm" variant="outline" onClick={handleNormalize} disabled={!audioBuffer}>
              <Sparkles className="size-3.5" />
              Normalize
            </Button>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex items-center gap-1.5 text-sm font-semibold">
            <Scissors className="size-4 text-muted-foreground" />
            Region & Time DSP
          </div>
          <p className="text-xs text-muted-foreground">
            Fade In/Out and Trim operate directly on the highlighted selection region ({formatSec(trimIn)} –{' '}
            {formatSec(trimOut)}).
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={handleFadeIn} disabled={!audioBuffer}>
              <TrendingUp className="size-3.5" />
              Fade In
            </Button>
            <Button size="sm" variant="outline" onClick={handleFadeOut} disabled={!audioBuffer}>
              <TrendingDown className="size-3.5" />
              Fade Out
            </Button>
            <Button size="sm" variant="outline" onClick={handleReverse} disabled={!audioBuffer}>
              <ArrowLeftRight className="size-3.5" />
              Reverse
            </Button>
            <Button size="sm" onClick={handleTrimToSelection} disabled={!audioBuffer}>
              <Scissors className="size-3.5" />
              Trim to Selection
            </Button>
          </div>
        </div>
      </div>
    </WorkspaceFrame>
  )
}
