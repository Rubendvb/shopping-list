const STATIC_CACHE = 'listafacil-static-v2'
const PAGES_CACHE = 'listafacil-pages-v2'
const STATIC_ORIGINS = ['/_next/static/', '/icons/']

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  const current = new Set([STATIC_CACHE, PAGES_CACHE])
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !current.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)

  // Only handle same-origin requests
  if (url.origin !== self.location.origin) return

  const isStatic = STATIC_ORIGINS.some((p) => url.pathname.startsWith(p))

  if (isStatic) {
    // Cache-first: static JS/CSS/images rarely change
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            const clone = res.clone()
            caches.open(STATIC_CACHE).then((c) => c.put(request, clone))
            return res
          })
      )
    )
    return
  }

  if (request.mode === 'navigate') {
    // Network-first for pages; fall back to cache when offline
    event.respondWith(
      fetch(request)
        .then((res) => {
          const clone = res.clone()
          caches.open(PAGES_CACHE).then((c) => c.put(request, clone))
          return res
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('/dashboard')))
    )
  }
})
