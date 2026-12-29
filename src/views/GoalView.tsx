import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import * as A from '../data/actions';
import * as G from '../data/goals';
import { useDays, useLists, useNotes, useTasks, useToday } from '../data/hooks';
import { useGoal, useMeasures } from '../data/useGoals';
import type { Goal, GoalHorizon, GoalMeasure, GoalReview, Task } from '../data/types';
import { longDay, relDay } from '../domain/dates';
import {
  actionProgress, currentValue, daysLeft, goalHorizon, HORIZON_LABEL, HORIZONS, eligibleTasks, fmtValue, gapText, goalLists, isOngoing, isOverdue, parseNumber,
  PRIORITY_LABEL, resultProgress, unitSuffix, SMART_NAMES, smartCheck, sortMeasures, STATE_LABEL, timeElapsed, UNIT_LABEL, type SmartKey,
} from '../domain/goals';
import { isOpen, myDayEntries, sortTasks } from '../domain/views';
import { ActionBar, ResultBar } from '../ui/GoalProgress';
import { GoalCover, GoalImagePicker, VisionSection, type ImagePickerHandle } from '../ui/GoalImages';
import { GoalWizard } from '../ui/GoalWizard';
import { GoalProjects } from '../ui/ProjectParts';
import { GoalResources } from '../ui/GoalResources';
import { KnowledgeDialog } from '../ui/KnowledgeDialog';
import { MeasureChart } from '../ui/MeasureChart';
import { AutoField, Dialog, EmptyState, Icon, IconButton, Menu, toast, type MenuItem } from '../ui/primitives';
import { QuickAdd } from '../ui/QuickAdd';
import { TaskRow } from '../ui/TaskRow';
import { useOpenTask, viewPath } from '../ui/nav';

export function GoalView() {
  const { id } = useParams();
  const g = useGoal(id);
  const nav = useNavigate();
  if (g === undefined) return <div className="byk-view"><div className="byk-page byk-muted">Chargement…</div></div>;
  if (g === null) return <div className="byk-view"><div className="byk-page"><EmptyState title="Objectif introuvable"><button type="button" className="byk-link" onClick={() => nav('/objectifs')}>Retour aux objectifs</button></EmptyState></div></div>;
  return <GoalSheet key={g.id} g={g} />;
}

type Confirm = null | 'delete' | 'achieved' | 'abandoned';

