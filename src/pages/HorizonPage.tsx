import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useObjects, useToday } from '../core/hooks';
import { ORGANS } from '../core/labels';
import type { Data, LocalObject, ObjectType } from '../core/types';
import { validateMilestone } from '../core/horizon';
import { STATUS_LABEL, toAction, type ActionStatus } from '../domain/action';
import { fmtDay } from '../domain/dates';
import {
  GOAL_STATUS_LABEL, MAX_ACTIVE_PROJECTS, REVIEW_CHOICES, TARGET_TYPES, activationBlockers, goalProgress, reviewPatch,
  type GoalStatus, type Progress, type ReviewChoice, type TargetType,
} from '../domain/goal';
import { PILLARS } from '../domain/pillars';
import { FieldsForm, type FieldSpec } from '../ui/FieldsForm';
import { History, LinksPanel } from '../ui/LinksPanel';
import { Icon } from '../ui/Icon';

type Kind = 'vision' | 'goal' | 'project' | 'milestone';
const KIND_LABEL: Record<Kind, string> = { vision: 'Vision', goal: 'Objectif', project: 'Projet', milestone: 'Jalon' };
const CLOSED = ['achieved', 'abandoned', 'archived', 'done', 'cancelled'];
const statusLabel = (s: unknown) => GOAL_STATUS_LABEL[s as GoalStatus] ?? (s === 'done' ? 'Validé' : s === 'todo' ? 'À valider' : String(s ?? ''));
const PILLAR_OPTS = PILLARS.map((p) => ({ id: p.id, label: p.label }));

const VISION_FIELDS: FieldSpec[] = [
  { k: 'title', label: 'Formulation', required: true, type: 'textarea', placeholder: 'Dans 3 à 5 ans…' },
  { k: 'why', label: 'Pourquoi', type: 'textarea' },
  { k: 'horizon', label: 'Horizon', placeholder: 'ex. 2030', advanced: true },
  { k: 'projection', label: 'Projection de réussite', type: 'textarea', advanced: true },
];
const goalFields = (visions: LocalObject[]): FieldSpec[] => [
  { k: 'title', label: 'Titre précis', required: true },
  { k: 'why', label: 'Pourquoi', type: 'textarea' },
  { k: 'targetType', label: 'Type de cible', type: 'select', options: TARGET_TYPES.map((t) => ({ id: t.id, label: `${t.label} — ${t.hint}` })) },
  { k: 'baseline', label: 'Situation de départ (valeur)', type: 'number', hint: 'Laisser vide si inconnue : la progression sera « non mesurable ».' },
  { k: 'baselineDate', label: 'Date de la situation de départ', type: 'date' },
  { k: 'target', label: 'Cible (valeur ou seuil bas)', type: 'number' },
  { k: 'unit', label: 'Unité', placeholder: 'min, prototypes, FCFA…' },
  { k: 'criterion', label: 'Critère de réussite', type: 'textarea', hint: 'Obligatoire pour un objectif qualitatif.' },
  { k: 'dueDate', label: 'Échéance', type: 'date' },
  { k: 'visionId', label: 'Vision principale', type: 'select', options: visions.map((v) => ({ id: v.id, label: String(v.data.title) })), advanced: true },
  { k: 'pillar', label: 'Pilier', type: 'select', options: PILLAR_OPTS, advanced: true },
  { k: 'targetMax', label: 'Borne haute (plage)', type: 'number', advanced: true },
  { k: 'importance', label: 'Importance', type: 'select', options: [{ id: 'high', label: 'Forte' }, { id: 'medium', label: 'Moyenne' }, { id: 'low', label: 'Faible' }], advanced: true },
  { k: 'obstacle', label: 'Obstacle anticipé', type: 'textarea', advanced: true },
  { k: 'ifThen', label: 'Plan si-alors', type: 'textarea', placeholder: 'Si …, alors je …', advanced: true },
  { k: 'expectedProof', label: 'Preuve attendue', advanced: true },
  { k: 'preparation', label: 'Plan de préparation (si pas encore de première action)', type: 'textarea', advanced: true },
  { k: 'resources', label: 'Ressources', type: 'textarea', advanced: true },
  { k: 'reviewEvery', label: 'Fréquence de revue', placeholder: 'ex. chaque semaine', advanced: true },
];
const projectFields = (goals: LocalObject[]): FieldSpec[] => [
  { k: 'title', label: 'Nom du projet', required: true },
  { k: 'outcome', label: 'Résultat attendu', type: 'textarea' },
  { k: 'goalId', label: 'Objectif principal', type: 'select', options: goals.map((g) => ({ id: g.id, label: String(g.data.title) })) },
  { k: 'dueDate', label: 'Échéance', type: 'date' },
  { k: 'problem', label: 'Problème', type: 'textarea', advanced: true },
  { k: 'scope', label: 'Périmètre', type: 'textarea', advanced: true },
  { k: 'priority', label: 'Priorité', type: 'select', options: [{ id: '1', label: '1' }, { id: '2', label: '2' }, { id: '3', label: '3' }], advanced: true },
  { k: 'pillar', label: 'Pilier', type: 'select', options: PILLAR_OPTS, advanced: true },
];
const MILESTONE_FIELDS: FieldSpec[] = [
  { k: 'title', label: 'Résultat attendu', required: true },
  { k: 'dueDate', label: 'Date', type: 'date' },
  { k: 'proofRequired', label: 'Preuve exigée pour valider', type: 'checkbox' },
  { k: 'expectedProof', label: 'Preuve attendue', advanced: true },
];

