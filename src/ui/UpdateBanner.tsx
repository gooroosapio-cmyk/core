import { useEffect, useState } from 'react';
import { applyUpdate, onNeedRefresh } from './swRegistration';

/**
 * Nouvelle version disponible : l'utilisateur choisit quand recharger.
 * La base IndexedDB, la file d'opérations et les brouillons ne sont jamais touchés par la mise à jour.
 */
export function UpdateBanner() {
  const [need, setNeed] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => onNeedRefresh(setNeed), []);
  if (!need || dismissed) return null;
  return (
    <div className="byk-card byk-card--accent byk-banner" role="status">
      <span>Une nouvelle version de BYAKUGAN est prête. Tes données et brouillons sont conservés.</span>
      <div className="byk-toolbar">
        <button className="byk-btn byk-btn--primary" onClick={() => void applyUpdate()}>Mettre à jour</button>
        <button className="byk-btn" onClick={() => setDismissed(true)}>Plus tard</button>
      </div>
    </div>
  );
}
