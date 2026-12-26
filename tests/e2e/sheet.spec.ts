import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/harness.html')
  await page.getByRole('button', { name: 'Sheet mode' }).click()
  await expect(page.locator('[data-kind]')).toHaveAttribute('data-kind', 'sheet')
})

async function enter(page: import('@playwright/test').Page, cell: string, value: string) {
  const input = page.getByRole('textbox', { name: `Cell ${cell}`, exact: true })
  await input.click()
  await input.fill(value)
  await page.getByRole('textbox', { name: 'Formula bar' }).click()
}

test('a formula computes from another cell', async ({ page }) => {
  await enter(page, 'A1', '10')
  await enter(page, 'B1', '=A1*2')
  await expect(page.getByRole('textbox', { name: 'Cell B1', exact: true })).toHaveValue('20')
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /"kind":"sheet"/)
})

test('SUM over a range works in the grid', async ({ page }) => {
  await enter(page, 'A1', '2')
  await enter(page, 'A2', '3')
  await enter(page, 'B1', '=SUM(A1:A2)')
  await expect(page.getByRole('textbox', { name: 'Cell B1', exact: true })).toHaveValue('5')
})

test('errors are shown in the cell, not thrown', async ({ page }) => {
  await enter(page, 'A1', '=1/0')
  await expect(page.getByRole('textbox', { name: 'Cell A1', exact: true })).toHaveValue('#DIV/0!')
})

test('switching back to a pad preserves sheet values', async ({ page }) => {
  await enter(page, 'A1', 'Hello sheet')
  await page.getByRole('button', { name: 'Sheet mode' }).click()
  await expect(page.locator('[data-kind]')).toHaveAttribute('data-kind', 'pad')
  await expect(page.locator('.ProseMirror')).toContainText('Hello sheet')
})

test('Enter moves the focus to the cell below', async ({ page }) => {
  const first = page.getByRole('textbox', { name: 'Cell A1', exact: true })
  await first.click()
  await first.fill('value')
  await first.press('Enter')

  await expect(page.getByRole('textbox', { name: 'Cell A2', exact: true })).toBeFocused()
  await expect(page.getByRole('textbox', { name: 'Cell A1', exact: true })).toHaveValue('value')
})

test('column width does not change when a cell is focused', async ({ page }) => {
  const column = page.locator('col').nth(1)
  const before = await column.evaluate((el) => getComputedStyle(el).width)
  await page.getByRole('textbox', { name: 'Cell A1', exact: true }).click()
  const after = await column.evaluate((el) => getComputedStyle(el).width)
  expect(after).toBe(before)
})

