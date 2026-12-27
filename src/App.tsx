import * as Sentry from '@sentry/react'
import { lazy, Suspense, useEffect } from 'react'
import { ThemeProvider } from 'next-themes'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from '@/components/auth/auth-context'
import { AuthDialog } from '@/components/auth/auth-dialog'
import Home from '@/pages/home'

const PadPage = lazy(() => import('@/pages/pad'))
const AppsPage = lazy(() => import('@/pages/apps'))
const AppHostPage = lazy(() => import('@/pages/app-host'))
const SentryRoutes = Sentry.wrapReactRouterRouting(Routes)

const SITE_TITLE = 'Pad — simple shared notepad'

/** Pad pages hold user content, so keep them out of search results and title them usefully. */
function DocumentMeta() {
  const { pathname } = useLocation()

  useEffect(() => {
    const isHome = pathname === '/'
    const isApps = pathname === '/apps'
    const isHostedApp = pathname.startsWith('/app/')
    const isPad = !isHome && !isApps && !isHostedApp
    if (!isHostedApp) {
      document.title = isApps
        ? 'Apps · Pad'
        : isPad
          ? `${decodeURIComponent(pathname.slice(1))} · Pad`
          : SITE_TITLE
    }

    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
    if (!robots) {
      robots = document.createElement('meta')
      robots.name = 'robots'
      document.head.appendChild(robots)
    }
    robots.content = isHome || isApps ? 'index, follow' : 'noindex, nofollow'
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
        <AuthProvider>
          <Sentry.ErrorBoundary fallback={<ErrorFallback />}>
            <BrowserRouter>
              <DocumentMeta />
              <Suspense fallback={null}>
                <SentryRoutes>
                  <Route path="/" element={<Home />} />
                  <Route path="/apps" element={<AppsPage />} />
                  <Route path="/app/:slug" element={<AppHostPage />} />
                  <Route path="/:id" element={<PadPage />} />
                </SentryRoutes>
              </Suspense>
              <AuthDialog />
            </BrowserRouter>
          </Sentry.ErrorBoundary>
          <Toaster position="bottom-center" />
        </AuthProvider>
      </TooltipProvider>
    </ThemeProvider>
  )
}
