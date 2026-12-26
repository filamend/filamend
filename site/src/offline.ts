/** Keeps the page's own files in the browser, so that it opens again without network. */
export async function keep(script: string) {
  // before the first wait: afterwards somebody may be on another page
  const loaded = performance.getEntriesByType('resource').map((entry) => entry.name)
  const files = [location.origin + location.pathname, ...loaded].filter((name) => name.startsWith(`${location.origin}/`))
  await navigator.serviceWorker.register(script)
  const { active } = await navigator.serviceWorker.ready
  active?.postMessage([...new Set(files)])
}
