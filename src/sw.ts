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
