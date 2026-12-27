import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  APP_CATEGORIES,
  EVERYTHING_APPS,
  type AppCategoryId,
  type EverythingApp,
} from '@/lib/everything-catalog'

interface Props {
  compact?: boolean
}

export function AppHub({ compact = false }: Props) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<AppCategoryId | 'all'>('all')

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
          <h2 id="apps-hub-heading" className={compact ? 'text-lg font-semibold tracking-tight' : 'text-2xl font-semibold tracking-tight'}>
            Workspace Apps ({EVERYTHING_APPS.length})
          </h2>
          <p className="text-sm text-muted-foreground">
            Open-source suite running directly in your browser with cloud sync via Better Auth, NeonDB &amp; Cloudflare R2.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search 46 apps (e.g. Figma, Slack, CAD)..."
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
                          <span className="truncate font-medium text-foreground group-hover:text-primary">
                            {app.name}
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
