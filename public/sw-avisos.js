/*
 * Avisos en el navegador. El servidor los manda cifrados; el navegador los descifra y aquí se
 * enseñan. Al pulsar uno se abre la pantalla de la app que toca. Lo carga el service worker de la PWA.
 */
self.addEventListener('push', (evento) => {
  let m = {}
  try {
    m = evento.data ? evento.data.json() : {}
  } catch {
    m = {}
  }
  const ruta = typeof m.ruta === 'string' && m.ruta.startsWith('/') ? m.ruta : '/'
  evento.waitUntil(self.registration.showNotification(m.titulo || 'Valverde Cuenta', {
    body: m.cuerpo || '',
    icon: 'iconos/icono-192.png',
    badge: 'iconos/insignia-96.png',
    lang: 'es',
    // Dos avisos de lo mismo (p. ej. dos cambios de un evento) se quedan en uno.
    tag: ruta,
    data: { ruta },
  }))
})

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close()
  const ruta = (evento.notification.data && evento.notification.data.ruta) || '/'
  const url = new URL(self.registration.scope)
  url.hash = ruta
  evento.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const app = ventanas.find((v) => v.url.startsWith(self.registration.scope) && !v.url.includes('/gestion/'))
    if (app) {
      await app.focus()
      try {
        await app.navigate(url.href)
      } catch {
        app.postMessage({ tipo: 'abrir', ruta })
      }
      return
    }
    await self.clients.openWindow(url.href)
  })())
})
