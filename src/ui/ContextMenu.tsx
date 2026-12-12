import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MenuPanel, menuRegistry, toast, type MenuItem } from './primitives';

/**
 * Menu contextuel de l'application : un appui long (tactile) ou un clic droit affiche
 * le menu de l'élément pressé (le même que son bouton « ⋯ »), ou à défaut un menu
 * d'actions générales — jamais celui du navigateur. Les champs de saisie gardent le
 * menu natif (copier, coller…), tout comme un texte sélectionné.
 */

/** Conteneurs qui délimitent « l'élément » pressé : une ligne, un en-tête, une carte. */
const SCOPE = 'li, tr, [role="row"], [role="listitem"], .byk-nav__row, .byk-group__head, .byk-viewhead, .byk-listhead, header, article, [data-ctx-scope]';
const EDITABLE = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';
const ACTION = 'a[href], button, [role="button"], [role="link"], [role="tab"], [role="checkbox"], [role="menuitemradio"], summary';
const HOLD_MS = 520;

function registeredIn(scope: Element) {
  const btns = [...scope.querySelectorAll<HTMLElement>('[aria-haspopup="menu"]')].filter((b) => menuRegistry.has(b) && b.parentElement?.closest(SCOPE) === scope);
  return btns.find((b) => b.hasAttribute('data-ctx-main')) ?? btns[0];
}

/** Le menu propre à l'élément pressé, s'il en a un. */
export function findElementMenu(target: Element) {
  for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
    if (el instanceof HTMLElement && menuRegistry.has(el)) return menuRegistry.get(el)!;
    if (el.matches(SCOPE)) {
      const b = registeredIn(el);
      return b ? menuRegistry.get(b)! : null;
    }
  }
  return null;
}

const nameOf = (el: Element) => (el.getAttribute('aria-label') || (el as HTMLElement).innerText || el.textContent || '').replace(/\s+/g, ' ').trim();

async function copy(text: string, done: string) {
  try { await navigator.clipboard.writeText(text); toast(done); } catch { toast('Copie impossible sur cet appareil.'); }
}

export function ContextMenuLayer() {
  const nav = useNavigate();
  const [menu, setMenu] = useState<{ x: number; y: number; label: string; items: MenuItem[] } | null>(null);
  const navRef = useRef(nav);
  navRef.current = nav;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let start: { x: number; y: number } | null = null;
    let held = 0;   // ouverture par appui long (tactile)
    let ctxAt = 0;  // ouverture par l'événement contextmenu

    const generic = (target: Element): MenuItem[] => {
      const act = target.closest(ACTION);
      const items: MenuItem[] = [];
      if (act) {
        const name = nameOf(act);
        items.push({ label: name && name.length <= 40 && !/^ouvrir/i.test(name) ? `Ouvrir « ${name} »` : 'Ouvrir', icon: 'arrow-right', onSelect: () => (act as HTMLElement).click() });
        const href = act.getAttribute('href');
        if (href && act instanceof HTMLAnchorElement) items.push({ label: 'Copier le lien', icon: 'link', onSelect: () => void copy(act.href, 'Lien copié.') });
      }
      const text = nameOf(act ?? target).slice(0, 500);
      if (text) items.push({ label: 'Copier le texte', icon: 'copy', onSelect: () => void copy(text, 'Texte copié.') });
      items.push({ label: 'Rechercher', icon: 'search', onSelect: () => navRef.current('/recherche') });
      if (window.location.pathname !== '/') items.push({ label: 'Ma journée', icon: 'sun', onSelect: () => navRef.current('/') });
      if (window.history.length > 1) items.push({ label: 'Retour', icon: 'arrow-left', onSelect: () => navRef.current(-1) });
      return items;
    };

    const open = (target: Element, x: number, y: number) => {
      const own = findElementMenu(target);
      const items = own ? own.items() : generic(target);
      if (!items.length) return;
      setMenu({ x, y, label: own?.label ?? 'Menu contextuel', items });
    };

    const nativeAllowed = (t: Element) => !!t.closest(EDITABLE) || !!String(window.getSelection() ?? '').trim();

    const onContext = (e: MouseEvent) => {
      const t = e.target;
      if (!(t instanceof Element) || nativeAllowed(t)) return;
      e.preventDefault();
      clearTimeout(timer);
      if (Date.now() - held < 900) return; // déjà ouvert par l'appui long
      ctxAt = Date.now();
      open(t, e.clientX, e.clientY);
    };

    const onTouchStart = (e: TouchEvent) => {
      clearTimeout(timer);
      const t = e.target;
      if (e.touches.length !== 1 || !(t instanceof Element) || t.closest(EDITABLE) || t.closest('.byk-menu')) return;
      const p = e.touches[0];
      start = { x: p.clientX, y: p.clientY };
      timer = setTimeout(() => {
        if (Date.now() - ctxAt < 900) return; // le navigateur a déjà signalé l'appui long
        held = Date.now();
        navigator.vibrate?.(8);
        open(t, start!.x, start!.y);
      }, HOLD_MS);
    };
    const onTouchMove = (e: TouchEvent) => {
      const p = e.touches[0];
      if (start && p && Math.hypot(p.clientX - start.x, p.clientY - start.y) > 10) clearTimeout(timer);
    };
    const onTouchEnd = () => clearTimeout(timer);
    // Après un appui long, le relâchement ne doit pas aussi « cliquer » l'élément.
    const onClick = (e: MouseEvent) => {
      if (Date.now() - held < 700 && !(e.target as Element).closest?.('.byk-menu')) { e.preventDefault(); e.stopPropagation(); }
    };

    document.addEventListener('contextmenu', onContext);
    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchmove', onTouchMove, { passive: true });
    document.addEventListener('touchend', onTouchEnd);
    document.addEventListener('touchcancel', onTouchEnd);
    document.addEventListener('click', onClick, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('contextmenu', onContext);
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('touchcancel', onTouchEnd);
      document.removeEventListener('click', onClick, true);
    };
  }, []);

  const close = useCallback(() => setMenu(null), []);
  return menu ? <MenuPanel label={menu.label} items={menu.items} at={menu} onClose={close} /> : null;
}
