self.addEventListener('install', (event) =>
  event.waitUntil(
    caches
      .open(cacheName)
      .then((c) => c.addAll(shell))
      .then(() => self.skipWaiting()),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith('krik-') && k !== cacheName) await caches.delete(k)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  const u = new URL(event.request.url)
  if (
    u.origin !== self.location.origin ||
    event.request.method !== 'GET' ||
    !shell.includes(u.pathname) ||
    event.request.headers.has('Authorization')
  )
    return
  event.respondWith(
    caches.open(cacheName).then(async (c) => (await c.match(u.pathname)) ?? fetch(event.request)),
  )
})
self.addEventListener('push', (e) => {
  const { text, seq } = e.data.json()
  e.waitUntil(
    self.registration.showNotification('Wicket · Krikbuzz Live', {
      body: text,
      icon: '/icon-192.png',
      tag: 'wicket-' + seq,
    }),
  )
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    self.clients
      .matchAll({ type: 'window' })
      .then((tabs) => tabs[0]?.focus() ?? self.clients.openWindow('/')),
  )
})
