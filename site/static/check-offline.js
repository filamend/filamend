// Service worker of the sliced file check and the tuning log: a page opens again without network once it was loaded. The
// network always goes first, so an old copy never hides a new one. src/offline.ts starts it and names the files to keep,
// the page itself first: each page has its own copy.
async function keep(files) {
  const kept = await caches.open(files[0])
  await kept.addAll(files)
  // the first version had one copy, of the check, named by the scope: it goes only once the check has its new one
  const first = self.registration.scope
  if (await caches.match(files[0], { cacheName: first, ignoreVary: true })) await caches.delete(first)
  // the files of earlier versions
  for (const request of await kept.keys()) if (!files.includes(request.url)) await kept.delete(request)
}

self.addEventListener('message', (event) => event.waitUntil(keep(event.data.files)))

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  event.respondWith(
    fetch(request).catch(async (error) => {
      const kept = await caches.match(request, { ignoreVary: true })
      if (kept) return kept
      throw error
    }),
  )
})
