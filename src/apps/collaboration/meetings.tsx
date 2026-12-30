import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check,
  Copy,
  Download,
  FileText,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PhoneCall,
  Send,
  Users,
  Video,
  VideoOff,
} from 'lucide-react'
import { toast } from 'sonner'
import { MetricTile, StatusPill, WorkspaceFrame } from '@/apps/_shared/app-shell'
import { downloadTextFile, todayIso, uid } from '@/apps/_shared/export'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState, workspaceHeaders } from '@/lib/use-app-state'
import { cn } from '@/lib/utils'
import type { MeetingSignal } from './meeting-signal'
import { useMeetingCall } from './use-meeting-call'

interface ChatMessage {
  id: string
  sender: string
  text: string
  createdAt: string
}

interface RoomRecord {
  roomId: string
  title: string
  lastJoined: string
  notes: string
  messages: ChatMessage[]
}

interface MeetingsSettings {
  displayName: string
  recentRooms: RoomRecord[]
}

interface RemoteRoomResponse {
  exists?: boolean
  state?: {
    notes?: string
    title?: string
    updatedBy?: string
  } | null
  updatedAt?: number
  events?: Array<{
    id: number
    senderId: string
    type: string
    payload: {
      clientId?: string
      sender?: string
      text?: string
      createdAt?: string
    } & Record<string, unknown>
    createdAt: number
  }>
}

type SyncStatus = 'local' | 'synced' | 'connecting'
type SidebarTab = 'chat' | 'notes'

const INITIAL_SETTINGS: MeetingsSettings = {
  displayName: 'Alex Morgan',
  recentRooms: [
    {
      roomId: 'pad-weekly-sync',
      title: 'Weekly Product Sync',
      lastJoined: todayIso(),
      notes: '# Weekly Product Sync\n\n- Review Q2 roadmap priorities\n- Demo new collaboration suite\n- Action items & owners\n',
      messages: [
        {
          id: 'msg_seed_1',
          sender: 'Pad Bot',
          text: 'Welcome to Weekly Product Sync. Share the room code to invite teammates.',
          createdAt: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
        },
      ],
    },
  ],
}

function generateRoomCode(): string {
  const part = () => Math.random().toString(36).slice(2, 6)
  return `pad-${part()}-${part()}`
}

function sanitizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64)
}

