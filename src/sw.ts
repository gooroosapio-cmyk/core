/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope;

// Cache applicatif versionné (géré par Workbox). Ne touche jamais IndexedDB : la base locale,
// la file d'opérations et les brouillons survivent à toutes les mises à jour.
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Navigation hors ligne : toutes les routes internes servent l'application en cache.
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api\//] }));

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') void self.skipWaiting();
});

// Notifications push (Lot 4) : contenu générique, aucune donnée personnelle dans la charge utile.
self.addEventListener('push', (event) => {
  let p: { title?: string; body?: string; url?: string; tag?: string } = {};
  try { p = event.data?.json() ?? {}; } catch { p = { body: event.data?.text() }; }
  event.waitUntil(self.registration.showNotification(p.title ?? 'BYAKUGAN', {
    body: p.body ?? '', tag: p.tag, icon: '/icon-192.png', badge: '/maskable-192.png', data: { url: p.url ?? '/' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data?.url as string) ?? '/', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.startsWith(self.location.origin) && 'focus' in w) { await w.focus(); await (w as WindowClient).navigate(url).catch(() => undefined); return; }
    }
    await self.clients.openWindow(url);
  })());
});
