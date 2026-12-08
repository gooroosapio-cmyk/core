import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { applyNotes, parseNotes, planNotes, type LinkDraft, type NoteDraft } from '../core/noteImport';
import type { LocalObject } from '../core/types';

/** Import de notes (§9.6 P1) : aperçu, doublons signalés et décochés, concepts créés « capturés ». */
export function NoteImport({ concepts }: { concepts: LocalObject[] }) {
  const { repo } = useApp();
  const [file, setFile] = useState<string | null>(null);
  const [plan, setPlan] = useState<{ notes: NoteDraft[]; links: LinkDraft[] } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const title = (key: string) => plan?.notes.find((n) => n.key === key)?.title ?? '';
  const existing = (id: string | null) => concepts.find((c) => c.id === id);
  return (
    <section className="byk-card" aria-labelledby="ni-h">
      <h2 id="ni-h" className="byk-sub">Importer des notes</h2>
      <p className="byk-small byk-muted">Fichier Markdown ou texte (.md, .txt). Chaque titre (#, ##, ###) devient un concept capturé ; le texte est rangé dans « Extrait importé », pas dans la définition, que tu reformuleras. Les liens [[Titre]] deviennent des relations proposées.</p>
      <label className="byk-field"><span>Fichier</span><input className="byk-input" type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" onChange={(e) => {
        const f = e.target.files?.[0]; setMsg(null); setPlan(null);
        if (!f) return;
        if (f.size > 2_000_000) { setMsg('Fichier trop volumineux (2 Mo maximum).'); return; }
        void f.text().then((t) => { setFile(f.name); setPlan(planNotes(parseNotes(t, f.name), concepts)); });
      }} /></label>
      {plan && (
        <>
          <h3 className="byk-sub">Aperçu : {plan.notes.length} note(s)</h3>
          <ul className="byk-list byk-list--plain">{plan.notes.map((n) => (
            <li key={n.key}><label className="byk-radio"><input type="checkbox" checked={n.selected} onChange={(e) => setPlan({ ...plan, notes: plan.notes.map((x) => (x.key === n.key ? { ...x, selected: e.target.checked } : x)) })} /> <strong>{n.title}</strong></label>
              <span className="byk-small byk-muted"> · {n.body.length} caractère(s){n.duplicateOf ? ' · ' : ''}</span>
              {n.duplicateOf && <span className="byk-small">doublon probable de <Link to={`/cortex?c=${n.duplicateOf}`}>{String(existing(n.duplicateOf)?.data.title ?? 'un concept')}</Link> (non coché, aucune fusion)</span>}</li>))}</ul>
          {plan.links.length > 0 && <>
            <h3 className="byk-sub">Relations proposées ({plan.links.length})</h3>
            <ul className="byk-list byk-list--plain">{plan.links.map((l, i) => (
              <li key={i}><label className="byk-radio"><input type="checkbox" checked={l.selected} onChange={(e) => setPlan({ ...plan, links: plan.links.map((x, j) => (j === i ? { ...x, selected: e.target.checked } : x)) })} /> {title(l.from)} — associé à → {l.toExisting ? `${String(existing(l.toExisting)?.data.title)} (existant)` : title(l.to)}</label></li>))}</ul>
          </>}
          <div className="byk-toolbar">
            <button className="byk-btn byk-btn--primary" disabled={!plan.notes.some((n) => n.selected)} onClick={() => void applyNotes(repo, file!, plan).then((r) => { setPlan(null); setMsg(`${r.concepts} concept(s) capturé(s) et ${r.relations} relation(s) créés, rattachés à la source « ${file} ».`); }).catch((x) => setMsg((x as Error).message))}>Importer la sélection</button>
            <button className="byk-btn byk-btn--ghost" onClick={() => setPlan(null)}>Annuler</button>
          </div>
        </>
      )}
      {msg && <p className="byk-small" role="status">{msg}</p>}
    </section>
  );
}
