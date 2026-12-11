import { useEffect, useState } from 'react';
import { useSettings } from '../data/hooks';
import { Icon } from './primitives';

const OFF_KEY = 'byk-fs-off';
const supported = () => typeof document !== 'undefined' && !!document.documentElement.requestFullscreen && document.fullscreenEnabled !== false;
const isFs = () => typeof document !== 'undefined' && !!document.fullscreenElement;

export async function enterFullscreen() {
  try { sessionStorage.removeItem(OFF_KEY); } catch { /* */ }
  if (supported() && !isFs()) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
}
export async function exitFullscreen() {
  try { sessionStorage.setItem(OFF_KEY, '1'); } catch { /* */ }
  if (isFs()) await document.exitFullscreen().catch(() => undefined);
}

export function useFullscreen() {
  const [on, setOn] = useState(isFs);
  useEffect(() => {
    const f = () => setOn(isFs());
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  return { on, supported: supported(), toggle: () => void (on ? exitFullscreen() : enterFullscreen()) };
}

/**
 * Plein écran par défaut : les navigateurs exigent un geste de l'utilisateur, la demande part donc au premier
 * toucher/clic de la session (sauf si l'utilisateur l'a quitté). En plein écran, un petit bouton discret permet de réduire.
 */
export function FullscreenManager() {
  const s = useSettings();
  const { on } = useFullscreen();
  const want = s.fullscreen !== false;
  useEffect(() => {
    if (!want || !supported() || navigator.webdriver || matchMedia('(display-mode: fullscreen)').matches) return;
    let off = false; try { off = sessionStorage.getItem(OFF_KEY) === '1'; } catch { /* */ }
    if (off) return;
    const go = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable="true"], a[target="_blank"], a[download]')) return;
      cleanup();
      if (!isFs()) void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
    };
    const cleanup = () => { window.removeEventListener('pointerup', go, true); window.removeEventListener('keydown', go, true); };
    window.addEventListener('pointerup', go, true);
    window.addEventListener('keydown', go, true);
    return cleanup;
  }, [want]);
  if (!on) return null;
  return (
    <button type="button" className="byk-fsexit" aria-label="Réduire (quitter le plein écran)" title="Réduire" onClick={() => void exitFullscreen()}>
      <Icon name="shrink" size={16} />
    </button>
  );
}
