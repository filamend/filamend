import { expect, test } from '@playwright/test'

test('a picked defect gets an answer by keyboard that takes the focus, fits a phone and asks the network nothing', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('check')
  const example = page.getByRole('button', { name: 'Example sliced file' })
  await expect(example).toBeEnabled()
  // the offline copy loads after the page: only then is the network quiet
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).length)).toBeGreaterThan(0)
  await page.waitForLoadState('networkidle')
  const requests: string[] = []
  page.context().on('request', (request) => requests.push(request.url()))

  await example.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  const defect = page.getByRole('button', { name: 'Bands on the walls' })
  await defect.focus()
  await page.keyboard.press('Enter')
  const answer = page.getByRole('heading', { level: 3, name: /^Bands on the walls: change .+ first$/ })
  await expect(answer).toBeFocused()
  await expect(page.getByText('This rule is not tried on a print.')).toBeVisible()

  await page.getByRole('button', { name: 'Stringing' }).press('Space')
  await expect(page.getByRole('heading', { level: 3, name: 'Stringing: not known' })).toBeFocused()

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  expect(requests).toEqual([])
})
