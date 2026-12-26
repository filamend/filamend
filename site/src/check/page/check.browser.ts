import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test('a dropped file shows its finding, and the page works without network once it is loaded', async ({ page, context }) => {
  const foreign: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== 'http://localhost:4719' && !request.url().startsWith('data:')) foreign.push(request.url())
  })
  await page.goto('check')
  const example = page.getByRole('button', { name: 'Try an example' })
  await expect(example).toBeEnabled()
  await context.setOffline(true)

  const bytes = await readFile('src/check/fixtures/step.gcode.3mf', 'base64')
  const data = await page.evaluateHandle((base64) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], 'dropped.gcode.3mf'))
    return transfer
  }, bytes)
  await page.dispatchEvent('main', 'drop', { dataTransfer: data })
  await expect(page.getByRole('heading', { level: 1, name: 'dropped.gcode.3mf' })).toBeFocused()
  await expect(page.getByRole('heading', { level: 3, name: /outer wall/i }).first()).toBeVisible()
  expect(foreign).toEqual([])
})