function GoalSheet({ g }: { g: Goal }) {
  const today = useToday();
  const nav = useNavigate();
  const lists = useLists();
  const tasks = useTasks();
  const days = useDays();
  const notes = useNotes();
  const allMeasures = useMeasures();
  const { open } = useOpenTask();
  const ms = useMemo(() => sortMeasures(allMeasures.filter((m) => m.goalId === g.id)), [allMeasures, g.id]);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  // Depuis une notification « Cible atteinte » : « Valider » ouvre directement le bilan.
  const [params, setParams] = useSearchParams();
  const validate = params.has('valider');
  useEffect(() => {
    if (!validate) return;
    if (isOngoing(g)) setConfirm('achieved');
    setParams((p) => { p.delete('valider'); return p; }, { replace: true });
  }, [validate, setParams]); // eslint-disable-line react-hooks/exhaustive-deps
  const [knowledgeFrom, setKnowledgeFrom] = useState<GoalReview | null>(null);
  const [actionTab, setActionTab] = useState<'due' | 'important' | 'all'>('due');
  const picker = useRef<ImagePickerHandle>(null);
  const vision = useRef<HTMLDetailsElement>(null);
  const showVision = () => { const d = vision.current; if (!d) return; d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  const own = goalLists(g, lists);
  const ownIds = new Set(own.map((l) => l.id));
  const [addTo, setAddTo] = useState<string>('');
  const addList = own.find((l) => l.id === addTo) ?? own[0];
  const result = resultProgress(g, ms);
  const actions = actionProgress(g, lists, tasks, today);
  const check = smartCheck(g);
  const late = isOverdue(g, today);
  const left = daysLeft(g, today);
  const elapsed = timeElapsed(g, today);
  const myDayIds = new Set(myDayEntries(days, today).map((e) => e.taskId));
  const listName = new Map(lists.map((l) => [l.id, l.title]));
  const noteCount = new Map<string, number>();
  for (const n of notes) if (!n.archived) noteCount.set(n.taskId, (noteCount.get(n.taskId) ?? 0) + 1);

  const openTasks = tasks.filter((t) => ownIds.has(t.listId) && isOpen(t));
  const nextActions = actionTab === 'due'
    ? sortTasks(openTasks.filter((t) => t.dueDate), 'due').slice(0, 8)
    : actionTab === 'important' ? sortTasks(openTasks.filter((t) => t.important), 'due') : sortTasks(openTasks, 'due');
  const linkable = lists.filter((l) => !l.system && !l.archived && !ownIds.has(l.id)).sort((a, b) => a.title.localeCompare(b.title, 'fr'));

  const setState = (s: Goal['state'], msg: string) => { void G.setGoalState(g.id, s, today).then(() => toast(msg)); };
  const menu: (MenuItem | false)[] = [
    { label: 'Modifier les critères SMART…', icon: 'edit', onSelect: () => setEditing(true) },
    (g.images ?? []).length
      ? { label: "Image d'en-tête et visualisation…", icon: 'vision', onSelect: showVision }
      : { label: "Charger une image d'en-tête…", icon: 'upload', onSelect: () => picker.current?.pick() },
    g.state === 'draft' && { label: "Activer l'objectif", icon: 'play', onSelect: () => setState('active', check.complete ? 'Objectif activé.' : 'Objectif activé. Des critères SMART restent à compléter.') },
    g.state === 'active' && { label: 'Mettre en pause', icon: 'pause', onSelect: () => setState('paused', 'Objectif en pause. Ses listes restent accessibles.') },
    g.state === 'paused' && { label: 'Reprendre', icon: 'play', onSelect: () => setState('active', 'Objectif repris.') },
    isOngoing(g) && { label: 'Marquer comme atteint…', icon: 'check', onSelect: () => setConfirm('achieved') },
    (isOngoing(g) || g.state === 'draft') && { label: 'Abandonner…', icon: 'close', onSelect: () => setConfirm('abandoned') },
    (g.state === 'achieved' || g.state === 'abandoned') && { label: "Rouvrir l'objectif", icon: 'restore', onSelect: () => setState('active', 'Objectif rouvert. Le bilan précédent est conservé.') },
    g.state !== 'archived'
      ? { label: 'Archiver', icon: 'archive', onSelect: () => setState('archived', 'Objectif archivé. Listes, tâches et mesures sont conservées.') }
      : { label: 'Désarchiver', icon: 'archive', onSelect: () => { void G.unarchiveGoal(g.id).then(() => toast('Objectif restauré.')); } },
    { label: 'Supprimer…', icon: 'trash', danger: true, onSelect: () => setConfirm('delete') },
  ];

  const attach = async (listId: string) => {
    const l = lists.find((x) => x.id === listId);
    const r = await G.attachList(g.id, listId);
    toast(r.previous ? `« ${l?.title} » contribue maintenant à cet objectif et ne contribue plus à « ${r.previous.title} ».` : `« ${l?.title} » est associée à l'objectif. Ses tâches ne sont pas copiées.`);
  };

  const rowMenu = (t: Task): (MenuItem | false)[] => [
    myDayIds.has(t.id)
      ? { label: 'Retirer de Ma journée', icon: 'sun', onSelect: () => void A.removeFromMyDay(t.id, today) }
      : { label: 'Ajouter à Ma journée', icon: 'sun', onSelect: () => void A.addToMyDay([t.id], today).then(() => toast('Ajoutée à Ma journée.')) },
    { label: "Ouvrir la liste d'origine", icon: 'inbox', onSelect: () => nav(viewPath.list(t.listId)) },
  ];

  return (
    <div className="byk-view">
      <header className={`byk-viewhead byk-goalhead ${g.coverId ? 'has-cover' : ''}`}>
        <GoalCover g={g} />
        <GoalImagePicker ref={picker} g={g} />
        <div className="byk-viewhead__row">
          <IconButton icon="arrow-left" label="Retour aux objectifs" onClick={() => nav('/objectifs')} />
          <div className="byk-goalhead__main">
            <AutoField value={g.title} label="Titre de l'objectif" className="byk-ktitle byk-hand" onSave={(v) => v.trim() && void G.updateGoal(g.id, { title: v.trim() })} />
            <p className="byk-viewhead__date">
              <span className={`byk-gstate is-${g.state}`}>{STATE_LABEL[g.state]}</span>
              {g.deadline && <> · <span className={late ? 'byk-late' : ''}>{late ? `Échéance dépassée (${longDay(g.deadline).toLowerCase()})` : `Échéance ${relDay(g.deadline, today).toLowerCase()}`}</span></>}
              {' · '}<span className={`byk-smartbadge ${check.complete ? 'is-ok' : ''}`}>{check.complete ? 'SMART complet' : 'SMART incomplet'}</span>
            </p>
            <label className="byk-hpick">
              <span className="byk-sr">Horizon de l'objectif</span>
              <select className={`byk-hpick__select is-${goalHorizon(g, today) ?? 'none'}`} value={g.horizon ?? ''} onChange={(e) => void G.updateGoal(g.id, { horizon: (e.target.value || null) as GoalHorizon | null })}>
                <option value="">{(() => { const h = goalHorizon({ deadline: g.deadline }, today); return h ? `${HORIZON_LABEL[h]} (auto)` : 'Horizon : auto'; })()}</option>
                {HORIZONS.map((h) => <option key={h} value={h}>{HORIZON_LABEL[h]}</option>)}
              </select>
            </label>
          </div>
          <div className="byk-viewhead__tools"><Menu label="Options de l'objectif" items={menu} /></div>
        </div>
      </header>

      <div className="byk-page byk-ksheet">
        {g.state === 'active' && result.kind === 'ok' && result.reached && (
          <div className="byk-banner byk-banner--ok" role="status">
            <Icon name="target" size={22} /><span>La cible est atteinte ({fmtValue(result.current, g)}). Valider l'objectif ?</span>
            <button type="button" className="byk-btn byk-btn--accent" onClick={() => setConfirm('achieved')}>Valider et faire le bilan</button>
          </div>
        )}
        {late && (
          <p className="byk-hint byk-hint--warn byk-hint--row"><Icon name="warning" size={18} /><span>Date limite dépassée de {-left!} jour{-left! > 1 ? 's' : ''}</span><button type="button" className="byk-link" onClick={() => setEditing(true)}>Ajuster</button></p>
        )}

        <section className="byk-sheet" aria-labelledby="g-progress">
          <h2 id="g-progress" className="byk-sr">Progression</h2>
          <div className="byk-gvalues">
            <div><span className="byk-gvalues__label">Valeur actuelle</span><span className="byk-gvalues__num">{fmtValue(currentValue(g, ms), g)}</span></div>
            <div><span className="byk-gvalues__label">Cible</span><span className="byk-gvalues__num">{fmtValue(g.target, g)}</span></div>
            <div><span className="byk-gvalues__label">Départ</span><span className="byk-gvalues__num byk-gvalues__num--sm">{fmtValue(g.initial, g)}</span></div>
          </div>
          {g.indicator && <p className="byk-muted">Indicateur : {g.indicator}</p>}
          <ResultBar goal={g} p={result} />
          <ActionBar p={actions} />
          {elapsed !== null && <p className="byk-hint">Temps écoulé : {Math.round(elapsed)} %.</p>}
          {g.state !== 'archived' && <MeasureForm g={g} today={today} />}
        </section>

        <section className="byk-sheet" aria-labelledby="g-lists">
          <h2 id="g-lists" className="byk-hand byk-sheet__title">Listes associées <span className="byk-count">{own.length}</span></h2>
          {!own.length && <p className="byk-muted">Aucune liste d’actions.</p>}
          <ul className="byk-plain">
            {own.map((l, i) => {
              const el = eligibleTasks(tasks, new Set([l.id]), today);
              const done = el.filter((t) => t.status === 'done' || t.status === 'archived').length;
              return (
                <li key={l.id} className="byk-history__row byk-glist">
                  <button type="button" className="byk-result" onClick={() => nav(viewPath.list(l.id))}>
                    <span className="byk-nav__ico" aria-hidden>{l.icon || <Icon name="inbox" size={20} />}</span>
                    <span className="byk-result__body"><span className="byk-result__title">{l.title}{l.archived && <span className="byk-tag">archivée</span>}</span>
                      <span className="byk-result__origin">{el.length ? `${done} tâche${done > 1 ? 's' : ''} terminée${done > 1 ? 's' : ''} sur ${el.length}` : 'aucune tâche'}</span></span>
                  </button>
                  <IconButton icon="arrow-left" className="byk-rot90" label={`Monter « ${l.title} »`} disabled={i === 0} onClick={() => void G.moveGoalList(g.id, own.map((x) => x.id), l.id, -1)} />
                  <IconButton icon="arrow-right" className="byk-rot90" label={`Descendre « ${l.title} »`} disabled={i === own.length - 1} onClick={() => void G.moveGoalList(g.id, own.map((x) => x.id), l.id, 1)} />
                  <IconButton icon="close" label={`Retirer « ${l.title} » de l'objectif`} onClick={() => void G.detachList(l.id).then(() => toast(`« ${l.title} » est retirée de l'objectif. La liste et ses tâches sont conservées.`, [{ label: 'Annuler', run: () => void G.attachList(g.id, l.id) }]))} />
                </li>
              );
            })}
          </ul>
          <div className="byk-set__row byk-set__row--wrap">
            <NewListInline onCreate={(title) => void G.createGoalList(g.id, title).then((l) => { setAddTo(l.id); toast(`Liste « ${l.title} » créée et associée.`); })} />
            {linkable.length > 0 && (
              <label className="byk-field byk-grow"><span className="byk-field__label">Associer une liste existante</span>
                <select className="byk-input" value="" onChange={(e) => e.target.value && void attach(e.target.value)}>
                  <option value="">Choisir une liste…</option>
                  {linkable.map((l) => <option key={l.id} value={l.id}>{l.title}{l.goalId ? ' (déjà liée à un autre objectif)' : ''}</option>)}
                </select></label>
            )}
          </div>
        </section>

        <section className="byk-sheet" aria-labelledby="g-next">
          <h2 id="g-next" className="byk-hand byk-sheet__title">Prochaines actions</h2>
          <div className="byk-tabs" role="tablist" aria-label="Actions de l'objectif">
            {([['due', 'Prochaines échéances'], ['important', 'Importantes'], ['all', 'Toutes à faire']] as const).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={actionTab === k} className={`byk-tabbtn ${actionTab === k ? 'is-on' : ''}`} onClick={() => setActionTab(k)}>{label}</button>
            ))}
          </div>
          {!nextActions.length && <p className="byk-muted">{!own.length ? 'Associe une liste pour voir ses actions ici.' : actionTab === 'due' ? 'Aucune tâche avec échéance.' : actionTab === 'important' ? 'Aucune tâche importante.' : 'Toutes les tâches sont terminées.'}</p>}
          <ul className="byk-tasks">{nextActions.map((t) => (
            <TaskRow key={t.id} task={t} ctx={{ today, onOpen: (id) => open(id), notesCount: noteCount.get(t.id), listName: listName.get(t.listId), inMyDay: myDayIds.has(t.id), menu: rowMenu(t) }} />
          ))}</ul>
          {own.length > 0 && (
            <div className="byk-gquick">
              {own.length > 1 && (
                <label className="byk-field"><span className="byk-field__label">Ajouter dans</span>
                  <select className="byk-input" value={addList?.id} onChange={(e) => setAddTo(e.target.value)}>{own.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select></label>
              )}
              <QuickAdd key={addList?.id} opts={{ listId: addList!.id }} placeholder={`Ajouter une tâche dans « ${addList!.title} »`} />
            </div>
          )}
        </section>

        <VisionSection ref={vision} g={g} onAdd={() => picker.current?.pick()} />

        <details className="byk-sheet byk-details">
          <summary className="byk-hand byk-sheet__title">Critères SMART</summary>
          <SmartSummary g={g} />
          <button type="button" className="byk-btn" onClick={() => setEditing(true)}><Icon name="edit" size={18} />Modifier les critères</button>
        </details>

        <details className="byk-sheet byk-details">
          <summary className="byk-hand byk-sheet__title">Historique des mesures ({ms.length})</summary>
          <MeasureChart goal={g} measures={ms} />
          <MeasureTable g={g} ms={ms} today={today} />
        </details>

        <GoalProjects g={g} />
        <GoalResources g={g} />

        {g.review && (
          <section className="byk-sheet" aria-labelledby="g-review">
            <h2 id="g-review" className="byk-hand byk-sheet__title">Bilan{g.closedAt ? ` du ${longDay(g.closedAt).toLowerCase()}` : ''}</h2>
            {([['result', 'Résultat obtenu'], ['gap', 'Écart par rapport à la cible'], ['difficulties', 'Difficultés rencontrées'], ['lessons', 'Leçons apprises'], ['knowledge', 'Connaissances à conserver']] as const)
              .filter(([k]) => g.review![k].trim()).map(([k, label]) => <div key={k} className="byk-kfield"><h3 className="byk-kfield__label">{label}</h3><p className="byk-prewrap">{g.review![k]}</p></div>)}
            {g.review.knowledge.trim() && <button type="button" className="byk-btn" onClick={() => setKnowledgeFrom(g.review)}><Icon name="atlas" size={18} />Créer une fiche de connaissance</button>}
          </section>
        )}
      </div>

      {editing && <GoalWizard goal={g} today={today} onClose={() => setEditing(false)} onSaved={() => toast('Critères enregistrés. Les progressions sont recalculées.')} />}
      {(confirm === 'achieved' || confirm === 'abandoned') && (
        <CloseDialog g={g} ms={ms} outcome={confirm} today={today} onClose={() => setConfirm(null)} onKnowledge={(r) => setKnowledgeFrom(r)} />
      )}
      {knowledgeFrom && (
        <KnowledgeDialog heading="Conserver une connaissance" initial={{ title: `Leçons — ${g.title}`, explanation: knowledgeFrom.knowledge, application: knowledgeFrom.lessons, tags: ['objectif'] }}
          onClose={() => setKnowledgeFrom(null)} />
      )}
      {confirm === 'delete' && (
        <Dialog title="Supprimer l'objectif ?" onClose={() => setConfirm(null)} footer={<>
          <button type="button" className="byk-btn" onClick={() => setConfirm(null)}>Annuler</button>
          <button type="button" className="byk-btn byk-btn--danger" onClick={() => { void G.deleteGoal(g.id); nav('/objectifs', { replace: true }); toast('Objectif supprimé. Ses listes et tâches sont conservées.'); }}>Supprimer définitivement</button>
        </>}>
          <p>« {g.title} », ses critères et ses <strong>{ms.length} mesure{ms.length > 1 ? 's' : ''}</strong> seront effacés.</p>
          <p>Ses {own.length} liste{own.length > 1 ? 's' : ''} et leurs tâches <strong>sont conservées</strong> et redeviennent indépendantes.</p>
          <p className="byk-hint">Pour garder l'historique, préfère « Archiver ».</p>
        </Dialog>
      )}
    </div>
  );
}

