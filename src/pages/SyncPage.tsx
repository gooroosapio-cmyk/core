import { useLiveQuery } from 'dexie-react-hooks';
import { useApp, useSyncStatus } from '../core/AppContext';
import type { ConflictRecord, Data, Json } from '../core/types';
import { describeSync } from '../ui/SyncBadge';
import { fmtDateTime } from '../ui/format';

const show = (v: Json | undefined) => (v === undefined || v === null ? '(vide)' : typeof v === 'string' ? v : JSON.stringify(v));

export function SyncPage() {
  const { db, engine, localOnly } = useApp();
  const s = useSyncStatus();
  const conflicts = useLiveQuery(() => db.conflicts.toArray().then((l) => l.filter((c) => !c.resolvedAt)), [db]);
  const rejected = useLiveQuery(() => db.outbox.where('status').equals('rejected').toArray(), [db]);
  const d = describeSync(s, localOnly);
  return (
    <div className="byk-stack">
      <h1 className="byk-heading">Synchronisation</h1>
      <section className="byk-card">
        <p className={`byk-sync byk-sync--${d.tone}`}><span className="byk-sync__dot" aria-hidden /> {d.label}</p>
        <dl className="byk-dl">
          <dt>Dernière synchronisation confirmée</dt><dd>{fmtDateTime(s.lastSuccessAt)}</dd>
          <dt>Opérations en attente</dt><dd>{s.pending}</dd>
          <dt>Conflits ouverts</dt><dd>{s.conflicts}</dd>
          {s.lastError && (<><dt>Dernière erreur</dt><dd className="byk-error">{s.lastError}</dd></>)}
        </dl>
        {localOnly
          ? <p className="byk-muted">Mode découverte : aucun compte n'est ouvert, rien n'est envoyé au serveur. Tes données restent dans ce navigateur ; pense à l'export JSON (Réglages) pour en garder une copie.</p>
          : <button className="byk-btn byk-btn--primary" onClick={() => void engine.sync()} disabled={s.phase === 'syncing'}>Synchroniser maintenant</button>}
        <p className="byk-muted byk-small">Tes modifications sont d'abord écrites sur cet appareil. La synchronisation reprend automatiquement à l'ouverture, au retour du réseau et au retour au premier plan. Une application fermée ne se synchronise pas en arrière-plan de façon garantie.</p>
      </section>
      {conflicts && conflicts.length > 0 && (
        <section className="byk-stack" aria-labelledby="conf">
          <h2 id="conf" className="byk-heading byk-heading--sm">Conflits à résoudre</h2>
          {conflicts.map((c) => <ConflictCard key={c.opId} c={c} />)}
        </section>
      )}
      {rejected && rejected.length > 0 && (
        <section className="byk-card">
          <h2 className="byk-heading byk-heading--sm">Opérations refusées par le serveur</h2>
          <p className="byk-muted">Elles restent conservées sur cet appareil et dans l'export.</p>
          <ul>{rejected.map((r) => <li key={r.opId}>{r.type} · {r.lastError}</li>)}</ul>
        </section>
      )}
    </div>
  );
}

function ConflictCard({ c }: { c: ConflictRecord }) {
  const { repo, engine } = useApp();
  const obj = useLiveQuery(() => repo.db.objects.get(c.objectId), [c.objectId]);
  const label = obj ? `${obj.type} · ${show(obj.data.title ?? obj.data.text).slice(0, 60)}` : c.objectId;

  if (c.kind === 'field') {
    const fields = c.fields as Record<string, { local?: Json; remote?: Json }>;
    const pick = (which: 'local' | 'remote') => engine.resolveConflict(c.opId, async (id) => {
      const chosen: Data = {}; const remote: Data = {};
      for (const [k, v] of Object.entries(fields)) { chosen[k] = (which === 'local' ? v.local : v.remote) ?? null; remote[k] = v.remote ?? null; }
      await repo.resolveFields(id, chosen, remote);
    });
    return (
      <article className="byk-card">
        <h3>{label}</h3>
        <p className="byk-muted byk-small">Modifié différemment sur deux appareils · {fmtDateTime(c.createdAt)}</p>
        <table className="byk-table"><thead><tr><th>Champ</th><th>Cet appareil</th><th>Autre appareil</th></tr></thead>
          <tbody>{Object.entries(fields).map(([k, v]) => <tr key={k}><td>{k}</td><td>{show(v.local)}</td><td>{show(v.remote)}</td></tr>)}</tbody></table>
        <div className="byk-toolbar">
          <button className="byk-btn" onClick={() => void pick('local')}>Garder cet appareil</button>
          <button className="byk-btn" onClick={() => void pick('remote')}>Garder l'autre appareil</button>
        </div>
        <p className="byk-muted byk-small">Pour fusionner à la main : garde une version puis modifie l'objet.</p>
      </article>
    );
  }
  if (c.kind === 'deleted_remotely') {
    const local = ((c.fields as Data).local ?? {}) as Data;
    return (
      <article className="byk-card">
        <h3>{label}</h3>
        <p>Supprimé définitivement sur un autre appareil alors que tu le modifiais ici.</p>
        <div className="byk-toolbar">
          <button className="byk-btn" onClick={() => void engine.resolveConflict(c.opId, async (id) => { const o = await repo.db.objects.get(id); await repo.recreateFrom(id, { ...(o?.data ?? {}), ...local }); })}>Conserver ma version (copie)</button>
          <button className="byk-btn" onClick={() => void engine.resolveConflict(c.opId, async (id) => { await repo.db.objects.update(id, { deleted: true, data: {} }); })}>Accepter la suppression</button>
        </div>
      </article>
    );
  }
  const remote = ((c.fields as Data).remote ?? {}) as Data;
  return (
    <article className="byk-card">
      <h3>{label}</h3>
      <p>Tu as supprimé cet élément alors qu'il était modifié sur un autre appareil.</p>
      <div className="byk-toolbar">
        <button className="byk-btn" onClick={() => void engine.resolveConflict(c.opId, (id) => repo.keepRemote(id, remote))}>Garder la version modifiée</button>
        <button className="byk-btn byk-btn--danger" onClick={() => void engine.resolveConflict(c.opId, (id) => repo.confirmPurge(id))}>Confirmer la suppression</button>
      </div>
    </article>
  );
}
