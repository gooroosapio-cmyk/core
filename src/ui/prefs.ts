/** Préférences d'affichage propres à l'appareil (pas des données métier). */
export type Mode = 'light' | 'dark' | 'system';
export type Accent = 'violet' | 'sage' | 'blue';
export interface Prefs { mode: Mode; accent: Accent; texture: boolean; largeText: boolean }

const KEY = 'byk-prefs';
const DEFAULTS: Prefs = { mode: 'system', accent: 'violet', texture: true, largeText: false };

export function loadPrefs(): Prefs {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return DEFAULTS; }
}

export function applyPrefs(p: Prefs) {
  const html = document.documentElement;
  const dark = p.mode === 'dark' || (p.mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  html.dataset.mode = dark ? 'dark' : 'light';
  if (p.accent === 'violet') delete html.dataset.accent; else html.dataset.accent = p.accent;
  html.dataset.texture = p.texture ? 'on' : 'off';
  if (p.largeText) html.dataset.text = 'large'; else delete html.dataset.text;
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', dark ? '#191B20' : '#F6F3EB');
}

export function savePrefs(p: Prefs) {
  localStorage.setItem(KEY, JSON.stringify(p));
  applyPrefs(p);
}
