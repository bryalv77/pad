import { describe, expect, it } from 'vitest'
import { COOLDOWN_MS, cooldownRemaining, createErrorMessage } from '@/lib/cooldown'

describe('creation cooldown', () => {
  it('has a short, user-friendly window', () => {
    expect(COOLDOWN_MS).toBeLessThanOrEqual(3000)
  })

  it('computes the remaining wait', () => {
    expect(cooldownRemaining(null, 10_000)).toBe(0)
    expect(cooldownRemaining(9_000, 10_000)).toBe(2000)
    expect(cooldownRemaining(7_000, 10_000)).toBe(0)
    expect(cooldownRemaining(10_500, 10_000)).toBe(0)
  })

  it('must be given server time when the device clock is skewed', () => {
    const last = 9_000
    const serverNow = 10_000
    const skewedDeviceNow = 20_000
    expect(cooldownRemaining(last, skewedDeviceNow)).toBe(0)
    expect(cooldownRemaining(last, serverNow)).toBe(2000)
  })

  it('tells the user how long to wait', () => {
    expect(createErrorMessage({ status: 'slow', waitMs: 2000 })).toMatch(/2 seconds/)
    expect(createErrorMessage({ status: 'slow', waitMs: 500 })).toMatch(/a moment/)
    expect(createErrorMessage({ status: 'taken' })).toMatch(/already taken/)
  })

  it('reports a non-cooldown rejection with its real code', () => {
    expect(createErrorMessage({ status: 'error', code: 'permission-denied' })).toMatch(/permission-denied/)
    expect(createErrorMessage({ status: 'error', code: 'unknown' })).toMatch(/different name/)
  })
})
