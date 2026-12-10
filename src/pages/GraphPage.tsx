import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { ORGANS } from '../core/labels';
import { LINKABLE, RELATION_KINDS, hrefOf, kindLabel, titleOf, typeLabel } from '../core/links';
import type { LocalObject } from '../core/types';
import { globalGraph, neighborhood, radialLayout, ringLayout, shortestPath, type Edge } from '../domain/graph';
import { matches } from '../domain/search';
import { acceptSuggestion, dismissSuggestion, loadCorpus, topSuggestions } from '../core/semantic';
import { displayTerm } from '../domain/semantic';

const SIZE = 360;
const short = (s: string, n = 18) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Graphe visuel de base (§5.2, P0) : voisinage direct d'un objet, extension à la demande (2 niveaux),
 * filtres par relation et par type, retour au contexte. Toucher un nœud le recentre ; l'historique du navigateur
 * ramène au centre précédent. La liste sous le graphe donne les mêmes relations sous forme de texte.
 */
export function GraphPage() {
  const { repo } = useApp();
  const [p, setP] = useSearchParams();
  const center = p.get('id');
  const depth = p.get('niveau') === '2' ? 2 : 1;
  const [kind, setKind] = useState('');
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const data = useLiveQuery(async () => {
    const [rels, ...lists] = await Promise.all([repo.list('relation'), ...LINKABLE.map((t) => repo.list(t.type))]);
    const objs = new Map<string, LocalObject>(lists.flat().filter((o) => o.data.status !== 'merged').map((o) => [o.id, o]));
    const edges: Edge[] = rels.filter((r) => r.data.status !== 'rejected' && objs.has(String(r.data.fromId)) && objs.has(String(r.data.toId)))
      .map((r) => ({ id: r.id, from: String(r.data.fromId), to: String(r.data.toId), kind: String(r.data.kind) }));
    return { objs, edges };
  }, [repo]);
  if (!data) return <p className="byk-muted">Chargement…</p>;
  const c = center ? data.objs.get(center) : undefined;
  const open = (id: string) => setP(depth === 2 ? { id, niveau: '2' } : { id });
  const degree = (id: string) => data.edges.filter((e) => e.from === id || e.to === id).length;
  const search = q.trim().length >= 2 ? [...data.objs.values()].filter((o) => matches(titleOf(o), q)).slice(0, 10) : [];
  const hubs = [...data.objs.values()].map((o) => ({ o, d: degree(o.id) })).filter((x) => x.d > 0).sort((a, b) => b.d - a.d).slice(0, 8);
  return (
    <div className="byk-stack">
      <header>
        <p className="byk-crumb"><Link to="/cortex">{ORGANS.atlas.name}</Link> › Graphe</p>
        <h1 className="byk-heading">Graphe</h1>
        <p className="byk-muted">Les relations que tu as créées, autour d'un objet. Rien n'est relié automatiquement ; une relation se crée ou se retire depuis la fiche (rubrique « Liens »).</p>
      </header>
      <section className="byk-card">
        <label className="byk-field"><span>Centrer sur un objet</span><input className="byk-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="2 lettres minimum" /></label>
        {search.length > 0 && <ul className="byk-list byk-list--plain">{search.map((o) => <li key={o.id}><button className="byk-btn byk-btn--ghost" onClick={() => { setQ(''); open(o.id); }}>{titleOf(o)}</button> <span className="byk-muted byk-small">{typeLabel(o.type)} · {degree(o.id)} lien(s)</span></li>)}</ul>}
        {q.trim().length >= 2 && search.length === 0 && <p className="byk-muted byk-small">Aucun objet trouvé.</p>}
      </section>
      {!c ? (
        <>
        <section className="byk-card">
          <h2 className="byk-sub">Objets les plus reliés</h2>
          {hubs.length === 0 ? <p className="byk-muted">Aucune relation pour l'instant.</p> : <ul className="byk-list byk-list--plain">{hubs.map(({ o, d }) => <li key={o.id}><button className="byk-btn byk-btn--ghost" onClick={() => open(o.id)}>{titleOf(o)}</button> <span className="byk-muted byk-small">{typeLabel(o.type)} · {d} lien(s)</span></li>)}</ul>}
        </section>
        {hubs.length > 0 && <GlobalMap data={data} open={open} />}
        {hubs.length > 0 && <PathFinder data={data} open={open} />}
        <ToReview />
        </>
      ) : <Ego c={c} data={data} depth={depth} kind={kind} type={type} setKind={setKind} setType={setType} open={open} setDepth={(d) => setP(d === 2 ? { id: c.id, niveau: '2' } : { id: c.id })} />}
    </div>
  );
}

function Ego({ c, data, depth, kind, type, setKind, setType, open, setDepth }: {
  c: LocalObject; data: { objs: Map<string, LocalObject>; edges: Edge[] }; depth: 1 | 2; kind: string; type: string;
  setKind: (k: string) => void; setType: (t: string) => void; open: (id: string) => void; setDepth: (d: 1 | 2) => void;
}) {
  const g = neighborhood(data.edges, c.id, depth, { edgeOk: (e) => !kind || e.kind === kind, nodeOk: (id) => !type || data.objs.get(id)?.type === type });
  const pos = radialLayout(g.nodes, SIZE);
  const href = hrefOf(c);
  const o = (id: string) => data.objs.get(id)!;
  return (
    <section className="byk-card byk-stack" aria-label={`Voisinage de ${titleOf(c)}`}>
      <div className="byk-toolbar byk-toolbar--between">
        <h2 className="byk-sub">{titleOf(c)} <span className="byk-badge">{typeLabel(c.type)}</span></h2>
        {href && <Link className="byk-btn byk-btn--sm" to={href}>Ouvrir la fiche</Link>}
      </div>
      <div className="byk-row">
        <label className="byk-field byk-field--inline"><span>Relation</span><select className="byk-input" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Toutes</option>{RELATION_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
        <label className="byk-field byk-field--inline"><span>Type d'objet</span><select className="byk-input" value={type} onChange={(e) => setType(e.target.value)}><option value="">Tous</option>{LINKABLE.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}</select></label>
        <button className="byk-btn byk-btn--sm" aria-pressed={depth === 2} onClick={() => setDepth(depth === 2 ? 1 : 2)}>{depth === 2 ? 'Voisinage direct seulement' : 'Étendre (2 niveaux)'}</button>
      </div>
      {g.nodes.length === 1 ? <p className="byk-muted">Aucune relation{kind || type ? ' avec ces filtres' : ''}. Ajoute un lien depuis la fiche.</p> : (
        <svg className="byk-graph" viewBox={`0 0 ${SIZE} ${SIZE}`} role="group" aria-label={`Graphe : ${g.nodes.length - 1} objet(s) relié(s) à ${titleOf(c)}`}>
          {g.edges.map((e) => { const a = pos.get(e.from), b = pos.get(e.to); return a && b ? <line key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="byk-graph__edge" /> : null; })}
          {g.nodes.map((n) => {
            const pt = pos.get(n.id)!; const ob = o(n.id);
            return (
              <g key={n.id} transform={`translate(${pt.x},${pt.y})`} className={`byk-graph__node${n.depth === 0 ? ' is-center' : ''}`}
                tabIndex={n.depth === 0 ? -1 : 0} role={n.depth === 0 ? undefined : 'link'} aria-label={n.depth === 0 ? undefined : `Centrer sur ${titleOf(ob)}`}
                onClick={() => n.depth && open(n.id)} onKeyDown={(e) => { if (n.depth && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(n.id); } }}>
                <circle r={n.depth === 0 ? 14 : n.depth === 1 ? 10 : 7} />
                <text y={n.depth === 0 ? 28 : 22} textAnchor="middle">{short(titleOf(ob), n.depth === 2 ? 12 : 18)}</text>
                <text y={4} textAnchor="middle" className="byk-graph__type" aria-hidden="true">{typeLabel(ob.type).slice(0, 1)}</text>
              </g>
            );
          })}
        </svg>
      )}
      {g.edges.length > 0 && (
        <details className="byk-more" open={g.edges.length <= 8}><summary>Relations en liste ({g.edges.length})</summary>
          <ul className="byk-list byk-list--plain">
            {g.edges.map((e) => {
              const out = e.from === c.id || (e.to !== c.id && g.nodes.find((n) => n.id === e.from)!.depth < g.nodes.find((n) => n.id === e.to)!.depth);
              const [a, b] = out ? [e.from, e.to] : [e.to, e.from];
              return <li key={e.id} className="byk-small">{titleOf(o(a))} — {kindLabel(e.kind, out)} → <button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => open(b)}>{titleOf(o(b))}</button> <span className="byk-muted">({typeLabel(o(b).type)})</span></li>;
            })}
          </ul>
        </details>
      )}
      <p className="byk-muted byk-small">Toucher un nœud le place au centre ; le bouton Retour du navigateur ramène au centre précédent.</p>
    </section>
  );
}

type GData = { objs: Map<string, LocalObject>; edges: Edge[] };
const GSIZE = 480;
/** Carte globale filtrée (§9.6 P1) : les objets reliés, les plus connectés au centre ; liste textuelle équivalente. */
function GlobalMap({ data, open }: { data: GData; open: (id: string) => void }) {
  const [kind, setKind] = useState('');
  const [type, setType] = useState('knowledge');
  const [minDeg, setMinDeg] = useState(1);
  const g = globalGraph([...data.objs.keys()], data.edges, { edgeOk: (e) => !kind || e.kind === kind, nodeOk: (id) => !type || data.objs.get(id)?.type === type, minDegree: minDeg, max: 60 });
  const pos = ringLayout(g.nodes.map((n) => n.id), GSIZE);
  const o = (id: string) => data.objs.get(id)!;
  return (
    <section className="byk-card byk-stack" aria-labelledby="gm-h">
      <h2 id="gm-h" className="byk-sub">Carte globale</h2>
      <div className="byk-row">
        <label className="byk-field byk-field--inline"><span>Type d'objet</span><select className="byk-input" value={type} onChange={(e) => setType(e.target.value)}><option value="">Tous</option>{LINKABLE.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}</select></label>
        <label className="byk-field byk-field--inline"><span>Relation</span><select className="byk-input" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Toutes</option>{RELATION_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
        <label className="byk-field byk-field--inline"><span>Liens minimum</span><select className="byk-input" value={minDeg} onChange={(e) => setMinDeg(Number(e.target.value))}>{[1, 2, 3, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
      </div>
      {g.nodes.length === 0 ? <p className="byk-muted">Aucun objet relié avec ces filtres (les relations entre types différents n'apparaissent qu'avec « Tous »).</p> : (
        <svg className="byk-graph" viewBox={`0 0 ${GSIZE} ${GSIZE}`} role="group" aria-label={`Carte globale : ${g.nodes.length} objet(s), ${g.edges.length} relation(s)`}>
          {g.edges.map((e) => { const a = pos.get(e.from)!, b = pos.get(e.to)!; return <line key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="byk-graph__edge" />; })}
          {g.nodes.map((n) => { const pt = pos.get(n.id)!; return (
            <g key={n.id} transform={`translate(${pt.x},${pt.y})`} className="byk-graph__node" tabIndex={0} role="link" aria-label={`Centrer sur ${titleOf(o(n.id))}`}
              onClick={() => open(n.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(n.id); } }}>
              <circle r={Math.min(14, 5 + n.degree)} /><text y={20} textAnchor="middle">{short(titleOf(o(n.id)), 14)}</text></g>); })}
        </svg>
      )}
      {g.hidden > 0 && <p className="byk-small byk-muted">{g.hidden} objet(s) moins relié(s) non affiché(s) : affine les filtres.</p>}
      {g.nodes.length > 0 && <details className="byk-more"><summary>Objets en liste ({g.nodes.length})</summary>
        <ul className="byk-list byk-list--plain">{g.nodes.map((n) => <li key={n.id} className="byk-small"><button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => open(n.id)}>{titleOf(o(n.id))}</button> · {n.degree} lien(s)</li>)}</ul></details>}
    </section>
  );
}

/** Chemin entre deux objets (§9.6 P1) : plus court enchaînement de relations existantes, sens ignoré. */
function PathFinder({ data, open }: { data: GData; open: (id: string) => void }) {
  const [a, setA] = useState<LocalObject | null>(null);
  const [b, setB] = useState<LocalObject | null>(null);
  const path = a && b ? shortestPath(data.edges, a.id, b.id) : null;
  const o = (id: string) => data.objs.get(id)!;
  return (
    <section className="byk-card" aria-labelledby="pf-h">
      <h2 id="pf-h" className="byk-sub">Chemin entre deux objets</h2>
      <div className="byk-row"><Picker label="Départ" data={data} value={a} onPick={setA} /><Picker label="Arrivée" data={data} value={b} onPick={setB} /></div>
      {a && b && (path == null ? <p className="byk-muted" role="status">Aucun chemin : ces deux objets ne sont reliés par aucune suite de relations.</p> : (
        <ol className="byk-list byk-list--plain" aria-label={`Chemin en ${path.edges.length} relation(s)`}>
          {path.nodes.map((id, i) => <li key={id} className="byk-small">
            <button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => open(id)}>{titleOf(o(id))}</button> <span className="byk-muted">({typeLabel(o(id).type)})</span>
            {i < path.edges.length && <span className="byk-muted"> — {kindLabel(path.edges[i].kind, path.edges[i].from === id)} →</span>}</li>)}
        </ol>
      ))}
    </section>
  );
}

function Picker({ label, data, value, onPick }: { label: string; data: GData; value: LocalObject | null; onPick: (o: LocalObject | null) => void }) {
  const [q, setQ] = useState('');
  const hits = q.trim().length >= 2 ? [...data.objs.values()].filter((o) => matches(titleOf(o), q)).slice(0, 6) : [];
  if (value) return <p className="byk-field byk-field--inline"><span>{label}</span> <strong>{titleOf(value)}</strong> <button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => onPick(null)}>Changer</button></p>;
  return (
    <div className="byk-field byk-field--inline">
      <label><span>{label}</span><input className="byk-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="2 lettres minimum" /></label>
      {hits.length > 0 && <ul className="byk-list byk-list--plain">{hits.map((o) => <li key={o.id}><button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => { setQ(''); onPick(o); }}>{titleOf(o)}</button></li>)}</ul>}
    </div>
  );
}

