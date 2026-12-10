import { Link } from 'react-router-dom';
import { useApp, useSyncStatus } from '../core/AppContext';
import { fmtRelative } from './format';

/** État de synchronisation honnête : « Synchronisé » uniquement après confirmation serveur. */
export function describeSync(s: ReturnType<typeof useSyncStatus>, localOnly = false) {
  if (localOnly) return { tone: 'info', label: 'Mode découverte · données sur cet appareil' };
  if (s.conflicts > 0) return { tone: 'error', label: `${s.conflicts} conflit${s.conflicts > 1 ? 's' : ''} à résoudre` };
  if (s.phase === 'auth') return { tone: 'error', label: 'Session expirée — reconnexion requise' };
  if (s.phase === 'error') return { tone: 'error', label: 'Erreur de synchronisation' };
  if (s.rejected > 0) return { tone: 'error', label: `${s.rejected} opération${s.rejected > 1 ? 's' : ''} refusée${s.rejected > 1 ? 's' : ''}` };
  if (s.phase === 'syncing') return { tone: 'info', label: 'Synchronisation en cours…' };
  if (s.phase === 'offline') return { tone: 'warning', label: s.pending ? `Hors connexion · ${s.pending} en attente` : 'Hors connexion · enregistré localement' };
  if (s.pending > 0) return { tone: 'warning', label: `Enregistré localement · ${s.pending} en attente` };
  if (s.lastSuccessAt) return { tone: 'success', label: `Synchronisé ${fmtRelative(s.lastSuccessAt)}` };
  return { tone: 'warning', label: 'Jamais synchronisé' };
}

export function SyncBadge() {
  const s = useSyncStatus();
  const { localOnly } = useApp();
  const d = describeSync(s, localOnly);
  return (
    <Link to="/sync" className={`byk-sync byk-sync--${d.tone}`} aria-live="polite" title="État de synchronisation">
      <span className="byk-sync__dot" aria-hidden /> <span>{d.label}</span>
    </Link>
  );
}