/** HORIZON (S07–S10) — vision → objectif → projet → jalon → action, avec inspecteur. */
export function HorizonPage() {
  const [p, setP] = useSearchParams();
  const visions = useObjects('vision');
  const goals = useObjects('goal');
  const projects = useObjects('project');
  const milestones = useObjects('milestone');
  const [showClosed, setShowClosed] = useState(false);
  const sel = p.get('sel');
  const creating = p.get('nouveau') as Kind | null;
  const parent = p.get('parent');
  if (!visions || !goals || !projects || !milestones) return <p className="byk-muted">Chargement…</p>;
  const all = [...visions, ...goals, ...projects, ...milestones];
  const [selType, selId] = sel ? sel.split(':') : [null, null];
  const selected = all.find((o) => o.id === selId && o.type === selType) ?? null;
  const visible = (o: LocalObject) => showClosed || !CLOSED.includes(String(o.data.status));
  const open = (o: LocalObject) => setP({ sel: `${o.type}:${o.id}` });
  const empty = all.length === 0;

  const node = (o: LocalObject, depth: number) => (
    <button key={o.id} className={`byk-tree__node ${o.id === selId ? 'is-selected' : ''}`} style={{ paddingLeft: 12 + depth * 18 }} onClick={() => open(o)} aria-current={o.id === selId ? 'true' : undefined}>
      <span className="byk-tree__kind">{KIND_LABEL[o.type as Kind]}</span>
      <span className="byk-tree__title">{String(o.data.title)}</span>
      <span className="byk-muted byk-small">{statusLabel(o.data.status)}</span>
    </button>
  );
  const msOf = (pid: string) => milestones.filter((m) => m.data.parentId === pid && visible(m));
  const projectsOf = (gid: string | null) => projects.filter((x) => (x.data.goalId ?? null) === gid && visible(x));
  const goalBlock = (g: LocalObject, depth: number) => (
    <li key={g.id}>{node(g, depth)}
      <ul>{msOf(g.id).map((m) => <li key={m.id}>{node(m, depth + 1)}</li>)}
        {projectsOf(g.id).map((pr) => <li key={pr.id}>{node(pr, depth + 1)}<ul>{msOf(pr.id).map((m) => <li key={m.id}>{node(m, depth + 2)}</li>)}</ul></li>)}</ul>
    </li>
  );
  const orphanGoals = goals.filter((g) => (!g.data.visionId || !visions.some((v) => v.id === g.data.visionId)) && visible(g));

  return (
    <div className="byk-stack">
      <header>
        <h1 className="byk-heading">{ORGANS.vision.name}</h1>
        <p className="byk-muted">{ORGANS.vision.tagline} · les horizons sont proposés, aucun n'est obligatoire.</p>
        <div className="byk-toolbar">
          <button className="byk-btn byk-btn--primary" onClick={() => setP({ nouveau: 'goal' })}><Icon name="plus" /> Objectif</button>
          <button className="byk-btn" onClick={() => setP({ nouveau: 'project' })}><Icon name="plus" /> Projet</button>
          <button className="byk-btn" onClick={() => setP({ nouveau: 'vision' })}><Icon name="plus" /> Vision</button>
          <Link className="byk-btn" to="/cycle">Cycles de 90 jours</Link>
          <label className="byk-radio"><input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> Afficher réalisés, abandonnés, archivés</label>
        </div>
      </header>
      <div className={`byk-split ${selected || creating ? 'has-detail' : ''}`}>
        <section className="byk-listpane" aria-label="Arbre">
          {empty ? (
            <div className="byk-card"><p>Rien encore. Commence par un objectif : seul le titre est nécessaire pour un brouillon.</p></div>
          ) : (
            <ul className="byk-tree byk-card">
              {visions.filter(visible).map((v) => (
                <li key={v.id}>{node(v, 0)}<ul>{goals.filter((g) => g.data.visionId === v.id && visible(g)).map((g) => goalBlock(g, 1))}</ul></li>
              ))}
              {orphanGoals.length > 0 && <li className="byk-tree__group">Objectifs sans vision</li>}
              {orphanGoals.map((g) => goalBlock(g, 0))}
              {projectsOf(null).length > 0 && <li className="byk-tree__group">Projets sans objectif</li>}
              {projectsOf(null).map((pr) => <li key={pr.id}>{node(pr, 0)}<ul>{msOf(pr.id).map((m) => <li key={m.id}>{node(m, 1)}</li>)}</ul></li>)}
            </ul>
          )}
        </section>
        {creating ? (
          <Creator kind={creating} parent={parent} visions={visions} goals={goals} onDone={(o) => setP(o ? { sel: `${o.type}:${o.id}` } : {})} />
        ) : selected ? (
          <aside className="byk-card byk-detail" aria-label={`${KIND_LABEL[selected.type as Kind]} sélectionné`}>
            <div className="byk-toolbar byk-toolbar--between">
              <span className="byk-badge">{KIND_LABEL[selected.type as Kind]} · {statusLabel(selected.data.status)}</span>
              <button className="byk-btn" onClick={() => setP({})} aria-label="Fermer le détail"><Icon name="close" /></button>
            </div>
            {selected.type === 'vision' && <VisionPanel key={selected.id} v={selected} goals={goals} />}
            {selected.type === 'goal' && <GoalPanel key={selected.id} g={selected} visions={visions} projects={projects} milestones={milestones} />}
            {selected.type === 'project' && <ProjectPanel key={selected.id} pr={selected} goals={goals} projects={projects} milestones={milestones} />}
            {selected.type === 'milestone' && <MilestonePanel key={selected.id} m={selected} />}
          </aside>
        ) : null}
      </div>
    </div>
  );
}

