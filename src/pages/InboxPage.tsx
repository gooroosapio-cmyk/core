import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { FUNCTIONS, ORGANS } from '../core/labels';
import type { LocalObject } from '../core/types';
import { fmtDateTime } from '../ui/format';
import { Icon } from '../ui/Icon';
import { THOUGHT_STATES, captureTypeLabel, pillarLabel } from '../domain/pillars';
import { classifyMany, convertThoughtToAction, trashMany } from '../core/triage';
import { convertThoughtToConcept } from '../core/cortex';
import { convertThoughtToProject } from '../core/horizon';
import { hrefOf } from '../core/links';
import { convertThoughtToDecision } from '../core/forge';

/** SAS : liste/détail. L'objet sélectionné est dans l'URL (?id=) pour survivre au pliage et au rechargement. */
/** Pagination de la liste : le rendu reste rapide avec des centaines de pensées. */
const PAGE = 50;

export function InboxPage() {
  const { repo } = useApp();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('id');
  const view = (params.get('vue') ?? 'inbox') as 'inbox' | 'sorted' | 'trash';
  const showTrash = view === 'trash';
  const items = useLiveQuery(
    () => repo.list('thought', { includeTrashed: true }).then((l) => l.filter((t) => (showTrash ? t.data.trashedAt : !t.data.trashedAt && (view === 'inbox') === (t.data.status === 'inbox')))),
    [repo, view],
  );
  const [limit, setLimit] = useState(PAGE);
  const [bulk, setBulk] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulkState, setBulkState] = useState('');
  const [bulkMsg, setBulkMsg] = useState<string | null>(null);
  useEffect(() => { setLimit(PAGE); setBulk(false); setPicked(new Set()); }, [view]);
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const setView = (v: string) => setParams(v === 'inbox' ? {} : { vue: v });
  const selected = items?.find((i) => i.id === selectedId) ?? null;

  return (
    <div className="byk-stack">
      <header>
        <h1 className="byk-heading">{FUNCTIONS.inbox.name}</h1>
        <p className="byk-muted">{FUNCTIONS.inbox.tagline} · le texte original de chaque pensée est conservé.</p>
        <div className="byk-tabs" role="group" aria-label="Filtre">
          <button className="byk-btn" aria-pressed={view === 'inbox'} onClick={() => setView('inbox')}>À trier</button>
          <button className="byk-btn" aria-pressed={view === 'sorted'} onClick={() => setView('sorted')}>Classées</button>
          <button className="byk-btn" aria-pressed={showTrash} onClick={() => setView('trash')}>Corbeille</button>
        </div>
      </header>
      <div className={`byk-split ${selected ? 'has-detail' : ''}`}>
        <section aria-label="Liste" className="byk-listpane">
          {items === undefined ? <p className="byk-muted">Chargement…</p> : items.length === 0 ? (
            <div className="byk-card"><p>{showTrash ? 'La corbeille est vide.' : view === 'sorted' ? 'Aucune pensée classée.' : 'Rien à trier. Utilise ÉCLAIR pour capturer une pensée.'}</p></div>
          ) : (
            <>
            <p className="byk-muted byk-small">{items.length} pensée(s){items.length > limit ? ` · ${limit} plus récentes affichées` : ''}</p>
            {!showTrash && (
              <div className="byk-toolbar">
                <button className="byk-btn byk-btn--sm" aria-pressed={bulk} onClick={() => { setBulk(!bulk); setPicked(new Set()); setBulkMsg(null); }}>{bulk ? 'Terminer le tri par lot' : 'Trier par lot'}</button>
              </div>
            )}
            {bulk && (
              <div className="byk-card byk-stack" role="group" aria-label="Tri par lot">
                <div className="byk-row byk-row--center">
                  <span className="byk-small" aria-live="polite">{picked.size} sélectionnée(s)</span>
                  <button className="byk-btn byk-btn--sm" onClick={() => setPicked(new Set([...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit).map((t) => t.id)))}>Tout sélectionner (affichées)</button>
                  <button className="byk-btn byk-btn--sm" onClick={() => setPicked(new Set())} disabled={!picked.size}>Vider la sélection</button>
                </div>
                <div className="byk-row byk-row--center">
                  <label className="byk-field byk-field--inline"><span>Classer en</span>
                    <select className="byk-input" value={bulkState} onChange={(e) => setBulkState(e.target.value)}>
                      <option value="">Choisir…</option>
                      {THOUGHT_STATES.filter((s) => !(view === 'inbox' && s.id === 'inbox')).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select></label>
                  <button className="byk-btn byk-btn--primary" disabled={!picked.size || !bulkState} onClick={() => {
                    const st = THOUGHT_STATES.find((s) => s.id === bulkState)!;
                    void classifyMany(repo, [...picked], st.id, st.label).then((n) => { setBulkMsg(`${n} pensée(s) classée(s) « ${st.label} » · enregistré localement`); setPicked(new Set()); });
                  }}>Appliquer</button>
                  <button className="byk-btn byk-btn--danger" disabled={!picked.size} onClick={() => {
                    if (!window.confirm(`Mettre ${picked.size} pensée(s) à la corbeille ? (réversible)`)) return;
                    void trashMany(repo, [...picked]).then((n) => { setBulkMsg(`${n} pensée(s) mise(s) à la corbeille`); setPicked(new Set()); });
                  }}><Icon name="trash" /> Corbeille</button>
                </div>
                <p className="byk-muted byk-small">Le tri par lot ne convertit rien : une conversion (action, projet, concept, décision) se fait pensée par pensée.</p>
                {bulkMsg && <p className="byk-small" role="status">{bulkMsg}</p>}
              </div>
            )}
            <ul className="byk-cards">
              {[...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit).map((t) => bulk ? (
                <li key={t.id}>
                  <label className={`byk-card byk-item byk-item--row ${picked.has(t.id) ? 'is-selected' : ''}`}>
                    <input type="checkbox" checked={picked.has(t.id)} onChange={() => toggle(t.id)} />
                    <span><span className="byk-clamp">{String(t.data.text)}</span><span className="byk-muted byk-small"> {fmtDateTime(t.createdAt)}</span></span>
                  </label>
                </li>
              ) : (
                <li key={t.id}>
                  <button className={`byk-card byk-item ${t.id === selectedId ? 'is-selected' : ''}`} onClick={() => setParams(view === 'inbox' ? { id: t.id } : { vue: view, id: t.id })}>
                    <span className="byk-clamp">{String(t.data.text)}</span>
                    <span className="byk-muted byk-small">{fmtDateTime(t.createdAt)}{view === 'sorted' ? ` · ${THOUGHT_STATES.find((x) => x.id === t.data.status)?.label ?? ''}` : ''}{t.pending ? ' · en attente de synchro' : ''}{t.conflict ? ' · conflit' : ''}</span>
                  </button>
                </li>
              ))}
            </ul>
            {items.length > limit && <button className="byk-btn" onClick={() => setLimit(limit + PAGE)}>Afficher {Math.min(PAGE, items.length - limit)} de plus</button>}
            </>
          )}
        </section>
        {selected && <ThoughtDetail key={selected.id} item={selected} onClose={() => setView(view)} />}
      </div>
    </div>
  );
}

