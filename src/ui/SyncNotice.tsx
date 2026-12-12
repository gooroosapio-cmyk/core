import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import * as S from '../sync/controller';
import { Dialog, Icon, toast } from './primitives';

type Preview = { remote: { table: string; label: string; n: number }[] | null; empty: boolean };

/**
 * Connecté mais appareil non relié : bandeau discret et parcours guidé « Retrouver mes données »
 * avec l'aperçu de ce que contient le compte. Rien ne se fait sans un choix explicite.
 * Ouverture automatique (une fois par séance) seulement si l'appareil est vide et le compte contient des données.
 */
export default function SyncNotice() {
  const s = S.useSync();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [hidden, setHidden] = useState(() => sessionStorage.getItem('byk-sync-notice') === 'off');
  const [guide, setGuide] = useState(false);
  const [pv, setPv] = useState<Preview | null>(null);
  const eligible = s.ready && !!s.user && !s.enabled && !s.error;
  useEffect(() => {
    if (!eligible) return;
    let live = true;
    void Promise.all([S.remoteCounts(), S.isDeviceEmpty()]).then(([remote, empty]) => {
      if (!live) return;
      setPv({ remote, empty });
      if (empty && remote?.some((x) => x.n > 0) && sessionStorage.getItem('byk-sync-guide') !== 'seen') { sessionStorage.setItem('byk-sync-guide', 'seen'); setGuide(true); }
    });
    return () => { live = false; };
  }, [eligible, s.user?.id]);
  if (!s.ready || !s.user || s.enabled || pathname.startsWith('/parametres')) return null;
  const hide = () => { sessionStorage.setItem('byk-sync-notice', 'off'); setHidden(true); };
  return (
    <>
      {!hidden && (
        <div className="byk-notice" role="status">
          <Icon name="sync" size={18} />
          <span>{s.error ? 'Synchronisation suspendue sur cet appareil.' : `Connecté (${s.user.email}). Cet appareil n'est pas encore relié à ton compte.`}</span>
          {s.error
            ? <button type="button" className="byk-btn byk-btn--sm byk-btn--accent" onClick={() => nav('/parametres#compte')}>Voir</button>
            : <button type="button" className="byk-btn byk-btn--sm byk-btn--accent" onClick={() => setGuide(true)}>Retrouver mes données</button>}
          <button type="button" className="byk-iconbtn" aria-label="Masquer" onClick={hide}><Icon name="close" size={16} /></button>
        </div>
      )}
      {guide && eligible && <RecoverDialog pv={pv} onClose={() => setGuide(false)} onMerge={() => { setGuide(false); nav('/parametres#compte'); }} />}
    </>
  );
}

function RecoverDialog({ pv, onClose, onMerge }: { pv: Preview | null; onClose: () => void; onMerge: () => void }) {
  const [perso, setPerso] = useState(false);
  const [fin, setFin] = useState(false);
  const [busy, setBusy] = useState(false);
  const total = pv?.remote?.reduce((a, x) => a + x.n, 0) ?? 0;
  const recover = async () => {
    setBusy(true);
    try { await S.enableSync('remote', perso, fin); toast('Appareil relié : tes données arrivent.'); onClose(); }
    catch (e) { toast((e as Error).message); setBusy(false); }
  };
  return (
    <Dialog title="Retrouver mes données sur cet appareil" onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Plus tard</button>
      {pv?.empty === false
        ? <button type="button" className="byk-btn byk-btn--accent" onClick={onMerge}>Choisir comment fusionner…</button>
        : <button type="button" className="byk-btn byk-btn--accent" disabled={busy || !pv} onClick={() => void recover()}>{busy ? 'Liaison…' : 'Relier et récupérer'}</button>}
    </>}>
      <ol className="byk-gsteps">
        <li className="is-done"><strong>Connecté</strong> à ton compte.</li>
        <li className="is-on"><strong>Relier cet appareil</strong> : il reçoit les données du compte puis reste synchronisé.</li>
        <li><strong>Vérifier</strong> : tes listes, journaux et savoirs réapparaissent ici.</li>
      </ol>
      <h3 className="byk-field__label">Dans ton compte</h3>
      {!pv ? <p className="byk-muted">Lecture de l'aperçu…</p>
        : !pv.remote ? <p className="byk-muted">Aperçu indisponible (hors ligne ?). Tu peux relier l'appareil quand même : rien n'est supprimé.</p>
        : total === 0 ? <p className="byk-muted">Ton compte ne contient encore aucune donnée synchronisée.</p>
        : <ul className="byk-plain byk-recover">{pv.remote.filter((x) => x.n > 0).map((x) => <li key={x.table}><strong>{x.n}</strong> {x.label}</li>)}</ul>}
      {pv?.empty === false
        ? <p className="byk-hint"><Icon name="info" size={14} /> Cet appareil contient déjà des données : elles seront <strong>fusionnées</strong> avec celles du compte, jamais écrasées. Tu choisis ensuite quelle version garder en cas de différence.</p>
        : <>
          <label className="byk-switch"><input type="checkbox" checked={perso} onChange={(e) => setPerso(e.target.checked)} /> Inclure mes données du Profil (santé, budget)</label>
          <label className="byk-switch"><input type="checkbox" checked={fin} onChange={(e) => setFin(e.target.checked)} /> Inclure mes ressources financières</label>
          <p className="byk-hint">Ces deux catégories restent sur l'appareil sauf si tu les coches. Le Coffre n'est jamais synchronisé.</p>
        </>}
    </Dialog>
  );
}