function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`
}

function formatClock(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'U'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

function stopStream(stream: MediaStream | null): void {
  if (!stream) return
  for (const track of stream.getTracks()) {
    track.stop()
  }
}

async function postRoomEvent(
  roomId: string,
  type: string,
  payload: unknown,
): Promise<{ id: number; createdAt: number } | null> {
  try {
    const res = await fetch(
      `/api/workspace/rooms/meetings/${encodeURIComponent(roomId)}/events`,
      {
        method: 'POST',
        credentials: 'include',
        headers: workspaceHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ type, payload }),
      },
    )
    if (!res.ok) return null
    return (await res.json()) as { id: number; createdAt: number }
  } catch {
    return null
  }
}

function RemoteVideo({ stream, className }: { stream: MediaStream; className?: string }) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream
  }, [stream])
  return <video ref={videoRef} autoPlay playsInline className={className} />
}

export default function MeetingsApp() {
  const [settings, setSettings] = useAppState<MeetingsSettings>('meetings', 'settings', INITIAL_SETTINGS)
  const [joinInput, setJoinInput] = useState('')
  const [meetingTitle, setMeetingTitle] = useState('')
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null)
  const [myJoinId, setMyJoinId] = useState<number | null>(null)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local')
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('chat')
  const [chatDraft, setChatDraft] = useState('')
  const [copiedCode, setCopiedCode] = useState(false)

  // Media states
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null)
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null)
  const [audioMuted, setAudioMuted] = useState(false)
  const [videoEnabled, setVideoEnabled] = useState(false)
  const [mediaError, setMediaError] = useState<string | null>(null)
  const [notesSaving, setNotesSaving] = useState(false)

  const cameraStreamRef = useRef<MediaStream | null>(null)
  const screenStreamRef = useRef<MediaStream | null>(null)
  const mainVideoRef = useRef<HTMLVideoElement | null>(null)
  const pipVideoRef = useRef<HTMLVideoElement | null>(null)
  const lastEventIdRef = useRef(0)
  const chatEndRef = useRef<HTMLDivElement | null>(null)
  const activeRoomIdRef = useRef<string | null>(null)

  useEffect(() => {
    activeRoomIdRef.current = activeRoomId
  }, [activeRoomId])

  const activeRoom = activeRoomId
    ? settings.recentRooms.find((r) => r.roomId === activeRoomId) ?? null
    : null

  const sendSignal = useCallback(
    (signal: MeetingSignal) => {
      if (activeRoomId) void postRoomEvent(activeRoomId, 'signal', signal)
    },
    [activeRoomId],
  )
  const { peerId, remotePeers, handleSignalEvent } = useMeetingCall({
    roomId: activeRoomId,
    myJoinId,
    displayName: settings.displayName,
    localStream: cameraStream,
    screenStream,
    sendSignal,
  })

  const updateRoom = useCallback(
    (roomId: string, updater: (room: RoomRecord) => RoomRecord) => {
      setSettings((prev) => ({
        ...prev,
        recentRooms: prev.recentRooms.map((r) => (r.roomId === roomId ? updater(r) : r)),
      }))
    },
    [setSettings],
  )

  const attachStreams = useCallback(() => {
    const primary = screenStreamRef.current ?? cameraStreamRef.current
    const secondary = screenStreamRef.current ? cameraStreamRef.current : null

    if (mainVideoRef.current) {
      mainVideoRef.current.srcObject = primary
    }
    if (pipVideoRef.current) {
      pipVideoRef.current.srcObject = secondary
    }
  }, [])

  useEffect(() => {
    attachStreams()
  }, [cameraStream, screenStream, activeRoomId, attachStreams])

  // Cleanly stop all media tracks on unmount
  useEffect(() => {
    return () => {
      stopStream(cameraStreamRef.current)
      stopStream(screenStreamRef.current)
      cameraStreamRef.current = null
      screenStreamRef.current = null
    }
  }, [])

  // Live call timer
  useEffect(() => {
    if (!activeRoomId) return
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1)
    }, 1000)
    return () => clearInterval(timer)
  }, [activeRoomId])

  // Room backend polling when in a call
  useEffect(() => {
    if (!activeRoomId) return
    let cancelled = false

    const poll = async () => {
      try {
        const res = await fetch(
          `/api/workspace/rooms/meetings/${encodeURIComponent(activeRoomId)}?since=${lastEventIdRef.current}`,
          {
            credentials: 'include',
            headers: workspaceHeaders(),
          },
        )
        if (!res.ok) {
          if (!cancelled) setSyncStatus('local')
          return
        }
        const data = (await res.json()) as RemoteRoomResponse
        if (cancelled) return
        setSyncStatus('synced')

        const remoteEvents = data.events ?? []
        if (remoteEvents.length > 0) {
          const maxId = remoteEvents.reduce((acc, ev) => Math.max(acc, ev.id), lastEventIdRef.current)
          lastEventIdRef.current = maxId

          for (const ev of remoteEvents) {
            if (ev.type === 'signal') handleSignalEvent(ev.id, ev.payload)
          }

          const incomingMessages: ChatMessage[] = remoteEvents
            .filter((ev) => ev.type === 'chat' && typeof ev.payload?.text === 'string')
            .map((ev) => ({
              id: ev.payload.clientId ?? `remote_${ev.id}`,
              sender: ev.payload.sender ?? 'Participant',
              text: ev.payload.text ?? '',
              createdAt: ev.payload.createdAt ?? new Date(ev.createdAt).toISOString(),
            }))

          if (incomingMessages.length > 0) {
            updateRoom(activeRoomId, (room) => {
              const seen = new Set(room.messages.map((m) => m.id))
              const merged = [...room.messages]
              for (const msg of incomingMessages) {
                if (!seen.has(msg.id)) {
                  seen.add(msg.id)
                  merged.push(msg)
                }
              }
              return { ...room, messages: merged }
            })
          }
        }

        if (data.exists && data.state && typeof data.state.notes === 'string') {
          const remoteNotes = data.state.notes
          updateRoom(activeRoomId, (room) => {
            if (room.notes === remoteNotes || room.notes.length > 0) return room
            return { ...room, notes: remoteNotes }
          })
        }
      } catch {
        if (!cancelled) setSyncStatus('local')
      }
    }

    void poll()
    const interval = setInterval(() => {
      void poll()
    }, 600)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [activeRoomId, updateRoom, handleSignalEvent])

  // Auto-scroll chat to bottom when new messages arrive
  const messageCount = activeRoom?.messages.length ?? 0
  useEffect(() => {
    if (sidebarTab === 'chat' && messageCount > 0) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messageCount, sidebarTab])

  const startCameraAndMic = async (wantVideo: boolean): Promise<boolean> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMediaError('Camera and microphone APIs are unavailable in this browser context.')
      toast.error('Media devices unavailable')
      return false
    }

    try {
      setMediaError(null)
      const stream = await navigator.mediaDevices.getUserMedia({
        video: wantVideo,
        audio: true,
      })
      stopStream(cameraStreamRef.current)
      cameraStreamRef.current = stream
      setCameraStream(stream)
      setVideoEnabled(wantVideo && stream.getVideoTracks().length > 0)
      setAudioMuted(false)
      return true
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to access camera or microphone.'
      setMediaError(msg)
      toast.error('Could not access camera/mic — continuing in audio/video off mode')
      return false
    }
  }

  const toggleAudio = async () => {
    const stream = cameraStreamRef.current
    if (!stream || stream.getAudioTracks().length === 0) {
      await startCameraAndMic(videoEnabled)
      return
    }
    const nextMuted = !audioMuted
    for (const track of stream.getAudioTracks()) {
      track.enabled = !nextMuted
    }
    setAudioMuted(nextMuted)
    toast(nextMuted ? 'Microphone muted' : 'Microphone unmuted')
  }

  const toggleVideo = async () => {
    const stream = cameraStreamRef.current
    if (!stream || stream.getVideoTracks().length === 0) {
      await startCameraAndMic(true)
      return
    }
    const nextEnabled = !videoEnabled
    for (const track of stream.getVideoTracks()) {
      track.enabled = nextEnabled
    }
    setVideoEnabled(nextEnabled)
    toast(nextEnabled ? 'Camera turned on' : 'Camera turned off')
  }

  const toggleScreenShare = async () => {
    if (screenStreamRef.current) {
      stopStream(screenStreamRef.current)
      screenStreamRef.current = null
      setScreenStream(null)
      toast('Screen sharing stopped')
      return
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      toast.error('Screen sharing is not supported in this browser')
      return
    }

    try {
      const display = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      })
      screenStreamRef.current = display
      setScreenStream(display)
      const videoTrack = display.getVideoTracks()[0]
      if (videoTrack) {
        videoTrack.onended = () => {
          stopStream(screenStreamRef.current)
          screenStreamRef.current = null
          setScreenStream(null)
        }
      }
      toast.success('Screen sharing active')
    } catch {
      toast('Screen sharing cancelled')
    }
  }

  const enterRoom = async (rawCode: string, titleOverride?: string) => {
    const roomId = sanitizeRoomCode(rawCode)
    if (roomId.length < 3) {
      toast.error('Room code must be at least 3 characters')
      return
    }

    lastEventIdRef.current = 0
    setElapsedSeconds(0)
    setSyncStatus('connecting')

    setSettings((prev) => {
      const existing = prev.recentRooms.find((r) => r.roomId === roomId)
      const updatedRoom: RoomRecord = existing
        ? {
            ...existing,
            title: titleOverride?.trim() || existing.title,
            lastJoined: todayIso(),
          }
        : {
            roomId,
            title: titleOverride?.trim() || `Room ${roomId}`,
            lastJoined: todayIso(),
            notes: `# ${titleOverride?.trim() || `Meeting ${roomId}`}\nDate: ${todayIso()}\n\n## Agenda\n- \n\n## Action Items\n- \n`,
            messages: [
              {
                id: uid('sys'),
                sender: 'System',
                text: `${prev.displayName || 'You'} joined room ${roomId}.`,
                createdAt: new Date().toISOString(),
              },
            ],
          }

      const others = prev.recentRooms.filter((r) => r.roomId !== roomId)
      return {
        ...prev,
        recentRooms: [updatedRoom, ...others].slice(0, 12),
      }
    })

    setJoinInput('')
    setMeetingTitle('')

    if (!cameraStreamRef.current) {
      await startCameraAndMic(true)
    }

    const joinEvent = await postRoomEvent(roomId, 'signal', {
      kind: 'join',
      from: peerId,
      name: settings.displayName.trim() || 'Guest',
    })
    lastEventIdRef.current = 0
    setMyJoinId(joinEvent?.id ?? null)
    setActiveRoomId(roomId)
    if (!joinEvent) setSyncStatus('local')
  }

  const handleLeaveCall = () => {
    if (activeRoomId) {
      void postRoomEvent(activeRoomId, 'signal', { kind: 'leave', from: peerId })
    }
    stopStream(cameraStreamRef.current)
    stopStream(screenStreamRef.current)
    cameraStreamRef.current = null
    screenStreamRef.current = null
    setCameraStream(null)
    setScreenStream(null)
    setVideoEnabled(false)
    setAudioMuted(false)
    setMediaError(null)
    setMyJoinId(null)
    setActiveRoomId(null)
    setElapsedSeconds(0)
    toast('Left meeting')
  }

  useEffect(() => {
    return () => {
      if (activeRoomIdRef.current) {
        void postRoomEvent(activeRoomIdRef.current, 'signal', { kind: 'leave', from: peerId })
      }
    }
  }, [peerId])

  const handleCopyCode = async (roomId: string) => {
    try {
      await navigator.clipboard.writeText(roomId)
      setCopiedCode(true)
      toast.success(`Copied room code: ${roomId}`)
      setTimeout(() => setCopiedCode(false), 1800)
    } catch {
      toast.error('Clipboard unavailable')
    }
  }

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeRoomId) return
    const text = chatDraft.trim()
    if (!text) return

    const message: ChatMessage = {
      id: uid('mchat'),
      sender: settings.displayName.trim() || 'You',
      text,
      createdAt: new Date().toISOString(),
    }

    setChatDraft('')
    updateRoom(activeRoomId, (room) => ({
      ...room,
      messages: [...room.messages, message],
    }))

    try {
      const res = await fetch(
        `/api/workspace/rooms/meetings/${encodeURIComponent(activeRoomId)}/events`,
        {
          method: 'POST',
          credentials: 'include',
          headers: workspaceHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            type: 'chat',
            payload: {
              clientId: message.id,
              sender: message.sender,
              text: message.text,
              createdAt: message.createdAt,
            },
          }),
        },
      )
      if (res.ok) {
        setSyncStatus('synced')
      }
    } catch {
      setSyncStatus('local')
    }
  }

  const handleSyncNotes = async () => {
    if (!activeRoom) return
    setNotesSaving(true)
    try {
      const res = await fetch(
        `/api/workspace/rooms/meetings/${encodeURIComponent(activeRoom.roomId)}`,
        {
          method: 'PUT',
          credentials: 'include',
          headers: workspaceHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            kind: 'meeting',
            state: {
              title: activeRoom.title,
              notes: activeRoom.notes,
              updatedBy: settings.displayName || 'You',
            },
          }),
        },
      )
      if (res.ok) {
        setSyncStatus('synced')
        toast.success('Shared meeting notes synced to room')
      } else {
        setSyncStatus('local')
        toast('Saved locally (room backend offline)')
      }
    } catch {
      setSyncStatus('local')
      toast('Saved locally (room backend offline)')
    } finally {
      setNotesSaving(false)
    }
  }

  const handleExportNotes = () => {
    if (!activeRoom) return
    downloadTextFile(`${activeRoom.roomId}-notes.md`, activeRoom.notes, 'text/markdown;charset=utf-8')
    toast.success('Meeting notes exported')
  }

  // Lobby view when not inside an active room
  if (!activeRoomId || !activeRoom) {
    return (
      <WorkspaceFrame
        title="Meetings"
        actions={
          <Button onClick={() => void enterRoom(generateRoomCode(), meetingTitle || 'Instant Meeting')}>
            <Video className="size-4" />
            New Instant Meeting
          </Button>
        }
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricTile label="Saved Rooms" value={settings.recentRooms.length} sub="Quick rejoin anytime" />
          <MetricTile
            label="Camera Preview"
            value={videoEnabled ? 'Ready' : 'Off'}
            tone={videoEnabled ? 'positive' : 'default'}
            sub="WebRTC local device check"
          />
          <MetricTile
            label="Display Name"
            value={settings.displayName || 'Guest'}
            sub="Shown in call & chat"
          />
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Start / Join + Device Preview */}
          <div className="flex flex-col gap-5 lg:col-span-7">
            <Card>
              <CardHeader>
                <CardTitle>Start or Join a Room</CardTitle>
                <CardDescription>
                  Syncs chat &amp; notes with your workspace room when connected, or runs seamlessly in local mode.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="meeting-display-name">Your Display Name</Label>
                    <Input
                      id="meeting-display-name"
                      value={settings.displayName}
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, displayName: e.target.value }))
                      }
                      placeholder="Your name"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="meeting-title">Meeting Title (optional)</Label>
                    <Input
                      id="meeting-title"
                      value={meetingTitle}
                      onChange={(e) => setMeetingTitle(e.target.value)}
                      placeholder="Design Critique"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-end gap-2 border-t pt-4">
                  <div className="min-w-[200px] flex-1 space-y-1.5">
                    <Label htmlFor="room-code-input">Join Existing Room Code</Label>
                    <Input
                      id="room-code-input"
                      value={joinInput}
                      onChange={(e) => setJoinInput(e.target.value)}
                      placeholder="e.g. pad-weekly-sync"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && joinInput.trim()) {
                          void enterRoom(joinInput)
                        }
                      }}
                    />
                  </div>
                  <Button
                    variant="outline"
                    disabled={sanitizeRoomCode(joinInput).length < 3}
                    onClick={() => void enterRoom(joinInput)}
                  >
                    <PhoneCall className="size-4" />
                    Join Room
                  </Button>
                  <Button onClick={() => void enterRoom(generateRoomCode(), meetingTitle || 'New Meeting')}>
                    <Video className="size-4" />
                    Create Room
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Pre-call Camera &amp; Mic Check</CardTitle>
                  <CardDescription>Verify your camera and microphone before entering</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => void toggleAudio()}>
                    {audioMuted ? <MicOff className="size-4 text-destructive" /> : <Mic className="size-4" />}
                    {audioMuted ? 'Unmute' : 'Mute'}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => void toggleVideo()}>
                    {videoEnabled ? <Video className="size-4" /> : <VideoOff className="size-4" />}
                    {videoEnabled ? 'Stop Cam' : 'Test Cam'}
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border bg-zinc-950 text-zinc-100">
                  <video
                    ref={mainVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className={cn(
                      'size-full object-cover -scale-x-100',
                      (!cameraStream || !videoEnabled) && 'hidden',
                    )}
                  />
                  {(!cameraStream || !videoEnabled) && (
                    <div className="flex flex-col items-center gap-3 p-6 text-center">
                      <div className="flex size-16 items-center justify-center rounded-full bg-zinc-800 text-lg font-semibold">
                        {initialsOf(settings.displayName)}
                      </div>
                      <p className="text-sm text-zinc-400">
                        {mediaError ?? 'Click "Test Cam" to preview your video before joining'}
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right: Recent Rooms */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Recent Rooms</CardTitle>
              <CardDescription>Rejoin previous sessions and access their saved notes</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5">
              {settings.recentRooms.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No recent rooms yet. Create one to get started.
                </p>
              ) : (
                settings.recentRooms.map((room) => (
                  <div
                    key={room.roomId}
                    className="flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{room.title}</p>
                      <p className="truncate font-mono text-xs text-muted-foreground">
                        {room.roomId}, {room.messages.length} msgs, {room.lastJoined}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="Copy room code"
                        onClick={() => void handleCopyCode(room.roomId)}
                      >
                        <Copy className="size-3.5" />
                      </Button>
                      <Button size="sm" onClick={() => void enterRoom(room.roomId)}>
                        Join
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </WorkspaceFrame>
    )
  }

  // Active meeting stage
  return (
    <WorkspaceFrame
      title={activeRoom.title}
      actions={
        <>
          <StatusPill
            label={
              syncStatus === 'synced'
                ? 'Room Synced'
                : syncStatus === 'connecting'
                  ? 'Connecting...'
                  : 'Local Mode'
            }
            tone={syncStatus === 'synced' ? 'success' : syncStatus === 'connecting' ? 'info' : 'neutral'}
          />
          <StatusPill label={formatDuration(elapsedSeconds)} tone="info" />
          <Button variant="outline" size="sm" onClick={() => void handleCopyCode(activeRoom.roomId)}>
            {copiedCode ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
            Copy Code
          </Button>
          <Button variant="destructive" size="sm" onClick={handleLeaveCall}>
            <LogOut className="size-3.5" />
            Leave
          </Button>
        </>
      }
    >
      <div className="grid min-h-[540px] flex-1 gap-4 lg:grid-cols-12">
        {/* Video Stage + Controls */}
        <div className="flex flex-col gap-3 lg:col-span-8">
          <div className="relative flex flex-1 min-h-[360px] flex-col overflow-hidden rounded-2xl border bg-zinc-950 p-2 text-zinc-100">
            <div className={cn('grid min-h-0 flex-1 gap-2', remotePeers.length > 0 && 'sm:grid-cols-2')}>
              <div className="relative flex min-h-[240px] items-center justify-center overflow-hidden rounded-xl bg-black">
                <video
                  ref={mainVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={cn(
                    'size-full object-contain',
                    !screenStream && 'object-cover -scale-x-100',
                    !screenStream && (!cameraStream || !videoEnabled) && 'hidden',
                  )}
                />

                {!screenStream && (!cameraStream || !videoEnabled) && (
                  <div className="flex flex-col items-center gap-3 p-6 text-center">
                    <div className="flex size-24 items-center justify-center rounded-full bg-zinc-800 text-2xl font-semibold ring-2 ring-zinc-700">
                      {initialsOf(settings.displayName)}
                    </div>
                    <div>
                      <p className="text-base font-medium">{settings.displayName || 'You'}</p>
                      <p className="mt-1 max-w-sm text-xs text-zinc-400">
                        {mediaError ?? 'Camera is currently off. Click Camera below to enable video.'}
                      </p>
                    </div>
                  </div>
                )}

                {/* Screen Share Picture-in-Picture self camera */}
                {screenStream && cameraStream && videoEnabled && (
                  <div className="absolute right-3 bottom-3 h-28 w-44 overflow-hidden rounded-xl border border-white/20 bg-zinc-900 shadow-lg">
                    <video
                      ref={pipVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="size-full object-cover -scale-x-100"
                    />
                  </div>
                )}

                {/* Top badges */}
                <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium backdrop-blur-xs">
                    <span className="size-2 rounded-full bg-emerald-400" />
                    {settings.displayName || 'You'} {audioMuted && '(Muted)'}
                  </span>
                  {screenStream && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600/90 px-2.5 py-1 text-xs font-medium text-white">
                      <Monitor className="size-3" />
                      Presenting Screen
                    </span>
                  )}
                </div>
              </div>

              {remotePeers.map((remote) => (
                <div
                  key={remote.peerId}
                  className="relative flex min-h-[200px] items-center justify-center overflow-hidden rounded-xl bg-black"
                >
                  <RemoteVideo stream={remote.stream} className="size-full object-cover" />
                  <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium backdrop-blur-xs">
                    <span className="size-2 rounded-full bg-emerald-400" />
                    {remote.name}
                  </span>
                </div>
              ))}
            </div>

            <div className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium backdrop-blur-xs">
              <Users className="size-3.5" />
              {remotePeers.length + 1} active
            </div>
          </div>

          {/* Call Control Bar */}
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border bg-card p-3">
            <Button
              variant={audioMuted ? 'destructive' : 'outline'}
              onClick={() => void toggleAudio()}
            >
              {audioMuted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
              {audioMuted ? 'Unmute Mic' : 'Mute Mic'}
            </Button>
            <Button
              variant={videoEnabled ? 'outline' : 'secondary'}
              onClick={() => void toggleVideo()}
            >
              {videoEnabled ? <Video className="size-4" /> : <VideoOff className="size-4" />}
              {videoEnabled ? 'Stop Video' : 'Start Video'}
            </Button>
            <Button
              variant={screenStream ? 'default' : 'outline'}
              onClick={() => void toggleScreenShare()}
            >
              {screenStream ? <MonitorOff className="size-4" /> : <Monitor className="size-4" />}
              {screenStream ? 'Stop Sharing' : 'Share Screen'}
            </Button>
            <Button variant="destructive" onClick={handleLeaveCall}>
              <LogOut className="size-4" />
              End Call
            </Button>
          </div>
        </div>

        {/* Right Sidebar: Chat & Shared Notes */}
        <Card className="flex min-h-[420px] flex-col lg:col-span-4">
          <div className="flex items-center gap-1 border-b px-3 pb-3">
            <Button
              variant={sidebarTab === 'chat' ? 'secondary' : 'ghost'}
              size="sm"
              className="flex-1"
              onClick={() => setSidebarTab('chat')}
            >
              <MessageSquare className="size-3.5" />
              Chat ({activeRoom.messages.length})
            </Button>
            <Button
              variant={sidebarTab === 'notes' ? 'secondary' : 'ghost'}
              size="sm"
              className="flex-1"
              onClick={() => setSidebarTab('notes')}
            >
              <FileText className="size-3.5" />
              Shared Notes
            </Button>
          </div>

          {sidebarTab === 'chat' ? (
            <div className="flex flex-1 flex-col overflow-hidden px-3">
              <div className="flex-1 space-y-2.5 overflow-y-auto py-3 pr-1">
                {activeRoom.messages.map((msg) => {
                  const isMine = msg.sender === (settings.displayName.trim() || 'You')
                  return (
                    <div
                      key={msg.id}
                      className={cn(
                        'flex flex-col gap-0.5 rounded-lg p-2.5 text-sm',
                        isMine ? 'ml-6 bg-primary/10' : 'mr-6 bg-muted/60',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{msg.sender}</span>
                        <span>{formatClock(msg.createdAt)}</span>
                      </div>
                      <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                    </div>
                  )
                })}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={(e) => void handleSendChat(e)} className="flex items-center gap-2 border-t pt-3">
                <Input
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder="Send a message to the room..."
                />
                <Button type="submit" size="icon" disabled={!chatDraft.trim()} aria-label="Send message">
                  <Send className="size-4" />
                </Button>
              </form>
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-3 px-3">
              <textarea
                value={activeRoom.notes}
                onChange={(e) =>
                  updateRoom(activeRoom.roomId, (room) => ({ ...room, notes: e.target.value }))
                }
                placeholder="Capture decisions, agenda, and action items..."
                className="min-h-[300px] flex-1 resize-none rounded-lg border bg-background p-3 font-mono text-xs leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
              <div className="flex items-center justify-between gap-2">
                <Button variant="outline" size="sm" onClick={handleExportNotes}>
                  <Download className="size-3.5" />
                  Export .md
                </Button>
                <Button size="sm" disabled={notesSaving} onClick={() => void handleSyncNotes()}>
                  {notesSaving ? 'Syncing...' : 'Sync Notes'}
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </WorkspaceFrame>
  )
}
