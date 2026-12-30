const version = 'obpc-offline-v14'
const staticFiles = [
  '/biblia/livre.json', '/biblia/onbv.json', '/biblia/LICENCA-ONBV.txt', '/biblia/LICENCA.txt', '/icons/acervo/0-0.png',
  '/icons/social/spotify.png', '/icons/social/instagram.png', '/icons/social/facebook.png', '/icons/social/tiktok.png', '/icons/social/youtube.png', '/icons/social/whatsapp.png',
  '/offline.html', '/preferences.js', '/favicon.ico', '/favicon-16x16.png', '/favicon-32x32.png', '/icons/192.png', '/icons/512.png', '/icons/icon-maskable-512.png', '/icons/apple-touch-icon.png', '/icons/obpc-app-192-v2.png', '/icons/obpc-app-512-v2.png', '/icons/obpc-app-maskable-512-v2.png', '/icons/obpc-app-apple-180-v2.png', '/favicon-v2.ico', '/favicon-v2-16x16.png', '/favicon-v2-32x32.png', '/icons/official-logo.webp', '/icons/obpc-oficial.webp', '/icons/church.webp',
  '/icons/youtube.webp', '/icons/facebook.webp', '/icons/instagram.webp', '/icons/tiktok.webp', '/icons/whatsapp.webp',
]
const offlineRoutes = new Set(['/app','/app/agenda','/app/configuracoes','/app/versiculo'])

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(version)
    const shell = await fetch('/', { cache:'reload' })
    if (!shell.ok) throw Error('Aplicativo indisponível')
    const html = await shell.clone().text()
    const assets = Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), (match) => match[1])
    await cache.addAll([...staticFiles,...new Set(assets)])
    await cache.put('/app-offline-shell',shell)
    await self.skipWaiting()
  })())
})
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith('obpc-offline-') && key !== version).map((key) => caches.delete(key))
  )).then(() => self.clients.claim()))
})
self.addEventListener('message', (event) => {
  if (event.data === 'obpc-activate-update') event.waitUntil(self.skipWaiting())
})
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(async () => {
      const file = offlineRoutes.has(url.pathname) ? '/app-offline-shell' : '/offline.html'
      return (await caches.match(file)) || Response.error()
    }))
    return
  }
  if (staticFiles.includes(url.pathname) || url.pathname.startsWith('/assets/')) {
    event.respondWith((async () => {
      const cache = await caches.open(version)
      // Os arquivos estáticos são públicos e têm a mesma representação com ou sem Origin.
      const cached = await cache.match(event.request, { ignoreVary: true })
      return cached || fetch(event.request)
    })())
  }
})
self.addEventListener('push', (event) => {
  let payload = {}
  try { payload = event.data?.json() ?? {} } catch {}
  const title = typeof payload.title === 'string' ? payload.title : 'OBPC Vila Mineir\u00e3o'
  const body = typeof payload.body === 'string' ? payload.body : 'H\u00e1 uma atualiza\u00e7\u00e3o na sua \u00e1rea de integrante.'
  const url = typeof payload.url === 'string' && payload.url.startsWith('/app') ? payload.url : '/app/notificacoes'
  event.waitUntil(self.registration.showNotification(title, {
    body, icon: '/icons/192.png', tag: typeof payload.tag === 'string' ? payload.tag : 'obpc-atualizacoes', data: { url },
  }))
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow(event.notification.data?.url || '/app/notificacoes'))
})
