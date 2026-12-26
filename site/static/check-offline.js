// Service worker of the sliced file check: the page opens again without network once it was loaded. The network always
// goes first, so an old copy never hides a new one. src/check/page/Check.tsx starts it and names the files to keep.
const NAME = self.registration.scope

async function keep(files) {
  const kept = await caches.open(NAME)
  await kept.addAll(files)
  // the files of earlier versions
  for (const request of await kept.keys()) if (!files.includes(request.url)) await kept.delete(request)
}

self.addEventListener('message', (event) => event.waitUntil(keep(event.data)))

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  event.respondWith(
    fetch(request).catch(async (error) => {
      const kept = await caches.match(request, { cacheName: NAME, ignoreVary: true })
      if (kept) return kept
      throw error
    }),
  )
})
