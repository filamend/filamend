// pnpm-workspace.yaml forces a fixed domutils on Docusaurus and patches it. These consumers need not run in a build
// of this site: cheerio selectors and pretty-error (webpack's HTML error page). Goes with the override.
import { createRequire } from 'node:module'
import { expect, test } from 'vitest'

// the require of the last package in a chain of dependencies, resolved the way each package resolves it
const from = (...chain: string[]) =>
  chain.reduce((parent, name) => createRequire(parent.resolve(name)), createRequire(import.meta.url))

test('cheerio selects', () => {
  const $ = from('@docusaurus/preset-classic', '@docusaurus/plugin-content-blog')('cheerio').load(
    '<div><p class="a">one</p><p>two</p></div>',
  )
  expect($('p').text()).toBe('onetwo')
  // cheerio-select runs these itself
  expect($('p:first').text()).toBe('one')
  expect($('div:has(.a) > p:not(.a)').text()).toBe('two')
})

test('pretty-error renders an error with its stack', () => {
  // by its package.json: the package has no main module
  const PrettyError = from('@docusaurus/core/package.json', 'html-webpack-plugin')('pretty-error')
  const text = new PrettyError().render(new Error('boom'))
  expect(text).toMatch(/boom/)
  expect(text).toMatch(/domutils\.test\.mts/)
})
