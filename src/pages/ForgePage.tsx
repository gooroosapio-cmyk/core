import { ThoughtBoards } from '../ui/ThoughtBoard';
import { Fragment, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useObjects, useToday } from '../core/hooks';
import { ORGANS } from '../core/labels';
import type { Data, LocalObject } from '../core/types';
import { usedValues, convertThoughtToConcept } from '../core/cortex';
import { convertThoughtToProject } from '../core/horizon';
import { convertThoughtToAction } from '../core/triage';
import {
  DECISION_STATUS, OUTCOME_LABEL, REASONING_FIELDS, THOUGHT_KIND_FIELDS, applyMove, convertThoughtToDecision, movePlan, decisionsDue, recordBlockers, recordDecision, reviewDecision, reviseDecision, updateDecision,
} from '../core/forge';
import { hrefOf } from '../core/links';
import { fmtDay } from '../domain/dates';
import { CAPTURE_TYPES, THOUGHT_STATES, captureTypeLabel } from '../domain/pillars';
import { fmtDateTime } from '../ui/format';
import { FieldsForm, type FieldSpec } from '../ui/FieldsForm';
import { History, LinksPanel } from '../ui/LinksPanel';
import { Icon } from '../ui/Icon';

const BOARD = THOUGHT_STATES.filter((s) => s.id !== 'inbox');
const boardOrder = (a: LocalObject, b: LocalObject) => (Number(a.data.order ?? 1e9) - Number(b.data.order ?? 1e9)) || b.createdAt.localeCompare(a.createdAt);
const tagsOf = (o: LocalObject) => (Array.isArray(o.data.tags) ? (o.data.tags as string[]) : []);
const tTitle = (o: LocalObject) => String(o.data.title || o.data.text || '').split('\n')[0];

/** FORGE (S20–S22) — atelier des idées et registre des décisions. */
export function ForgePage() {
  const [p, setP] = useSearchParams();
  const tab = p.get('onglet') ?? 'idees';
  const thoughts = useObjects('thought');
  const decisions = useObjects('decision');
  const today = useToday();
  if (!thoughts || !decisions) return <p className="byk-muted">Chargement…</p>;
  const due = decisionsDue(decisions, today);
  return (
    <div className="byk-stack">
      <header>
        <h1 className="byk-heading">{ORGANS.ideas.name}</h1>
        <p className="byk-muted">{ORGANS.ideas.tagline} · une idée ne crée jamais d'obligation tant que tu ne la convertis pas.</p>
        <div className="byk-tabs" role="group" aria-label="Sections">
          <button className="byk-btn" aria-pressed={tab === 'idees'} onClick={() => setP({})}>Idées</button>
          <button className="byk-btn" aria-pressed={tab === 'decisions'} onClick={() => setP({ onglet: 'decisions' })}>Décisions{due.length ? ` · ${due.length} à réexaminer` : ''}</button>
          <button className="byk-btn" aria-pressed={tab === 'tableaux'} onClick={() => setP({ onglet: 'tableaux' })}>Tableaux</button>
        </div>
      </header>
      {tab === 'decisions' ? <Decisions decisions={decisions} today={today} /> : tab === 'tableaux' ? <ThoughtBoards /> : <Ideas thoughts={thoughts} />}
    </div>
  );
}

