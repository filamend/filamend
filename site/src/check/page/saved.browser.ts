import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'

test('the saved diagnosis asks the network nothing and opens offline with its photo', async ({ page, browser }, info) => {
  await page.goto('check')
  const example = page.getByRole('button', { name: 'Example sliced file' })
  await expect(example).toBeEnabled()
  // the offline copy loads after the page: only then is the network quiet
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).length)).toBeGreaterThan(0)
  await page.waitForLoadState('networkidle')
  const requests: string[] = []
  page.context().on('request', (request) => requests.push(request.url()))

  await example.click()
  await page.getByRole('button', { name: 'Bands on the walls' }).click()
  await page.getByLabel('Note').fill('<b>second try</b>')
  const photo = await page.screenshot({ clip: { x: 0, y: 0, width: 40, height: 30 } })
  await page.getByLabel('Photos, up to 4').setInputFiles({ name: 'print.png', mimeType: 'image/png', buffer: photo })
  await expect(page.getByRole('img', { name: 'Your photo 1' })).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save the diagnosis' }).click()
  const path = info.outputPath('diagnosis.html')
  await (await download).saveAs(path)
  expect(requests).toEqual([])
  expect(await readFile(path, 'utf8')).not.toContain('<script')

  const offline = await browser.newContext({ offline: true })
  const saved = await offline.newPage()
  const asked: string[] = []
  const refused: string[] = []
  saved.on('request', (request) => asked.push(request.url()))
  saved.on('console', (message) => message.type() === 'error' && refused.push(message.text()))
  const url = pathToFileURL(path).href
  await saved.goto(url)
  await expect(saved.getByText('<b>second try</b>')).toBeVisible()
  const image = saved.getByRole('img', { name: 'Your photo 1' })
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  expect(asked.filter((other) => other !== url && !other.startsWith('data:'))).toEqual([])
  // the policy lets the file's own styles through
  expect(refused).toEqual([])
  await offline.close()
})
