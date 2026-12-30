export type MeetingSignal =
  | { kind: 'join'; from: string; name: string }
  | { kind: 'leave'; from: string }
  | {
      kind: 'offer'
      from: string
      to: string
      name: string
      sdp: RTCSessionDescriptionInit
    }
  | { kind: 'answer'; from: string; to: string; sdp: RTCSessionDescriptionInit }
  | { kind: 'ice'; from: string; to: string; candidate: RTCIceCandidateInit }

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object'
}

function isSdp(value: unknown): value is RTCSessionDescriptionInit {
  return isRecord(value) && typeof value.type === 'string' && typeof value.sdp === 'string'
}

function isCandidate(value: unknown): value is RTCIceCandidateInit {
  return isRecord(value) && typeof value.candidate === 'string'
}

export function parseMeetingSignal(value: unknown): MeetingSignal | null {
  if (!isRecord(value)) return null
  const { kind, from } = value
  if (typeof kind !== 'string' || typeof from !== 'string' || !from) return null

  if (kind === 'join') {
    const name = typeof value.name === 'string' && value.name.trim() ? value.name.trim().slice(0, 80) : 'Guest'
    return { kind, from, name }
  }
  if (kind === 'leave') return { kind, from }

  const to = typeof value.to === 'string' ? value.to : ''
  if (!to) return null

  if (kind === 'offer') {
    if (!isSdp(value.sdp)) return null
    const name = typeof value.name === 'string' && value.name.trim() ? value.name.trim().slice(0, 80) : 'Guest'
    return { kind, from, to, name, sdp: value.sdp }
  }
  if (kind === 'answer') {
    if (!isSdp(value.sdp)) return null
    return { kind, from, to, sdp: value.sdp }
  }
  if (kind === 'ice') {
    if (!isCandidate(value.candidate)) return null
    return { kind, from, to, candidate: value.candidate }
  }
  return null
}
