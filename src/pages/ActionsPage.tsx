import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useActions, useActiveSession, useToday } from '../core/hooks';
import { FUNCTIONS } from '../core/labels';
import { manualSession, startSession } from '../core/sessions';
import { allowedPrerequisites, IMPACT_LABEL, STATUS_LABEL, type Action, type ActionStatus } from '../domain/action';
import { fmtDay } from '../domain/dates';
import { pillarLabel } from '../domain/pillars';
import { sessionOptions } from '../domain/priority';
import { fmtDuration } from '../domain/session';
import { ActionForm } from '../ui/ActionForm';
import { fmtDateTime } from '../ui/format';
import { Icon } from '../ui/Icon';
import { LinksPanel } from '../ui/LinksPanel';
import type { LocalObject } from '../core/types';
import type { Ref } from '../ui/ActionForm';

const FILTERS: { id: string; label: string; match: (a: Action) => boolean }[] = [
  { id: 'open', label: 'Ouvertes', match: (a) => ['todo', 'planned', 'in_progress', 'blocked', 'deferred'].includes(a.status) },
  { id: 'draft', label: 'Brouillons', match: (a) => a.status === 'draft' },
  { id: 'done', label: 'Terminées', match: (a) => a.status === 'done' },
  { id: 'all', label: 'Toutes', match: (a) => a.status !== 'cancelled' || true },
];

