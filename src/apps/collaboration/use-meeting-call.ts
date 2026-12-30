import { useCallback, useEffect, useRef, useState } from 'react'
import { parseMeetingSignal, type MeetingSignal } from './meeting-signal'

export interface RemoteParticipant {
  peerId: string
  name: string
  stream: MediaStream
}

interface PeerState {
  pc: RTCPeerConnection
  name: string
  stream: MediaStream | null
  pendingCandidates: RTCIceCandidateInit[]
  timeout: ReturnType<typeof setTimeout> | null
}

interface Options {
  roomId: string | null
  myJoinId: number | null
  displayName: string
  localStream: MediaStream | null
  screenStream: MediaStream | null
  sendSignal: (signal: MeetingSignal) => void
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
]

function createPeerId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14)
  return `peer-${rand}`
}

/** WebRTC mesh for one meeting room, signaled through the room's `signal` events. */
export function useMeetingCall({
  roomId,
  myJoinId,
  displayName,
  localStream,
  screenStream,
  sendSignal,
}: Options) {
  const [remotePeers, setRemotePeers] = useState<RemoteParticipant[]>([])
  const [peerId] = useState(createPeerId)
  const peersRef = useRef(new Map<string, PeerState>())
  const orphanCandidatesRef = useRef(new Map<string, RTCIceCandidateInit[]>())
  const localStreamRef = useRef(localStream)
  const screenStreamRef = useRef(screenStream)
  const displayNameRef = useRef(displayName)
  const myJoinIdRef = useRef(myJoinId)
  const sendSignalRef = useRef(sendSignal)

  useEffect(() => {
    localStreamRef.current = localStream
    screenStreamRef.current = screenStream
    displayNameRef.current = displayName
    myJoinIdRef.current = myJoinId
    sendSignalRef.current = sendSignal
  }, [localStream, screenStream, displayName, myJoinId, sendSignal])

  const publish = useCallback(() => {
    const next: RemoteParticipant[] = []
    for (const [peerId, peer] of peersRef.current) {
      if (peer.stream && peer.stream.getTracks().length > 0) {
        next.push({ peerId, name: peer.name, stream: new MediaStream(peer.stream.getTracks()) })
      }
    }
    setRemotePeers(next)
  }, [])

  const closePeer = useCallback(
    (peerId: string) => {
      const peer = peersRef.current.get(peerId)
      if (!peer) return
      peersRef.current.delete(peerId)
      if (peer.timeout) clearTimeout(peer.timeout)
      peer.pc.onicecandidate = null
      peer.pc.ontrack = null
      peer.pc.onconnectionstatechange = null
      try {
        peer.pc.close()
      } catch {
        // ignore
      }
      publish()
    },
    [publish],
  )

  const closeAll = useCallback(() => {
    for (const peerId of [...peersRef.current.keys()]) closePeer(peerId)
    orphanCandidatesRef.current.clear()
    setRemotePeers([])
  }, [closePeer])

  const syncPeerTracks = useCallback((pc: RTCPeerConnection, forceSendRecv = false) => {
    const local = localStreamRef.current
    const screen = screenStreamRef.current
    const audio = local?.getAudioTracks()[0] ?? null
    const video = screen?.getVideoTracks()[0] ?? local?.getVideoTracks()[0] ?? null
    for (const transceiver of pc.getTransceivers()) {
      if (forceSendRecv && transceiver.direction !== 'sendrecv') {
        transceiver.direction = 'sendrecv'
      }
      const kind = transceiver.receiver.track.kind
      const next = kind === 'audio' ? audio : kind === 'video' ? video : null
      if (transceiver.sender.track !== next) {
        void transceiver.sender.replaceTrack(next).catch(() => undefined)
      }
    }
  }, [])

  const createPeer = useCallback(
    (remoteId: string, name: string): PeerState => {
      if (peersRef.current.has(remoteId)) closePeer(remoteId)
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })
      const peer: PeerState = {
        pc,
        name,
        stream: null,
        pendingCandidates: [],
        timeout: null,
      }
      peer.timeout = setTimeout(() => {
        const current = peersRef.current.get(remoteId)
        if (current && current.pc.connectionState !== 'connected') closePeer(remoteId)
      }, 15_000)
      pc.onicecandidate = (event) => {
        if (!event.candidate) return
        sendSignalRef.current({
          kind: 'ice',
          from: peerId,
          to: remoteId,
          candidate: event.candidate.toJSON(),
        })
      }
      pc.ontrack = (event) => {
        const stream = peer.stream ?? new MediaStream()
        if (!stream.getTracks().some((track) => track.id === event.track.id)) {
          stream.addTrack(event.track)
        }
        peer.stream = stream
        event.track.addEventListener('ended', () => {
          peer.stream?.removeTrack(event.track)
          publish()
        })
        publish()
      }
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          if (peer.timeout) {
            clearTimeout(peer.timeout)
            peer.timeout = null
          }
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          closePeer(remoteId)
        }
      }
      peersRef.current.set(remoteId, peer)
      return peer
    },
    [closePeer, peerId, publish],
  )

  const flushCandidates = useCallback(async (peer: PeerState, queued: RTCIceCandidateInit[]) => {
    for (const candidate of queued) {
      try {
        await peer.pc.addIceCandidate(candidate)
      } catch {
        // ignore stale candidates
      }
    }
  }, [])

  const startOffer = useCallback(
    async (remoteId: string, name: string) => {
      if (peersRef.current.has(remoteId)) return
      const peer = createPeer(remoteId, name)
      peer.pc.addTransceiver('audio', { direction: 'sendrecv' })
      peer.pc.addTransceiver('video', { direction: 'sendrecv' })
      syncPeerTracks(peer.pc)
      try {
        const offer = await peer.pc.createOffer()
        await peer.pc.setLocalDescription(offer)
        if (!peer.pc.localDescription) throw new Error('Missing local description')
        sendSignalRef.current({
          kind: 'offer',
          from: peerId,
          to: remoteId,
          name: displayNameRef.current.trim() || 'Guest',
          sdp: peer.pc.localDescription,
        })
      } catch {
        closePeer(remoteId)
      }
    },
    [closePeer, createPeer, peerId, syncPeerTracks],
  )

  const acceptOffer = useCallback(
    async (from: string, name: string, sdp: RTCSessionDescriptionInit) => {
      const peer = createPeer(from, name)
      try {
        await peer.pc.setRemoteDescription(sdp)
        syncPeerTracks(peer.pc, true)
        const orphaned = orphanCandidatesRef.current.get(from) ?? []
        orphanCandidatesRef.current.delete(from)
        const pending = [...orphaned, ...peer.pendingCandidates]
        peer.pendingCandidates = []
        await flushCandidates(peer, pending)
        const answer = await peer.pc.createAnswer()
        await peer.pc.setLocalDescription(answer)
        if (!peer.pc.localDescription) throw new Error('Missing local description')
        sendSignalRef.current({
          kind: 'answer',
          from: peerId,
          to: from,
          sdp: peer.pc.localDescription,
        })
      } catch {
        closePeer(from)
      }
    },
    [closePeer, createPeer, flushCandidates, peerId, syncPeerTracks],
  )

  const acceptAnswer = useCallback(
    async (from: string, sdp: RTCSessionDescriptionInit) => {
      const peer = peersRef.current.get(from)
      if (!peer) return
      try {
        await peer.pc.setRemoteDescription(sdp)
        const queued = peer.pendingCandidates
        peer.pendingCandidates = []
        await flushCandidates(peer, queued)
      } catch {
        closePeer(from)
      }
    },
    [closePeer, flushCandidates],
  )

  const handleSignalEvent = useCallback(
    (eventId: number, payload: unknown) => {
      const myJoin = myJoinIdRef.current
      if (myJoin == null) return
      const signal = parseMeetingSignal(payload)
      if (!signal || signal.from === peerId) return

      if (signal.kind === 'join') {
        if (eventId < myJoin) void startOffer(signal.from, signal.name)
        return
      }
      if (signal.kind === 'leave') {
        closePeer(signal.from)
        return
      }
      if (signal.to !== peerId) return

      if (signal.kind === 'offer') {
        void acceptOffer(signal.from, signal.name, signal.sdp)
      } else if (signal.kind === 'answer') {
        void acceptAnswer(signal.from, signal.sdp)
      } else if (signal.kind === 'ice') {
        const peer = peersRef.current.get(signal.from)
        if (peer?.pc.remoteDescription) {
          void peer.pc.addIceCandidate(signal.candidate).catch(() => undefined)
        } else if (peer) {
          peer.pendingCandidates.push(signal.candidate)
        } else {
          const list = orphanCandidatesRef.current.get(signal.from) ?? []
          list.push(signal.candidate)
          orphanCandidatesRef.current.set(signal.from, list)
        }
      }
    },
    [acceptAnswer, acceptOffer, closePeer, peerId, startOffer],
  )

  useEffect(() => {
    for (const peer of peersRef.current.values()) syncPeerTracks(peer.pc)
  }, [localStream, screenStream, syncPeerTracks])

  useEffect(() => {
    return () => {
      closeAll()
    }
  }, [roomId, closeAll])

  return { peerId, remotePeers, handleSignalEvent }
}
