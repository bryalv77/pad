import * as Sentry from '@sentry/react'
import { useTheme } from 'next-themes'
import { useEffect, useRef, useState } from 'react'

interface TurnstileApi {
  render(el: HTMLElement, options: Record<string, unknown>): string
  remove(id: string): void
}

let script: Promise<TurnstileApi> | undefined

const loadTurnstile = () =>
  (script ??= new Promise<TurnstileApi>((resolve, reject) => {
    const el = document.createElement('script')
    el.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    el.onload = () => resolve((window as unknown as { turnstile: TurnstileApi }).turnstile)
    el.onerror = () => {
      script = undefined
      el.remove()
      reject(new Error('Turnstile failed to load'))
    }
    document.head.append(el)
  }))

/** Cloudflare "I'm not a robot" check. Tokens are single-use: remount (change `key`) to get another. */
export function Turnstile({ onToken }: { onToken: (token: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const { resolvedTheme } = useTheme()

  useEffect(() => {
    let cancelled = false
    let remove = () => {}
    loadTurnstile()
      .then((api) => {
        if (cancelled) return
        const id = api.render(box.current!, {
          sitekey: import.meta.env.VITE_TURNSTILE_SITE_KEY,
          theme: resolvedTheme === 'dark' ? 'dark' : 'light',
          size: 'flexible',
          callback: (token: string) => {
            setFailed(false)
            onToken(token)
          },
          'expired-callback': () => onToken(''),
          'error-callback': (code?: string) => {
            Sentry.logger.warn('Turnstile widget error', { code: code ?? 'unknown' })
            onToken('')
            setFailed(true)
          },
        })
        remove = () => api.remove(id)
      })
      .catch((e) => {
        Sentry.logger.warn('Turnstile script failed to load')
        Sentry.captureException(e, { tags: { action: 'turnstile_load' } })
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
      remove()
      onToken('')
    }
  }, [onToken, resolvedTheme])

  return (
    <>
      <div ref={box} />
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          The robot check couldn’t load. Disable any content blocker for this site and reload.
        </p>
      )}
    </>
  )
}
