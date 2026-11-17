/** Short anti-spam window between pad creations. Kept in sync with database.rules.json. */
export const COOLDOWN_MS = 3000

export type CreateResult =
  | { status: 'created' }
  | { status: 'taken' }
  | { status: 'limit' }
  | { status: 'slow'; waitMs: number }
  | { status: 'error'; code: string }

export const cooldownRemaining = (last: number | null, now: number = Date.now()): number => {
  if (last === null || last > now) return 0
  return Math.max(0, last + COOLDOWN_MS - now)
}

export function createErrorMessage(result: Exclude<CreateResult, { status: 'created' }>): string {
  switch (result.status) {
    case 'taken': return 'That pad name is already taken. Choose another, or open it.'
    case 'limit': return 'You can keep up to 20 pads at a time. Wait for some to expire.'
    case 'slow':
      return result.waitMs >= 1000
        ? `Creating pads too quickly — wait ${Math.ceil(result.waitMs / 1000)} seconds and try again.`
        : 'Wait a moment and try again.'
    case 'error':
      return `Couldn't create that pad (${result.code}). Try a different name or try again in a moment.`
  }
}
