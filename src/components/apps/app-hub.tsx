import { Lock, Search } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  APP_CATEGORIES,
  EVERYTHING_APPS,
  appRequiresAuth,
  type AppCategoryId,
  type EverythingApp,
} from '@/lib/everything-catalog'

export function AppHub() {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const rawCategory = params.get('category')
  const category: AppCategoryId | 'all' =
    APP_CATEGORIES.some((c) => c.id === rawCategory) ? (rawCategory as AppCategoryId) : 'all'
  const setQuery = (q: string) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (q) next.set('q', q)
      else next.delete('q')
      return next
    }, { replace: true })
  const setCategory = (c: AppCategoryId | 'all') =>
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (c === 'all') next.delete('category')
      else next.set('category', c)
      return next
    })

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return EVERYTHING_APPS.filter((app) => {
      if (category !== 'all' && app.category !== category) return false
      if (!q) return true
      return (
        app.name.toLowerCase().includes(q) ||
        app.slug.toLowerCase().includes(q) ||
        app.alternativeTo.toLowerCase().includes(q) ||
        app.description.toLowerCase().includes(q)
      )
    })
  }, [category, query])

  const grouped = useMemo(() => {
    const map = new Map<AppCategoryId, EverythingApp[]>()
    for (const cat of APP_CATEGORIES) map.set(cat.id, [])
    for (const app of filtered) {
      map.get(app.category)?.push(app)
    }
    return APP_CATEGORIES.map((cat) => ({
      category: cat,
      apps: map.get(cat.id) ?? [],
    })).filter((group) => group.apps.length > 0)
  }, [filtered])

  return (
    <section aria-labelledby="apps-hub-heading" className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="apps-hub-heading" className="text-2xl font-semibold tracking-tight">
            Workspace Apps ({EVERYTHING_APPS.length})
          </h2>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${EVERYTHING_APPS.length} apps (e.g. Figma, Slack, CAD)...`}
            aria-label="Search workspace apps"
            className="pl-9"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="App categories">
        <Button
          type="button"
          size="sm"
          variant={category === 'all' ? 'default' : 'outline'}
          onClick={() => setCategory('all')}
        >
          All ({EVERYTHING_APPS.length})
        </Button>
        {APP_CATEGORIES.map((cat) => {
          const count = EVERYTHING_APPS.filter((a) => a.category === cat.id).length
          return (
            <Button
              key={cat.id}
              type="button"
              size="sm"
              variant={category === cat.id ? 'default' : 'outline'}
              onClick={() => setCategory(cat.id)}
            >
              {cat.label} ({count})
            </Button>
          )
        })}
      </div>

      {grouped.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          No apps match &ldquo;{query}&rdquo;. Try another keyword or switch back to All.
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {grouped.map(({ category: cat, apps }) => (
            <div key={cat.id} className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between border-b pb-1.5">
                <h3 className="text-sm font-semibold tracking-tight">{cat.label}</h3>
                <span className="text-xs text-muted-foreground">{cat.description}</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {apps.map((app) => {
                  const Icon = app.icon
                  return (
                    <Link
                      key={app.slug}
                      to={`/app/${app.slug}`}
                      className="group flex items-start gap-3 rounded-xl border bg-card p-3.5 text-left transition-colors hover:border-primary/40 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        className={`flex size-11 shrink-0 items-center justify-center rounded-lg border ${app.accent}`}
                      >
                        <Icon className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate font-medium text-foreground group-hover:text-primary">
                              {app.name}
                            </span>
                            {appRequiresAuth(app) && (
                              <span title="Sign in required" className="shrink-0 text-muted-foreground">
                                <Lock className="size-3" aria-hidden="true" />
                                <span className="sr-only">Sign in required</span>
                              </span>
                            )}
                          </span>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">{app.alternativeTo}</p>
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground/90">
                          {app.description}
                        </p>
                      </div>
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