function Ideas({ thoughts }: { thoughts: LocalObject[] }) {
  const [p, setP] = useSearchParams();
  const [kind, setKind] = useState('');
  const [tag, setTag] = useState('');
  const [coll, setColl] = useState('');
  const selId = p.get('t');
  const sel = thoughts.find((t) => t.id === selId) ?? null;
  const pool = thoughts.filter((t) => t.data.status !== 'inbox')
    .filter((t) => !kind || t.data.captureType === kind).filter((t) => !tag || tagsOf(t).includes(tag)).filter((t) => !coll || t.data.collection === coll);
  const order = boardOrder;
  const allTags = [...new Set(thoughts.flatMap(tagsOf))].sort((a, b) => a.localeCompare(b, 'fr'));
  const inbox = thoughts.filter((t) => t.data.status === 'inbox').length;
  const { repo } = useApp();
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [moveMsg, setMoveMsg] = useState<string | null>(null);
  // Le plan porte sur toute la colonne (filtres ignorés) pour ne jamais créer d'ordre en double avec des cartes masquées.
  const drop = (toStatus: string, beforeId: string | null) => {
    const moved = thoughts.find((t) => t.id === drag);
    setDrag(null); setOver(null);
    if (!moved || beforeId === moved.id) return;
    const column = thoughts.filter((t) => t.data.status === toStatus && !t.data.trashedAt).sort(order);
    const label = BOARD.find((c) => c.id === toStatus)?.label ?? toStatus;
    void applyMove(repo, movePlan(column, moved, toStatus, beforeId), moved.id, label).then(() => setMoveMsg(`« ${tTitle(moved).slice(0, 60)} » déplacée dans ${label}.`));
  };
  return (
    <>
      <div className="byk-row">
        <label className="byk-field byk-field--inline"><span>Type</span><select className="byk-input" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Tous</option>{CAPTURE_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
        <label className="byk-field byk-field--inline"><span>Tag</span><select className="byk-input" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">Tous</option>{allTags.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label className="byk-field byk-field--inline"><span>Collection</span><select className="byk-input" value={coll} onChange={(e) => setColl(e.target.value)}><option value="">Toutes</option>{usedValues(thoughts, 'collection').map((t) => <option key={t}>{t}</option>)}</select></label>
      </div>
      {inbox > 0 && <p className="byk-small"><Link to="/sas">{inbox} pensée(s) à trier dans le SAS</Link> avant de les retrouver ici.</p>}
      <div className={`byk-split ${sel ? 'has-detail' : ''}`}>
        <section className="byk-listpane byk-board" aria-label="Tableau des idées">
          {BOARD.map((col) => {
            const items = pool.filter((t) => t.data.status === col.id).sort(order);
            return (
              <section key={col.id} className={`byk-board__col ${over === `col:${col.id}` ? 'is-over' : ''}`} aria-label={col.label}
                onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(`col:${col.id}`); } }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); drop(col.id, null); }}>
                <h2 className="byk-sub">{col.label} <span className="byk-muted">({items.length})</span></h2>
                {items.length === 0 ? <p className="byk-muted byk-small">Vide.</p> : (
                  <ul className="byk-cards">{items.map((t) => (
                    <li key={t.id} draggable onDragStart={(e) => { setDrag(t.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.id); }} onDragEnd={() => { setDrag(null); setOver(null); }}
                      onDragOver={(e) => { if (drag && drag !== t.id) { e.preventDefault(); e.stopPropagation(); setOver(t.id); } }}
                      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); drop(col.id, t.id); }}
                      className={`${over === t.id ? 'byk-drop-before' : ''} ${drag === t.id ? 'is-dragging' : ''}`}><button className={`byk-card byk-item ${t.id === selId ? 'is-selected' : ''}`} onClick={() => setP({ t: t.id })}>
                      <span className="byk-clamp">{tTitle(t)}</span>
                      <span className="byk-muted byk-small">{[captureTypeLabel(t.data.captureType), t.data.collection as string, ...tagsOf(t).map((x) => `#${x}`)].filter(Boolean).join(' · ')}
                        {t.data.deferredUntil ? ` · jusqu'au ${fmtDay(String(t.data.deferredUntil))}` : ''}</span>
                    </button></li>))}</ul>
                )}
              </section>
            );
          })}
          <p className="byk-muted byk-small">Glisse une carte vers une colonne ou avant une autre carte. Au clavier ou au doigt : ouvre la carte et utilise « Déplacer ».</p>
          {moveMsg && <p className="byk-small" role="status">{moveMsg}</p>}
        </section>
        {sel && <ThoughtPanel key={sel.id} t={sel} thoughts={thoughts} onClose={() => setP({})} />}
      </div>
    </>
  );
}

