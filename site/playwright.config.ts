import { defineConfig } from '@playwright/test'

// The browser test of the built site: run `pnpm build` first. The CI runner has Chrome installed, so CI downloads no browser.
export default defineConfig({
  testDir: 'src/check/page',
  testMatch: '*.browser.ts',
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  outputDir: 'node_modules/.cache/playwright',
  use: { channel: process.env.CI ? 'chrome' : undefined, baseURL: 'http://localhost:4719/filamend/' },
  webServer: {
    command: 'pnpm serve --port 4719 --no-open',
    url: 'http://localhost:4719/filamend/check',
  },
})
