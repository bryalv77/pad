import { describe, expect, it } from 'vitest'
import { APP_REGISTRY } from '@/apps/registry'
import { APP_CATEGORIES, SUITE_APPS, appRequiresAuth, getSuiteApp } from '@/lib/everything-catalog'

describe('Pad Suite apps catalog', () => {
  it('registers all 47 native suite apps without duplicates', () => {
    expect(SUITE_APPS).toHaveLength(47)
    const slugs = new Set(SUITE_APPS.map((a) => a.slug))
    expect(slugs.size).toBe(47)
    expect(slugs.has('pdf')).toBe(true)

    for (const builtIn of ['spreadsheet', 'documents', 'presentation', 'whiteboard']) {
      expect(slugs.has(builtIn)).toBe(false)
    }
  })

  it('assigns every app to a valid category and maps it in APP_REGISTRY', () => {
    const categoryIds = new Set(APP_CATEGORIES.map((c) => c.id))
    for (const app of SUITE_APPS) {
      expect(categoryIds.has(app.category)).toBe(true)
      expect(getSuiteApp(app.slug)).toEqual(app)
      expect(getSuiteApp(app.slug.toUpperCase())).toEqual(app)
      expect(APP_REGISTRY[app.slug], `missing lazy component for ${app.slug}`).toBeDefined()
    }
    expect(Object.keys(APP_REGISTRY)).toHaveLength(47)
  })

  it('requires sign-in for collaboration, productivity, finance and business apps', () => {
    const gated = new Set(['collaboration', 'productivity', 'finance', 'business'])
    for (const app of SUITE_APPS) {
      expect(appRequiresAuth(app), app.slug).toBe(gated.has(app.category))
    }
  })
})
