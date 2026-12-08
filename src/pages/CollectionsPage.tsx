import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useObjects } from '../core/hooks';
import { ORGANS } from '../core/labels';
import type { LocalObject } from '../core/types';
import { createCollection, editCollection, itemsOf, moveCollection, moveItem, removeFromCollection, tree, wouldCycle } from '../core/collections';
import { hrefOf, titleOf, typeLabel } from '../core/links';
import { History } from '../ui/LinksPanel';

/** Bibliothèque (§5.2) : arborescence modifiable de collections transversales ; un objet peut être dans plusieurs collections. */
export function CollectionsPage() {
  const [p, setP] = useSearchParams();
  const cs = useObjects('collection');
  if (!cs) return <p className="byk-muted">Chargement…</p>;
  const nodes = tree(cs);
  const sel = cs.find((c) => c.id === p.get('id')) ?? null;
  return (
    <div className="byk-stack">
      <header>
        <p className="byk-crumb"><Link to="/cortex">{ORGANS.atlas.name}</Link> › Collections</p>
        <h1 className="byk-heading">Collections</h1>
        <p className="byk-muted">Regroupe librement concepts, sources, pensées, objectifs, actions… Un objet peut figurer dans plusieurs collections ; le retirer d'une collection ne le supprime pas. Ajoute un objet depuis sa fiche (rubrique « Collections » sous les liens).</p>
      </header>
      {sel ? <CollectionDetail key={sel.id} c={sel} all={cs} onBack={() => setP({})} onOpen={(id) => setP({ id })} /> : (
        <>
          <NewCollection all={nodes.map((n) => n.c)} onCreated={(id) => setP({ id })} />
          {nodes.length === 0 ? <p className="byk-muted">Aucune collection.</p> : (
            <ul className="byk-list byk-list--plain" aria-label="Arborescence des collections">
              {nodes.map(({ c, depth }) => (
                <li key={c.id} style={{ paddingInlineStart: `${depth * 1.25}rem` }} className="byk-row byk-row--center">
                  <button className="byk-btn byk-btn--ghost" onClick={() => setP({ id: c.id })}>{depth > 0 ? '↳ ' : ''}{String(c.data.title)}</button>
                  <span className="byk-muted byk-small">{itemsOf(c).length} objet(s)</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function ParentSelect({ all, value, onChange, self }: { all: LocalObject[]; value: string; onChange: (v: string) => void; self?: LocalObject }) {
  const options = tree(all).filter((n) => !self || (n.c.id !== self.id && !wouldCycle(all, self.id, n.c.id)));
  return (
    <label className="byk-field"><span>Collection parente (facultative)</span>
      <select className="byk-input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Aucune (racine)</option>
        {options.map(({ c, depth }) => <option key={c.id} value={c.id}>{'· '.repeat(depth)}{String(c.data.title)}</option>)}
      </select></label>
  );
}

function NewCollection({ all, onCreated }: { all: LocalObject[]; onCreated: (id: string) => void }) {
  const { repo } = useApp();
  const [f, setF] = useState({ title: '', description: '', parentId: '' });
  const [err, setErr] = useState<string | null>(null);
  return (
    <form className="byk-card" aria-label="Nouvelle collection" onSubmit={(e) => { e.preventDefault(); setErr(null);
      void createCollection(repo, { title: f.title, description: f.description, parentId: f.parentId || null }).then(onCreated, (x: Error) => setErr(x.message)); }}>
      <h2 className="byk-sub">Nouvelle collection</h2>
      <label className="byk-field"><span>Nom</span><input className="byk-input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
      <label className="byk-field"><span>Description (facultative)</span><input className="byk-input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
      {all.length > 0 && <ParentSelect all={all} value={f.parentId} onChange={(v) => setF({ ...f, parentId: v })} />}
      {err && <p className="byk-error" role="alert">{err}</p>}
      <button className="byk-btn byk-btn--primary" type="submit">Créer la collection</button>
    </form>
  );
}

function CollectionDetail({ c, all, onBack, onOpen }: { c: LocalObject; all: LocalObject[]; onBack: () => void; onOpen: (id: string) => void }) {
  const { repo } = useApp();
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ title: String(c.data.title ?? ''), description: String(c.data.description ?? ''), parentId: String(c.data.parentId ?? '') });
  const [msg, setMsg] = useState<string | null>(null);
  const ids = itemsOf(c);
  const objs = useLiveQuery(async () => Promise.all(ids.map(async (id) => ({ id, o: (await repo.get(id)) ?? null }))), [repo, ids.join(',')]);
  const children = tree(all).filter((n) => n.c.data.parentId === c.id);
  const parent = all.find((x) => x.id === c.data.parentId && !x.data.trashedAt);
  return (
    <section className="byk-card byk-stack" aria-label={`Collection ${String(c.data.title)}`}>
      <div className="byk-toolbar byk-toolbar--between">
        <button className="byk-btn" onClick={onBack}>‹ Collections</button>
        <div className="byk-toolbar">
          <button className="byk-btn byk-btn--sm" onClick={() => void moveCollection(repo, c, -1)}>Monter</button>
          <button className="byk-btn byk-btn--sm" onClick={() => void moveCollection(repo, c, 1)}>Descendre</button>
        </div>
      </div>
      {parent && <p className="byk-small">Dans <button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => onOpen(parent.id)}>{String(parent.data.title)}</button></p>}
      <h2 className="byk-title">{String(c.data.title)}</h2>
      {c.data.description ? <p>{String(c.data.description)}</p> : null}
      {editing ? (
        <form className="byk-stack" aria-label="Modifier la collection" onSubmit={(e) => { e.preventDefault(); setMsg(null);
          void editCollection(repo, c, { title: f.title, description: f.description, parentId: f.parentId || null }).then(() => { setEditing(false); setMsg('Collection enregistrée localement.'); }, (x: Error) => setMsg(x.message)); }}>
          <label className="byk-field"><span>Nom</span><input className="byk-input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <label className="byk-field"><span>Description</span><input className="byk-input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
          <ParentSelect all={all} self={c} value={f.parentId} onChange={(v) => setF({ ...f, parentId: v })} />
          <div className="byk-toolbar"><button className="byk-btn byk-btn--primary" type="submit">Enregistrer</button><button type="button" className="byk-btn" onClick={() => setEditing(false)}>Annuler</button></div>
        </form>
      ) : (
        <div className="byk-toolbar">
          <button className="byk-btn" onClick={() => setEditing(true)}>Modifier</button>
          <button className="byk-btn" onClick={() => { if (window.confirm('Mettre cette collection à la corbeille ? Les objets qu’elle contient ne sont pas supprimés.')) void repo.trash(c.id).then(onBack); }}>Corbeille</button>
        </div>
      )}
      {msg && <p className="byk-small" role="status">{msg}</p>}
      {children.length > 0 && (
        <>
          <h3 className="byk-sub">Sous-collections</h3>
          <ul className="byk-list byk-list--plain">{children.map(({ c: k }) => <li key={k.id}><button className="byk-btn byk-btn--ghost" onClick={() => onOpen(k.id)}>{String(k.data.title)}</button> <span className="byk-muted byk-small">{itemsOf(k).length} objet(s)</span></li>)}</ul>
        </>
      )}
      <h3 className="byk-sub">Objets ({ids.length})</h3>
      {ids.length === 0 ? <p className="byk-muted">Vide. Ouvre la fiche d'un objet et utilise « Ajouter à une collection ».</p> : (
        <ol className="byk-list byk-list--plain">
          {(objs ?? []).map(({ id, o }, i) => {
            const gone = !o || o.deleted || o.data.trashedAt;
            const href = o && !gone ? hrefOf(o) : null;
            const label = o && !gone ? titleOf(o) : 'Objet supprimé ou pas encore synchronisé';
            return (
              <li key={id} className="byk-linkrow">
                <span className="byk-muted byk-small">{o ? typeLabel(o.type) : '—'}</span>
                {href ? <Link to={href}>{label}</Link> : <span className={gone ? 'byk-muted' : ''}>{label}</span>}
                <span className="byk-toolbar">
                  <button className="byk-btn byk-btn--ghost byk-btn--sm" disabled={i === 0} aria-label={`Monter ${label}`} onClick={() => void moveItem(repo, c, id, -1)}>↑</button>
                  <button className="byk-btn byk-btn--ghost byk-btn--sm" disabled={i === ids.length - 1} aria-label={`Descendre ${label}`} onClick={() => void moveItem(repo, c, id, 1)}>↓</button>
                  <button className="byk-btn byk-btn--ghost byk-btn--sm" aria-label={`Retirer ${label} de la collection`} onClick={() => void removeFromCollection(repo, c, id)}>Retirer</button>
                </span>
              </li>
            );
          })}
        </ol>
      )}
      <History data={c.data} />
    </section>
  );
}
