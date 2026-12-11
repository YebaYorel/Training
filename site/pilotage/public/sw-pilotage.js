// Service worker de YEBA Center : notifications sur téléphone ou ordinateur.
// Le service de push (Google, Mozilla, Apple, Microsoft) n'envoie qu'un RÉVEIL SANS CONTENU : aucun nom de
// stagiaire ne transite par lui (RGPD chap. V). Réveillé, ce script lit le dernier événement sur NOTRE serveur,
// avec la session du dirigeant ; s'il n'est plus connecté, la notification dit seulement « nouvel événement ».
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  e.waitUntil(
    (async () => {
      let titre = 'YEBA Center'
      let corps = 'Nouvel événement : ouvrez YEBA Center.'
      try {
        const r = await fetch('/api/pilotage/evenements?n=1', { credentials: 'same-origin', headers: { 'X-Pilotage': '1' } })
        if (r.ok) {
          const { evenements, nonLus } = await r.json()
          if (evenements?.[0]) corps = evenements[0].titre + (nonLus > 1 ? ` (+${nonLus - 1} autre(s))` : '')
        }
      } catch {
        /* hors ligne : notification générique */
      }
      await self.registration.showNotification(titre, { body: corps, tag: 'yeba-center', renotify: true })
    })(),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    (async () => {
      const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const f = fenetres.find((c) => new URL(c.url).pathname === '/')
      if (f) {
        await f.focus()
        return f.navigate('/#alertes')
      }
      return self.clients.openWindow('/#alertes')
    })(),
  )
})
