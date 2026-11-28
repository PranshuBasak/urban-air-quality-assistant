const cacheName = 'clearday-__CACHE_VERSION__'
const assets = __PRECACHE_ASSETS__

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    await cache.addAll(assets.map((asset) => new Request(asset, { cache: 'reload' })))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((key) => key.startsWith('clearday-') && key !== cacheName)
      .map((key) => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return
  if (event.request.mode === 'navigate' && url.pathname === '/') {
    event.respondWith(fetch(event.request).catch(async () => {
      const cache = await caches.open(cacheName)
      return (await cache.match('/')) ?? Response.error()
    }))
  } else if (assets.includes(url.pathname) && url.pathname !== '/') {
    event.respondWith((async () => (await (await caches.open(cacheName)).match(url.pathname)) ?? fetch(event.request))())
  }
})
