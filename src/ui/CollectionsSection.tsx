import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useObjects } from '../core/hooks';
import type { LocalObject } from '../core/types';
import { addToCollection, itemsOf, removeFromCollection, tree } from '../core/collections';

/** Rubrique « Collections » d'une fiche : collections qui contiennent l'objet, ajout et retrait. */
export function CollectionsSection({ obj }: { obj: LocalObject }) {
  const { repo } = useApp();
  const cs = useObjects('collection');
  const [pick, setPick] = useState('');
  const [err, setErr] = useState<string | null>(null);
  if (!cs || obj.type === 'collection') return null;
  const nodes = tree(cs);
  const mine = nodes.filter((n) => itemsOf(n.c).includes(obj.id));
  const others = nodes.filter((n) => !itemsOf(n.c).includes(obj.id));
  return (
    <section aria-label="Collections" className="byk-stack">
      <h3 className="byk-sub">Collections ({mine.length})</h3>
      {mine.length > 0 && (
        <ul className="byk-list byk-list--plain">{mine.map(({ c }) => (
          <li key={c.id} className="byk-linkrow"><Link to={`/collections?id=${c.id}`}>{String(c.data.title)}</Link>
            <button className="byk-btn byk-btn--ghost byk-btn--sm" aria-label={`Retirer de la collection ${String(c.data.title)}`} onClick={() => void removeFromCollection(repo, c, obj.id)}>Retirer</button></li>
        ))}</ul>
      )}
      {nodes.length === 0 ? <p className="byk-muted byk-small">Aucune collection. <Link to="/collections">Créer une collection</Link></p> : others.length > 0 && (
        <div className="byk-row byk-row--center">
          <label className="byk-field byk-field--inline"><span>Ajouter à une collection</span>
            <select className="byk-input" value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">Choisir</option>
              {others.map(({ c, depth }) => <option key={c.id} value={c.id}>{'· '.repeat(depth)}{String(c.data.title)}</option>)}
            </select></label>
          <button className="byk-btn byk-btn--sm" disabled={!pick} onClick={() => { setErr(null); const c = cs.find((x) => x.id === pick); if (c) void addToCollection(repo, c, obj.id).then(() => setPick((cur) => (cur === c.id ? '' : cur)), (x: Error) => setErr(x.message)); }}>Ajouter</button>
        </div>
      )}
      {err && <p className="byk-error" role="alert">{err}</p>}
    </section>
  );
}
