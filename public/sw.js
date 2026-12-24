const STATIC_CACHE = 'listafacil-static-v2'
const PAGES_CACHE = 'listafacil-pages-v2'
const STATIC_ORIGINS = ['/_next/static/', '/icons/']

// Error responses (and redirects) are returned to the page but never stored: static files are
// cache-first, so a stored error would be served forever.
function store(event, cacheName, response) {
  if (!response.ok) return
  const clone = response.clone()
  event.waitUntil(caches.open(cacheName).then((c) => c.put(event.request, clone)))
}

// Previous versions stored errors too. Removing only those keeps the good pages available
// offline, which renaming the caches would not.
async function removeStoredErrors(cacheName) {
  const cache = await caches.open(cacheName)
  const requests = await cache.keys()
  await Promise.all(
    requests.map(async (request) => {
      const response = await cache.match(request)
      if (response && !response.ok) await cache.delete(request)
    })
  )
}

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  const current = new Set([STATIC_CACHE, PAGES_CACHE])
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !current.has(k)).map((k) => caches.delete(k))))
      .then(() => Promise.all([...current].map(removeStoredErrors)))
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
            store(event, STATIC_CACHE, res)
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
          store(event, PAGES_CACHE, res)
          return res
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('/dashboard')))
    )
  }
})

// Sent by PwaRegister for every page opened, including by a click inside the app, which does not
// go through the 'navigate' branch above.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'CACHE_PAGE') return
  const { url } = event.data
  event.waitUntil(
    fetch(url)
      .then(async (res) => {
        if (res.ok) await (await caches.open(PAGES_CACHE)).put(url, res)
      })
      .catch(() => {
        /* offline: keep the copy already stored */
      })
  )
})