function ThoughtPanel({ t, thoughts, onClose }: { t: LocalObject; thoughts: LocalObject[]; onClose: () => void }) {
  const { repo } = useApp();
  const nav = useNavigate();
  const [err, setErr] = useState<string | null>(null);
  const kindFields = THOUGHT_KIND_FIELDS[String(t.data.captureType)] ?? [];
  const fields: FieldSpec[] = [
    { k: 'title', label: 'Titre' },
    { k: 'synthesis', label: 'Synthèse', type: 'textarea' },
    { k: 'captureType', label: 'Type', type: 'select', options: CAPTURE_TYPES.filter((c) => ['idea', 'reflection', 'question', 'belief'].includes(c.id)) },
    ...kindFields.map((f) => ({ ...f, type: 'textarea' as const })),
    { k: 'tags', label: 'Tags (séparés par des virgules)' },
    { k: 'collection', label: 'Collection', suggestions: usedValues(thoughts, 'collection'), hint: 'Texte libre ; les collections existantes sont proposées.' },
    { k: 'deferredUntil', label: 'Différer jusqu’au', type: 'date', advanced: true },
    { k: 'order', label: 'Ordre manuel (plus petit = plus haut)', type: 'number', advanced: true },
  ];
  const conv = (f: (r: typeof repo, o: LocalObject) => Promise<string>, to: (id: string) => string) => () => { setErr(null); void f(repo, t).then((id) => nav(to(id))).catch((x) => setErr((x as Error).message)); };
  return (
    <aside className="byk-card byk-detail" aria-label="Idée">
      <div className="byk-toolbar byk-toolbar--between"><span className="byk-badge">{THOUGHT_STATES.find((s) => s.id === t.data.status)?.label}</span><button className="byk-btn" onClick={onClose} aria-label="Fermer"><Icon name="close" /></button></div>
      <p className="byk-muted byk-small">Texte original · {fmtDateTime(t.createdAt)}</p>
      <blockquote className="byk-quote">{String(t.data.text)}</blockquote>
      {t.data.clarified ? <p className="byk-small">Clarification : {String(t.data.clarified)}</p> : null}
      <FieldsForm key={`${t.id}-${String(t.data.captureType)}`} fields={fields} initial={{ ...t.data, tags: tagsOf(t).join(', ') || null }} submitLabel="Enregistrer"
        onSubmit={async (d: Data) => {
          const tags = String(d.tags ?? '').split(',').map((x) => x.trim()).filter(Boolean);
          await repo.updateWithHistory(t.id, { ...d, tags }, 'Clarifiée dans FORGE');
        }} />
      <fieldset className="byk-fieldset"><legend>État</legend>
        {THOUGHT_STATES.map((st) => <label key={st.id} className="byk-radio"><input type="radio" name={`fs-${t.id}`} checked={t.data.status === st.id} onChange={() => void repo.updateWithHistory(t.id, { status: st.id }, `Classée : ${st.label}`)} /> {st.label}</label>)}
      </fieldset>
      {t.data.status !== 'inbox' && (() => {
        const column = thoughts.filter((x) => x.data.status === t.data.status && !x.data.trashedAt).sort(boardOrder);
        const i = column.findIndex((x) => x.id === t.id);
        const st = String(t.data.status);
        const label = THOUGHT_STATES.find((s) => s.id === st)?.label ?? st;
        return (
          <div className="byk-toolbar" role="group" aria-label="Déplacer dans la colonne">
            <span className="byk-small">Déplacer : position {i + 1}/{column.length}</span>
            <button type="button" className="byk-btn byk-btn--sm" disabled={i <= 0} onClick={() => void applyMove(repo, movePlan(column, t, st, column[i - 1].id), t.id, label)}>Monter</button>
            <button type="button" className="byk-btn byk-btn--sm" disabled={i >= column.length - 1} onClick={() => void applyMove(repo, movePlan(column, t, st, column[i + 2]?.id ?? null), t.id, label)}>Descendre</button>
          </div>
        );
      })()}
      {t.data.convertedTo ? <p>Convertie : <Link to={hrefOf({ id: String(t.data.convertedTo), type: String(t.data.convertedType ?? 'action') }) ?? '/'}>ouvrir</Link>. Le texte original reste ici.</p> : (
        <div>
          <p className="byk-small">Convertir (crée un brouillon relié, sans obligation) :</p>
          <div className="byk-toolbar">
            <button className="byk-btn" onClick={conv(convertThoughtToAction, (id) => `/actions?id=${id}`)}>En action</button>
            <button className="byk-btn" onClick={conv(convertThoughtToProject, (id) => `/horizon?sel=project:${id}`)}>En projet</button>
            <button className="byk-btn" onClick={conv(convertThoughtToConcept, (id) => `/cortex?c=${id}`)}>En concept</button>
            <button className="byk-btn" onClick={conv(convertThoughtToDecision, (id) => `/forge?onglet=decisions&d=${id}`)}>En décision</button>
          </div>
          {err && <p className="byk-error" role="alert">{err}</p>}
        </div>
      )}
      <LinksPanel obj={t} defaultKind="ASSOCIE_A" />
      <details className="byk-more"><summary>Historique</summary><History data={t.data} /></details>
    </aside>
  );
}

