import { expect, test } from '@playwright/test'

test('a spool and one result are still there after a reload', async ({ page }) => {
  await page.goto('tune')
  await page.getByRole('combobox', { name: 'Filament' }).selectOption('SUNLU PLA+ 2.0 HQ')
  await page.getByLabel('Name', { exact: true }).fill('Red, first spool')
  await page.getByRole('button', { name: 'Save the spool' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Red, first spool' })).toBeFocused()

  await page.getByLabel('Best block, counted from the plate').fill('5')
  await expect(page.getByText('245 − 4 × 5 = 225 °C')).toBeVisible()
  await page.getByRole('button', { name: 'Save the result' }).first().click()
  await expect(page.getByText(/^Saved\. Enter 225 °C/)).toBeFocused()

  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Red, first spool' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: '245 − 4 × 5 = 225 °C' })).toBeVisible()
  await expect(page.getByRole('row', { name: /other layers/ })).toContainText('225 °C')
})
