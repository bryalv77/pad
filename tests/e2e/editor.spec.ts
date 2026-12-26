import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/harness.html')
})

test('a font choice is applied to the editor and saved', async ({ page }) => {
  await page.getByLabel('Font').selectOption('georgia')

  await expect(page.locator('[data-font]')).toHaveAttribute('data-font', 'georgia')
  const family = await page.locator('.ProseMirror').evaluate((el) => getComputedStyle(el).fontFamily)
  expect(family).toContain('Georgia')
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /"font":"georgia"/)
})

test('markdown source renders as html in preview', async ({ page }) => {
  await page.getByRole('button', { name: 'Markdown mode' }).click()
  await expect(page.getByRole('textbox', { name: 'Markdown source' })).toBeVisible()

  await page.getByRole('textbox', { name: 'Markdown source' }).fill('# Heading\n\n- one\n- two')
  await page.getByRole('button', { name: 'Preview' }).click()

  const preview = page.getByTestId('markdown-preview')
  await expect(preview.getByRole('heading', { level: 1 })).toHaveText('Heading')
  await expect(preview.getByRole('listitem')).toHaveCount(2)
  await expect(page.getByRole('textbox', { name: 'Markdown source' })).toHaveCount(0)
})

test('switching modes converts existing content and back', async ({ page }) => {
  await expect(page.locator('.ProseMirror h1')).toHaveText('Hello')

  await page.getByRole('button', { name: 'Markdown mode' }).click()
  await expect(page.getByRole('textbox', { name: 'Markdown source' })).toHaveValue(/# Hello/)

  await page.getByRole('textbox', { name: 'Markdown source' }).fill('# Changed\n\nNew text')
  await page.getByRole('button', { name: 'Markdown mode' }).click()

  await expect(page.locator('.ProseMirror h1')).toHaveText('Changed')
  await expect(page.locator('.ProseMirror')).toContainText('New text')
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /"markdownMode":false/)
})

test('the chosen font applies to the markdown source and preview', async ({ page }) => {
  await page.getByRole('button', { name: 'Markdown mode' }).click()
  await page.getByLabel('Font').selectOption('courier')

  const sourceFont = await page
    .getByRole('textbox', { name: 'Markdown source' })
    .evaluate((el) => getComputedStyle(el).fontFamily)
  expect(sourceFont).toContain('Courier New')

  await page.getByRole('button', { name: 'Preview' }).click()
  const previewFont = await page
    .getByTestId('markdown-preview')
    .evaluate((el) => getComputedStyle(el).fontFamily)
  expect(previewFont).toContain('Courier New')
})

test('markdown preview never executes scripts or javascript urls', async ({ page }) => {
  await page.getByRole('button', { name: 'Markdown mode' }).click()
  await page
    .getByRole('textbox', { name: 'Markdown source' })
    .fill('<script>window.__pwned = true</script>\n\n[bad](javascript:alert(1))')
  await page.getByRole('button', { name: 'Preview' }).click()

  await expect(page.getByTestId('markdown-preview').locator('script')).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { __pwned?: boolean }).__pwned)).toBeUndefined()
  expect(await page.getByTestId('markdown-preview').innerHTML()).not.toContain('javascript:')
})

test('supports font size, color, highlight, sub/superscript, and justify alignment', async ({ page }) => {
  const prose = page.locator('.ProseMirror')
  await prose.locator('p').click()
  await page.keyboard.press('End')
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowLeft')

  await page.getByLabel('Text size').selectOption('24px')
  await page.getByRole('button', { name: 'Text color' }).click()
  await page.getByRole('button', { name: 'Text color #dc2626' }).click()
  await page.getByRole('button', { name: 'Highlight color' }).click()
  await page.getByRole('button', { name: 'Highlight color #fef08a' }).click()
  await page.getByRole('button', { name: 'Superscript' }).click()
  await page.getByRole('button', { name: 'Justify' }).click()

  const html = await prose.innerHTML()
  expect(html).toContain('24px')
  expect(html).toContain('220, 38, 38')
  expect(html).toContain('<mark')
  expect(html).toContain('<sup>')
  expect(html).toContain('text-align: justify')
})

test('inserts, edits, and deletes a table in rich mode', async ({ page }) => {
  const prose = page.locator('.ProseMirror')
  await prose.locator('p').click()

  await page.getByRole('button', { name: 'Table' }).click()
  await page.getByRole('menuitem', { name: 'Insert 3×3 table' }).click()
  await expect(prose.locator('table')).toBeVisible()
  await expect(prose.locator('table tr')).toHaveCount(3)

  await page.getByRole('button', { name: 'Table' }).click()
  await page.getByRole('menuitem', { name: 'Add row below' }).click()
  await expect(prose.locator('table tr')).toHaveCount(4)

  await page.getByRole('button', { name: 'Table' }).click()
  await page.getByRole('menuitem', { name: 'Delete table' }).click()
  await expect(prose.locator('table')).toHaveCount(0)
})

test('find and replace updates matching document text', async ({ page }) => {
  await page.getByRole('button', { name: 'Find and replace' }).click()
  const search = page.getByRole('search', { name: 'Find and replace' })
  await search.getByLabel('Find text').fill('World')
  await expect(search).toContainText('1/1')

  await search.getByRole('button', { name: 'Replace' }).click()
  await search.getByLabel('Replace with').fill('Pad')
  await search.getByRole('button', { name: 'All' }).click()

  await expect(page.locator('.ProseMirror')).toContainText('Pad')
  await expect(page.locator('.ProseMirror')).not.toContainText('World')
})

test('exports .docx and .md and imports a .docx file back', async ({ page }) => {
  await page.getByRole('button', { name: 'Import and export' }).click()
  const [docxDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Export .docx' }).click(),
  ])
  expect(docxDownload.suggestedFilename()).toBe('document.docx')
  const docxPath = await docxDownload.path()
  expect(docxPath).toBeTruthy()

  await page.getByRole('button', { name: 'Import and export' }).click()
  const [mdDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Export .md' }).click(),
  ])
  expect(mdDownload.suggestedFilename()).toBe('document.md')

  // Clear document via markdown mode, then import the exported .docx back
  await page.getByRole('button', { name: 'Markdown mode' }).click()
  await page.getByRole('textbox', { name: 'Markdown source' }).fill('Cleared')
  await page.getByRole('button', { name: 'Markdown mode' }).click()
  await expect(page.locator('.ProseMirror')).toContainText('Cleared')

  const fileInput = page.locator('input[accept*=".docx"]')
  await fileInput.setInputFiles(docxPath!)
  await expect(page.locator('.ProseMirror h1')).toHaveText('Hello')
  await expect(page.locator('.ProseMirror')).toContainText('World')
})
