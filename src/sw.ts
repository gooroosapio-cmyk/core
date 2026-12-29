/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope;

// Cache applicatif versionné. Le service worker ne touche jamais IndexedDB :
// les données de l'utilisateur survivent à toutes les mises à jour.
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html')));

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});

// Clic sur un rappel affiché par l'application : ouvre (ou ramène) la fiche concernée.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification.data ?? {}) as { url?: string; key?: string };
  // Boutons « Terminer » et « Plus tard » : l'application applique l'action à son ouverture (le service worker ne lit aucune donnée).
  const act = event.action === 'done' || event.action === 'snooze' ? event.action : '';
  const path = act && data.key ? `/notifications?notif=${encodeURIComponent(data.key)}&do=${act}` : data.url ?? '/';
  const url = new URL(path, self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.startsWith(self.location.origin)) { await w.focus(); await w.navigate(url).catch(() => undefined); return; }
    }
    await self.clients.openWindow(url);
  })());
});
