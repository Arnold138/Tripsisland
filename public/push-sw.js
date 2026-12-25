// Ajouté au service worker généré (voir importScripts dans vite.config.ts).
// iOS retire l'abonnement si une notification reçue n'est pas affichée : on affiche toujours quelque chose.
self.addEventListener('push', (event) => {
  let n = {};
  try { n = event.data.json(); } catch { /* contenu illisible */ }
  event.waitUntil(self.registration.showNotification(n.title || 'TripIsland', {
    body: n.body || 'Du nouveau dans votre voyage.', tag: n.id, lang: 'fr', icon: 'icon-192.png',
    data: { trip: n.trip || null, tab: n.tab || null, day: n.day || null }
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { trip, tab, day } = event.notification.data || {};
  event.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window' });
    if (open) {
      open.postMessage({ type: 'tripisland:ouvrir', trip, tab, day });
      return open.focus();
    }
    const url = new URL(self.registration.scope);
    if (trip) { url.searchParams.set('voyage', trip); if (tab) url.searchParams.set('onglet', tab); if (day) url.searchParams.set('jour', day); }
    return self.clients.openWindow(url.href);
  })());
});
