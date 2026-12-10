import { useEffect, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { FUNCTIONS, ORGANS } from '../core/labels';
import { Icon } from './Icon';
import { SyncBadge } from './SyncBadge';
import { CaptureDialog } from './Capture';

const RAIL = [
  { to: '/', label: ORGANS.pilot.name, icon: 'focus', end: true },
  { to: '/actions', label: 'Actions', icon: 'list' },
  { to: '/plongee', label: FUNCTIONS.session.name, icon: 'timer' },
  { to: '/horizon', label: ORGANS.vision.name, icon: 'horizon' },
  { to: '/cortex', label: ORGANS.atlas.name, icon: 'cortex' },
  { to: '/forge', label: ORGANS.ideas.name, icon: 'forge' },
  { to: '/pulse', label: ORGANS.rhythm.name, icon: 'pulse' },
  { to: '/prisme', label: ORGANS.evolution.name, icon: 'prisme' },
  { to: '/engram', label: FUNCTIONS.memory.name, icon: 'engram' },
  { to: '/codex', label: FUNCTIONS.profile.name, icon: 'codex' },
  { to: '/nexus', label: FUNCTIONS.coreLink.name, icon: 'nexus' },
  { to: '/sas', label: FUNCTIONS.inbox.name, icon: 'inbox' },
  { to: '/scan', label: FUNCTIONS.search.name, icon: 'search' },
  { to: '/reglages', label: 'Réglages', icon: 'settings' },
];
const BOTTOM = [
  { to: '/', label: ORGANS.pilot.name, icon: 'focus', end: true },
  { to: '/cortex', label: ORGANS.atlas.name, icon: 'cortex' },
  { to: '/forge', label: ORGANS.ideas.name, icon: 'forge' },
  { to: '/plus', label: 'Plus', icon: 'more' },
];

/**
 * Coquille adaptative : rail latéral (≥700 px, Fold déplié / ordinateur) ou barre inférieure
 * (écran externe). La bascule est purement CSS : aucun composant n'est démonté au pliage,
 * donc la page, la sélection, le brouillon et la session sont préservés.
 */
export function Shell({ children }: { children: ReactNode }) {
  // Raccourci d'icône PWA « Capturer » : /?capture=1
  const [capture, setCapture] = useState(() => new URLSearchParams(location.search).get('capture') === '1');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el?.closest('input, textarea, select, [contenteditable="true"]');
      if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); setCapture(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="byk-shell">
      <a className="byk-skip" href="#main">Aller au contenu</a>
      <nav className="byk-rail" aria-label="Navigation principale">
        <div className="byk-brand">
          {/* Marque du pack V2 (logo-mark.svg), en ligne pour suivre la couleur du thème. */}
          <svg className="byk-brand__mark" viewBox="0 0 96 64" fill="none" aria-hidden="true"><g stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 32 Q48 -3 86 29" /><path d="M86 35 Q48 67 10 32" /><circle cx="48" cy="32" r="12.2" /></g></svg>
          <span className="byk-heading">Byakugan</span></div>
        {RAIL.map((r) => (
          <NavLink key={r.to} to={r.to} end={r.end} className="byk-rail__link">
            <Icon name={r.icon} /> <span>{r.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="byk-body">
        <header className="byk-top">
          <SyncBadge />
          <NavLink to="/scan" className="byk-btn byk-btn--ghost byk-top__search" aria-label={`${FUNCTIONS.search.name} : rechercher`}><Icon name="search" /></NavLink>
          <button className="byk-btn byk-btn--primary byk-top__capture" onClick={() => setCapture(true)} aria-keyshortcuts="N">
            <Icon name="bolt" /> <span>{FUNCTIONS.capture.name}</span>
          </button>
        </header>
        <main id="main" className="byk-main byk-paper" tabIndex={-1}>{children}</main>
      </div>
      <button className="byk-fab" onClick={() => setCapture(true)} aria-label={`${FUNCTIONS.capture.name} : capturer une pensée`}>
        <Icon name="bolt" size={28} />
      </button>
      <nav className="byk-bottom-nav" aria-label="Navigation principale">
        {BOTTOM.map((r) => (
          <NavLink key={r.to} to={r.to} end={r.end} className="byk-bottom-nav__link">
            <Icon name={r.icon} /> <span>{r.label}</span>
          </NavLink>
        ))}
      </nav>
      <CaptureDialog open={capture} onClose={() => setCapture(false)} />
    </div>
  );
}
