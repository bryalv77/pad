import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/harness.html')
  await page.getByRole('button', { name: 'Sheet mode' }).click()
  await expect(page.locator('[data-kind]')).toHaveAttribute('data-kind', 'sheet')
})

async function enter(page: import('@playwright/test').Page, cell: string, value: string) {
  await page.getByRole('button', { name: `Cell ${cell}`, exact: true }).click()
  await page.getByRole('textbox', { name: `Cell ${cell}`, exact: true }).fill(value)
  await page.getByRole('textbox', { name: 'Formula bar' }).click()
}

test('a formula computes from another cell', async ({ page }) => {
  await enter(page, 'A1', '10')
  await enter(page, 'B1', '=A1*2')
  await expect(page.getByTestId('cell-B1')).toHaveText('20')
  await expect(page.getByTestId('saved')).toHaveAttribute('data-saved', /"kind":"sheet"/)
})

test('SUM over a range works in the grid', async ({ page }) => {
  await enter(page, 'A1', '2')
  await enter(page, 'A2', '3')
  await enter(page, 'B1', '=SUM(A1:A2)')
  await expect(page.getByTestId('cell-B1')).toHaveText('5')
})

test('errors are shown in the cell, not thrown', async ({ page }) => {
  await enter(page, 'A1', '=1/0')
  await expect(page.getByTestId('cell-A1')).toHaveText('#DIV/0!')
})

test('switching back to a pad preserves sheet values', async ({ page }) => {
  await enter(page, 'A1', 'Hello sheet')
  await page.getByRole('button', { name: 'Sheet mode' }).click()
  await expect(page.locator('[data-kind]')).toHaveAttribute('data-kind', 'pad')
  await expect(page.locator('.ProseMirror')).toContainText('Hello sheet')
})