export function ActionsPage() {
  const { repo } = useApp();
  const actions = useActions();
  const [params, setParams] = useSearchParams();
  const filter = params.get('filtre') ?? 'open';
  const selectedId = params.get('id');
  const creating = params.get('nouvelle') === '1';
  const list = (actions ?? []).filter((a) => !a.trashed && (FILTERS.find((f) => f.id === filter) ?? FILTERS[0]).match(a))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const selected = actions?.find((a) => a.id === selectedId) ?? null;
  const setP = (p: Record<string, string>) => setParams({ filtre: filter, ...p });
  const refs = useLiveQuery(async () => {
    const open = (l: LocalObject[]) => l.filter((o) => !['achieved', 'abandoned', 'archived'].includes(String(o.data.status))).map((o) => ({ id: o.id, title: String(o.data.title) }));
    return { projects: open(await repo.list('project')), goals: open(await repo.list('goal')) };
  }, [repo]);
  const prefill = { projectId: params.get('projet') ?? '', goalId: params.get('objectif') ?? '' };

  return (
    <div className="byk-stack">
      <header>
        <p className="byk-crumb"><Link to="/">FOCUS</Link> › Actions</p>
        <h1 className="byk-heading">Actions</h1>
        <div className="byk-toolbar byk-toolbar--between">
          <div className="byk-tabs" role="group" aria-label="Filtre">
            {FILTERS.map((f) => (
              <button key={f.id} className="byk-btn" aria-pressed={filter === f.id} aria-current={filter === f.id ? 'page' : undefined}
                onClick={() => setParams({ filtre: f.id })}>{f.label}</button>
            ))}
          </div>
          <button className="byk-btn byk-btn--primary" onClick={() => setP({ nouvelle: '1' })}><Icon name="plus" /> Nouvelle action</button>
        </div>
      </header>
      <div className={`byk-split ${selected || creating ? 'has-detail' : ''}`}>
        <section aria-label="Liste des actions" className="byk-listpane">
          {actions === undefined ? <p className="byk-muted">Chargement…</p> : list.length === 0 ? (
            <div className="byk-card"><p>{filter === 'open' ? 'Aucune action ouverte. Crée une action concrète : un verbe et un résultat.' : 'Aucune action dans ce filtre.'}</p>
              {filter !== 'open' && <button className="byk-btn" onClick={() => setParams({ filtre: 'open' })}>Voir les actions ouvertes</button>}</div>
          ) : (
            <ul className="byk-cards">
              {list.map((a) => (
                <li key={a.id}>
                  <button className={`byk-card byk-item ${a.id === selectedId ? 'is-selected' : ''}`} aria-current={a.id === selectedId ? 'true' : undefined} onClick={() => setP({ id: a.id })}>
                    <span><strong>{a.title}</strong></span>
                    <span className="byk-muted byk-small">
                      {STATUS_LABEL[a.status]}{a.impact ? ` · impact ${IMPACT_LABEL[a.impact].toLowerCase()}` : ''}{a.dueDate ? ` · échéance ${fmtDay(a.dueDate)}${a.dueIsHard ? ' (réelle)' : ''}` : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        {creating && (
          <aside className="byk-card byk-detail" aria-label="Nouvelle action">
            <div className="byk-toolbar byk-toolbar--between"><h2 className="byk-heading byk-heading--sm">Nouvelle action</h2>
              <button className="byk-btn" onClick={() => setP({})} aria-label="Fermer"><Icon name="close" /></button></div>
            <ActionForm others={allowedPrerequisites(null, actions ?? [])} prefill={prefill} projects={refs?.projects} goals={refs?.goals} submitLabel="Créer l'action" onCancel={() => setP({})}
              onSubmit={async (data) => { const id = await repo.create('action', { ...data, status: 'todo', history: [] }); setP({ id }); }} />
          </aside>
        )}
        {selected && !creating && <ActionDetail key={selected.id} a={selected} all={actions ?? []} refs={refs} onClose={() => setP({})} />}
      </div>
    </div>
  );
}

function ActionDetail({ a, all, onClose, refs }: { a: Action; all: Action[]; onClose: () => void; refs?: { projects: Ref[]; goals: Ref[] } }) {
  const { repo } = useApp();
  const nav = useNavigate();
  const today = useToday();
  const active = useActiveSession();
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [manual, setManual] = useState({ open: false, min: '', date: today });
  const raw = useLiveQuery(() => repo.get(a.id), [a.id]);
  const sessions = useLiveQuery(async () => (await repo.list('session')).filter((s) => s.data.actionId === a.id), [a.id]);
  const history = (Array.isArray(raw?.data.history) ? raw!.data.history : []) as { at: string; note: string }[];
  const deps = a.dependsOn.map((id) => all.find((x) => x.id === id));
  const unmet = deps.filter((d) => !d || d.status !== 'done');
  const options = sessionOptions(a, null);

  async function setStatus(status: ActionStatus, note: string) {
    await repo.updateWithHistory(a.id, { status }, note); setMsg(`${note} · enregistré localement`);
  }
  async function start(min: number | null) {
    try { await startSession(repo, { actionId: a.id, label: a.title, plannedMin: min }); nav('/plongee'); }
    catch (e) { setMsg((e as Error).message); }
  }

  if (editing) return (
    <aside className="byk-card byk-detail" aria-label="Modifier l'action">
      <h2 className="byk-heading byk-heading--sm">Modifier</h2>
      <ActionForm initial={a} others={allowedPrerequisites(a.id, all)} projects={refs?.projects} goals={refs?.goals} submitLabel="Enregistrer" onCancel={() => setEditing(false)}
        onSubmit={async (data) => { await repo.updateWithHistory(a.id, data, 'Modifiée'); setEditing(false); setMsg('Enregistré localement'); }} />
    </aside>
  );

  const canStart = ['todo', 'planned', 'in_progress'].includes(a.status) && unmet.length === 0;
  return (
    <aside className="byk-card byk-detail" aria-label="Détail de l'action">
      <div className="byk-toolbar byk-toolbar--between">
        <span className="byk-badge">{STATUS_LABEL[a.status]}</span>
        <button className="byk-btn" onClick={onClose} aria-label="Fermer le détail"><Icon name="close" /></button>
      </div>
      <h2 className="byk-title">{a.title}</h2>
      <dl className="byk-dl">
        <dt>Impact</dt><dd>{a.impact ? IMPACT_LABEL[a.impact] : 'À renseigner'}</dd>
        <dt>Échéance</dt><dd>{a.dueDate ? `${fmtDay(a.dueDate)}${a.dueIsHard ? ' · réelle' : ' · indicative'}` : 'Aucune'}</dd>
        {a.plannedDate && (<><dt>Planifiée</dt><dd>{fmtDay(a.plannedDate)}{a.plannedTime ? ` à ${a.plannedTime}` : ''}</dd></>)}
        <dt>Durée estimée</dt><dd>{a.estimateMin != null ? `${a.estimateMin} min` : 'À renseigner'}</dd>
        {a.minDurationMin != null && (<><dt>Durée minimale utile</dt><dd>{a.minDurationMin} min</dd></>)}
        {a.projectId && (<><dt>Projet</dt><dd><Link to={`/horizon?sel=project:${a.projectId}`}>{refs?.projects.find((p) => p.id === a.projectId)?.title ?? 'ouvrir'}</Link></dd></>)}
        {a.goalId && (<><dt>Objectif</dt><dd><Link to={`/horizon?sel=goal:${a.goalId}`}>{refs?.goals.find((g) => g.id === a.goalId)?.title ?? 'ouvrir'}</Link></dd></>)}
        {raw?.data.proofId ? (<><dt>Preuve</dt><dd>enregistrée (déclarée)</dd></>) : null}
        {a.pillar && (<><dt>Pilier</dt><dd>{pillarLabel(a.pillar)}</dd></>)}
        <dt>Preuve</dt><dd>{a.proofRequired ? `Exigée${a.expectedProof ? ` : ${a.expectedProof}` : ''}` : 'Facultative'}</dd>
        {a.nextStep && (<><dt>Prochaine étape</dt><dd>{a.nextStep}</dd></>)}
        {raw?.data.result ? (<><dt>Résultat</dt><dd>{String(raw.data.result)}</dd></>) : null}
      </dl>
      {deps.length > 0 && (
        <p className={unmet.length ? 'byk-warning' : 'byk-muted'}>Prérequis : {deps.map((d) => d ? `${d.title} (${STATUS_LABEL[d.status]})` : 'action introuvable').join(', ')}</p>
      )}
      {a.status === 'draft' ? (
        <div className="byk-toolbar">
          <button className="byk-btn byk-btn--primary" onClick={() => void setStatus('todo', 'Activée')}>Activer l'action</button>
          <span className="byk-muted byk-small">Un brouillon n'apparaît pas dans FOCUS tant qu'il n'est pas activé.</span>
        </div>
      ) : canStart ? (
        <div className="byk-toolbar">
          {active ? <Link className="byk-btn" to="/plongee">Session en cours : la reprendre</Link> : (
            <>
              <button className="byk-btn byk-btn--primary" onClick={() => void start(options.at(-1) ?? 25)}><Icon name="play" /> Démarrer · {options.at(-1) ?? 25} min</button>
              {options.slice(0, -1).map((m) => <button key={m} className="byk-btn" onClick={() => void start(m)}>{m} min</button>)}
            </>
          )}
        </div>
      ) : unmet.length > 0 ? <p className="byk-muted byk-small">Démarrage impossible : prérequis non terminés.</p> : null}
      {msg && <p className="byk-muted byk-small" role="status">{msg}</p>}

      <details className="byk-more">
        <summary>Plus d'options</summary>
        <div className="byk-toolbar">
          <button className="byk-btn" onClick={() => setEditing(true)}>Modifier</button>
          {a.status !== 'blocked' && a.status !== 'done' && <button className="byk-btn" onClick={() => void setStatus('blocked', 'Bloquée')}>Marquer bloquée</button>}
          {a.status === 'blocked' && <button className="byk-btn" onClick={() => void setStatus('todo', 'Débloquée')}>Débloquer</button>}
          {['todo', 'planned', 'in_progress'].includes(a.status) && <button className="byk-btn" onClick={() => void setStatus('deferred', 'Reportée')}>Reporter</button>}
          {a.status === 'deferred' && <button className="byk-btn" onClick={() => void setStatus('todo', 'Reprise')}>Reprendre</button>}
          {a.status === 'done' && <button className="byk-btn" onClick={() => { const m = window.prompt('Motif de réouverture ?'); if (m !== null) void repo.updateWithHistory(a.id, { status: 'todo' }, `Rouverte : ${m || 'sans motif'}`); }}>Rouvrir</button>}
          {a.status !== 'cancelled' && a.status !== 'done' && <button className="byk-btn" onClick={() => void setStatus('cancelled', 'Annulée')}>Annuler l'action</button>}
          <button className="byk-btn" onClick={() => setManual({ ...manual, open: !manual.open })}>Ajouter une session manuelle</button>
          <button className="byk-btn byk-btn--danger" onClick={() => { void repo.trash(a.id); onClose(); }}><Icon name="trash" /> Corbeille</button>
        </div>
        {manual.open && (
          <form className="byk-row" onSubmit={(e) => { e.preventDefault(); const m = Number(manual.min); if (m > 0) void manualSession(repo, a.id, a.title, m, manual.date).then(() => { setManual({ open: false, min: '', date: today }); setMsg('Session ajoutée (sans effet sur le statut)'); }); }}>
            <label className="byk-field byk-field--inline"><span>Durée (min)</span><input className="byk-input" type="number" min={1} required value={manual.min} onChange={(e) => setManual({ ...manual, min: e.target.value })} /></label>
            <label className="byk-field byk-field--inline"><span>Date effective</span><input className="byk-input" type="date" required value={manual.date} onChange={(e) => setManual({ ...manual, date: e.target.value })} /></label>
            <button className="byk-btn" type="submit">Ajouter</button>
          </form>
        )}
      </details>

      {raw && <LinksPanel obj={raw} />}
      <details className="byk-more">
        <summary>Sessions ({sessions?.length ?? 0}) et historique</summary>
        <ul className="byk-list">
          {(sessions ?? []).map((s) => <li key={s.id}>{fmtDateTime(String(s.data.startedAt))} · {fmtDuration(Number(s.data.effectiveSec ?? 0))}{s.data.manual ? ' · manuelle' : ''} · {String(s.data.state)}{s.data.outcome ? ` · ${String(s.data.outcome)}` : ''}</li>)}
        </ul>
        <ul className="byk-list">
          {history.slice().reverse().map((h, i) => <li key={i}>{fmtDateTime(h.at)} · {h.note}</li>)}
        </ul>
        <p className="byk-muted byk-small">Une durée de session n'est jamais une preuve de résultat. {FUNCTIONS.session.name} : {sessions?.filter((s) => !s.data.manual).length ?? 0} session(s) chronométrée(s).</p>
      </details>
    </aside>
  );
}
