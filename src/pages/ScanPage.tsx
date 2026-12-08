import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { FUNCTIONS } from '../core/labels';
import type { LocalObject } from '../core/types';
import { STATUS_LABEL, type ActionStatus } from '../domain/action';
import { PILLARS } from '../domain/pillars';
import { excerpt, matches } from '../domain/search';
import { fmtDateTime } from '../ui/format';
import { hrefOf as linkHref } from '../core/links';

const TYPES = [
  { id: 'thought', label: 'Pensées', field: 'text' },
  { id: 'action', label: 'Actions', field: 'title' },
  { id: 'session', label: 'Sessions', field: 'label' },
  { id: 'journal', label: 'Bilans', field: 'result' },
  { id: 'proof', label: 'Preuves', field: 'description' },
  { id: 'knowledge', label: 'Concepts', field: 'title' },
  { id: 'source', label: 'Sources', field: 'title' },
  { id: 'question', label: 'Questions', field: 'prompt' },
  { id: 'skill', label: 'Compétences', field: 'title' },
  { id: 'vision', label: 'Visions', field: 'title' },
  { id: 'goal', label: 'Objectifs', field: 'title' },
  { id: 'cycle', label: 'Cycles', field: 'title' },
  { id: 'collection', label: 'Collections', field: 'title' },
  { id: 'project', label: 'Projets', field: 'title' },
  { id: 'milestone', label: 'Jalons', field: 'title' },
  { id: 'decision', label: 'Décisions', field: 'title' },
  { id: 'review', label: 'Réexamens', field: 'actual' },
  { id: 'routine', label: 'Routines', field: 'title' },
  { id: 'occurrence', label: 'Occurrences (notes)', field: 'note' },
  { id: 'variable', label: 'Indicateurs', field: 'title' },
  { id: 'measure', label: 'Mesures (notes)', field: 'note' },
  { id: 'principle', label: 'Principes', field: 'text' },
  { id: 'profile_entry', label: 'CODEX', field: 'text' },
  { id: 'core_exchange', label: 'Échanges NEXUS', field: 'question' },
] as const;

const META = /(Id|Ids|At|Date)$|^(status|origin|state|kind|captureType|pillar|outcome|date|j0|targetType|parentType|fromType|toType|readingStatus|validation)$/;
/** Texte recherchable : contenu saisi uniquement (pas les identifiants ni les codes techniques). */
const textOf = (o: LocalObject) => [
  ...Object.entries(o.data).filter(([k, v]) => typeof v === 'string' && !META.test(k)).map(([, v]) => v as string),
  ...['aliases', 'tags'].flatMap((k) => (Array.isArray(o.data[k]) ? (o.data[k] as unknown[]).filter((x): x is string => typeof x === 'string') : [])),
].join(' \n ');
const titleOf = (o: LocalObject) => {
  const t = TYPES.find((x) => x.id === o.type);
  const v = t ? o.data[t.field] : null;
  return typeof v === 'string' && v ? v : o.type === 'journal' ? `Bilan ${String(o.data.date ?? '')}` : '(sans titre)';
};
const hrefOf = (o: LocalObject) => (o.type === 'journal' ? '/bilan' : o.type === 'question' ? `/cortex?c=${String(o.data.conceptId)}` : o.type === 'review' && o.data.targetType === 'decision' ? `/forge?onglet=decisions&d=${String(o.data.targetId)}` : o.type === 'occurrence' ? `/pulse?onglet=routines&r=${String(o.data.routineId)}` : o.type === 'measure' ? `/prisme?v=${String(o.data.variableId)}` : linkHref(o));

