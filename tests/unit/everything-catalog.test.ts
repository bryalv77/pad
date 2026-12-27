import { describe, expect, it } from 'vitest'
import { APP_REGISTRY } from '@/apps/registry'
import { APP_CATEGORIES, SUITE_APPS, getSuiteApp } from '@/lib/everything-catalog'

describe('Pad Suite apps catalog', () => {
  it('registers all 46 native suite apps without duplicates', () => {
    expect(SUITE_APPS).toHaveLength(46)
    const slugs = new Set(SUITE_APPS.map((a) => a.slug))
    expect(slugs.size).toBe(46)

    for (const builtIn of ['spreadsheet', 'documents', 'presentation', 'whiteboard', 'pdf']) {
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
    expect(Object.keys(APP_REGISTRY)).toHaveLength(46)
  })
})
