import Dexie from 'dexie';
import { useEffect, useState } from 'react';
import { exportJson } from '../data/backup';
import { db } from '../data/db';

export const WIPE_KEY = 'byk-local-wiped-311';

/**
 * Passage à la 3.11 (une fois par appareil) : les données ne vivent plus que dans le compte, sur le serveur.
 * Les anciennes bases locales (données de test, mode sans compte, copies d'autres comptes) sont effacées
 * après un avertissement explicite et la possibilité de télécharger une sauvegarde.
 */
export function LocalWipe({ names }: { names: string[] }) {
  const [counts, setCounts] = useState<{ items: number; vault: number } | null>(null);
  const [saved, setSaved] = useState(false);
  const [skip, setSkip] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    void Promise.all([db.tasks.count(), db.notes.count(), db.journals.count(), db.goals.count(), db.knowledge.count(), db.vault.count()])
      .then(([a, b, c, d, e, v]) => setCounts({ items: a + b + c + d + e, vault: v })).catch(() => setCounts({ items: 0, vault: 0 }));
  }, []);
  const backup = async () => { setErr(''); try { await exportJson({ vault: true }); setSaved(true); } catch (e) { setErr((e as Error).message); } };
  const wipe = async () => {
    setBusy(true);
    try {
      db.close();
      for (const n of names) { try { await Dexie.delete(n); } catch { /* base occupée par un autre onglet */ } }
      for (const k of Object.keys(localStorage)) if (k === 'byk-db-legacy-owner' || k.startsWith('byk-sync-pref:')) localStorage.removeItem(k);
      localStorage.setItem(WIPE_KEY, new Date().toISOString());
      try { sessionStorage.clear(); } catch { /* indisponible */ }
      location.reload();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <div className="byk-welcome byk-wipe">
      <div className="byk-welcome__bg" aria-hidden />
      <section className="byk-welcome__card byk-wipe__card" role="dialog" aria-modal="true" aria-labelledby="byk-wipe-title">
        <h1 id="byk-wipe-title" className="byk-hand byk-wipe__title">Tes données passent dans ton compte</h1>
        <p>Désormais, B.I.KUGAN fonctionne avec un compte : tes données sont enregistrées sur le serveur, protégées par ton compte, et reviennent sur chaque appareil où tu te connectes.</p>
        <p><strong>Les données enregistrées seulement sur cet appareil vont être effacées</strong>{counts ? ` (${counts.items} élément${counts.items > 1 ? 's' : ''}${counts.vault ? `, dont un Coffre de ${counts.vault} document${counts.vault > 1 ? 's' : ''}` : ''})` : ''} : mode sans compte, données de test, copies d’un autre compte. Les données déjà dans ton compte ne sont pas touchées.</p>
        <button type="button" className="byk-btn byk-wide" onClick={() => void backup()}>{saved ? 'Sauvegarde téléchargée ✓' : 'Télécharger une sauvegarde d’abord (JSON, Coffre compris)'}</button>
        <label className="byk-switch"><input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} /> Je n’ai pas besoin de sauvegarde</label>
        {err && <p className="byk-auth__err" role="alert">{err}</p>}
        <button type="button" className="byk-btn byk-btn--logout byk-wide" disabled={busy || !(saved || skip)} onClick={() => void wipe()}>{busy ? 'Effacement…' : 'Effacer les données de cet appareil et continuer'}</button>
      </section>
    </div>
  );
}
