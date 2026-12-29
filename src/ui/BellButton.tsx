import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { headline } from '../domain/notifications';
import { NotifCard } from './NotifCard';
import { Icon } from './primitives';
import { useNotifications } from './useNotifications';

const HOLD_MS = 500;

/** Cloche : compte les cartes à voir (« En retard » et « Aujourd'hui »). Appui long en écran compact : aperçu des trois premières. */
export function BellButton({ compact }: { compact?: boolean }) {
  const nav = useNavigate();
  const { groups } = useNotifications();
  const [peek, setPeek] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const held = useRef(false);
  const late = groups.urgent.length, count = groups.count;
  const first = [...groups.urgent, ...groups.today, ...groups.soon].slice(0, 3);
  const cancel = () => clearTimeout(timer.current);
  useEffect(() => cancel, []);

  useEffect(() => {
    if (!peek) return;
    panel.current?.focus();
    // Les menus et fenêtres ouverts depuis une carte sont posés hors du panneau : ils ne le ferment pas.
    const out = (e: Event) => { const t = e.target as HTMLElement; if (!t.closest?.('.byk-peek, .byk-menu, .byk-overlay, .byk-toasts, .byk-bell')) setPeek(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPeek(false); btn.current?.focus(); } };
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); };
  }, [peek]);

  return (
    <>
      <button ref={btn} type="button" className="byk-iconbtn byk-bell" title="Notifications"
        aria-label={`Notifications${count ? ` (${count} à voir${late ? `, dont ${late} en retard` : ''})` : ''}`}
        onPointerDown={() => { held.current = false; if (compact) timer.current = setTimeout(() => { held.current = true; setPeek(true); }, HOLD_MS); }}
        onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel}
        onContextMenu={(e) => { if (compact) { e.preventDefault(); e.stopPropagation(); } }}
        onClick={() => { cancel(); if (held.current) { held.current = false; return; } setPeek(false); nav('/notifications'); }}>
        <Icon name="bell" size={22} />{count > 0 && <span className={`byk-dot ${late ? 'has-late' : ''}`}>{count > 9 ? '9+' : count}</span>}
      </button>
      {peek && createPortal(
        <div ref={panel} className="byk-peek" role="dialog" aria-label="Aperçu des notifications" tabIndex={-1}>
          <p className="byk-peek__head">{headline(groups)}</p>
          {first.length > 0 && <ul className="byk-ncards">{first.map((n) => <NotifCard key={n.key} n={n} onLeave={() => setPeek(false)} />)}</ul>}
          <button type="button" className="byk-btn byk-peek__all" onClick={() => { setPeek(false); nav('/notifications'); }}>Tout voir</button>
        </div>, document.body)}
    </>
  );
}
