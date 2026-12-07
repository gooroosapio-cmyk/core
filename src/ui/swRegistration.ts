import { registerSW } from 'virtual:pwa-register';

/**
 * Enregistrement du service worker dès le démarrage (y compris sur l'écran de connexion),
 * pour que l'application soit disponible hors ligne dès la première visite réussie.
 */
type Listener = (ready: boolean) => void;
let needRefresh = false;
const listeners = new Set<Listener>();
let update: ((reload?: boolean) => Promise<void>) | null = null;

export function startServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  update = registerSW({
    immediate: true,
    onNeedRefresh() { needRefresh = true; listeners.forEach((l) => l(true)); },
    onRegisteredSW(_url, reg) { if (reg) setInterval(() => { void reg.update(); }, 60 * 60 * 1000); },
  });
}
export function onNeedRefresh(l: Listener) { listeners.add(l); l(needRefresh); return () => { listeners.delete(l); }; }
export function applyUpdate() { return update?.(true); }
