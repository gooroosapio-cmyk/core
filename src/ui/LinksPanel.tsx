import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { LINKABLE, RELATION_KINDS, addLink, hrefOf, kindLabel, linksOf, titleOf, typeLabel, type RelationKind } from '../core/links';
import type { Data, LocalObject } from '../core/types';
import { matches } from '../domain/search';
import { fmtDateTime } from './format';
import { AttachmentsPanel } from './AttachmentsPanel';
import { CollectionsSection } from './CollectionsSection';
import { SuggestionsPanel } from './SuggestionsPanel';

/**
 * Vue contextuelle (§5.2) : relations entrantes et sortantes, ajout depuis n'importe quelle extrémité (CON-01),
 * lien inverse consultable (CON-02). Retirer un lien ne supprime jamais l'objet lié.
 */
export function LinksPanel({ obj, defaultKind = 'ASSOCIE_A' }: { obj: LocalObject; defaultKind?: RelationKind }) {
  const { repo } = useApp();
  const links = useLiveQuery(() => linksOf(repo, obj.id), [repo, obj.id, obj.updatedAt]);
  const [adding, setAdding] = useState(false);
  return (
    <section aria-label="Liens" className="byk-links">
      <div className="byk-toolbar byk-toolbar--between">
        <h3 className="byk-sub">Liens ({links?.filter((l) => l.other).length ?? 0})</h3>
        <span className="byk-toolbar">
          {(links?.some((l) => l.other) ?? false) && <Link className="byk-btn byk-btn--ghost" to={`/graphe?id=${obj.id}`}>Graphe</Link>}
          <button className="byk-btn byk-btn--ghost" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>Ajouter un lien</button>
        </span>
      </div>
      {adding && <LinkPicker obj={obj} defaultKind={defaultKind} onDone={() => setAdding(false)} />}
      {links && links.length === 0 && !adding && <p className="byk-muted byk-small">Aucun lien.</p>}
      <ul className="byk-list byk-list--plain">
        {(links ?? []).filter((l) => l.other).map((l) => {
          const href = hrefOf(l.other!);
          return (
            <li key={l.relation.id} className="byk-linkrow">
              <span className="byk-muted byk-small">{kindLabel(String(l.relation.data.kind), l.outgoing)} · {typeLabel(l.other!.type)}</span>
              {href ? <Link to={href}>{titleOf(l.other!)}</Link> : <span>{titleOf(l.other!)}</span>}
              <button className="byk-btn byk-btn--ghost byk-btn--sm" aria-label={`Retirer le lien vers ${titleOf(l.other!)}`} onClick={() => void repo.trash(l.relation.id)}>Retirer</button>
            </li>
          );
        })}
      </ul>
      <SuggestionsPanel obj={obj} />
      <CollectionsSection obj={obj} />
      <AttachmentsPanel obj={obj} />
    </section>
  );
}

function LinkPicker({ obj, defaultKind, onDone }: { obj: LocalObject; defaultKind: RelationKind; onDone: () => void }) {
  const { repo } = useApp();
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [kind, setKind] = useState<RelationKind>(defaultKind);
  const [dir, setDir] = useState<'out' | 'in'>('out');
  const [why, setWhy] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const results = useLiveQuery(async () => {
    if (q.trim().length < 2) return [];
    const lists = await Promise.all(LINKABLE.filter((t) => !type || t.type === type).map((t) => repo.list(t.type)));
    return lists.flat().filter((o) => o.id !== obj.id && o.data.status !== 'merged' && matches(titleOf(o), q)).slice(0, 12);
  }, [repo, q, type, obj.id]);
  async function pick(other: LocalObject) {
    setErr(null);
    try {
      const [from, to] = dir === 'out' ? [obj, other] : [other, obj];
      await addLink(repo, from, to, kind, why);
      onDone();
    } catch (x) { setErr((x as Error).message); }
  }
  return (
    <div className="byk-picker">
      <div className="byk-row">
        <label className="byk-field byk-field--inline"><span>Relation</span>
          <select className="byk-input" value={kind} onChange={(e) => setKind(e.target.value as RelationKind)}>
            {RELATION_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
        <label className="byk-field byk-field--inline"><span>Sens</span>
          <select className="byk-input" value={dir} onChange={(e) => setDir(e.target.value as 'out' | 'in')}>
            <option value="out">Cet objet → l'autre</option><option value="in">L'autre → cet objet</option></select></label>
        <label className="byk-field byk-field--inline"><span>Type</span>
          <select className="byk-input" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Tous</option>{LINKABLE.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}</select></label>
      </div>
      <label className="byk-field"><span>Justification (facultative)</span><input className="byk-input" value={why} onChange={(e) => setWhy(e.target.value)} /></label>
      <label className="byk-field"><span>Rechercher l'objet à relier</span><input className="byk-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="2 lettres minimum" /></label>
      {err && <p className="byk-error" role="alert">{err}</p>}
      <ul className="byk-cards">
        {(results ?? []).map((o) => <li key={o.id}><button className="byk-card byk-item" onClick={() => void pick(o)}><strong>{titleOf(o)}</strong><span className="byk-muted byk-small">{typeLabel(o.type)}</span></button></li>)}
      </ul>
      {q.trim().length >= 2 && results?.length === 0 && <p className="byk-muted byk-small">Aucun objet trouvé.</p>}
    </div>
  );
}

/** Historique (O38) d'un objet. */
export function History({ data }: { data: Data }) {
  const h = Array.isArray(data.history) ? (data.history as { at: string; note: string }[]) : [];
  if (h.length === 0) return <p className="byk-muted byk-small">Aucune modification enregistrée.</p>;
  return <ul className="byk-list">{h.slice().reverse().map((x, i) => <li key={i}>{fmtDateTime(x.at)} · {x.note}</li>)}</ul>;
}