function NewListInline({ onCreate }: { onCreate: (title: string) => void }) {
  const [v, setV] = useState('');
  return (
    <form className="byk-field byk-grow" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onCreate(v.trim()); setV(''); } }}>
      <span className="byk-field__label">Nouvelle liste pour cet objectif</span>
      <span className="byk-inline">
        <input className="byk-input" value={v} onChange={(e) => setV(e.target.value)} placeholder="Ex. Plan d'épargne" maxLength={80} aria-label="Titre de la nouvelle liste" />
        <button type="submit" className="byk-btn" disabled={!v.trim()}><Icon name="plus" size={18} />Créer</button>
      </span>
    </form>
  );
}

/** Mesure en un geste : un bouton « + Mesure » ouvre une feuille avec le clavier numérique, la date du jour et le commentaire replié. */
function MeasureForm({ g, today }: { g: Goal; today: string }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [date, setDate] = useState(today);
  const [comment, setComment] = useState('');
  const n = parseNumber(value);
  const bad = value.trim() !== '' && n === null;
  const submit = async () => {
    if (n === null) return;
    await G.addMeasure(g.id, n, date || today, comment);
    toast(`Mesure enregistrée : ${fmtValue(n, g)}. La progression réelle est recalculée.`);
    setValue(''); setComment(''); setDate(today); setOpen(false);
  };
  return (
    <>
      <button type="button" className="byk-btn byk-btn--accent byk-gmeasure__open" onClick={() => setOpen(true)}><Icon name="plus" size={20} />Mesure</button>
      {open && (
        <Dialog title="Nouvelle mesure" onClose={() => setOpen(false)} footer={<>
          <button type="button" className="byk-btn" onClick={() => setOpen(false)}>Annuler</button>
          <button type="submit" form="byk-gmeasure" className="byk-btn byk-btn--accent" disabled={n === null}>Enregistrer la mesure</button>
        </>}>
          <form id="byk-gmeasure" className="byk-gmeasure" onSubmit={(e) => { e.preventDefault(); void submit(); }} aria-label="Nouvelle mesure">
            <label className="byk-field"><span className="byk-field__label">Nouvelle mesure{unitSuffix(g) ? ` (${unitSuffix(g)})` : ''}</span>
              <input className="byk-input byk-gmeasure__value" inputMode="decimal" autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder={g.initial !== null ? String(g.initial).replace('.', ',') : '0'} aria-invalid={bad || undefined} />
              {bad && <span className="byk-field__error">Nombre invalide.</span>}</label>
            <label className="byk-prow"><span className="byk-prow__label">Date</span>
              <input type="date" className="byk-prow__value" value={date} max={today} onChange={(e) => setDate(e.target.value)} /></label>
            <details className="byk-details" open={!!comment}>
              <summary>Ajouter un commentaire</summary>
              <label className="byk-field"><span className="byk-field__label">Commentaire (facultatif)</span>
                <input className="byk-input" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={300} /></label>
            </details>
          </form>
        </Dialog>
      )}
    </>
  );
}

