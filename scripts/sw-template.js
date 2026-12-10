const cacheName = '__CACHE__'
const assets = '__ASSETS__'
const scope = new URL(self.registration.scope)

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(assets)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key.startsWith('alat-gambar-') && key !== cacheName,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname))
    return

  if (event.request.mode === 'navigate') {
    const page = url.pathname.replace(/\/?$/, '/') + 'index.html'
    if (!assets.includes(page)) return
    event.respondWith(
      caches
        .open(cacheName)
        .then(
          async (cache) => (await cache.match(page)) ?? fetch(event.request),
        ),
    )
  } else if (assets.includes(url.pathname)) {
    event.respondWith(
      caches
        .open(cacheName)
        .then(
          async (cache) =>
            (await cache.match(url.pathname)) ?? fetch(event.request),
        ),
    )
  }
})