function Creator({ kind, parent, visions, goals, onDone }: { kind: Kind; parent: string | null; visions: LocalObject[]; goals: LocalObject[]; onDone: (o: { id: string; type: string } | null) => void }) {
  const { repo } = useApp();
  const fields = kind === 'vision' ? VISION_FIELDS : kind === 'goal' ? goalFields(visions) : kind === 'project' ? projectFields(goals) : MILESTONE_FIELDS;
  const init: Data = kind === 'goal' && parent ? { visionId: parent } : kind === 'project' && parent ? { goalId: parent } : {};
  return (
    <aside className="byk-card byk-detail" aria-label={`Nouveau : ${KIND_LABEL[kind]}`}>
      <div className="byk-toolbar byk-toolbar--between">
        <h2 className="byk-heading byk-heading--sm">{{ milestone: 'Nouveau jalon', vision: 'Nouvelle vision', goal: 'Nouvel objectif', project: 'Nouveau projet' }[kind]}</h2>
        <button className="byk-btn" onClick={() => onDone(null)} aria-label="Fermer"><Icon name="close" /></button>
      </div>
      {kind === 'goal' && <p className="byk-muted byk-small">Un brouillon accepte des champs partiels. L'activation demandera un critère de réussite et une première action (ou une préparation).</p>}
      <FieldsForm fields={fields} initial={init} submitLabel={kind === 'goal' || kind === 'project' ? 'Enregistrer le brouillon' : 'Enregistrer'} onCancel={() => onDone(null)}
        onSubmit={async (d) => {
          const extra: Data = kind === 'milestone' ? { parentId: parent, parentType: parent ? (goals.some((g) => g.id === parent) ? 'goal' : 'project') : null, status: 'todo' }
            : { status: kind === 'vision' ? 'active' : 'draft' };
          if (kind === 'project' && d.priority) d.priority = Number(d.priority);
          const id = await repo.create(kind as ObjectType, { ...d, ...extra, history: [] });
          onDone({ id, type: kind });
        }} />
    </aside>
  );
}

function Editor({ o, fields, onClose }: { o: LocalObject; fields: FieldSpec[]; onClose: () => void }) {
  const { repo } = useApp();
  return <FieldsForm fields={fields} initial={o.data} submitLabel="Enregistrer" onCancel={onClose}
    onSubmit={async (d) => { if (o.type === 'project' && d.priority) d.priority = Number(d.priority); await repo.updateWithHistory(o.id, d, 'Modifié'); onClose(); }} />;
}

function VisionPanel({ v, goals }: { v: LocalObject; goals: LocalObject[] }) {
  const { repo } = useApp();
  const [editing, setEditing] = useState(false);
  if (editing) return <Editor o={v} fields={VISION_FIELDS} onClose={() => setEditing(false)} />;
  const mine = goals.filter((g) => g.data.visionId === v.id);
  return (
    <>
      <h2 className="byk-title">{String(v.data.title)}</h2>
      {v.data.why ? <p>{String(v.data.why)}</p> : <p className="byk-muted">Raison à renseigner.</p>}
      {v.data.horizon ? <p className="byk-muted">Horizon : {String(v.data.horizon)}</p> : null}
      <h3 className="byk-sub">Objectifs ({mine.length})</h3>
      <ul className="byk-list">{mine.map((g) => <li key={g.id}><Link to={`/horizon?sel=goal:${g.id}`}>{String(g.data.title)}</Link> · {statusLabel(g.data.status)}</li>)}</ul>
      <div className="byk-toolbar">
        <Link className="byk-btn byk-btn--primary" to={`/horizon?nouveau=goal&parent=${v.id}`}><Icon name="plus" /> Objectif</Link>
        <button className="byk-btn" onClick={() => setEditing(true)}>Modifier</button>
        <button className="byk-btn" onClick={() => void repo.updateWithHistory(v.id, { status: v.data.status === 'archived' ? 'active' : 'archived' }, v.data.status === 'archived' ? 'Désarchivée' : 'Archivée')}>{v.data.status === 'archived' ? 'Désarchiver' : 'Archiver'}</button>
      </div>
      <LinksPanel obj={v} />
      <details className="byk-more"><summary>Historique</summary><History data={v.data} /></details>
    </>
  );
}

export function ProgressView({ p, unit }: { p: Progress; unit?: string | null }) {
  if (p.kind === 'percent') return (
    <div className="byk-progress" role="group" aria-label="Progression">
      <div className="byk-progress__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.bar)}><span style={{ width: `${p.bar}%` }} /></div>
      <p><strong>{p.value.toLocaleString('fr-FR')} %</strong> · {p.label}{unit ? ` ${unit}` : ''}{p.note ? ` · ${p.note}` : ''}</p>
    </div>
  );
  if (p.kind === 'status') return <p><strong>{p.ok === true ? 'Atteint' : p.ok === false ? 'Non atteint' : 'Non validé'}</strong> · {p.label}</p>;
  return <p className="byk-muted"><strong>Non mesurable</strong> · {p.label}</p>;
}

function useGoalData(goalId: string) {
  const { repo } = useApp();
  return useLiveQuery(async () => {
    const measures = (await repo.list('measure')).filter((m) => m.data.goalId === goalId).sort((a, b) => (String(a.data.date) < String(b.data.date) ? -1 : 1));
    const proofs = (await repo.list('proof')).filter((x) => Array.isArray(x.data.targetIds) && (x.data.targetIds as string[]).includes(goalId));
    const actions = (await repo.list('action')).filter((a) => a.data.goalId === goalId);
    return { measures, proofs, actions };
  }, [repo, goalId]);
}

function GoalPanel({ g, visions, projects, milestones }: { g: LocalObject; visions: LocalObject[]; projects: LocalObject[]; milestones: LocalObject[] }) {
  const { repo } = useApp();
  const today = useToday();
  const data = useGoalData(g.id);
  const [mode, setMode] = useState<'view' | 'edit' | 'review' | 'achieve'>('view');
  const [msg, setMsg] = useState<string | null>(null);
  const [measure, setMeasure] = useState({ value: '', date: today, note: '' });
  const [result, setResult] = useState('');
  if (!data) return <p className="byk-muted">Chargement…</p>;
  if (mode === 'edit') return <Editor o={g} fields={goalFields(visions)} onClose={() => setMode('view')} />;
  if (mode === 'review') return <ReviewForm g={g} today={today} onClose={() => setMode('view')} />;
  const d = g.data;
  const myProjects = projects.filter((x) => x.data.goalId === g.id);
  const myMs = milestones.filter((m) => m.data.parentId === g.id);
  const validProofs = data.proofs.filter((x) => x.data.status !== 'rejected');
  const last = data.measures.at(-1);
  const progress = goalProgress({
    type: (d.targetType as TargetType) ?? null, baseline: (d.baseline as number) ?? null, target: (d.target as number) ?? null,
    targetMax: (d.targetMax as number) ?? null, current: last ? Number(last.data.value) : null, validatedResults: validProofs.filter((x) => x.data.kind === 'result').length,
    milestones: { done: myMs.filter((m) => m.data.status === 'done').length, total: myMs.filter((m) => m.data.status !== 'cancelled').length },
    criterionMet: d.criterionValidated === true,
  });
  const hasAction = data.actions.length > 0 || myProjects.length > 0;
  const blockers = activationBlockers(d, hasAction);
  const overdue = d.status === 'active' && d.dueDate && String(d.dueDate) < today;
  const daysLeft = d.dueDate ? Math.round((Date.parse(String(d.dueDate)) - Date.parse(today)) / 86400000) : null;
  const setStatus = async (status: GoalStatus, note: string) => { await repo.updateWithHistory(g.id, { status }, note); setMsg(`${note} · enregistré localement`); };

  return (
    <>
      <h2 className="byk-title">{String(d.title)}</h2>
      {typeof d.cycleId === 'string' && <p className="byk-small">Objectif de cycle · <Link to={`/cycle?id=${d.cycleId}`}>voir le cycle</Link></p>}
      {overdue && (
        <div className="byk-warning" role="status">Échéance dépassée ({fmtDay(String(d.dueDate))}). Décide : prolonger, réduire, suspendre ou abandonner — l'historique sera conservé.
          <div><button className="byk-btn" onClick={() => setMode('review')}>Faire la revue</button></div></div>
      )}
      <ProgressView p={progress} unit={d.unit as string} />
      <dl className="byk-dl">
        <dt>Départ</dt><dd>{d.baseline != null ? `${String(d.baseline)}${d.unit ? ` ${String(d.unit)}` : ''}${d.baselineDate ? ` (${fmtDay(String(d.baselineDate))})` : ''}` : 'Inconnu'}</dd>
        <dt>Actuel</dt><dd>{last ? `${String(last.data.value)} (${fmtDay(String(last.data.date))}, saisie manuelle)` : 'Aucune mesure'}</dd>
        <dt>Cible</dt><dd>{d.target != null ? `${String(d.target)}${d.targetMax != null ? ` à ${String(d.targetMax)}` : ''}${d.unit ? ` ${String(d.unit)}` : ''}` : d.targetType === 'qualitative' ? 'Qualitative' : 'À définir'}</dd>
        <dt>Échéance</dt><dd>{d.dueDate ? `${fmtDay(String(d.dueDate))}${daysLeft != null && daysLeft >= 0 ? ` · J-${daysLeft}` : ''}` : 'Sans échéance (intention de long terme)'}</dd>
        {d.criterion ? (<><dt>Critère</dt><dd>{String(d.criterion)}{d.criterionValidated ? ' · validé' : ''}</dd></>) : null}
        {d.why ? (<><dt>Pourquoi</dt><dd>{String(d.why)}</dd></>) : null}
        {d.ifThen ? (<><dt>Si-alors</dt><dd>{String(d.ifThen)}</dd></>) : null}
        {d.expectedProof ? (<><dt>Preuve attendue</dt><dd>{String(d.expectedProof)}</dd></>) : null}
      </dl>

      {d.status === 'draft' && (
        <div>
          {blockers.length > 0 ? <p className="byk-muted byk-small">Pour activer, il manque : {blockers.join(' · ')}.</p> : null}
          <button className="byk-btn byk-btn--primary" disabled={blockers.length > 0} onClick={() => void setStatus('active', 'Activé')}>Activer l'objectif</button>
        </div>
      )}
      {msg && <p className="byk-muted byk-small" role="status">{msg}</p>}

      <h3 className="byk-sub">Mesures</h3>
      {['growth', 'reduction', 'min', 'max', 'range'].includes(String(d.targetType)) ? (
        <>
          <form className="byk-row" onSubmit={(e) => { e.preventDefault(); if (measure.value.trim() === '' || !Number.isFinite(Number(measure.value))) return setMsg('Valeur numérique attendue.');
            void repo.create('measure', { goalId: g.id, value: Number(measure.value), date: measure.date, note: measure.note.trim() || null, method: 'manual' }).then(() => { setMeasure({ value: '', date: today, note: '' }); setMsg('Mesure enregistrée'); }); }}>
            <label className="byk-field byk-field--inline"><span>Valeur{d.unit ? ` (${String(d.unit)})` : ''}</span><input className="byk-input" inputMode="decimal" value={measure.value} onChange={(e) => setMeasure({ ...measure, value: e.target.value })} /></label>
            <label className="byk-field byk-field--inline"><span>Date effective</span><input className="byk-input" type="date" value={measure.date} onChange={(e) => setMeasure({ ...measure, date: e.target.value })} /></label>
            <button className="byk-btn" type="submit">Ajouter</button>
          </form>
          <ul className="byk-list">{data.measures.slice().reverse().slice(0, 8).map((m) => <li key={m.id}>{fmtDay(String(m.data.date))} · {String(m.data.value)}{m.data.note ? ` · ${String(m.data.note)}` : ''}</li>)}</ul>
        </>
      ) : d.targetType === 'count' || d.targetType === 'qualitative' ? (
        <>
          <p className="byk-muted byk-small">{d.targetType === 'count' ? 'Un résultat compte une fois, quel que soit le nombre de sessions passées dessus.' : 'Un critère qualitatif se valide avec une preuve, sans pourcentage.'}</p>
          <form className="byk-row" onSubmit={(e) => { e.preventDefault(); if (!result.trim()) return;
            void (async () => {
              const pid = await repo.create('proof', { description: result.trim(), status: 'declared', targetIds: [g.id], date: today, kind: d.targetType === 'count' ? 'result' : 'criterion' });
              if (d.targetType === 'qualitative') await repo.updateWithHistory(g.id, { criterionValidated: true, criterionProofId: pid }, 'Critère validé avec preuve');
              setResult(''); setMsg('Preuve enregistrée');
            })(); }}>
            <label className="byk-field byk-field--inline"><span>{d.targetType === 'count' ? 'Résultat validé (preuve)' : 'Preuve du critère'}</span><input className="byk-input" value={result} onChange={(e) => setResult(e.target.value)} /></label>
            <button className="byk-btn" type="submit">Enregistrer</button>
          </form>
        </>
      ) : <p className="byk-muted byk-small">Choisis un type de cible pour suivre la progression.</p>}
      {data.proofs.length > 0 && (
        <ul className="byk-list">{data.proofs.map((x) => (
          <li key={x.id}>{String(x.data.description)} · <span className="byk-muted">{x.data.status === 'rejected' ? 'rejetée' : 'déclarée'}</span>{' '}
            <button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => void (async () => {
              const rejected = x.data.status !== 'rejected';
              await repo.update(x.id, { status: rejected ? 'rejected' : 'declared' });
              if (d.criterionProofId === x.id) await repo.updateWithHistory(g.id, { criterionValidated: !rejected }, rejected ? 'Preuve du critère rejetée' : 'Preuve du critère rétablie');
            })()}>{x.data.status === 'rejected' ? 'Rétablir' : 'Rejeter'}</button></li>
        ))}</ul>
      )}

      <h3 className="byk-sub">Décomposition</h3>
      <ul className="byk-list">
        {myMs.map((m) => <li key={m.id}><Link to={`/horizon?sel=milestone:${m.id}`}>{String(m.data.title)}</Link> · {statusLabel(m.data.status)}</li>)}
        {myProjects.map((x) => <li key={x.id}>Projet : <Link to={`/horizon?sel=project:${x.id}`}>{String(x.data.title)}</Link> · {statusLabel(x.data.status)}</li>)}
        {data.actions.map((a) => <li key={a.id}>Action : <Link to={`/actions?id=${a.id}`}>{String(a.data.title)}</Link> · {STATUS_LABEL[a.data.status as ActionStatus]}</li>)}
      </ul>
      <div className="byk-toolbar">
        <Link className="byk-btn byk-btn--primary" to={`/actions?nouvelle=1&objectif=${g.id}`}><Icon name="plus" /> Action</Link>
        <Link className="byk-btn" to={`/horizon?nouveau=milestone&parent=${g.id}`}><Icon name="plus" /> Jalon</Link>
        <Link className="byk-btn" to={`/horizon?nouveau=project&parent=${g.id}`}><Icon name="plus" /> Projet</Link>
      </div>

      <details className="byk-more">
        <summary>Plus d'options</summary>
        <div className="byk-toolbar">
          <button className="byk-btn" onClick={() => setMode('edit')}>Modifier</button>
          <button className="byk-btn" onClick={() => setMode('review')}>Revue</button>
          {d.status === 'active' && <button className="byk-btn" onClick={() => setMode('achieve')}>Marquer réalisé</button>}
          {d.status === 'active' && <button className="byk-btn" onClick={() => void setStatus('suspended', 'Suspendu')}>Suspendre</button>}
          {d.status === 'suspended' && <button className="byk-btn" onClick={() => void setStatus('active', 'Repris')}>Reprendre</button>}
          {['achieved', 'abandoned', 'archived'].includes(String(d.status)) && <button className="byk-btn" onClick={() => { const m = window.prompt('Motif de réouverture ?'); if (m !== null) void setStatus('active', `Rouvert : ${m || 'sans motif'}`); }}>Rouvrir</button>}
          {d.status !== 'archived' && <button className="byk-btn" onClick={() => void setStatus('archived', 'Archivé')}>Archiver</button>}
        </div>
        {mode === 'achieve' && <AchieveForm g={g} progress={progress} onDone={(m) => { setMode('view'); setMsg(m); }} />}
      </details>
      <LinksPanel obj={g} defaultKind="CONTRIBUE_A" />
      <details className="byk-more"><summary>Historique et revues</summary>
        {Array.isArray(d.revisions) && (d.revisions as Data[]).map((r, i) => <p key={i} className="byk-small">{String(r.date)} · {REVIEW_CHOICES.find((c) => c.id === r.choice)?.label} · avant : échéance {String(r.previousDue ?? '—')}, cible {String(r.previousTarget ?? '—')}{r.reason ? ` · ${String(r.reason)}` : ''}</p>)}
        <History data={d} />
      </details>
    </>
  );
}