/** Connexions à examiner (§9.6 P2) : paires au vocabulaire proche entre concepts, pensées et sources. Validation une par une. */
function ToReview() {
  const { repo } = useApp();
  const [on, setOn] = useState(false);
  const data = useLiveQuery(async () => { if (!on) return null; const c = await loadCorpus(repo); return { c, pairs: topSuggestions(c) }; }, [repo, on]);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <section className="byk-card" aria-labelledby="tr-h">
      <h2 id="tr-h" className="byk-sub">Connexions à examiner</h2>
      <p className="byk-small byk-muted">Paires de concepts, pensées et sources qui partagent du vocabulaire, calculées sur l'appareil. Rien n'est relié sans ta validation.</p>
      {!on ? <button className="byk-btn" onClick={() => setOn(true)}>Chercher des connexions</button> : !data ? <p className="byk-muted">Calcul…</p> : data.pairs.length === 0 ? <p className="byk-muted">Aucune suggestion.</p> : (
        <ul className="byk-list byk-list--plain">{data.pairs.map((p) => {
          const a = data.c.objs.get(p.a)!, b = data.c.objs.get(p.b)!;
          const da = data.c.ix.docs.get(p.a)!.doc, db = data.c.ix.docs.get(p.b)!.doc;
          const words = p.shared.slice(0, 4).map((t) => displayTerm(t, `${da.title} ${da.text}`, `${db.title} ${db.text}`));
          return (
            <li key={`${p.a}|${p.b}`} className="byk-linkrow">
              <span>{titleOf(a)} <span className="byk-muted">({typeLabel(a.type)})</span> ↔ {titleOf(b)} <span className="byk-muted">({typeLabel(b.type)})</span></span>
              <span className="byk-muted byk-small">proximité {Math.round(p.score * 100)} % · {words.join(', ')}</span>
              <span className="byk-toolbar">
                <button className="byk-btn byk-btn--sm" onClick={() => void acceptSuggestion(repo, a, b, 'ASSOCIE_A', words).then(() => setMsg('Lien « Associé à » créé')).catch((x) => setMsg((x as Error).message))}>Relier (associé à)</button>
                <button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => void dismissSuggestion(repo, p.a, p.b).then(() => setMsg('Suggestion écartée'))}>Écarter</button>
              </span>
            </li>);
        })}</ul>
      )}
      {msg && <p className="byk-small" role="status">{msg}</p>}
    </section>
  );
}
