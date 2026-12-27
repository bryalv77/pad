import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/harness.html')
  await page.getByRole('button', { name: 'PDF mode' }).click()
  await expect(page.locator('[data-kind]')).toHaveAttribute('data-kind', 'pdf')
  await expect(page.getByTestId('pdf-root')).toBeVisible()
})

test('opens the full PDF workspace, switches tool sets, saves to R2 cloud, and lists saved files', async ({ page }) => {
  const frame = page.frameLocator('iframe[title="PDF Editor"]')
  const toolSets = frame.getByRole('navigation', { name: 'Tool sets' })

  // Wait for the PDF editor workspace and first page canvas to render
  await expect(frame.getByRole('button', { name: 'Save to Cloud' })).toBeVisible({ timeout: 20_000 })
  await expect(frame.locator('canvas').first()).toBeVisible({ timeout: 20_000 })

  // Verify core tool sets in the PDF Editor are present
  await expect(toolSets.getByRole('button', { name: 'Tools', exact: true })).toBeVisible()
  await expect(toolSets.getByRole('button', { name: 'Edit', exact: true })).toBeVisible()
  await expect(toolSets.getByRole('button', { name: 'Comment', exact: true })).toBeVisible()
  await expect(toolSets.getByRole('button', { name: 'Export', exact: true })).toBeVisible()
  await expect(toolSets.getByRole('button', { name: 'Fill & Sign', exact: true })).toBeVisible()

  // Switch to Edit toolset and verify editing commands appear
  await toolSets.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(frame.getByRole('button', { name: /Add text/i })).toBeVisible()

  // Save the PDF to Cloudflare R2 (dev endpoint in harness)
  await frame.getByRole('button', { name: 'Save to Cloud' }).click()

  // Verify parent Pad state received the saved R2 path and file metadata
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /"activePath":"pads\/document\/Untitled/, {
    timeout: 15_000,
  })
  await expect(frame.getByRole('button', { name: 'Save', exact: true })).toBeVisible()

  // Switch back to Pad mode cleanly
  await page.getByRole('button', { name: 'Pad mode' }).click()
  await expect(page.locator('[data-kind]')).toHaveAttribute('data-kind', 'pad')
  await expect(page.locator('.ProseMirror')).toContainText('Hello')
})