/** VIS-06 — réalisation sur preuve ou validation explicite ; une réussite numérique ne valide pas un critère qualitatif. */
function AchieveForm({ g, progress, onDone }: { g: LocalObject; progress: Progress; onDone: (msg: string) => void }) {
  const { repo } = useApp();
  const today = useToday();
  const [proof, setProof] = useState('');
  const [explicit, setExplicit] = useState(false);
  const qualitative = g.data.targetType === 'qualitative';
  const blocked = qualitative && g.data.criterionValidated !== true;
  return (
    <form className="byk-card" onSubmit={(e) => { e.preventDefault(); if (!proof.trim() && !explicit) return;
      void (async () => {
        let pid: string | null = null;
        if (proof.trim()) pid = await repo.create('proof', { description: proof.trim(), status: 'declared', targetIds: [g.id], date: today, kind: 'achievement' });
        await repo.updateWithHistory(g.id, { status: 'achieved', achievedAt: today, achievementProofId: pid, achievementValidation: pid ? 'proof' : 'explicit' }, 'Réalisé');
        onDone('Objectif marqué réalisé');
      })(); }}>
      {blocked ? <p className="byk-warning">Critère qualitatif non validé : enregistre d'abord sa preuve.</p> : (
        <>
          {progress.kind === 'percent' && progress.value < 100 && <p className="byk-muted byk-small">La progression mesurée est de {progress.value.toLocaleString('fr-FR')} %.</p>}
          <label className="byk-field"><span>Preuve de réalisation</span><input className="byk-input" value={proof} onChange={(e) => setProof(e.target.value)} /></label>
          <label className="byk-radio"><input type="checkbox" checked={explicit} onChange={(e) => setExplicit(e.target.checked)} /> Je valide explicitement sans preuve</label>
          <button className="byk-btn byk-btn--primary" type="submit" disabled={!proof.trim() && !explicit}>Confirmer</button>
        </>
      )}
    </form>
  );
}

