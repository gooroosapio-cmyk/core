import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useApp } from '../core/AppContext';
import { addAttachment, fileOf, MAX_BYTES, removeAttachment, stateOf, type AttState } from '../core/attachments';
import { download } from '../core/exporter';
import type { LocalObject } from '../core/types';
import { supabase } from '../auth/supabase';

const STATE: Record<AttState, string> = {
  'local-pending': 'Sur cet appareil · envoi en attente',
  local: 'Sur cet appareil · sauvegardé en ligne',
  remote: 'En ligne · non téléchargé sur cet appareil',
  missing: 'Fichier absent : pas encore envoyé depuis l’appareil d’origine',
};
const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} Ko` : `${(n / 1024 / 1024).toFixed(1)} Mo`);

/** Pièces jointes d'un objet : ajout (≤ 10 Mo), ouverture, suppression définitive. */
export function AttachmentsPanel({ obj }: { obj: LocalObject }) {
  const { repo, db } = useApp();
  const items = useLiveQuery(async () => {
    const list = (await repo.list('attachment')).filter((a) => a.data.targetId === obj.id);
    return Promise.all(list.map(async (a) => ({ a, st: await stateOf(db, a) })));
  }, [repo, db, obj.id]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<void>) => { setBusy(key); setMsg(null); try { await fn(); } catch (e) { setMsg((e as Error).message); } setBusy(null); };

  return (
    <section aria-label="Pièces jointes" className="byk-links">
      <div className="byk-toolbar byk-toolbar--between">
        <h3 className="byk-sub">Pièces jointes ({items?.length ?? 0})</h3>
        <label className="byk-btn byk-btn--ghost">Joindre un fichier
          <input type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void run('add', async () => { await addAttachment(repo, obj, f, f.name); setMsg(`« ${f.name} » enregistré sur cet appareil ; envoi au prochain passage en ligne.`); }); }} />
        </label>
      </div>
      {items && items.length === 0 && <p className="byk-muted byk-small">Aucune pièce jointe (10 Mo au maximum par fichier : {size(MAX_BYTES)}).</p>}
      <ul className="byk-list byk-list--plain">
        {(items ?? []).map(({ a, st }) => (
          <li key={a.id} className="byk-linkrow">
            <span><strong>{String(a.data.name)}</strong> <span className="byk-muted byk-small">{a.data.note ? `${String(a.data.note)} · ` : ''}{size(Number(a.data.size ?? 0))} · {STATE[st]}</span></span>
            {st !== 'missing' && <button className="byk-btn byk-btn--ghost byk-btn--sm" disabled={busy === a.id} onClick={() => void run(a.id, async () => { download(String(a.data.name), await fileOf(repo, supabase, a)); })}>{st === 'remote' ? 'Télécharger' : 'Ouvrir'}</button>}
            <button className="byk-btn byk-btn--ghost byk-btn--sm" aria-label={`Supprimer définitivement ${String(a.data.name)}`} disabled={busy === a.id}
              onClick={() => { if (window.confirm(`Supprimer définitivement « ${String(a.data.name)} » ? Le fichier sera effacé de cet appareil et du stockage en ligne.`)) void run(a.id, () => removeAttachment(repo, supabase, a)); }}>Supprimer</button>
          </li>
        ))}
      </ul>
      {msg && <p role="status" className="byk-small">{msg}</p>}
    </section>
  );
}
