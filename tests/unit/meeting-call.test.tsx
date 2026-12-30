import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMeetingCall } from '@/apps/collaboration/use-meeting-call'

interface FakeTransceiver {
  receiver: { track: { kind: string } }
  sender: { track: MediaStreamTrack | null; replaceTrack: (track: MediaStreamTrack | null) => Promise<void> }
  direction: string
}

class FakeRTCPeerConnection {
  static instances: FakeRTCPeerConnection[] = []
  signalingState = 'stable'
  connectionState = 'new'
  localDescription: RTCSessionDescriptionInit | null = null
  remoteDescription: RTCSessionDescriptionInit | null = null
  candidates: RTCIceCandidateInit[] = []
  transceivers: FakeTransceiver[] = []
  onicecandidate: ((event: RTCPeerConnectionIceEvent) => void) | null = null
  ontrack: ((event: RTCTrackEvent) => void) | null = null
  onconnectionstatechange: (() => void) | null = null

  constructor() {
    FakeRTCPeerConnection.instances.push(this)
  }

  private makeTransceiver(kind: string, direction: string): FakeTransceiver {
    return {
      receiver: { track: { kind } },
      sender: { track: null, replaceTrack: async (track) => { this.senderTrack = track } },
      direction,
    }
  }

  senderTrack: MediaStreamTrack | null = null

  addTransceiver(kind: string, init?: RTCRtpTransceiverInit) {
    const transceiver = this.makeTransceiver(kind, init?.direction ?? 'sendrecv')
    this.transceivers.push(transceiver)
    return transceiver
  }

  getTransceivers() {
    return this.transceivers
  }

  async createOffer() {
    return { type: 'offer', sdp: 'offer-sdp' }
  }

  async createAnswer() {
    return { type: 'answer', sdp: 'answer-sdp' }
  }

  async setLocalDescription(description: RTCSessionDescriptionInit) {
    this.localDescription = description
  }

  async setRemoteDescription(description: RTCSessionDescriptionInit) {
    this.remoteDescription = description
    if (description.type === 'offer' && this.transceivers.length === 0) {
      this.transceivers.push(this.makeTransceiver('audio', 'recvonly'))
      this.transceivers.push(this.makeTransceiver('video', 'recvonly'))
    }
  }

  async addIceCandidate(candidate: RTCIceCandidateInit) {
    this.candidates.push(candidate)
  }

  close() {
    this.connectionState = 'closed'
  }
}

describe('useMeetingCall', () => {
  beforeEach(() => {
    FakeRTCPeerConnection.instances = []
    vi.stubGlobal('RTCPeerConnection', FakeRTCPeerConnection)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('offers to peers that joined before us and answers offers from newer peers', async () => {
    const sendSignal = vi.fn()
    const { result, unmount } = renderHook(() =>
      useMeetingCall({
        roomId: 'room-1',
        myJoinId: 10,
        displayName: 'Me',
        localStream: null,
        screenStream: null,
        sendSignal,
      }),
    )

    act(() => {
      result.current.handleSignalEvent(4, { kind: 'join', from: 'peer-old', name: 'Old' })
    })
    await waitFor(() =>
      expect(sendSignal).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'offer', to: 'peer-old', name: 'Me' }),
      ),
    )
    expect(sendSignal).toHaveBeenCalledWith(
      expect.objectContaining({ from: result.current.peerId }),
    )

    sendSignal.mockClear()
    act(() => {
      result.current.handleSignalEvent(12, { kind: 'join', from: 'peer-new', name: 'New' })
    })
    expect(sendSignal).not.toHaveBeenCalled()

    act(() => {
      result.current.handleSignalEvent(13, {
        kind: 'offer',
        from: 'peer-new',
        to: result.current.peerId,
        name: 'New',
        sdp: { type: 'offer', sdp: 'remote-offer' },
      })
    })
    await waitFor(() =>
      expect(sendSignal).toHaveBeenCalledWith({
        kind: 'answer',
        from: result.current.peerId,
        to: 'peer-new',
        sdp: { type: 'answer', sdp: 'answer-sdp' },
      }),
    )

    unmount()
  })
})