/** S10 — revue : référence initiale, état actuel, décision ; aucun ajustement implicite. */
function ReviewForm({ g, today, onClose }: { g: LocalObject; today: string; onClose: () => void }) {
  const { repo } = useApp();
  const [choice, setChoice] = useState<ReviewChoice | ''>('');
  const [due, setDue] = useState('');
  const [target, setTarget] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <form onSubmit={(e) => { e.preventDefault();
      if (!choice) return setErr('Choisis une décision.');
      if (choice === 'extend' && !due) return setErr('Indique la nouvelle échéance.');
      if (choice === 'reduce' && (target.trim() === '' || !Number.isFinite(Number(target)))) return setErr('Indique la nouvelle cible.');
      void repo.updateWithHistory(g.id, reviewPatch(g.data, choice, { newDue: due || null, newTarget: target ? Number(target) : null, reason: reason.trim(), today }), `Revue : ${REVIEW_CHOICES.find((c) => c.id === choice)?.label}`).then(onClose);
    }}>
      <h2 className="byk-title">Revue · {String(g.data.title)}</h2>
      <dl className="byk-dl">
        <dt>Départ</dt><dd>{g.data.baseline != null ? String(g.data.baseline) : 'Inconnu'}</dd>
        <dt>Cible actuelle</dt><dd>{g.data.target != null ? String(g.data.target) : '—'}</dd>
        <dt>Échéance actuelle</dt><dd>{g.data.dueDate ? fmtDay(String(g.data.dueDate)) : '—'}</dd>
      </dl>
      <fieldset className="byk-fieldset"><legend>Décision</legend>
        {REVIEW_CHOICES.map((c) => <label key={c.id} className="byk-radio"><input type="radio" name="rv" checked={choice === c.id} onChange={() => setChoice(c.id)} /> {c.label}</label>)}
      </fieldset>
      {(choice === 'extend' || choice === 'reduce') && <label className="byk-field"><span>Nouvelle échéance{choice === 'reduce' ? ' (facultative)' : ''}</span><input className="byk-input" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>}
      {choice === 'reduce' && <label className="byk-field"><span>Nouvelle cible</span><input className="byk-input" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} /></label>}
      <label className="byk-field"><span>Raison (progrès, ressources, pertinence, obstacles)</span><textarea className="byk-input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      <p className="byk-muted byk-small">La cible et l'échéance actuelles seront conservées dans l'historique.</p>
      <p className="byk-error" role={err ? 'alert' : undefined}>{err}</p>
      <div className="byk-toolbar"><button className="byk-btn byk-btn--primary" type="submit">Valider mon choix</button><button className="byk-btn" type="button" onClick={onClose}>Annuler</button></div>
    </form>
  );
}

