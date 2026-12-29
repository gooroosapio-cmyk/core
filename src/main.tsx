import '@fontsource/caveat/500.css';
import { effectiveTheme } from './domain/theme';
import '@fontsource/caveat/600.css';
import './styles.css';
import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import sprite from './assets/sprite.svg?raw';
import { App } from './App';
import { useSettings } from './data/hooks';
import { openProfileDb } from './data/db';
import { sessionUserId, syncConfigured } from './sync/client';
import Dexie from 'dexie';
import { toast } from './ui/primitives';

// Jeu d'icônes injecté une seule fois (fichier local, sans script).
const holder = document.createElement('div');
holder.hidden = true;
holder.setAttribute('aria-hidden', 'true');
holder.innerHTML = sprite;
document.body.prepend(holder);

const BG: Record<string, string> = { clair: '#F6F5FC', nuit: '#14131C', screen: '#FFFFFF', beige: '#F7F1E6', white: '#FFFFFF', ivory: '#F4EFE5', sage: '#E5EBE0', lavender: '#EDE7F4', graphite: '#222328', midnight: '#1D2939', forest: '#202D26' };

const DARK = new Set(['nuit', 'graphite', 'midnight', 'forest']);

/** Applique thème, couleurs secondaires, texture et taille de texte sur <html>. « Automatique » suit le mode clair/sombre du système. */
function ThemeSync() {
  const s = useSettings();
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const theme = effectiveTheme(s, mq.matches);
      const root = document.documentElement;
      root.dataset.theme = theme;
      root.dataset.texture = s.texture && !['screen', 'clair', 'nuit'].includes(theme) ? 'on' : 'off';
      root.dataset.mode = DARK.has(theme) ? 'dark' : 'light';
      root.dataset.accent = s.accent ?? 'theme';
      root.dataset.tones = (s.tones ?? 'auto') === 'auto' ? (['screen', 'clair', 'nuit'].includes(theme) ? 'vivid' : 'soft') : s.tones!;
      root.dataset.text = s.largeText ? 'large' : 'normal';
      root.dataset.cardart = s.cardArt === false ? 'off' : 'on';
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', BG[theme]);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [s.theme, s.colorMode, s.lightTheme, s.darkTheme, s.texture, s.largeText, s.accent, s.tones, s.cardArt]);
  return null;
}

/**
 * 3.11 : une fois par appareil, les anciennes copies locales (mode sans compte, copies d'un autre compte) sont retirées
 * sans rien demander. Les données des comptes sont sur le serveur et ne sont pas touchées : elles reviennent à la connexion.
 */
const WIPE_KEY = 'byk-local-wiped-311';
async function clearOldCopies() {
  if (!syncConfigured) return;
  try {
    if (localStorage.getItem(WIPE_KEY)) return;
    for (const n of (await Dexie.getDatabaseNames()).filter((x) => x.startsWith('byakugan'))) { try { await Dexie.delete(n); } catch { /* occupée */ } }
    for (const k of Object.keys(localStorage)) if (k === 'byk-db-legacy-owner' || k.startsWith('byk-sync-pref:')) localStorage.removeItem(k);
    localStorage.setItem(WIPE_KEY, new Date().toISOString());
  } catch { /* stockage indisponible */ }
}

// Compte hermétique : la base locale du compte connecté est ouverte avant tout affichage.
void clearOldCopies().then(() => openProfileDb(sessionUserId())).catch(() => undefined).then(() => {
  // Synchronisation : ne se charge que si une session existe déjà sur cet appareil.
  void import('./sync/controller').then((m) => m.initSync());
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter>
        <ThemeSync />
        <App />
      </BrowserRouter>
    </StrictMode>,
  );
});

// Demande au navigateur de ne pas effacer la base locale sous pression d'espace.
void navigator.storage?.persist?.().catch(() => undefined);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  // Mise à jour : cherchée à chaque retour dans l'application, puis appliquée quand elle passe en arrière-plan
  // (jamais pendant une saisie ni avec une fenêtre ouverte). Sinon un onglet resté ouvert garde l'ancienne version.
  let ready = false;
  const busy = () => !!document.querySelector('[role="dialog"]') || !!document.activeElement?.matches('input, textarea, select, [contenteditable="true"]');
  const update = registerSW({
    onRegisteredSW(_url, reg) {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void reg?.update().catch(() => undefined);
        else if (ready && !busy()) void update(true);
      });
    },
    onNeedRefresh() { ready = true; toast('Une nouvelle version est prête.', [{ label: 'Mettre à jour', run: () => void update(true) }], 60_000); },
    onOfflineReady() { toast('Application disponible hors ligne.'); },
  });
}
