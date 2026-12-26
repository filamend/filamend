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
  await expect(page.getByRole('heading', { name: data.levels.Default.preset })).toBeVisible()
  await page.getByRole('radio', { name: 'It carries load' }).check()
  await expect(page.getByRole('heading', { name: data.levels.Strong.preset })).toBeVisible()
  await expect(page.getByRole('row', { name: /^Strong/ })).toContainText(/about 1 h.*about \d+ g/)

  await drop(page, 'src/check/fixtures/step.gcode.3mf', 'dropped.gcode.3mf')
  await expect(page.getByRole('heading', { level: 3, name: /outer wall/i }).first()).toBeVisible()
  expect(foreign).toEqual([])
})