function ProjectPanel({ pr, goals, projects, milestones }: { pr: LocalObject; goals: LocalObject[]; projects: LocalObject[]; milestones: LocalObject[] }) {
  const { repo } = useApp();
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const actions = useLiveQuery(async () => (await repo.list('action')).filter((a) => a.data.projectId === pr.id).map((a) => toAction(a.id, a.data, a.createdAt)), [repo, pr.id]);
  if (editing) return <Editor o={pr} fields={projectFields(goals)} onClose={() => setEditing(false)} />;
  const d = pr.data;
  const myMs = milestones.filter((m) => m.data.parentId === pr.id && m.data.status !== 'cancelled');
  const activeOthers = projects.filter((x) => x.id !== pr.id && x.data.status === 'active');
  const goal = goals.find((g) => g.id === d.goalId);
  const cols: [string, ActionStatus[]][] = [['À faire', ['draft', 'todo', 'planned', 'blocked', 'deferred']], ['En cours', ['in_progress']], ['Terminé', ['done']]];
  const next = actions?.find((a) => ['todo', 'planned', 'in_progress'].includes(a.status));
  async function activate() {
    let note = 'Activé';
    if (activeOthers.length >= MAX_ACTIVE_PROJECTS) {
      const m = window.prompt(`${activeOthers.length} projets sont déjà actifs (au plus ${MAX_ACTIVE_PROJECTS} recommandés). Motif pour en activer un de plus ?`);
      if (m === null || !m.trim()) return;
      note = `Activé au-delà de ${MAX_ACTIVE_PROJECTS} : ${m.trim()}`;
    }
    await repo.updateWithHistory(pr.id, { status: 'active' }, note); setMsg(`${note} · enregistré localement`);
  }
  const setStatus = async (status: string, note: string) => { await repo.updateWithHistory(pr.id, { status }, note); setMsg(note); };
  return (
    <>
      <h2 className="byk-title">{String(d.title)}</h2>
      {goal && <p className="byk-muted byk-small">Objectif : <Link to={`/horizon?sel=goal:${goal.id}`}>{String(goal.data.title)}</Link></p>}
      {d.outcome ? <p><strong>Résultat attendu :</strong> {String(d.outcome)}</p> : <p className="byk-muted">Résultat attendu à préciser.</p>}
      {myMs.length > 0 && <ProgressView p={goalProgress({ type: 'milestones', baseline: null, target: null, current: null, milestones: { done: myMs.filter((m) => m.data.status === 'done').length, total: myMs.length } })} />}
      <p>Prochaine action : {next ? <Link to={`/actions?id=${next.id}`}>{next.title}</Link> : <span className="byk-muted">aucune</span>}</p>
      {d.status === 'draft' && <button className="byk-btn byk-btn--primary" onClick={() => void activate()}>Activer le projet</button>}
      {msg && <p className="byk-muted byk-small" role="status">{msg}</p>}
      <div className="byk-toolbar"><Link className="byk-btn byk-btn--primary" to={`/actions?nouvelle=1&projet=${pr.id}`}><Icon name="plus" /> Ajouter une action</Link>
        <Link className="byk-btn" to={`/horizon?nouveau=milestone&parent=${pr.id}`}><Icon name="plus" /> Jalon</Link></div>
      <div className="byk-columns">
        {cols.map(([label, st]) => {
          const items = (actions ?? []).filter((a) => !a.trashed && st.includes(a.status));
          return <section key={label} className="byk-column"><h3 className="byk-sub">{label} ({items.length})</h3>
            <ul className="byk-list byk-list--plain">{items.map((a) => <li key={a.id}><Link to={`/actions?id=${a.id}`}>{a.title}</Link>{a.status !== 'todo' && a.status !== 'in_progress' && a.status !== 'done' ? <span className="byk-muted byk-small"> · {STATUS_LABEL[a.status]}</span> : null}</li>)}</ul></section>;
        })}
      </div>
      {myMs.length > 0 && <><h3 className="byk-sub">Jalons</h3><ul className="byk-list">{myMs.map((m) => <li key={m.id}><Link to={`/horizon?sel=milestone:${m.id}`}>{String(m.data.title)}</Link> · {statusLabel(m.data.status)}{m.data.dueDate ? ` · ${fmtDay(String(m.data.dueDate))}` : ''}</li>)}</ul></>}
      <p className="byk-muted byk-small">La progression repose sur les jalons validés, jamais sur le nombre de sessions.</p>
      <details className="byk-more"><summary>Plus d'options</summary>
        <div className="byk-toolbar">
          <button className="byk-btn" onClick={() => setEditing(true)}>Modifier</button>
          {d.status === 'active' && <button className="byk-btn" onClick={() => void setStatus('suspended', 'Suspendu')}>Suspendre</button>}
          {d.status === 'suspended' && <button className="byk-btn" onClick={() => void activate()}>Reprendre</button>}
          {d.status === 'active' && <button className="byk-btn" onClick={() => void setStatus('achieved', 'Réalisé')}>Marquer réalisé</button>}
          {d.status !== 'abandoned' && d.status !== 'archived' && <button className="byk-btn" onClick={() => void setStatus('abandoned', 'Abandonné')}>Abandonner</button>}
          {d.status !== 'archived' && <button className="byk-btn" onClick={() => void setStatus('archived', 'Archivé')}>Archiver</button>}
        </div>
      </details>
      <LinksPanel obj={pr} />
      <details className="byk-more"><summary>Historique</summary><History data={d} /></details>
    </>
  );
}

