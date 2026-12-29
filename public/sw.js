// Built files carry a hash in their name and never change; the page itself is fetched fresh when there is a network.
const CACHE = 'quarterturn-1'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  const fresh = async () => {
    const response = await fetch(request)
    if (response.ok) (await caches.open(CACHE)).put(request, response.clone())
    return response
  }
  event.respondWith(
    request.url.includes('/assets/')
      ? caches.match(request).then((hit) => hit ?? fresh())
      : fresh().catch(async () => (await caches.match(request)) ?? Response.error()),
  )
})
