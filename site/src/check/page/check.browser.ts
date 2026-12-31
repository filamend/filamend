import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'
import { data } from '../../choose/data/index.ts'

async function drop(page: Page, path: string, name: string) {
  const data = await page.evaluateHandle(
    ([base64, name]) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([Uint8Array.from(atob(base64!), (c) => c.charCodeAt(0))], name!))
      return transfer
    },
    [await readFile(path, 'base64'), name],
  )
  await page.dispatchEvent('main', 'drop', { dataTransfer: data })
  await expect(page.getByRole('heading', { level: 1, name })).toBeFocused()
}

test('without network the loaded page opens again, chooses a preset for a model and shows the finding of a sliced file', async ({ page, context }) => {
  const foreign: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== 'http://localhost:4719' && !request.url().startsWith('data:')) foreign.push(request.url())
  })
  await page.goto('.')
  await page.getByRole('main').getByRole('link', { name: 'Choose a preset for a model' }).click()
  // the service worker keeps all files or none
  const kept = () => page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (name) => (await caches.open(name)).keys()))).flat().length)
  await expect.poll(kept).toBeGreaterThan(0)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Example model' })).toBeEnabled()

  await drop(page, 'src/choose/fixtures/hook.stl', 'hook.stl')
  await expect(page.getByRole('heading', { name: data.levels['0.20mm Default'].preset })).toBeVisible()
  await page.getByRole('radio', { name: 'It carries load' }).check()
  await expect(page.getByRole('heading', { name: data.levels['0.20mm Strong'].preset })).toBeVisible()
  await expect(page.getByRole('row', { name: /^0.20mm Strong/ })).toContainText(/about the same as 0.16mm Default.*about \d+ g/)

  await drop(page, 'src/check/fixtures/step.gcode.3mf', 'dropped.gcode.3mf')
  await expect(page.getByRole('heading', { level: 3, name: /outer wall/i }).first()).toBeVisible()
  expect(foreign).toEqual([])
})

test('a file dropped while a slow one is read gets its answer at once', async ({ page }) => {
  await page.goto('check')
  await expect(page.getByRole('button', { name: 'Example model' })).toBeEnabled()
  // 200,000 slivers, each as tall as the printer: the page needs many seconds for them
  await page.evaluate(() => {
    const count = 200_000
    const view = new DataView(new ArrayBuffer(84 + count * 50))
    view.setUint32(80, count, true)
    const x = (t: number) => 50 + 40 * Math.cos((t / count) * 2 * Math.PI)
    const y = (t: number) => 50 + 40 * Math.sin((t / count) * 2 * Math.PI)
    for (let t = 0; t < count; t++) [x(t), y(t), 0, x(t + 1), y(t + 1), 0, x(t), y(t), 320].forEach((v, i) => view.setFloat32(84 + t * 50 + 12 + i * 4, v, true))
    const transfer = new DataTransfer()
    transfer.items.add(new File([view.buffer], 'slow.stl'))
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }))
  })
  await expect(page.getByText('Reading slow.stl')).toBeVisible()
  // the file is read, measuring has begun
  await expect(page.getByText(/^[5-9]\d %$/)).toBeVisible()
  await drop(page, 'src/choose/fixtures/hook.stl', 'hook.stl')
})