function MilestonePanel({ m }: { m: LocalObject }) {
  const { repo } = useApp();
  const today = useToday();
  const [editing, setEditing] = useState(false);
  const [proof, setProof] = useState('');
  const [explicit, setExplicit] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (editing) return <Editor o={m} fields={MILESTONE_FIELDS} onClose={() => setEditing(false)} />;
  const d = m.data;
  return (
    <>
      <h2 className="byk-title">{String(d.title)}</h2>
      <p className="byk-muted">{d.dueDate ? `Prévu le ${fmtDay(String(d.dueDate))}` : 'Sans date'} · {d.proofRequired ? 'preuve exigée' : 'preuve facultative'}</p>
      {d.parentId ? <p className="byk-small">Rattaché à : <Link to={`/horizon?sel=${String(d.parentType)}:${String(d.parentId)}`}>{d.parentType === 'goal' ? 'objectif' : 'projet'}</Link></p> : null}
      {d.status === 'done' ? (
        <p>Validé le {fmtDay(String(d.doneAt))} ({d.validation === 'proof' ? 'avec preuve' : 'validation explicite'}). <button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => { const r = window.prompt('Motif de réouverture ?'); if (r !== null) void repo.updateWithHistory(m.id, { status: 'todo' }, `Rouvert : ${r || 'sans motif'}`); }}>Rouvrir</button></p>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); setErr(null); void validateMilestone(repo, m, { proof, explicit, date: today }).catch((x) => setErr((x as Error).message)); }}>
          <label className="byk-field"><span>Preuve{d.proofRequired ? ' (obligatoire)' : ''}</span><input className="byk-input" value={proof} onChange={(e) => setProof(e.target.value)} placeholder={String(d.expectedProof ?? '')} /></label>
          {!d.proofRequired && <label className="byk-radio"><input type="checkbox" checked={explicit} onChange={(e) => setExplicit(e.target.checked)} /> Je valide explicitement sans preuve</label>}
          <p className="byk-error" role={err ? 'alert' : undefined}>{err}</p>
          <button className="byk-btn byk-btn--primary" type="submit">Valider le jalon</button>
        </form>
      )}
      <div className="byk-toolbar"><button className="byk-btn" onClick={() => setEditing(true)}>Modifier</button>
        {d.status !== 'done' && <button className="byk-btn" onClick={() => void repo.updateWithHistory(m.id, { status: 'cancelled' }, 'Annulé')}>Annuler le jalon</button>}</div>
      <LinksPanel obj={m} />
      <details className="byk-more"><summary>Historique</summary><History data={d} /></details>
    </>
  );
}
