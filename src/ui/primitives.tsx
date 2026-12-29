import { useCallback, useEffect, useLayoutEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export type IconName =
  | 'archive' | 'arrow-left' | 'arrow-right' | 'atlas' | 'bell' | 'book' | 'calendar' | 'check' | 'check-double'
  | 'chevron-down' | 'chevron-right' | 'clock' | 'close' | 'copy' | 'download' | 'edit' | 'error' | 'eye' | 'eye-off'
  | 'filter' | 'grip' | 'help' | 'ideas' | 'inbox' | 'info' | 'layers' | 'link' | 'more' | 'moon' | 'plus' | 'repeat'
  | 'restore' | 'save' | 'search' | 'settings' | 'sort' | 'star' | 'sun' | 'trash' | 'upload' | 'warning' | 'decision'
  | 'quote' | 'offline' | 'evolution' | 'attachment' | 'atlas' | 'brain' | 'graph' | 'source' | 'play' | 'pause' | 'target' | 'vision' | 'wallet' | 'business' | 'source' | 'lock' | 'sync' | 'dashboard' | 'fold' | 'unfold' | 'list' | 'overdue' | 'body' | 'globe' | 'coins' | 'savoirs' | 'tracker' | 'journal' | 'planner' | 'flame' | 'images' | 'user' | 'bank' | 'phone' | 'cash' | 'home' | 'handshake' | 'debt' | 'crown' | 'mail' | 'receipt'
  | 'note' | 'vault' | 'idcard' | 'passport' | 'file' | 'car' | 'chart' | 'gem' | 'expand' | 'shrink' | 'report' | 'shield' | 'land' | 'device' | 'system' | 'logout' | 'box' | 'type' | 'bars' | 'table' | 'project';

/** Icône du jeu B.I.KUGAN (sprite SVG injecté une fois). */
export function Icon({ name, size = 24, label, className }: { name: IconName; size?: number; label?: string; className?: string }) {
  return (
    <svg className={`byk-icon ${className ?? ''}`} width={size} height={size} aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label} focusable="false">
      <use href={`#byk-${name}`} />
    </svg>
  );
}