function MeasureTable({ g, ms, today }: { g: Goal; ms: GoalMeasure[]; today: string }) {
  const [edit, setEdit] = useState<GoalMeasure | null>(null);
  const [del, setDel] = useState<GoalMeasure | null>(null);
  if (!ms.length) return <p className="byk-muted">Aucune mesure. Chaque mise à jour de l'indicateur s'ajoute ici, avec sa date et un commentaire facultatif.</p>;
  return (
    <>
      <table className="byk-mtable">
        <caption className="byk-sr">Mesures de l'indicateur, de la plus récente à la plus ancienne</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Valeur</th><th scope="col">Commentaire</th><th scope="col"><span className="byk-sr">Actions</span></th></tr></thead>
        <tbody>{[...ms].reverse().map((m) => (
          <tr key={m.id}>
            <td>{relDay(m.date, today)}</td>
            <td className="byk-num">{fmtValue(m.value, g)}</td>
            <td>{m.comment}{m.editedAt && <span className="byk-muted"> (corrigée)</span>}</td>
            <td className="byk-mtable__act">
              <IconButton icon="edit" label={`Corriger la mesure du ${longDay(m.date).toLowerCase()}`} size={18} onClick={() => setEdit(m)} />
              <IconButton icon="trash" label={`Supprimer la mesure du ${longDay(m.date).toLowerCase()}`} size={18} onClick={() => setDel(m)} />
            </td>
          </tr>
        ))}</tbody>
      </table>
      {edit && <EditMeasure g={g} m={edit} today={today} onClose={() => setEdit(null)} />}
      {del && (
        <Dialog title="Supprimer la mesure ?" onClose={() => setDel(null)} footer={<>
          <button type="button" className="byk-btn" onClick={() => setDel(null)}>Annuler</button>
          <button type="button" className="byk-btn byk-btn--danger" onClick={() => { void G.deleteMeasure(del.id).then(() => toast('Mesure supprimée.')); setDel(null); }}>Supprimer</button>
        </>}>
          <p>Mesure du {longDay(del.date).toLowerCase()} : {fmtValue(del.value, g)}. Préfère « Corriger » si seule la valeur est erronée.</p>
        </Dialog>
      )}
    </>
  );
}