const DECISION_FIELDS: FieldSpec[] = [
  { k: 'title', label: 'Titre', required: true },
  { k: 'problem', label: 'Problème à trancher', type: 'textarea' },
  { k: 'options', label: 'Options envisagées', type: 'textarea' },
  { k: 'criteria', label: 'Critères', type: 'textarea' },
  { k: 'choice', label: 'Choix retenu', type: 'textarea' },
  { k: 'justification', label: 'Justification', type: 'textarea' },
  { k: 'context', label: 'Contexte', type: 'textarea', advanced: true },
  { k: 'facts', label: 'Faits', type: 'textarea', advanced: true },
  { k: 'hypotheses', label: 'Hypothèses', type: 'textarea', advanced: true },
  { k: 'confidence', label: 'Confiance (1 à 5)', type: 'select', options: ['1', '2', '3', '4', '5'].map((x) => ({ id: x, label: x })), advanced: true },
  { k: 'risks', label: 'Risques', type: 'textarea', advanced: true },
  { k: 'consequences', label: 'Conséquences attendues', type: 'textarea', advanced: true },
  { k: 'expected', label: 'Résultat attendu (vérifiable)', type: 'textarea', advanced: true },
  { k: 'reviewDate', label: 'Date de réexamen', type: 'date', advanced: true },
];
const LABEL = Object.fromEntries(DECISION_FIELDS.map((f) => [f.k, f.label]));

