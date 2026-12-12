import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import * as S from '../sync/controller';
import { Icon } from './primitives';

/** Connecté mais appareil non relié (première connexion ici) : rappel discret, sans fenêtre qui s'impose. */
export default function SyncNotice() {
  const s = S.useSync();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [hidden, setHidden] = useState(() => sessionStorage.getItem('byk-sync-notice') === 'off');
  if (!s.ready || !s.user || s.enabled || hidden || pathname.startsWith('/parametres')) return null;
  const hide = () => { sessionStorage.setItem('byk-sync-notice', 'off'); setHidden(true); };
  return (
    <div className="byk-notice" role="status">
      <Icon name="sync" size={18} />
      <span>{s.error ? 'Synchronisation suspendue sur cet appareil.' : `Connecté (${s.user.email}). Relie cet appareil pour retrouver tes données.`}</span>
      <button type="button" className="byk-btn byk-btn--sm byk-btn--accent" onClick={() => nav('/parametres#compte')}>{s.error ? 'Voir' : 'Relier'}</button>
      <button type="button" className="byk-iconbtn" aria-label="Masquer" onClick={hide}><Icon name="close" size={16} /></button>
    </div>
  );
}