function ThoughtDetail({ item, onClose }: { item: LocalObject; onClose: () => void }) {
  const { repo } = useApp();
  const nav = useNavigate();
  const [convErr, setConvErr] = useState<string | null>(null);
  const [clarified, setClarified] = useState(String(item.data.clarified ?? ''));
  const [saved, setSaved] = useState(true);
  useEffect(() => {
    if (clarified === String(item.data.clarified ?? '')) return;
    setSaved(false);
    const t = setTimeout(() => { void repo.update(item.id, { clarified }).then(() => setSaved(true)); }, 600);
    return () => clearTimeout(t);
  }, [clarified, item.id, item.data.clarified, repo]);

  return (
    <aside className="byk-card byk-detail" aria-label="Détail de la pensée">
      <div className="byk-toolbar byk-toolbar--between">
        <h2 className="byk-heading byk-heading--sm">Pensée</h2>
        <button className="byk-btn" onClick={onClose} aria-label="Fermer le détail"><Icon name="close" /></button>
      </div>
      <p className="byk-muted byk-small">Texte original · {fmtDateTime(item.createdAt)}</p>
      <blockquote className="byk-quote">{String(item.data.text)}</blockquote>
      <label className="byk-field">
        <span>Clarification (facultative)</span>
        <textarea className="byk-input" rows={4} value={clarified} onChange={(e) => setClarified(e.target.value)} />
        <span className="byk-muted byk-small" aria-live="polite">{saved ? 'Enregistré localement' : 'Enregistrement…'}</span>
      </label>
      <p className="byk-muted byk-small">
        {[captureTypeLabel(item.data.captureType), pillarLabel(item.data.pillar as string)].filter(Boolean).join(' · ') || 'Type et pilier non précisés'}
        {item.data.duringSessionId ? ' · capturée pendant une session' : ''}
      </p>
      {!item.data.trashedAt && (
        <>
          <fieldset className="byk-fieldset"><legend>Classer</legend>
            {THOUGHT_STATES.map((st) => (
              <label key={st.id} className="byk-radio"><input type="radio" name={`st-${item.id}`} checked={item.data.status === st.id}
                onChange={() => void repo.updateWithHistory(item.id, { status: st.id }, `Classée : ${st.label}`)} /> {st.label}</label>
            ))}
          </fieldset>
          {item.data.convertedTo ? (
            <p>Convertie en {item.data.convertedType === 'knowledge' ? 'concept' : item.data.convertedType === 'project' ? 'projet' : item.data.convertedType === 'decision' ? 'décision' : 'action'} : <Link to={hrefOf({ id: String(item.data.convertedTo), type: String(item.data.convertedType ?? 'action') }) ?? '/'}>ouvrir</Link>. Le texte original reste ici.</p>
          ) : (
            <div>
              <button className="byk-btn" onClick={() => {
                setConvErr(null);
                void convertThoughtToAction(repo, item).then((id) => nav(`/actions?id=${id}`)).catch((x) => setConvErr((x as Error).message));
              }}><Icon name="arrow" /> Convertir en action (brouillon)</button>
              <div className="byk-toolbar">
                <button className="byk-btn" onClick={() => { setConvErr(null); void convertThoughtToProject(repo, item).then((id) => nav(`/horizon?sel=project:${id}`)).catch((x) => setConvErr((x as Error).message)); }}>En projet (brouillon)</button>
                <button className="byk-btn" onClick={() => { setConvErr(null); void convertThoughtToConcept(repo, item).then((id) => nav(`/cortex?c=${id}`)).catch((x) => setConvErr((x as Error).message)); }}>En concept {ORGANS.atlas.name}</button>
                <button className="byk-btn" onClick={() => { setConvErr(null); void convertThoughtToDecision(repo, item).then((id) => nav(`/forge?onglet=decisions&d=${id}`)).catch((x) => setConvErr((x as Error).message)); }}>En décision</button>
              </div>
              <p className="byk-muted byk-small">La conversion crée un brouillon relié à cette pensée. Rien n'est engagé tant que tu ne l'actives pas.</p>
              {convErr && <p className="byk-error" role="alert">{convErr}</p>}
            </div>
          )}
        </>
      )}
      {!item.data.trashedAt && item.data.status !== 'inbox' && <p className="byk-small"><Link to={`/forge?t=${item.id}`}>Clarifier dans {ORGANS.ideas.name}</Link> (titre, synthèse, tags, collection).</p>}
      <div className="byk-toolbar">
        {item.data.trashedAt ? (
          <button className="byk-btn" onClick={() => void repo.restore(item.id)}>Restaurer</button>
        ) : (
          <button className="byk-btn byk-btn--danger" onClick={() => { void repo.trash(item.id); onClose(); }}><Icon name="trash" /> Mettre à la corbeille</button>
        )}
        {Boolean(item.data.trashedAt) && (
          <button className="byk-btn byk-btn--danger" onClick={() => {
            if (window.confirm('Supprimer définitivement cette pensée sur tous les appareils ? Cette action est irréversible.')) { void repo.purge(item.id); onClose(); }
          }}>Supprimer définitivement</button>
        )}
      </div>
    </aside>
  );
}
