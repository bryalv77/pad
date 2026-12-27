import { useCallback, useEffect, useRef, useState } from 'react'
import { Music2, Play, Square, Volume2 } from 'lucide-react'
import { toast } from 'sonner'
import { StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/lib/use-app-state'

type TrackId = 'kick' | 'snare' | 'hihat' | 'clap' | 'bass' | 'lead'
type PresetId = 'house' | 'hiphop' | 'synthwave' | 'clear'
type SynthWave = 'sawtooth' | 'square' | 'triangle' | 'sine'

interface TrackConfig {
  id: TrackId
  label: string
  color: string
}

interface SequencerState {
  bpm: number
  steps: Record<TrackId, boolean[]>
  volumes: Record<TrackId, number>
  muted: Record<TrackId, boolean>
  solo: Record<TrackId, boolean>
}

const STEPS = 16

const TRACKS: readonly TrackConfig[] = [
  { id: 'kick', label: 'Kick', color: 'bg-rose-500' },
  { id: 'snare', label: 'Snare', color: 'bg-amber-500' },
  { id: 'hihat', label: 'Closed Hat', color: 'bg-emerald-500' },
  { id: 'clap', label: 'Clap', color: 'bg-sky-500' },
  { id: 'bass', label: 'Bass Synth', color: 'bg-indigo-500' },
  { id: 'lead', label: 'Lead Synth', color: 'bg-fuchsia-500' },
]

// Melodic step patterns (Hz) for Bass (C2–G2) and Lead (C4–C5)
const BASS_NOTES: readonly number[] = [
  65.41, 65.41, 73.42, 65.41, 77.78, 77.78, 87.31, 77.78,
  65.41, 65.41, 98.0, 87.31, 77.78, 73.42, 65.41, 73.42,
]

const LEAD_NOTES: readonly number[] = [
  261.63, 311.13, 392.0, 311.13, 349.23, 392.0, 466.16, 392.0,
  523.25, 466.16, 392.0, 349.23, 311.13, 349.23, 392.0, 261.63,
]

interface PianoKey {
  note: string
  freq: number
  isBlack: boolean
}

const OCTAVE_KEYS: readonly PianoKey[] = [
  { note: 'C4', freq: 261.63, isBlack: false },
  { note: 'C#4', freq: 277.18, isBlack: true },
  { note: 'D4', freq: 293.66, isBlack: false },
  { note: 'D#4', freq: 311.13, isBlack: true },
  { note: 'E4', freq: 329.63, isBlack: false },
  { note: 'F4', freq: 349.23, isBlack: false },
  { note: 'F#4', freq: 369.99, isBlack: true },
  { note: 'G4', freq: 392.0, isBlack: false },
  { note: 'G#4', freq: 415.3, isBlack: true },
  { note: 'A4', freq: 440.0, isBlack: false },
  { note: 'A#4', freq: 466.16, isBlack: true },
  { note: 'B4', freq: 493.88, isBlack: false },
  { note: 'C5', freq: 523.25, isBlack: false },
]

function makeRow(indices: readonly number[]): boolean[] {
  const row = Array.from({ length: STEPS }, () => false)
  for (const idx of indices) {
    if (idx >= 0 && idx < STEPS) row[idx] = true
  }
  return row
}

const PRESETS: Record<PresetId, { bpm: number; steps: Record<TrackId, boolean[]> }> = {
  house: {
    bpm: 124,
    steps: {
      kick: makeRow([0, 4, 8, 12]),
      snare: makeRow([4, 12]),
      hihat: makeRow([2, 6, 10, 14, 15]),
      clap: makeRow([4, 12]),
      bass: makeRow([0, 3, 6, 8, 11, 14]),
      lead: makeRow([0, 6, 10, 14]),
    },
  },
  hiphop: {
    bpm: 92,
    steps: {
      kick: makeRow([0, 3, 7, 10]),
      snare: makeRow([4, 12]),
      hihat: makeRow([0, 2, 4, 6, 8, 10, 12, 14, 15]),
      clap: makeRow([12, 15]),
      bass: makeRow([0, 3, 8, 10, 14]),
      lead: makeRow([0, 4, 9, 13]),
    },
  },
  synthwave: {
    bpm: 112,
    steps: {
      kick: makeRow([0, 4, 8, 12]),
      snare: makeRow([4, 12]),
      hihat: makeRow([0, 2, 4, 6, 8, 10, 12, 14]),
      clap: makeRow([4, 12]),
      bass: makeRow([0, 2, 4, 6, 8, 10, 12, 14]),
      lead: makeRow([0, 3, 6, 8, 11, 14]),
    },
  },
  clear: {
    bpm: 120,
    steps: {
      kick: makeRow([]),
      snare: makeRow([]),
      hihat: makeRow([]),
      clap: makeRow([]),
      bass: makeRow([]),
      lead: makeRow([]),
    },
  },
}

const INITIAL_STATE: SequencerState = {
  bpm: PRESETS.house.bpm,
  steps: PRESETS.house.steps,
  volumes: { kick: 0.9, snare: 0.75, hihat: 0.55, clap: 0.7, bass: 0.75, lead: 0.65 },
  muted: { kick: false, snare: false, hihat: false, clap: false, bass: false, lead: false },
  solo: { kick: false, snare: false, hihat: false, clap: false, bass: false, lead: false },
}

export default function MusicStudioApp() {
  const [seq, setSeq] = useAppState<SequencerState>('music-studio', 'sequencer', INITIAL_STATE)
  const [playing, setPlaying] = useState(false)
  const [currentStep, setCurrentStep] = useState(-1)
  const [synthWave, setSynthWave] = useState<SynthWave>('sawtooth')
  const [activeNote, setActiveNote] = useState<string | null>(null)

  const audioCtxRef = useRef<AudioContext | null>(null)
  const noiseBufRef = useRef<AudioBuffer | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const stepRef = useRef(0)
  const seqRef = useRef(seq)
  const synthWaveRef = useRef(synthWave)

  useEffect(() => {
    seqRef.current = seq
  }, [seq])

  useEffect(() => {
    synthWaveRef.current = synthWave
  }, [synthWave])

  const getContext = useCallback((): AudioContext => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContext()
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume()
    }
    return audioCtxRef.current
  }, [])

  const getNoiseBuffer = useCallback((ctx: AudioContext): AudioBuffer => {
    if (noiseBufRef.current && noiseBufRef.current.sampleRate === ctx.sampleRate) {
      return noiseBufRef.current
    }
    const len = Math.floor(ctx.sampleRate * 0.5)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1
    }
    noiseBufRef.current = buf
    return buf
  }, [])

  const triggerTrack = useCallback(
    (track: TrackId, stepIdx: number, volume: number) => {
      if (volume <= 0.001) return
      const ctx = getContext()
      const now = ctx.currentTime

      if (track === 'kick') {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(150, now)
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.12)
        gain.gain.setValueAtTime(volume, now)
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28)
        osc.connect(gain).connect(ctx.destination)
        osc.start(now)
        osc.stop(now + 0.3)
        return
      }

      if (track === 'snare') {
        const noise = ctx.createBufferSource()
        noise.buffer = getNoiseBuffer(ctx)
        const filter = ctx.createBiquadFilter()
        filter.type = 'bandpass'
        filter.frequency.value = 1800
        const nGain = ctx.createGain()
        nGain.gain.setValueAtTime(volume * 0.75, now)
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16)
        noise.connect(filter).connect(nGain).connect(ctx.destination)
        noise.start(now)
        noise.stop(now + 0.18)

        const osc = ctx.createOscillator()
        const oGain = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(190, now)
        osc.frequency.exponentialRampToValueAtTime(100, now + 0.08)
        oGain.gain.setValueAtTime(volume * 0.6, now)
        oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11)
        osc.connect(oGain).connect(ctx.destination)
        osc.start(now)
        osc.stop(now + 0.12)
        return
      }

      if (track === 'hihat') {
        const noise = ctx.createBufferSource()
        noise.buffer = getNoiseBuffer(ctx)
        const hp = ctx.createBiquadFilter()
        hp.type = 'highpass'
        hp.frequency.value = 7200
        const gain = ctx.createGain()
        gain.gain.setValueAtTime(volume * 0.45, now)
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055)
        noise.connect(hp).connect(gain).connect(ctx.destination)
        noise.start(now)
        noise.stop(now + 0.065)
        return
      }

      if (track === 'clap') {
        for (const offset of [0, 0.012, 0.025]) {
          const noise = ctx.createBufferSource()
          noise.buffer = getNoiseBuffer(ctx)
          const bp = ctx.createBiquadFilter()
          bp.type = 'bandpass'
          bp.frequency.value = 1350
          bp.Q.value = 1.6
          const gain = ctx.createGain()
          gain.gain.setValueAtTime(volume * 0.55, now + offset)
          gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.09)
          noise.connect(bp).connect(gain).connect(ctx.destination)
          noise.start(now + offset)
          noise.stop(now + offset + 0.1)
        }
        return
      }

      if (track === 'bass') {
        const osc = ctx.createOscillator()
        const filter = ctx.createBiquadFilter()
        const gain = ctx.createGain()
        osc.type = 'sawtooth'
        osc.frequency.setValueAtTime(BASS_NOTES[stepIdx % BASS_NOTES.length], now)
        filter.type = 'lowpass'
        filter.frequency.setValueAtTime(620, now)
        filter.frequency.exponentialRampToValueAtTime(160, now + 0.18)
        gain.gain.setValueAtTime(volume * 0.55, now)
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22)
        osc.connect(filter).connect(gain).connect(ctx.destination)
        osc.start(now)
        osc.stop(now + 0.24)
        return
      }

      // lead synth
      const osc = ctx.createOscillator()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()
      osc.type = synthWaveRef.current
      osc.frequency.setValueAtTime(LEAD_NOTES[stepIdx % LEAD_NOTES.length], now)
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(2400, now)
      filter.Q.value = 3
      gain.gain.setValueAtTime(volume * 0.32, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22)
      osc.connect(filter).connect(gain).connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.24)
    },
    [getContext, getNoiseBuffer],
  )

  const playSynthKey = useCallback(
    (key: PianoKey) => {
      const ctx = getContext()
      const now = ctx.currentTime
      const osc = ctx.createOscillator()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()

      osc.type = synthWave
      osc.frequency.setValueAtTime(key.freq, now)
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(2600, now)
      filter.frequency.exponentialRampToValueAtTime(750, now + 0.35)
      filter.Q.value = 2.5

      gain.gain.setValueAtTime(0.001, now)
      gain.gain.linearRampToValueAtTime(0.28, now + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42)

      osc.connect(filter).connect(gain).connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.44)

      setActiveNote(key.note)
      window.setTimeout(() => {
        setActiveNote((prev) => (prev === key.note ? null : prev))
      }, 200)
    },
    [getContext, synthWave],
  )

  const stopSequencer = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    setPlaying(false)
    setCurrentStep(-1)
  }, [])

  const runStep = useCallback(() => {
    const state = seqRef.current
    const step = stepRef.current
    setCurrentStep(step)

    const anySolo = TRACKS.some((t) => state.solo[t.id])
    for (const track of TRACKS) {
      const active = state.steps[track.id]?.[step] ?? false
      if (!active) continue
      if (anySolo ? !state.solo[track.id] : state.muted[track.id]) continue
      triggerTrack(track.id, step, state.volumes[track.id] ?? 0.7)
    }

    stepRef.current = (step + 1) % STEPS
  }, [triggerTrack])

  useEffect(() => {
    if (!playing) return
    const stepMs = Math.max(40, Math.round((60 / seq.bpm / 4) * 1000))
    timerRef.current = setInterval(runStep, stepMs)
    return () => {
      if (timerRef.current !== null) {
        clearInterval(timerRef.current)
        timerRef.current = null
      }
    }
  }, [playing, seq.bpm, runStep])

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearInterval(timerRef.current)
      if (audioCtxRef.current) {
        void audioCtxRef.current.close()
      }
    }
  }, [])

  const togglePlay = () => {
    if (playing) {
      stopSequencer()
    } else {
      getContext()
      stepRef.current = 0
      runStep()
      setPlaying(true)
    }
  }

  const toggleStep = (track: TrackId, idx: number) => {
    setSeq((prev) => {
      const row = [...(prev.steps[track] ?? Array.from({ length: STEPS }, () => false))]
      row[idx] = !row[idx]
      return { ...prev, steps: { ...prev.steps, [track]: row } }
    })
  }

  const loadPreset = (preset: PresetId) => {
    const p = PRESETS[preset]
    setSeq((prev) => ({
      ...prev,
      bpm: p.bpm,
      steps: {
        kick: [...p.steps.kick],
        snare: [...p.steps.snare],
        hihat: [...p.steps.hihat],
        clap: [...p.steps.clap],
        bass: [...p.steps.bass],
        lead: [...p.steps.lead],
      },
    }))
    toast.success(`Loaded ${preset} groove`)
  }

  return (
    <WorkspaceFrame
      title="Music Studio"
      subtitle="Web Audio 16-step beatmaker & synth sequencer with 6 synthesized tracks, mixer controls, grooves, and live keyboard."
      actions={
        <>
          <StatusPill label={`${seq.bpm} BPM`} tone={playing ? 'success' : 'info'} />
          <Button size="sm" onClick={togglePlay}>
            {playing ? <Square className="size-3.5" /> : <Play className="size-3.5" />}
            {playing ? 'Stop' : 'Play'}
          </Button>
          {(['house', 'hiphop', 'synthwave', 'clear'] as const).map((preset) => (
            <Button
              key={preset}
              variant="outline"
              size="sm"
              onClick={() => loadPreset(preset)}
              className="capitalize"
            >
              {preset === 'hiphop' ? 'Hip-Hop' : preset}
            </Button>
          ))}
        </>
      }
    >
      {/* Tempo & Transport Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-4">
        <div className="flex flex-1 items-center gap-4">
          <Label htmlFor="bpm-slider" className="shrink-0">
            Tempo (BPM)
          </Label>
          <input
            id="bpm-slider"
            type="range"
            min={60}
            max={180}
            value={seq.bpm}
            onChange={(e) => setSeq((prev) => ({ ...prev, bpm: Number(e.target.value) }))}
            className="max-w-xs flex-1 accent-primary"
          />
          <span className="w-16 font-mono text-sm font-semibold">{seq.bpm} BPM</span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="mr-1 text-xs text-muted-foreground">Lead / Keyboard Wave:</span>
          {(['sawtooth', 'square', 'triangle', 'sine'] as const).map((w) => (
            <Button
              key={w}
              variant={synthWave === w ? 'default' : 'outline'}
              size="xs"
              onClick={() => setSynthWave(w)}
              className="capitalize"
            >
              {w}
            </Button>
          ))}
        </div>
      </div>

      {/* 16-Step Sequencer Grid */}
      <div className="overflow-x-auto rounded-xl border bg-card p-4">
        <div className="min-w-[780px] space-y-2">
          {/* Step Header Indicator */}
          <div className="grid grid-cols-[210px_1fr] items-center gap-3 pb-1">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Track / Mixer
            </span>
            <div className="grid grid-cols-16 gap-1">
              {Array.from({ length: STEPS }, (_, i) => (
                <div
                  key={i}
                  className={`flex h-5 items-center justify-center rounded text-[10px] font-mono ${
                    currentStep === i
                      ? 'bg-primary font-bold text-primary-foreground'
                      : i % 4 === 0
                        ? 'bg-muted font-semibold text-foreground'
                        : 'text-muted-foreground'
                  }`}
                >
                  {i + 1}
                </div>
              ))}
            </div>
          </div>

          {TRACKS.map((track) => {
            const isMuted = seq.muted[track.id]
            const isSolo = seq.solo[track.id]
            const vol = seq.volumes[track.id] ?? 0.75
            const row = seq.steps[track.id] ?? []

            return (
              <div
                key={track.id}
                className="grid grid-cols-[210px_1fr] items-center gap-3 rounded-lg border bg-muted/20 p-2"
              >
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-2">
                      <span className={`size-2.5 rounded-full ${track.color}`} />
                      <span className="text-xs font-semibold">{track.label}</span>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="xs"
                        variant={isMuted ? 'destructive' : 'outline'}
                        onClick={() =>
                          setSeq((prev) => ({
                            ...prev,
                            muted: { ...prev.muted, [track.id]: !prev.muted[track.id] },
                          }))
                        }
                        className="h-5 px-1.5 text-[10px]"
                        title="Mute"
                      >
                        M
                      </Button>
                      <Button
                        size="xs"
                        variant={isSolo ? 'default' : 'outline'}
                        onClick={() =>
                          setSeq((prev) => ({
                            ...prev,
                            solo: { ...prev.solo, [track.id]: !prev.solo[track.id] },
                          }))
                        }
                        className="h-5 px-1.5 text-[10px]"
                        title="Solo"
                      >
                        S
                      </Button>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Volume2 className="size-3 text-muted-foreground" />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(vol * 100)}
                      onChange={(e) =>
                        setSeq((prev) => ({
                          ...prev,
                          volumes: { ...prev.volumes, [track.id]: Number(e.target.value) / 100 },
                        }))
                      }
                      className="h-1.5 w-full accent-primary"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-16 gap-1">
                  {Array.from({ length: STEPS }, (_, idx) => {
                    const active = row[idx] ?? false
                    const isHead = currentStep === idx
                    const beatTint = Math.floor(idx / 4) % 2 === 0 ? 'bg-muted/70' : 'bg-muted/35'

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => toggleStep(track.id, idx)}
                        aria-label={`${track.label} step ${idx + 1}`}
                        className={`h-10 rounded-md border transition ${
                          active ? `${track.color} border-transparent shadow-xs` : `${beatTint} hover:bg-muted`
                        } ${isHead ? 'ring-2 ring-primary ring-offset-1 ring-offset-background' : ''}`}
                      />
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Playable 1-Octave Interactive Synth Keyboard */}
      <div className="space-y-3 rounded-xl border bg-card p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Music2 className="size-4 text-muted-foreground" />
            <span className="text-sm font-semibold">Interactive 1-Octave Synth Keyboard (C4 – C5)</span>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            {activeNote ? `Playing: ${activeNote}` : 'Click or tap keys to play'}
          </span>
        </div>

        <div className="grid grid-cols-13 gap-1">
          {OCTAVE_KEYS.map((key) => {
            const pressed = activeNote === key.note
            return (
              <button
                key={key.note}
                type="button"
                onPointerDown={() => playSynthKey(key)}
                className={`flex h-28 flex-col items-center justify-end rounded-b-lg border pb-2 text-xs font-mono font-medium transition active:translate-y-0.5 ${
                  key.isBlack
                    ? pressed
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-zinc-900 text-zinc-100 hover:bg-zinc-800'
                    : pressed
                      ? 'bg-primary/20 border-primary text-foreground'
                      : 'bg-white text-zinc-900 hover:bg-zinc-100 dark:bg-zinc-200'
                }`}
              >
                <span>{key.note}</span>
              </button>
            )
          })}
        </div>
      </div>
    </WorkspaceFrame>
  )
}
