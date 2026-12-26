import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/harness.html')
  await page.getByRole('button', { name: 'Whiteboard mode' }).click()
  await expect(page.locator('[data-kind]')).toHaveAttribute('data-kind', 'whiteboard')
  await expect(page.getByTestId('whiteboard-root')).toBeVisible()
})

test('switching to whiteboard seeds existing pad text and switching back preserves it', async ({ page }) => {
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /"kind":"whiteboard"/)
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /Hello/)
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /World/)

  // Switch back to Pad mode
  await page.getByRole('button', { name: 'Pad mode' }).click()
  await expect(page.locator('[data-kind]')).toHaveAttribute('data-kind', 'pad')
  await expect(page.locator('.ProseMirror')).toContainText('Hello')
  await expect(page.locator('.ProseMirror')).toContainText('World')
})

test('inserts a Kanban template, searches on board, runs undo/redo, and exports SVG & JSON', async ({ page }) => {
  await page.getByRole('button', { name: 'Templates' }).first().click()
  const lib = page.getByRole('dialog', { name: 'Template and content library' })
  await expect(lib).toBeVisible()
  await lib.getByLabel('Search templates').fill('kanban')
  await lib.getByRole('button', { name: /Kanban Board/i }).click()

  // Verify frames count updated and Kanban items saved
  await expect(page.getByRole('button', { name: /Frames \(4\)/ })).toBeVisible()
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /Build whiteboard canvas/)

  // Find on board
  await page.getByRole('button', { name: 'Find on board' }).click()
  const find = page.getByRole('complementary', { name: 'Find on board' })
  await find.getByLabel('Find on board input').fill('kickoff')
  await expect(find).toContainText('Project kickoff completed')

  // Undo reverts template insertion, Redo restores it
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: /Frames \(4\)/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(page.getByRole('button', { name: /Frames \(4\)/ })).toBeVisible()

  // Export SVG and JSON
  await page.getByRole('button', { name: 'Export whiteboard' }).click()
  const exportDialog = page.getByRole('dialog', { name: 'Export and version history' })
  const [svgDownload] = await Promise.all([
    page.waitForEvent('download'),
    exportDialog.getByRole('button', { name: /SVG Vector/ }).click(),
  ])
  expect(svgDownload.suggestedFilename()).toBe('document.svg')

  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    exportDialog.getByRole('button', { name: /Whiteboard JSON/ }).click(),
  ])
  expect(jsonDownload.suggestedFilename()).toBe('document.whiteboard.json')
})

test('command palette, facilitation timer/polls, tasks panel, and frame presentation work', async ({ page }) => {
  // Open Command Palette and create a task card
  await page.getByRole('button', { name: 'Command palette' }).click()
  const palette = page.getByRole('dialog', { name: 'Command palette' })
  await palette.getByLabel('Search commands').fill('task card')
  await palette.getByRole('button', { name: /Add task card/ }).click()

  // Open Tasks panel and verify task appears
  await page.getByRole('button', { name: 'Tasks' }).click()
  const tasksPanel = page.getByLabel('Tasks and timeline')
  await expect(tasksPanel).toContainText('New task')

  // Open Facilitation panel: check timer preset & create poll
  await page.getByRole('button', { name: 'Facilitate' }).click()
  const fac = page.getByLabel('Workshop facilitation')
  await fac.getByRole('button', { name: '1m' }).click()
  await expect(fac.getByTestId('workshop-timer')).toHaveText('01:00')

  await fac.getByRole('button', { name: 'Polls' }).click()
  await fac.getByPlaceholder('Poll question...').fill('Ship whiteboard?')
  await fac.getByRole('button', { name: 'Create poll' }).click()
  await expect(fac).toContainText('Ship whiteboard?')
  await fac.getByRole('button', { name: /Option A/ }).click()
  await expect(fac).toContainText('1 (100%)')

  // Open Frames panel, add a slide, and launch presentation mode
  await page.getByRole('button', { name: /Frames/ }).click()
  const framesPanel = page.getByLabel('Frames and presentation')
  await framesPanel.getByRole('button', { name: 'Add frame' }).click()
  await framesPanel.getByRole('button', { name: 'Present' }).click()
  await expect(page.getByRole('region', { name: 'Presentation controls' })).toBeVisible()
  await page.getByRole('button', { name: 'Exit presentation' }).click()
  await expect(page.getByRole('region', { name: 'Presentation controls' })).toHaveCount(0)
})

test('double-clicking canvas creates an editable sticky note and shape library opens', async ({ page }) => {
  const canvas = page.getByLabel('Whiteboard canvas')
  const box = (await canvas.boundingBox())!
  await page.mouse.dblclick(box.x + box.width * 0.65, box.y + box.height * 0.55)

  const editor = page.getByLabel('Edit board text')
  await expect(editor).toBeVisible()
  await editor.fill('Fresh canvas note')
  await editor.press('ControlOrMeta+Enter')
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /Fresh canvas note/)

  // Open shapes library and select a BPMN shape
  await page.getByRole('button', { name: 'Shapes library' }).click()
  const shapesDialog = page.getByRole('dialog', { name: 'Shape library' })
  await expect(shapesDialog).toBeVisible()
  await shapesDialog.getByLabel('Search shapes').fill('cloud')
  await expect(shapesDialog.getByRole('button', { name: 'Cloud' })).toBeVisible()
})
