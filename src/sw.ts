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

// Notification envoyée par le serveur, application fermée ou non (3.17). Le texte arrive chiffré, le navigateur le déchiffre pour cette page seule.
self.addEventListener('push', (event) => {
  let p: { title?: string; body?: string; tag?: string; url?: string; actions?: { action: string; title: string }[] } = {};
  try { p = event.data?.json() ?? {}; } catch { /* message illisible : texte neutre ci-dessous (le navigateur exige un affichage) */ }
  event.waitUntil(self.registration.showNotification(p.title ?? 'B.I.KUGAN', {
    body: p.body ?? 'Ouvre l’application pour voir ce qui t’attend.', tag: p.tag ?? 'byk', renotify: true,
    data: { url: p.url ?? '/notifications', key: p.tag }, icon: '/icons/icon-192.png?v=2', badge: '/icons/badge-96.png', actions: p.actions ?? [],
  } as NotificationOptions));
});

// Clic sur un rappel affiché par l'application ou par le serveur : ouvre (ou ramène) la fiche concernée.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification.data ?? {}) as { url?: string; key?: string };
  // Boutons « Terminer » et « Plus tard » : l'application applique l'action à son ouverture (le service worker ne lit aucune donnée).
  const act = event.action === 'done' || event.action === 'snooze' ? event.action : '';
  const path = act && data.key ? `/notifications?notif=${encodeURIComponent(data.key)}&do=${act}` : data.url ?? '/';
  const url = new URL(path.startsWith('/') && !path.startsWith('//') ? path : '/', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.startsWith(self.location.origin)) { await w.focus(); await w.navigate(url).catch(() => undefined); return; }
    }
    await self.clients.openWindow(url);
  })());
});
