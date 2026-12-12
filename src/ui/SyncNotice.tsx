import { useLocation, useNavigate } from 'react-router-dom';
import * as S from '../sync/controller';
import { Icon } from './primitives';

/**
 * 3.11 : la synchronisation est automatique. Bandeau discret seulement pendant la première récupération
 * des données du compte sur cet appareil, ou en cas d'erreur (avec un bouton pour réessayer).
 */
export default function SyncNotice() {
  const s = S.useSync();
  const nav = useNavigate();
  const { pathname } = useLocation();
  if (!s.ready || !s.user || pathname.startsWith('/parametres')) return null;
  if (s.status === 'syncing' && !s.lastSync) {
    return <div className="byk-notice" role="status"><Icon name="sync" size={18} /><span>Récupération des données de ton compte…</span></div>;
  }
  if (s.status === 'error') {
    return (
      <div className="byk-notice" role="status">
        <Icon name="warning" size={18} />
        <span>Synchronisation interrompue : {s.error}</span>
        <button type="button" className="byk-btn byk-btn--sm byk-btn--accent" onClick={() => void S.syncNow()}>Réessayer</button>
        <button type="button" className="byk-btn byk-btn--sm" onClick={() => nav('/parametres#compte')}>Détails</button>
      </div>
    );
  }
  return null;
}