test('arrows move between cells', async ({ page }) => {
  const cell = (a: string) => page.getByRole('textbox', { name: `Cell ${a}`, exact: true })
  await cell('A1').click()
  await page.keyboard.type('one')
  await page.keyboard.press('ArrowRight')
  await expect(cell('B1')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.type('two')
  await expect(cell('A1')).toHaveValue('two')
})

test('dragging a column border resizes it, and the sheet fills the viewport', async ({ page }) => {
  const table = (await page.locator('table').boundingBox())!
  expect(table.width).toBeGreaterThan(page.viewportSize()!.width - 20)

  const header = page.locator('thead th').nth(1)
  const before = (await header.boundingBox())!.width
  const handle = (await page.getByRole('separator', { name: 'Resize column A' }).boundingBox())!
  await page.mouse.move(handle.x + 3, handle.y + 5)
  await page.mouse.down()
  await page.mouse.move(handle.x + 83, handle.y + 5, { steps: 5 })
  await page.mouse.up()
  expect((await header.boundingBox())!.width).toBeCloseTo(before + 80, -1)
})

test('extended formulas and formula autocomplete work in the grid', async ({ page }) => {
  await enter(page, 'A1', 'Apple')
  await enter(page, 'B1', '10')
  await enter(page, 'A2', 'Banana')
  await enter(page, 'B2', '25')
  await enter(page, 'C1', '=IF(B2>20, "High", "Low")')
  await enter(page, 'C2', '=VLOOKUP("Banana", A1:B2, 2, FALSE)')
  await enter(page, 'C3', '=SUMIF(A1:A2, "Apple", B1:B2)')

  await expect(page.getByRole('textbox', { name: 'Cell C1', exact: true })).toHaveValue('High')
  await expect(page.getByRole('textbox', { name: 'Cell C2', exact: true })).toHaveValue('25')
  await expect(page.getByRole('textbox', { name: 'Cell C3', exact: true })).toHaveValue('10')

  // Autocomplete popover
  const d1 = page.getByRole('textbox', { name: 'Cell D1', exact: true })
  await d1.click()
  await page.keyboard.type('=AV')
  const list = page.getByRole('listbox', { name: 'Formula suggestions' })
  await expect(list).toBeVisible()
  await list.getByRole('option', { name: /AVERAGE\(/ }).click()
  await expect(d1).toHaveValue('=AVERAGE(')
})

test('formatting, undo/redo, sort, freeze, and find/replace work', async ({ page }) => {
  await enter(page, 'A1', '30')
  await enter(page, 'A2', '10')
  await enter(page, 'A3', '20')

  // Format A1 as bold currency
  const a1 = page.getByRole('textbox', { name: 'Cell A1', exact: true })
  await a1.click()
  await page.getByRole('button', { name: 'Bold' }).click()
  await page.getByLabel('Number format').selectOption('currency')
  await page.getByRole('textbox', { name: 'Formula bar' }).click()
  await expect(a1).toHaveValue('$30.00')
  expect(await a1.evaluate((el) => getComputedStyle(el).fontWeight)).toBe('700')

  // Sort ascending across A1:A3
  await a1.click()
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await page.getByRole('button', { name: 'Sort ascending' }).click()
  await page.getByRole('textbox', { name: 'Formula bar' }).click()
  await expect(page.getByRole('textbox', { name: 'Cell A1', exact: true })).toHaveValue('10')
  await expect(page.getByRole('textbox', { name: 'Cell A2', exact: true })).toHaveValue('20')
  await expect(page.getByRole('textbox', { name: 'Cell A3', exact: true })).toHaveValue('$30.00')

  // Undo reverts sort, Redo reapplies it
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('textbox', { name: 'Cell A1', exact: true })).toHaveValue('$30.00')
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(page.getByRole('textbox', { name: 'Cell A1', exact: true })).toHaveValue('10')

  // Freeze panes toggle
  await page.getByRole('textbox', { name: 'Cell B2', exact: true }).click()
  await page.getByRole('button', { name: 'Freeze up to active cell' }).click()
  await expect(page.getByRole('button', { name: 'Unfreeze panes' })).toBeVisible()

  // Find and replace
  await page.getByRole('button', { name: 'Find and replace' }).click()
  const search = page.getByRole('search', { name: 'Find and replace in sheet' })
  await search.getByLabel('Find in sheet').fill('20')
  await expect(search).toContainText('1/1')
  await search.getByRole('button', { name: 'Replace' }).click()
  await search.getByLabel('Replace with').fill('25')
  await search.getByRole('button', { name: 'All' }).click()
  await expect(page.getByRole('textbox', { name: 'Cell A2', exact: true })).toHaveValue('25')
})

test('multi-tab workbooks, charts, and .xlsx roundtrip work', async ({ page }) => {
  await enter(page, 'A1', 'Month')
  await enter(page, 'B1', 'Sales')
  await enter(page, 'A2', 'Jan')
  await enter(page, 'B2', '100')
  await enter(page, 'A3', 'Feb')
  await enter(page, 'B3', '250')

  // Select A1:B3 and insert a bar chart, switch to donut, then remove it
  await page.getByRole('textbox', { name: 'Cell A1', exact: true }).click()
  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')

  await page.getByRole('button', { name: 'Insert chart' }).click()
  await page.getByRole('menuitem', { name: 'Bar chart' }).click()
  const charts = page.getByLabel('Sheet charts')
  await expect(charts.getByRole('img', { name: 'Bar chart' })).toBeVisible()

  await charts.getByLabel('Chart type').selectOption('donut')
  await expect(charts.getByRole('img', { name: 'Donut chart' })).toBeVisible()

  // Add a second tab and reference Sheet 1
  await page.getByRole('button', { name: 'Add sheet tab' }).click()
  await expect(page.getByRole('tab', { name: 'Sheet 2' })).toHaveAttribute('aria-selected', 'true')
  await enter(page, 'A1', "='Sheet 1'!B2 + 'Sheet 1'!B3")
  await expect(page.getByRole('textbox', { name: 'Cell A1', exact: true })).toHaveValue('350')

  // Export .xlsx and import it back
  await page.getByRole('button', { name: 'Import and export sheet' }).click()
  const [xlsxDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Export .xlsx' }).click(),
  ])
  expect(xlsxDownload.suggestedFilename()).toBe('document.xlsx')
  const xlsxPath = await xlsxDownload.path()
  expect(xlsxPath).toBeTruthy()

  // Delete Sheet 2 so only 1 tab remains, then re-import the 2-tab .xlsx
  await page.getByRole('button', { name: 'Delete Sheet 2' }).click()
  await expect(page.getByRole('tab')).toHaveCount(1)

  const fileInput = page.locator('input[accept*=".xlsx"]')
  await fileInput.setInputFiles(xlsxPath!)
  await expect(page.getByRole('tab')).toHaveCount(2)
  await page.getByRole('tab', { name: 'Sheet 2' }).click()
  await page.getByRole('textbox', { name: 'Cell B1', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Cell A1', exact: true })).toHaveValue('350')
})
