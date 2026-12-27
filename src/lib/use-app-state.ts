import { useCallback, useEffect, useRef, useState } from 'react'

const GUEST_KEY = 'pad:guest-id'

export function getGuestId(): string {
  try {
    let id = localStorage.getItem(GUEST_KEY)
    if (!id || !/^[a-zA-Z0-9_-]{8,64}$/.test(id)) {
      const rand =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().replace(/-/g, '')
          : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`
      id = `g_${rand}`
      localStorage.setItem(GUEST_KEY, id)
    }
    return id
  } catch {
    return 'g_anonymous_session'
  }
}

export function workspaceHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra)
  headers.set('X-Guest-Id', getGuestId())
  return headers
}

export interface UseAppStateMeta {
  saving: boolean
  synced: boolean
  reset: () => void
}

/**
 * Native Pad Suite persistence hook.
 * Reads immediately from localStorage for 0ms render, then syncs with our Hono + NeonDB
 * `/api/workspace/state` endpoint whenever available (Better Auth user or guest ID).
 */
export function useAppState<T>(
  appSlug: string,
  key: string,
  initialValue: T,
): [T, React.Dispatch<React.SetStateAction<T>>, UseAppStateMeta] {
  const storageKey = `pad-suite:${appSlug}:${key}`
  const initialRef = useRef(initialValue)

  const [state, setState] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw !== null) return JSON.parse(raw) as T
    } catch {
      // Fall back to initial value
    }
    return initialValue
  })

  const [saving, setSaving] = useState(false)
  const [synced, setSynced] = useState(false)
  const hydratedRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Hydrate newer cloud state from NeonDB if backend is configured
  useEffect(() => {
    let active = true
    const url = `/api/workspace/state?app=${encodeURIComponent(appSlug)}&key=${encodeURIComponent(key)}`
    fetch(url, { credentials: 'include', headers: workspaceHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { found?: boolean; value?: string } | null) => {
        if (!active) return
        hydratedRef.current = true
        if (data?.found && typeof data.value === 'string') {
          try {
            const parsed = JSON.parse(data.value) as T
            setState(parsed)
            localStorage.setItem(storageKey, data.value)
            setSynced(true)
          } catch {
            // Keep local state
          }
        }
      })
      .catch(() => {
        hydratedRef.current = true
      })
    return () => {
      active = false
    }
  }, [appSlug, key, storageKey])

  // Persist changes locally immediately + debounce sync to Hono/NeonDB
  useEffect(() => {
    let serialized: string
    try {
      serialized = JSON.stringify(state)
      localStorage.setItem(storageKey, serialized)
    } catch {
      return
    }

    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      setSaving(true)
      fetch('/api/workspace/state', {
        method: 'PUT',
        credentials: 'include',
        headers: workspaceHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ app: appSlug, key, value: serialized }),
      })
        .then((res) => {
          setSynced(res.ok)
        })
        .catch(() => {
          setSynced(false)
        })
        .finally(() => {
          setSaving(false)
        })
    }, 600)

    return () => clearTimeout(timerRef.current)
  }, [appSlug, key, state, storageKey])

  const reset = useCallback(() => {
    setState(initialRef.current)
    try {
      localStorage.removeItem(storageKey)
    } catch {
      // ignore
    }
  }, [storageKey])

  return [state, setState, { saving, synced, reset }]
}