function EditMeasure({ g, m, today, onClose }: { g: Goal; m: GoalMeasure; today: string; onClose: () => void }) {
  const [value, setValue] = useState(String(m.value).replace('.', ','));
  const [date, setDate] = useState(m.date);
  const [comment, setComment] = useState(m.comment);
  const n = parseNumber(value);
  const save = async () => { if (n === null) return; await G.updateMeasure(m.id, { value: n, date, comment: comment.trim() }); toast('Mesure corrigée.'); onClose(); };
  return (
    <Dialog title="Corriger la mesure" onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" disabled={n === null} onClick={() => void save()}>Enregistrer</button>
    </>}>
      <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label className="byk-field"><span className="byk-field__label">Valeur ({fmtValue(1, g).replace(/^1\s?/, '') || 'nombre'})</span>
          <input className="byk-input" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={n === null || undefined} />
          {n === null && <span className="byk-field__error">Nombre invalide.</span>}</label>
        <label className="byk-field"><span className="byk-field__label">Date</span><input type="date" className="byk-input" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
        <label className="byk-field"><span className="byk-field__label">Commentaire</span><input className="byk-input" value={comment} onChange={(e) => setComment(e.target.value)} /></label>
      </form>
    </Dialog>
  );
}

function SmartSummary({ g }: { g: Goal }) {
  const check = smartCheck(g);
  const rows: Record<SmartKey, [string, string][]> = {
    S: [['Objectif précis', g.specific], ['Résultat souhaité', g.outcome], ['Domaine', g.domain], ['Priorité', PRIORITY_LABEL[g.priority]], ['Description', g.description]],
    M: [['Indicateur', g.indicator], ['Unité', g.unit === 'currency' || g.unit === 'custom' ? `${UNIT_LABEL[g.unit]} : ${g.unitLabel}` : UNIT_LABEL[g.unit]], ['Valeur initiale', fmtValue(g.initial, g)], ['Valeur cible', fmtValue(g.target, g)]],
    A: [['Moyens disponibles', g.means], ['Compétences nécessaires', g.skills], ['Obstacles', g.obstacles]],
    R: [['Importance', g.why], ['Cohérence', g.coherence], ['Contraintes', g.constraints]],
    T: [['Début', g.start ? longDay(g.start) : ''], ['Date limite', g.deadline ? longDay(g.deadline) : '']],
  };
  return (
    <div className="byk-smartlist">
      {(Object.keys(rows) as SmartKey[]).map((k) => (
        <div key={k} className={`byk-smartlist__item ${check.ok[k] ? 'is-ok' : ''}`}>
          <h3><span className="byk-smartstep__letter" aria-hidden>{k}</span> {SMART_NAMES[k]} <span className="byk-muted">· {check.ok[k] ? 'complet' : `à compléter : ${check.missing[k].join(', ')}`}</span></h3>
          <dl>{rows[k].filter(([, v]) => v && v !== '—').map(([l, v]) => <div key={l}><dt>{l}</dt><dd className="byk-prewrap">{v}</dd></div>)}</dl>
        </div>
      ))}

    </div>
  );
}

