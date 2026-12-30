import * as Sentry from '@sentry/react'
import { ArrowLeft, LayoutGrid, Loader2, Lock } from 'lucide-react'
import { Suspense, useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { APP_REGISTRY } from '@/apps/registry'
import { useAuth } from '@/components/auth/use-auth'
import { Header } from '@/components/header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { appRequiresAuth, getSuiteApp, type SuiteApp } from '@/lib/everything-catalog'

function AppErrorFallback({ name }: { name: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <h2 className="text-lg font-semibold">Something went wrong in {name}</h2>
      <p className="max-w-sm text-sm text-muted-foreground">
        Reload the page to recover your workspace. Your saved data remains intact.
      </p>
      <Button type="button" variant="outline" onClick={() => window.location.reload()}>
        Reload
      </Button>
    </div>
  )
}

function SignInRequired({ app }: { app: SuiteApp }) {
  const { openAuthDialog } = useAuth()
  const Icon = app.icon

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <Header />
      <main className="flex flex-1 items-center justify-center p-4">
        <Card className="w-full max-w-md text-center">
          <CardHeader className="items-center">
            <span className={`mx-auto flex size-11 items-center justify-center rounded-lg border ${app.accent}`}>
              <Icon className="size-5" />
            </span>
            <CardTitle className="flex items-center justify-center gap-2 text-xl">
              <Lock className="size-4" aria-hidden="true" />
              Sign in to use {app.name}
            </CardTitle>
            <CardDescription>
              {app.name} requires an account. Sign in or create one to continue.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Button type="button" onClick={() => openAuthDialog('signin')}>
              Sign in
            </Button>
            <Button type="button" variant="outline" onClick={() => openAuthDialog('signup')}>
              Create account
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}

export default function AppHostPage() {
  const { slug = '' } = useParams()
  const key = slug.toLowerCase()
  const app = getSuiteApp(key)
  const AppComponent = APP_REGISTRY[key]
  const { user, loading, openAuthDialog } = useAuth()
  const requiresAuth = app ? appRequiresAuth(app) : false

  useEffect(() => {
    if (app) {
      document.title = `${app.name}, Pad`
    }
  }, [app])

  useEffect(() => {
    if (!requiresAuth || loading || user) return
    openAuthDialog('signin')
  }, [key, requiresAuth, loading, user, openAuthDialog])

  if (!app || !AppComponent) {
    return (
      <div className="flex min-h-svh flex-col">
        <Header />
        <main className="flex flex-1 flex-col items-center justify-center gap-4 p-4 text-center">
          <h1 className="text-xl font-semibold">App not found</h1>
          <p className="max-w-sm text-sm text-muted-foreground">
            There is no workspace app registered for &ldquo;{slug}&rdquo;.
          </p>
          <Button render={<Link to="/apps" />} nativeButton={false}>
            Browse all apps
          </Button>
        </main>
      </div>
    )
  }

  if (requiresAuth && loading) {
    return (
      <div className="flex min-h-svh flex-col">
        <Header />
        <main className="flex flex-1 items-center justify-center p-12 text-muted-foreground">
          <Loader2 className="size-6 animate-spin" />
        </main>
      </div>
    )
  }

  if (requiresAuth && !user) {
    return <SignInRequired app={app} />
  }

  const Icon = app.icon

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <Header>
        <div className="mr-2 hidden items-center gap-2 text-sm sm:flex">
          <span className={`flex size-6 items-center justify-center rounded-md border ${app.accent}`}>
            <Icon className="size-3.5" />
          </span>
          <span className="font-medium text-foreground">{app.name}</span>
          <span className="hidden text-xs text-muted-foreground lg:inline">Instead of {app.alternativeTo}</span>
        </div>
        <Button render={<Link to="/apps" />} nativeButton={false} variant="ghost" size="sm" className="gap-1.5">
          <LayoutGrid className="size-3.5" />
          <span className="hidden sm:inline">All apps</span>
        </Button>
        <Button
          render={<Link to="/" />}
          nativeButton={false}
          variant="ghost"
          size="icon-sm"
          title="Back to Home"
          aria-label="Back to Home"
        >
          <ArrowLeft className="size-3.5" />
        </Button>
      </Header>
      <main className="flex flex-1 flex-col">
        <Sentry.ErrorBoundary fallback={<AppErrorFallback name={app.name} />}>
          <Suspense
            fallback={
              <div className="flex flex-1 items-center justify-center p-12 text-muted-foreground">
                <Loader2 className="size-6 animate-spin" />
              </div>
            }
          >
            <AppComponent />
          </Suspense>
        </Sentry.ErrorBoundary>
      </main>
    </div>
  )
}
