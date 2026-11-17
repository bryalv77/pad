import { expect, test } from '@playwright/test'

const SITE = process.env.SITE_URL ?? 'https://pad.bryanalvarado.com'
const CANONICAL = process.env.CANONICAL_URL ?? 'https://pad.bryanalvarado.com'

test('production home page serves its SEO metadata and icons', async ({ page, request }) => {
  await page.goto(SITE)

  await expect(page).toHaveTitle('Pad — simple shared notepad')
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /shared notepad/)
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${CANONICAL}/`)
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /og-image\.png/)

  await expect(page.locator('link[rel="icon"][type="image/png"]')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Pad', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sheet', exact: true })).toBeVisible()

  for (const path of ['/favicon-32.png?v=2', '/apple-touch-icon.png', '/manifest.json', '/robots.txt', '/sitemap.xml']) {
    const response = await request.get(`${SITE}${path}`)
    expect(response.ok(), `${path} should be served`).toBe(true)
  }
})