function CloseDialog({ g, ms, outcome, today, onClose, onKnowledge }: { g: Goal; ms: GoalMeasure[]; outcome: 'achieved' | 'abandoned'; today: string; onClose: () => void; onKnowledge: (r: GoalReview) => void }) {
  const cur = currentValue(g, ms);
  const [r, setR] = useState<GoalReview>(() => g.review ?? { result: cur !== null ? `${g.indicator || 'Indicateur'} : ${fmtValue(cur, g)}` : '', gap: gapText(g, ms), difficulties: '', lessons: '', knowledge: '' });
  const [day, setDay] = useState(today);
  const [toAtlas, setToAtlas] = useState(false);
  const set = (p: Partial<GoalReview>) => setR((x) => ({ ...x, ...p }));
  const save = async () => {
    await G.closeGoal(g.id, outcome, r, day);
    toast(outcome === 'achieved' ? 'Objectif atteint. Bravo ! Ses listes et tâches restent en place.' : 'Objectif abandonné. Ses listes, tâches et mesures sont conservées.');
    onClose();
    if (toAtlas && r.knowledge.trim()) onKnowledge(r);
  };
  const area = (label: string, key: keyof GoalReview, rows = 2) => (
    <label className="byk-field"><span className="byk-field__label">{label}</span><textarea className="byk-input" rows={rows} value={r[key]} onChange={(e) => set({ [key]: e.target.value })} /></label>
  );
  return (
    <Dialog wide title={outcome === 'achieved' ? 'Objectif atteint : bilan' : 'Abandonner : bilan'} onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className={`byk-btn ${outcome === 'achieved' ? 'byk-btn--accent' : 'byk-btn--danger'}`} onClick={() => void save()}>{outcome === 'achieved' ? 'Valider l’objectif' : 'Abandonner l’objectif'}</button>
    </>}>
      <p className="byk-hint">Toutes les rubriques sont facultatives. La clôture ne supprime ni les listes ni les tâches.</p>
      <label className="byk-field"><span className="byk-field__label">{outcome === 'achieved' ? 'Date de réalisation' : 'Date de clôture'}</span>
        <input type="date" className="byk-input" value={day} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} /></label>
      {area('Résultat obtenu', 'result')}
      {area('Écart par rapport à la cible', 'gap')}
      {area('Difficultés rencontrées', 'difficulties')}
      {area('Leçons apprises', 'lessons')}
      {area('Connaissances à conserver', 'knowledge', 3)}
      <label className="byk-switch"><input type="checkbox" checked={toAtlas} disabled={!r.knowledge.trim()} onChange={(e) => setToAtlas(e.target.checked)} /> Créer ensuite une fiche de connaissance avec ces apprentissages</label>
    </Dialog>
  );
}