function Decisions({ decisions, today }: { decisions: LocalObject[]; today: string }) {
  const [p, setP] = useSearchParams();
  const { repo } = useApp();
  const selId = p.get('d');
  const creating = p.get('nouvelle') === '1';
  const sel = decisions.find((d) => d.id === selId) ?? null;
  const due = new Set(decisionsDue(decisions, today).map((d) => d.id));
  const sorted = [...decisions].sort((a, b) => Number(due.has(b.id)) - Number(due.has(a.id)) || b.createdAt.localeCompare(a.createdAt));
  return (
    <>
      <div className="byk-toolbar"><button className="byk-btn byk-btn--primary" onClick={() => setP({ onglet: 'decisions', nouvelle: '1' })}><Icon name="plus" /> Nouvelle décision</button></div>
      <div className={`byk-split ${sel || creating ? 'has-detail' : ''}`}>
        <section className="byk-listpane" aria-label="Décisions">
          {decisions.length === 0 ? <div className="byk-card"><p>Aucune décision. Le registre garde ton raisonnement au moment du choix, pour pouvoir le confronter plus tard à la réalité.</p></div> : (
            <ul className="byk-cards">{sorted.map((d) => (
              <li key={d.id}><button className={`byk-card byk-item ${d.id === selId ? 'is-selected' : ''}`} onClick={() => setP({ onglet: 'decisions', d: d.id })}>
                <strong>{String(d.data.title)}</strong>
                <span className="byk-muted byk-small">{DECISION_STATUS[String(d.data.status)]}{d.data.decidedAt ? ` le ${fmtDay(String(d.data.decidedAt))}` : ''}{due.has(d.id) ? ' · réexamen dû' : d.data.reviewDate ? ` · réexamen le ${fmtDay(String(d.data.reviewDate))}` : ''}</span>
              </button></li>))}</ul>
          )}
        </section>
        {creating ? (
          <aside className="byk-card byk-detail" aria-label="Nouvelle décision">
            <h2 className="byk-heading byk-heading--sm">Nouvelle décision</h2>
            <FieldsForm fields={DECISION_FIELDS} submitLabel="Enregistrer (à décider)" onCancel={() => setP({ onglet: 'decisions' })}
              onSubmit={async (d) => { const id = await repo.create('decision', { ...d, status: 'to_decide', history: [] }); setP({ onglet: 'decisions', d: id }); }} />
          </aside>
        ) : sel ? <DecisionPanel key={sel.id} d={sel} today={today} onClose={() => setP({ onglet: 'decisions' })} /> : null}
      </div>
    </>
  );
}