/** SCAN — recherche locale sur toutes les données de l'appareil (fonctionne hors ligne). */
export function ScanPage() {
  const { repo } = useApp();
  const [p, setP] = useSearchParams();
  const q = p.get('q') ?? '';
  const type = p.get('type') ?? '';
  const pillar = p.get('pilier') ?? '';
  const since = p.get('depuis') ?? '';
  const trash = p.get('corbeille') === '1';
  const fav = p.get('favoris') === '1';
  const set = (k: string, v: string) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); setP(n, { replace: true }); };
  const filtered = Boolean(type || pillar || since || trash || fav);

  const results = useLiveQuery(async () => {
    if (!q.trim() && !fav) return [];
    const lists = await Promise.all(TYPES.filter((t) => !type || t.id === type).map((t) => repo.list(t.id, { includeTrashed: trash })));
    return lists.flat()
      .filter((o) => (trash ? Boolean(o.data.trashedAt) : true))
      .filter((o) => !pillar || o.data.pillar === pillar)
      .filter((o) => !since || o.updatedAt.slice(0, 10) >= since)
      .filter((o) => !fav || o.data.favorite === true)
      .filter((o) => !q.trim() || matches(textOf(o), q))
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
      .slice(0, 100);
  }, [repo, q, type, pillar, since, trash, fav]);

  return (
    <div className="byk-stack">
      <header>
        <h1 className="byk-heading">{FUNCTIONS.search.name}</h1>
        <p className="byk-muted">{FUNCTIONS.search.tagline} · sur les données de cet appareil, même hors ligne.</p>
      </header>
      <form role="search" className="byk-card" onSubmit={(e) => e.preventDefault()}>
        <label className="byk-field"><span>Rechercher</span>
          <input className="byk-input" type="search" autoFocus value={q} onChange={(e) => set('q', e.target.value)} placeholder="mot, expression…" /></label>
        <div className="byk-row">
          <label className="byk-field byk-field--inline"><span>Type</span>
            <select className="byk-input" value={type} onChange={(e) => set('type', e.target.value)}>
              <option value="">Tous</option>{TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
          <label className="byk-field byk-field--inline"><span>Pilier</span>
            <select className="byk-input" value={pillar} onChange={(e) => set('pilier', e.target.value)}>
              <option value="">Tous</option>{PILLARS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
          <label className="byk-field byk-field--inline"><span>Modifié depuis</span>
            <input className="byk-input" type="date" value={since} onChange={(e) => set('depuis', e.target.value)} /></label>
          <label className="byk-radio"><input type="checkbox" checked={fav} onChange={(e) => set('favoris', e.target.checked ? '1' : '')} /> Favoris</label>
          <label className="byk-radio"><input type="checkbox" checked={trash} onChange={(e) => set('corbeille', e.target.checked ? '1' : '')} /> Corbeille</label>
        </div>
      </form>
      {!q.trim() && !fav ? <p className="byk-muted">Saisis un terme pour lancer la recherche, ou coche « Favoris ».</p> : results === undefined ? <p className="byk-muted">Recherche…</p> : results.length === 0 ? (
        <div className="byk-card">
          <p>{q.trim() ? `Aucun résultat pour « ${q} ».` : 'Aucun favori.'}</p>
          {filtered && <button className="byk-btn" onClick={() => setP({ q })}>Retirer les filtres</button>}
        </div>
      ) : (
        <>
          <p className="byk-muted" aria-live="polite">{results.length} résultat(s){results.length === 100 ? ' (100 premiers)' : ''}</p>
          <ul className="byk-cards">{results.map((o) => {
            const href = hrefOf(o);
            const body = (
              <>
                <strong>{titleOf(o)}</strong>
                <span className="byk-small">{excerpt(textOf(o), q)}</span>
                <span className="byk-muted byk-small">{TYPES.find((t) => t.id === o.type)?.label}{o.type === 'action' && o.data.status ? ` · ${STATUS_LABEL[o.data.status as ActionStatus] ?? ''}` : ''} · {fmtDateTime(o.updatedAt)}</span>
              </>
            );
            return <li key={o.id}>{href ? <Link className="byk-card byk-item" to={href}>{body}</Link> : <div className="byk-card byk-item">{body}</div>}</li>;
          })}</ul>
        </>
      )}
    </div>
  );
}