/** Étoile pleine (le sprite ne fournit que le contour). */
export function StarFilled({ size = 22 }: { size?: number }) {
  return (
    <svg className="byk-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden focusable="false">
      <path d="M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.6l-5.3 2.9 1.1-5.9L3.4 9.5l6-.8z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

export function IconButton({ icon, label, onClick, active, className, size = 22, disabled }: { icon: IconName; label: string; onClick?: () => void; active?: boolean; className?: string; size?: number; disabled?: boolean }) {
  return (
    <button type="button" className={`byk-iconbtn ${active ? 'is-active' : ''} ${className ?? ''}`} aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      <Icon name={icon} size={size} />
    </button>
  );
}

/** Fenêtre modale réutilisable (focus piégé simplement, Échap pour fermer). */
export function Dialog({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  // onClose change d'identité à chaque rendu du parent : on le garde dans une référence pour que
  // le focus ne soit posé qu'à l'ouverture (sinon chaque enregistrement le ramenait au premier champ).
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('input, textarea, select, button:not(.byk-dialog__close)');
    (first ?? ref.current)?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); } };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, []);
  return createPortal(
    <div className="byk-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className={`byk-dialog ${wide ? 'byk-dialog--wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}>
        <header className="byk-dialog__head">
          <h2 id={id} className="byk-hand byk-dialog__title">{title}</h2>
          <IconButton icon="close" label="Fermer" onClick={onClose} className="byk-dialog__close" />
        </header>
        <div className="byk-dialog__body">{children}</div>
        {footer && <footer className="byk-dialog__foot">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export interface MenuItem { label: string; icon?: IconName; onSelect: () => void; danger?: boolean; disabled?: boolean }

/** Menus enregistrés par leur bouton : un appui long (ou clic droit) sur l'élément ouvre le même menu à l'endroit pressé. */
export const menuRegistry = new WeakMap<HTMLElement, { label: string; items: () => MenuItem[] }>();

/** Panneau de menu (portail) : à un point (appui long) ou sous un bouton. */
export function MenuPanel({ label, items, at, onClose, anchor }: { label: string; items: MenuItem[]; at: { x: number; y: number; bottom?: number; right?: number }; onClose: (refocus?: boolean) => void; anchor?: HTMLElement | null }) {
  useEffect(() => {
    const close = (e: Event) => { const t = e.target as HTMLElement; if (!t.closest?.('.byk-menu') && !(anchor && anchor.contains(t))) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(true); };
    const resize = () => onClose();
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    window.addEventListener('resize', resize);
    const id = setTimeout(() => document.querySelector<HTMLElement>('.byk-menu [role=menuitem]')?.focus(), 0);
    return () => { clearTimeout(id); document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); window.removeEventListener('resize', resize); };
  }, [anchor, onClose]);
  const below = at.bottom ?? at.y;
  const up = below + 48 * items.length + 16 > window.innerHeight && at.y > window.innerHeight / 2;
  const left = Math.max(8, Math.min((at.right ?? at.x + 248) - 248, window.innerWidth - 256));
  const onKeyNav = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const els = [...document.querySelectorAll<HTMLElement>('.byk-menu [role=menuitem]:not([disabled])')];
    const i = els.indexOf(document.activeElement as HTMLElement);
    els[(i + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length]?.focus();
  };
  return createPortal(
    <div className={`byk-menu ${up ? 'is-up' : ''}`} role="menu" aria-label={label} style={up ? { bottom: window.innerHeight - at.y + 4, left } : { top: below + 4, left }} onKeyDown={onKeyNav}>
      {items.map((it) => (
        <button key={it.label} type="button" role="menuitem" className={`byk-menu__item ${it.danger ? 'is-danger' : ''}`} disabled={it.disabled}
          onClick={() => { onClose(); it.onSelect(); }}>
          {it.icon ? <Icon name={it.icon} size={20} /> : <span className="byk-menu__sp" />}<span>{it.label}</span>
        </button>
      ))}
    </div>,
    document.body,
  );
}

/** Menu contextuel léger, ancré sous son bouton. */
export function Menu({ label, items, icon = 'more', className, text }: { label: string; items: (MenuItem | null | false)[]; icon?: IconName; className?: string; text?: string }) {
  const [at, setAt] = useState<{ x: number; y: number; bottom: number; right: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = items.filter(Boolean) as MenuItem[];
  const latest = useRef(list);
  latest.current = list;
  useEffect(() => {
    const el = btn.current;
    if (!el) return;
    menuRegistry.set(el, { label, items: () => latest.current });
    return () => { menuRegistry.delete(el); };
  }, [label]);
  const close = useCallback((refocus?: boolean) => { setAt(null); if (refocus) btn.current?.focus(); }, []);
  const toggle = () => {
    if (at) { setAt(null); return; }
    const r = btn.current!.getBoundingClientRect();
    setAt({ x: r.left, y: r.top, bottom: r.bottom, right: r.right });
  };
  return (
    <>
      <button ref={btn} type="button" className={`${text ? 'byk-btn byk-btn--ghost' : 'byk-iconbtn'} ${className ?? ''}`} aria-label={text ? undefined : label} title={label} aria-haspopup="menu" aria-expanded={!!at} data-ctx-main={icon === 'more' ? '' : undefined} onClick={toggle}>
        <Icon name={icon} size={text ? 20 : 22} />{text}
      </button>
      {at && <MenuPanel label={label} items={list} at={at} onClose={close} anchor={btn.current} />}
    </>
  );
}

// ---------- Toasts ----------

export interface Toast { id: number; text: string; actions?: { label: string; run: () => void }[] }
let toastId = 0;
const toastListeners = new Set<(t: Toast[]) => void>();
let toasts: Toast[] = [];
const emitToasts = () => toastListeners.forEach((f) => f(toasts));

export function toast(text: string, actions?: Toast['actions'], ms = 6000) {
  const t: Toast = { id: ++toastId, text, actions };
  toasts = [...toasts.slice(-2), t];
  emitToasts();
  setTimeout(() => dismissToast(t.id), ms);
}
export function dismissToast(id: number) { toasts = toasts.filter((t) => t.id !== id); emitToasts(); }

export function Toasts() {
  const [list, setList] = useState<Toast[]>(toasts);
  useEffect(() => { toastListeners.add(setList); return () => { toastListeners.delete(setList); }; }, []);
  return (
    <div className="byk-toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className="byk-toast">
          <span>{t.text}</span>
          {t.actions?.map((a) => <button key={a.label} type="button" className="byk-link" onClick={() => { dismissToast(t.id); a.run(); }}>{a.label}</button>)}
          <IconButton icon="close" label="Fermer le message" size={18} onClick={() => dismissToast(t.id)} />
        </div>
      ))}
    </div>
  );
}

