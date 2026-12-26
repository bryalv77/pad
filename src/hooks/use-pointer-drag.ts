import { useCallback, useRef, type PointerEvent as ReactPointerEvent } from 'react'

interface Options {
  /** Whether a press may turn into a drag. */
  canStart?: (event: ReactPointerEvent<HTMLElement>) => boolean
  /** A press that may turn into a drag went down. */
  onPress?: (event: ReactPointerEvent<HTMLElement>) => void
  /** The press moved further than a sloppy click and is now a drag. */
  onStart?: (event: ReactPointerEvent<HTMLElement>) => void
  onMove: (event: ReactPointerEvent<HTMLElement>) => void
  onEnd?: () => void
}

// A click is rarely pixel-perfect, so a few pixels of movement still count as a click.
const DRAG_THRESHOLD = 4

/** Turns press, move and release on a container into drag callbacks, capturing the pointer once the drag is real. */
export function usePointerDrag({ canStart, onPress, onStart, onMove, onEnd }: Options) {
  const drag = useRef<{ pointerId: number; x: number; y: number; active: boolean } | null>(null)

  const cancel = useCallback(() => {
    drag.current = null
  }, [])

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0 || drag.current || !canStart?.(event)) return
    drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, active: false }
    onPress?.(event)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    if (!current.active) {
      if (Math.hypot(event.clientX - current.x, event.clientY - current.y) < DRAG_THRESHOLD) return
      current.active = true
      event.currentTarget.setPointerCapture?.(event.pointerId)
      onStart?.(event)
    }
    onMove(event)
  }

  const onPointerEnd = (event: ReactPointerEvent<HTMLElement>) => {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    drag.current = null
    if (current.active) onEnd?.()
  }

  return { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd, cancel }
}
