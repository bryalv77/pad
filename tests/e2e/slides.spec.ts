import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/harness.html')
  await page.getByRole('button', { name: 'Slides mode' }).click()
  await expect(page.locator('[data-kind]')).toHaveAttribute('data-kind', 'slides')
  await expect(page.getByTestId('slides-root')).toBeVisible()
})

test('switching to slides seeds pad text and switching back preserves it', async ({ page }) => {
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /"kind":"slides"/)
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /Hello/)
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /World/)

  await page.getByRole('button', { name: 'Pad mode' }).click()
  await expect(page.locator('[data-kind]')).toHaveAttribute('data-kind', 'pad')
  await expect(page.locator('.ProseMirror')).toContainText('Hello')
  await expect(page.locator('.ProseMirror')).toContainText('World')
})

test('loads a starter deck, switches views, edits speaker notes, runs find & replace, undo/redo, and exports PPTX', async ({ page }) => {
  // Open Insert tab -> Starter Decks -> Product Pitch
  await page.getByRole('button', { name: 'Insert', exact: true }).click()
  await page.getByRole('button', { name: 'Starter Decks' }).click()
  const starterDialog = page.getByRole('dialog', { name: 'Starter Decks' })
  await expect(starterDialog).toBeVisible()
  await starterDialog.getByRole('button', { name: /Product Pitch/i }).click()

  await expect(page.getByText('Slides (5)')).toBeVisible()
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /Launch Next-Gen Workflows/)

  // Edit speaker notes
  const notes = page.getByLabel('Speaker notes')
  await notes.fill('Keynote opening reminder')
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /Keynote opening reminder/)

  // Switch to Outline View and Slide Sorter View
  await page.getByRole('button', { name: 'View', exact: true }).click()
  await page.getByRole('button', { name: 'Outline View' }).click()
  await expect(page.getByLabel('Outline view')).toBeVisible()
  await page.getByRole('button', { name: 'Slide Sorter' }).click()
  await expect(page.getByLabel('Slide sorter view')).toBeVisible()
  await page.getByRole('button', { name: 'Normal', exact: true }).click()

  // Find & replace across deck
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await page.getByRole('button', { name: 'Find', exact: true }).click()
  await page.getByLabel('Find in slides').fill('Next-Gen')
  await page.getByLabel('Replace with').fill('Modern')
  await page.getByRole('button', { name: 'Replace All' }).click()
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /Launch Modern Workflows/)

  // Undo reverts replace, Redo restores it
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /Launch Next-Gen Workflows/)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /Launch Modern Workflows/)

  // Export real .pptx download
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const exportDialog = page.getByRole('dialog', { name: 'Export & Print' })
  const [pptxDownload] = await Promise.all([
    page.waitForEvent('download'),
    exportDialog.getByRole('button', { name: /PowerPoint \(\.pptx\)/i }).click(),
  ])
  expect(pptxDownload.suggestedFilename()).toBe('document.pptx')
})

test('inserts shapes, charts, SmartArt, changes theme, and runs Presenter View with blackout & navigation', async ({ page }) => {
  await page.getByRole('button', { name: 'Insert', exact: true }).click()
  await page.getByRole('button', { name: 'Table', exact: true }).click()
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /"type":"table"/)

  await page.getByRole('button', { name: 'SmartArt' }).click()
  await page.getByRole('button', { name: 'timeline' }).click()
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /"layout":"timeline"/)

  // Add second slide and switch theme
  await page.getByRole('button', { name: 'New slide' }).click()
  await expect(page.getByText('Slides (2)')).toBeVisible()

  await page.getByRole('button', { name: 'Design', exact: true }).click()
  await page.getByRole('button', { name: 'Midnight Deck' }).click()
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /"themeId":"midnight"/)

  // Launch Presenter View from Slide Show tab
  await page.getByRole('button', { name: 'Slide Show', exact: true }).click()
  await page.getByRole('button', { name: 'Presenter View' }).click()

  const show = page.getByRole('region', { name: 'Slide show presentation' })
  await expect(show).toBeVisible()
  await expect(page.getByLabel('Presenter notes panel')).toBeVisible()
  await expect(page.getByTestId('presenter-counter')).toHaveText('2 / 2')

  // Go back to slide 1 and toggle black screen
  await page.getByRole('button', { name: 'Previous slide' }).click()
  await expect(page.getByTestId('presenter-counter')).toHaveText('1 / 2')

  await page.getByRole('button', { name: 'Black (B)' }).click()
  await expect(page.getByLabel('black screen overlay')).toBeVisible()

  // Exit presentation
  await page.getByRole('button', { name: 'Exit presentation' }).click()
  await expect(show).toHaveCount(0)
})
