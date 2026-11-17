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