function DecisionPanel({ d, today, onClose }: { d: LocalObject; today: string; onClose: () => void }) {
  const { repo } = useApp();
  const nav = useNavigate();
  const reviews = useObjects('review');
  const [mode, setMode] = useState<'view' | 'edit' | 'review'>('view');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setErr(null), [mode]);
  const open = d.data.status === 'to_decide';
  const frozen = (d.data.frozen ?? null) as Data | null;
  const mine = (reviews ?? []).filter((r) => r.data.targetId === d.id).sort((a, b) => String(a.data.date).localeCompare(String(b.data.date)));
  if (mode === 'edit') {
    const fields = open ? DECISION_FIELDS : DECISION_FIELDS.filter((f) => !(REASONING_FIELDS as readonly string[]).includes(f.k));
    return (
      <aside className="byk-card byk-detail" aria-label="Modifier la décision">
        <h2 className="byk-heading byk-heading--sm">Modifier</h2>
        {!open && <p className="byk-muted byk-small">Le raisonnement initial est figé : seuls le titre et la date de réexamen restent modifiables.</p>}
        <FieldsForm fields={fields} initial={d.data} submitLabel="Enregistrer" onCancel={() => setMode('view')} onSubmit={async (x) => { await updateDecision(repo, d, x); setMode('view'); }} />
      </aside>
    );
  }
  const shown = frozen ?? d.data;
  const blockers = open ? recordBlockers(d.data) : [];
  return (
    <aside className="byk-card byk-detail" aria-label="Décision">
      <div className="byk-toolbar byk-toolbar--between"><span className="byk-badge">{DECISION_STATUS[String(d.data.status)]}</span><button className="byk-btn" onClick={onClose} aria-label="Fermer"><Icon name="close" /></button></div>
      <h2 className="byk-title">{String(d.data.title)}</h2>
      {frozen && <p className="byk-muted byk-small">Raisonnement consigné le {fmtDay(String(d.data.decidedAt))} — figé.</p>}
      <dl className="byk-dl">{REASONING_FIELDS.filter((k) => shown[k] != null && String(shown[k]).trim() !== '').map((k) => (
        <Fragment key={k}><dt>{LABEL[k] ?? k}</dt><dd className="byk-pre">{String(shown[k])}</dd></Fragment>))}</dl>
      {d.data.reviewDate ? <p className="byk-small">Réexamen prévu le {fmtDay(String(d.data.reviewDate))}{String(d.data.reviewDate) <= today && !open ? ' (dû)' : ''}.</p> : null}
      {d.data.revises ? <p className="byk-small">Révise <Link to={`/forge?onglet=decisions&d=${String(d.data.revises)}`}>la décision précédente</Link>.</p> : null}
      {d.data.supersededBy ? <p className="byk-small">Remplacée par <Link to={`/forge?onglet=decisions&d=${String(d.data.supersededBy)}`}>une révision</Link>.</p> : null}
      {mine.length > 0 && (
        <section aria-label="Réexamens"><h3 className="byk-sub">Réexamens</h3>
          <ul className="byk-list">{mine.map((r) => <li key={r.id}><strong>{fmtDay(String(r.data.date))} · {OUTCOME_LABEL[String(r.data.outcome)]}</strong> — {String(r.data.actual)}{r.data.lesson ? ` · Leçon : ${String(r.data.lesson)}` : ''}</li>)}</ul></section>
      )}
      {open && blockers.length > 0 && <p className="byk-muted byk-small">Pour consigner, il manque : {blockers.join(', ')}.</p>}
      <div className="byk-toolbar">
        {open && <button className="byk-btn byk-btn--primary" disabled={blockers.length > 0} onClick={() => void recordDecision(repo, d, today).catch((x) => setErr((x as Error).message))}>Consigner la décision</button>}
        <button className="byk-btn" onClick={() => setMode('edit')}>Modifier</button>
        {d.data.status === 'decided' && <button className="byk-btn" onClick={() => setMode('review')}>Réexaminer</button>}
        {d.data.status === 'decided' && <button className="byk-btn" onClick={() => void reviseDecision(repo, d).then((id) => nav(`/forge?onglet=decisions&d=${id}`)).catch((x) => setErr((x as Error).message))}>Réviser (nouvelle décision)</button>}
        {!d.data.actionId && d.data.status === 'decided' && <button className="byk-btn" onClick={() => void (async () => {
          const id = await repo.create('action', { title: String(d.data.choice ?? d.data.title).split('\n')[0].slice(0, 120), status: 'draft', origin: 'decision', history: [] });
          await repo.create('relation', { kind: 'CONTRIBUE_A', fromId: id, fromType: 'action', toId: d.id, toType: 'decision', origin: 'conversion', status: 'validated' });
          await repo.updateWithHistory(d.id, { actionId: id }, 'Action créée'); nav(`/actions?id=${id}`);
        })()}>Créer l'action (brouillon)</button>}
        {open && <button className="byk-btn" onClick={() => void repo.updateWithHistory(d.id, { status: 'abandoned' }, 'Abandonnée')}>Abandonner</button>}
      </div>
      {err && <p className="byk-error" role="alert">{err}</p>}
      {mode === 'review' && (
        <div className="byk-card">
          <h3 className="byk-sub">Réexamen du {fmtDay(today)}</h3>
          <p className="byk-muted byk-small">Le raisonnement d'origine ne sera pas modifié.</p>
          <FieldsForm fields={[
            { k: 'actual', label: 'Ce qui s’est réellement passé', type: 'textarea', required: true },
            { k: 'outcome', label: 'Verdict', type: 'select', options: Object.entries(OUTCOME_LABEL).map(([id, label]) => ({ id, label })), required: true },
            { k: 'lesson', label: 'Leçon', type: 'textarea' },
            { k: 'nextReviewDate', label: 'Prochain réexamen (facultatif)', type: 'date' },
          ]} submitLabel="Enregistrer le réexamen" onCancel={() => setMode('view')}
            onSubmit={async (x) => { await reviewDecision(repo, d, { date: today, actual: String(x.actual), outcome: String(x.outcome), lesson: x.lesson as string | null, nextReviewDate: x.nextReviewDate as string | null }); setMode('view'); }} />
        </div>
      )}
      <LinksPanel obj={d} defaultKind="ASSOCIE_A" />
      <details className="byk-more"><summary>Historique</summary><History data={d.data} /></details>
    </aside>
  );
}
