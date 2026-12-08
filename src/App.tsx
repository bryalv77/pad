import * as Sentry from '@sentry/react'
import { lazy, Suspense, useEffect } from 'react'
import { ThemeProvider } from 'next-themes'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import Home from '@/pages/home'

const PadPage = lazy(() => import('@/pages/pad'))
const SentryRoutes = Sentry.wrapReactRouterRouting(Routes)

const SITE_TITLE = 'Pad — simple shared notepad'

/** Pad pages hold user content, so keep them out of search results and title them usefully. */
function DocumentMeta() {
  const { pathname } = useLocation()

  useEffect(() => {
    const isPad = pathname !== '/'
    document.title = isPad ? `${decodeURIComponent(pathname.slice(1))} · Pad` : SITE_TITLE

    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
    if (!robots) {
      robots = document.createElement('meta')
      robots.name = 'robots'
      document.head.appendChild(robots)
    }
    robots.content = isPad ? 'noindex, nofollow' : 'index, follow'
  }, [pathname])

  return null
}

function ErrorFallback() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-3 p-4 text-center">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        An unexpected error occurred. Reload the page to try again.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="rounded-md border px-4 py-2 text-sm font-medium hover:bg-accent"
      >
        Reload
      </button>
    </main>
  )
}

export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <TooltipProvider>
        <Sentry.ErrorBoundary fallback={<ErrorFallback />}>
          <BrowserRouter>
            <DocumentMeta />
            <Suspense fallback={null}>
              <SentryRoutes>
                <Route path="/" element={<Home />} />
                <Route path="/:id" element={<PadPage />} />
              </SentryRoutes>
            </Suspense>
          </BrowserRouter>
        </Sentry.ErrorBoundary>
        <Toaster position="bottom-center" />
      </TooltipProvider>
    </ThemeProvider>
  )
}