/** Champ de texte enregistré à la sortie du champ (et après une courte pause de frappe). */
export function AutoField({ value, onSave, multiline, placeholder, label, className, rows = 3, list }: { value: string; onSave: (v: string) => void; multiline?: boolean; placeholder?: string; label: string; className?: string; rows?: number; list?: string }) {
  const [v, setV] = useState(value);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const el = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  // La valeur enregistrée ne remplace pas une saisie en cours (champ actif ou modifications non enregistrées).
  useEffect(() => { if (!dirty.current && document.activeElement !== el.current) setV(value); }, [value]);
  const flush = (next = v) => { clearTimeout(timer.current); if (dirty.current) { dirty.current = false; if (next !== value) onSave(next); } };
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Le champ grandit avec son texte : jamais de ligne cachée (titre long, police agrandie, panneau étroit).
  useLayoutEffect(() => {
    const t = el.current as HTMLTextAreaElement | null;
    if (!multiline || !t) return;
    const fit = () => {
      if (rows === 1) t.style.height = 'auto';
      if (rows === 1 || t.scrollHeight > t.clientHeight) t.style.height = `${t.scrollHeight + t.offsetHeight - t.clientHeight}px`;
    };
    fit();
    void document.fonts?.ready.then(fit);
    let w = t.clientWidth;
    const ro = new ResizeObserver(() => { if (t.clientWidth !== w) { w = t.clientWidth; fit(); } });
    ro.observe(t);
    return () => ro.disconnect();
  }, [v, multiline, rows]);
  const change = (next: string) => { setV(next); dirty.current = true; clearTimeout(timer.current); timer.current = setTimeout(() => flush(next), 700); };
  const common = { ref: el, className: `byk-input ${className ?? ''}`, value: v, placeholder, 'aria-label': label, onBlur: () => flush() };
  return multiline
    ? <textarea {...common} rows={rows} onChange={(e) => change(e.target.value)}
        onKeyDown={rows === 1 ? (e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); } } : undefined} />
    : <input {...common} list={list} onChange={(e) => change(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="byk-empty">
      <svg viewBox="0 0 120 80" width="120" height="80" aria-hidden className="byk-empty__art">
        <path d="M20 14h72a6 6 0 0 1 6 6v46H26a6 6 0 0 1-6-6z" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M32 30h50M32 40h50M32 50h34" stroke="currentColor" strokeWidth="1.2" opacity=".5" />
        <path d="M98 22c6 2 10 8 8 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity=".6" />
      </svg>
      <p className="byk-hand byk-empty__title">{title}</p>
      {children && <div className="byk-muted">{children}</div>}
    </div>
  );
}

/** Écran compact (Fold7 plié : < 600 px). */
export function useCompact() {
  const q = '(max-width: 599px)';
  const [c, setC] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(q).matches);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return;
    const on = () => setC(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return !!c;
}

/** Aide repliée derrière une petite icône « i » : une ligne au plus à l'écran. */
export function InfoTip({ label = 'En savoir plus', children }: { label?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className="byk-infotip">
      <button type="button" className="byk-iconbtn byk-infotip__btn" aria-expanded={open} aria-controls={id} aria-label={label} title={label} onClick={() => setOpen((o) => !o)}>
        <Icon name="info" size={18} />
      </button>
      {open && <span id={id} className="byk-infotip__text" role="note">{children}</span>}
    </span>
  );
}

/** Action principale d'un écran : barre pleine largeur en écran large, bouton rond « + » de 56 px en écran compact. */
export function MainAction({ label, onClick }: { label: string; onClick: () => void }) {
  const compact = useCompact();
  if (compact) return <button type="button" className="byk-fab" aria-label={label} title={label} onClick={onClick}><Icon name="plus" size={26} /></button>;
  return <div className="byk-dock"><button type="button" className="byk-btn byk-btn--accent byk-wide" onClick={onClick}><Icon name="plus" size={20} />{label}</button></div>;
}
