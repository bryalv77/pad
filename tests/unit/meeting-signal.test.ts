import { describe, expect, it } from 'vitest'
import { parseMeetingSignal } from '@/apps/collaboration/meeting-signal'

describe('parseMeetingSignal', () => {
  it('parses join, leave, offer, answer and ice payloads', () => {
    expect(parseMeetingSignal({ kind: 'join', from: 'p1', name: ' Alice ' })).toEqual({
      kind: 'join',
      from: 'p1',
      name: 'Alice',
    })
    expect(parseMeetingSignal({ kind: 'leave', from: 'p1' })).toEqual({ kind: 'leave', from: 'p1' })
    expect(
      parseMeetingSignal({
        kind: 'offer',
        from: 'p1',
        to: 'p2',
        name: 'Alice',
        sdp: { type: 'offer', sdp: 'v=0' },
      }),
    ).toEqual({
      kind: 'offer',
      from: 'p1',
      to: 'p2',
      name: 'Alice',
      sdp: { type: 'offer', sdp: 'v=0' },
    })
    expect(
      parseMeetingSignal({
        kind: 'answer',
        from: 'p2',
        to: 'p1',
        sdp: { type: 'answer', sdp: 'v=0' },
      }),
    ).toEqual({
      kind: 'answer',
      from: 'p2',
      to: 'p1',
      sdp: { type: 'answer', sdp: 'v=0' },
    })
    expect(
      parseMeetingSignal({
        kind: 'ice',
        from: 'p1',
        to: 'p2',
        candidate: { candidate: 'candidate:1', sdpMid: '0' },
      }),
    ).toEqual({
      kind: 'ice',
      from: 'p1',
      to: 'p2',
      candidate: { candidate: 'candidate:1', sdpMid: '0' },
    })
  })

  it('rejects malformed or unknown payloads', () => {
    expect(parseMeetingSignal(null)).toBeNull()
    expect(parseMeetingSignal({ kind: 'join' })).toBeNull()
    expect(parseMeetingSignal({ kind: 'offer', from: 'p1', to: 'p2', sdp: 'bad' })).toBeNull()
    expect(parseMeetingSignal({ kind: 'ice', from: 'p1', to: 'p2', candidate: {} })).toBeNull()
    expect(parseMeetingSignal({ kind: 'nope', from: 'p1' })).toBeNull()
  })
})
