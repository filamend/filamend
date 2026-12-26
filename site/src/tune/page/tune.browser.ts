import { expect, test } from '@playwright/test'

test('a spool and one result are still there after a reload', async ({ page }) => {
  await page.goto('tune')
  await page.getByRole('combobox', { name: 'Filament' }).selectOption('SUNLU PLA+ 2.0 HQ')
  await page.getByLabel('Name', { exact: true }).fill('Red, first spool')
  await page.getByRole('button', { name: 'Save the spool' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Red, first spool' })).toBeFocused()

  await page.getByLabel('Number on the best block').fill('225')
  await expect(page.getByText('The best block was printed at 225 °C')).toBeVisible()
  await page.getByRole('button', { name: 'Save the result' }).first().click()
  await expect(page.getByText(/^Saved\. Enter 225 °C/)).toBeFocused()

  // what an early version of the page left behind must not stop it
  await page.evaluate(() => localStorage.setItem('filamend-tuning-exported', '2026-12-26T09:00:00.000Z'))
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Red, first spool' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'The best block was printed at 225 °C' })).toBeVisible()
  await expect(page.getByRole('row', { name: /other layers/ })).toContainText('225 °C')
})

test('an open window does not block a later version of the store, and says that it is old', async ({ page, context }) => {
  await page.goto('tune')
  await page.getByLabel('Name', { exact: true }).fill('Red, first spool')
  await page.getByRole('button', { name: 'Save the spool' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Red, first spool' })).toBeVisible()
  const later = await context.newPage()
  await later.goto('404.html')
  const upgraded = await later.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open('filamend-tuning', 2)
        request.onsuccess = () => resolve('open')
        request.onblocked = () => resolve('blocked')
      }),
  )
  expect(upgraded).toBe('open')
  await page.getByRole('button', { name: 'Save the date' }).click()
  await expect(page.getByRole('alert')).toContainText('Reload this window')
})
