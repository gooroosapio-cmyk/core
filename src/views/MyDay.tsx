import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as A from '../data/actions';
import { useArbitrations, useDays, useLists, useNotes, useNow, useSettings, useTasks, useToday } from '../data/hooks';
import { useSync } from '../sync/controller';
import { greetName, greeting } from '../domain/greeting';
import { SYSTEM_LIST_ID, type Task } from '../data/types';
import { addDays, longDay, relDay, timeOf } from '../domain/dates';
import { arbitrationCandidates, arbitrationDue, isLive, myDayEntries, myDayTasks, suggestions, SUGGESTION_LABEL } from '../domain/views';
import { Dialog, EmptyState, Icon, Menu, toast } from '../ui/primitives';
import { QuickAddDock } from '../ui/QuickAdd';
import { TaskRow } from '../ui/TaskRow';
import { useOpenTask, viewPath } from '../ui/nav';
import { useGoals } from '../data/useGoals';
import { goalDeadlineByList } from '../domain/goals';
import { Planner } from '../ui/Planner';
import { Scenery } from '../ui/Scenery';

export function MyDay() {
  const tasks = useTasks();
  const days = useDays();
  const lists = useLists();
  const goals = useGoals();
  const notes = useNotes();
  const arbs = useArbitrations();
  const settings = useSettings();
  const today = useToday();
  const now = useNow();
  const { open } = useOpenTask();
  const nav = useNavigate();
  const [showDone, setShowDone] = useState(true);
  const [mode, setModeState] = useState<'list' | 'planner'>(() => { try { return localStorage.getItem('byk-myday-mode') === 'planner' ? 'planner' : 'list'; } catch { return 'list'; } });
  const setMode = (m: 'list' | 'planner') => { setModeState(m); try { localStorage.setItem('byk-myday-mode', m); } catch { /* indisponible */ } };
  const [dialog, setDialog] = useState<null | 'suggest' | { arbitrate: string }>(null);

  // Depuis une notification : « Arbitrer » ouvre directement l'arbitrage de la journée concernée.
  const [params, setParams] = useSearchParams();
  const toArbitrate = params.get('arbitrer');
  useEffect(() => {
    if (!toArbitrate) return;
    if (/^\d{4}-\d{2}-\d{2}$/.test(toArbitrate)) setDialog({ arbitrate: toArbitrate });
    setParams((p) => { p.delete('arbitrer'); return p; }, { replace: true });
  }, [toArbitrate, setParams]);

  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const listName = useMemo(() => new Map(lists.map((l) => [l.id, l.title])), [lists]);
  const liveIds = useMemo(() => new Set(lists.filter((l) => !l.archived).map((l) => l.id)), [lists]);
  const noteCount = useMemo(() => { const m = new Map<string, number>(); for (const n of notes) if (!n.archived) m.set(n.taskId, (m.get(n.taskId) ?? 0) + 1); return m; }, [notes]);

  const entries = myDayEntries(days, today);
  const inDay = new Set(entries.map((e) => e.taskId));
  const selected = myDayTasks(tasks, days, today, liveIds);
  const shown = new Set(selected.map((t) => t.id));
  const overdueTasks = tasks.filter((t) => isLive(t) && t.status === 'todo' && !!t.dueDate && t.dueDate < today && liveIds.has(t.listId) && !shown.has(t.id))
    .sort((a, b) => Number(b.important) - Number(a.important) || (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
  const reportedIds = new Set(entries.filter((e) => e.decision === 'reported').map((e) => e.taskId));
  const openTasks = selected.filter((t) => t.status === 'todo' && !reportedIds.has(t.id));
  const reportedTasks = selected.filter((t) => t.status === 'todo' && reportedIds.has(t.id));
  const doneTasks = selected.filter((t) => t.status === 'done');
  const sugg = suggestions(tasks, days, today, liveIds, goalDeadlineByList(goals, lists, today));
  const suggCount = sugg.reduce((n, g) => n + g.tasks.length, 0);
  const due = arbitrationDue(tasks, days, new Set(arbs.map((a) => a.date)), today, timeOf(now, settings.timeZone), settings.arbitrationTime);

  const row = (t: Task, i: number) => (
    <TaskRow key={t.id} task={t} ctx={{
      today, onOpen: (id) => open(id), notesCount: noteCount.get(t.id),
      listName: listName.get(t.listId),
      menu: [
        !inDay.has(t.id) && t.status === 'todo' && { label: 'Garder dans Ma journée', icon: 'sun', onSelect: () => void A.addToMyDay([t.id], today) },
        inDay.has(t.id) && t.status === 'todo' && i > 0 && { label: 'Monter', icon: 'arrow-left', onSelect: () => void A.moveInMyDay(today, t.id, -1) },
        inDay.has(t.id) && t.status === 'todo' && i < openTasks.length - 1 && { label: 'Descendre', icon: 'arrow-right', onSelect: () => void A.moveInMyDay(today, t.id, 1) },
        { label: 'Retirer de Ma journée', icon: 'sun', onSelect: () => { void A.removeFromMyDay(t.id, today); toast('Retirée de Ma journée. La tâche reste dans sa liste.', [{ label: 'Annuler', run: () => void A.addToMyDay([t.id], today) }]); } },
        { label: "Ouvrir la liste d'origine", icon: 'inbox', onSelect: () => nav(t.listId === SYSTEM_LIST_ID ? viewPath.tasks : viewPath.list(t.listId)) },
        { label: 'Mettre à la corbeille', icon: 'trash', danger: true, onSelect: () => { void A.trashTask(t.id); toast('Tâche placée dans la corbeille.', [{ label: 'Annuler', run: () => void A.restoreTask(t.id) }]); } },
      ],
    }} />
  );

  // La carte d'accueil défile avec la page (elle ne reste plus collée au-dessus des tâches).
  const hero = <DayHero hour={Number(timeOf(now, settings.timeZone).slice(0, 2))} open={openTasks.length} done={doneTasks.length} reported={reportedTasks.length} next={openTasks[0]?.title} onSuggest={() => setDialog('suggest')} />;
  return (
    <div className="byk-view byk-view--myday">
      <header className="byk-viewhead byk-viewhead--myday">
        <span className="byk-ribbon" aria-hidden />
        <div className="byk-viewhead__row">
          <div>
            <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Ma journée</span></h1>
            <p className="byk-viewhead__date">{longDay(today)}</p>
          </div>
          <div className="byk-viewhead__tools">
            <button type="button" className="byk-btn byk-btn--ghost byk-suggest" onClick={() => setDialog('suggest')} aria-label={`Suggestions (${suggCount})`}>
              <Icon name="ideas" size={20} /><span className="byk-suggest__label">Suggestions</span>{suggCount > 0 && <span className="byk-badge">{suggCount}</span>}
            </button>
            <Menu label="Options de Ma journée" items={[
              { label: 'Arbitrer la journée', icon: 'decision', onSelect: () => setDialog({ arbitrate: due?.date ?? today }) },
              { label: showDone ? 'Masquer les terminées' : 'Afficher les terminées', icon: showDone ? 'eye-off' : 'eye', onSelect: () => setShowDone((s) => !s) },
            ]} />
          </div>
        </div>
        <div className="byk-tabs byk-tabs--sm byk-modes" role="tablist" aria-label="Affichage de Ma journée">
          <button type="button" role="tab" aria-selected={mode === 'list'} className={`byk-tabbtn ${mode === 'list' ? 'is-on' : ''}`} onClick={() => setMode('list')}><Icon name="list" size={15} />Liste</button>
          <button type="button" role="tab" aria-selected={mode === 'planner'} className={`byk-tabbtn ${mode === 'planner' ? 'is-on' : ''}`} onClick={() => setMode('planner')}><Icon name="planner" size={15} />Planning</button>
        </div>
      </header>

      {mode === 'planner' ? (
        <div className="byk-page">{hero}<Planner tasks={tasks} days={days} today={today} nowMin={(() => { const [h, m] = timeOf(now, settings.timeZone).split(':').map(Number); return h * 60 + m; })()} onOpen={(id) => open(id)} /></div>
      ) : (
      <div className="byk-page">
        {hero}
        {due && (
          <div className="byk-banner" role="status">
            <Icon name="decision" size={22} />
            <p>{due.reason === 'tonight'
              ? <>C'est l'heure de l'<strong>arbitrage du soir</strong> : {due.count} tâche{due.count > 1 ? 's' : ''} non réalisée{due.count > 1 ? 's' : ''}.</>
              : <>Décision en attente pour <strong>{relDay(due.date, today).toLowerCase()}</strong> : {due.count} tâche{due.count > 1 ? 's' : ''} sans arbitrage.</>}</p>
            <button type="button" className="byk-btn byk-btn--accent" onClick={() => setDialog({ arbitrate: due.date })}>Arbitrer</button>
          </div>
        )}

        <ul className="byk-tasks">{openTasks.map(row)}</ul>

        {openTasks.length === 0 && (
          <EmptyState title={doneTasks.length ? 'Tout est fait pour aujourd’hui' : 'Une page blanche pour aujourd’hui'}>
            {doneTasks.length ? 'Belle journée.' : <>Ajoute une tâche ci-dessous ou pioche dans les <button type="button" className="byk-link" onClick={() => setDialog('suggest')}>suggestions</button>.</>}
          </EmptyState>
        )}

        {overdueTasks.length > 0 && (
          <details className="byk-section byk-details">
            <summary className="byk-section__toggle">En retard <span className="byk-count">{overdueTasks.length}</span></summary>
            <ul className="byk-tasks">{overdueTasks.map(row)}</ul>
          </details>
        )}

        {reportedTasks.length > 0 && (
          <details className="byk-section byk-details">
            <summary className="byk-section__toggle">Reportées <span className="byk-count">{reportedTasks.length}</span></summary>
            <ul className="byk-plain">{reportedTasks.map((t) => {
              const to = t.postpones[t.postpones.length - 1]?.to;
              return (
                <li key={t.id} className="byk-reminderline">
                  <button type="button" className="byk-link" onClick={() => open(t.id)}>{t.title}</button>
                  <span className="byk-muted">{to ? `→ ${relDay(to, today).toLowerCase()}` : ''}</span>
                </li>
              );
            })}</ul>
          </details>
        )}

        {showDone && doneTasks.length > 0 && (
          <details className="byk-section byk-details" open>
            <summary className="byk-section__toggle">Terminées <span className="byk-count">{doneTasks.length}</span></summary>
            <ul className="byk-tasks">{doneTasks.map(row)}</ul>
          </details>
        )}
      </div>
      )}

      <QuickAddDock opts={{ myDay: today }} placeholder="Ajouter une tâche à Ma journée" />

      {dialog === 'suggest' && <SuggestionsDialog groups={sugg} today={today} listName={listName} onClose={() => setDialog(null)} />}
      {dialog && typeof dialog === 'object' && <ArbitrationDialog date={dialog.arbitrate} today={today} tasks={tasks} onClose={() => setDialog(null)} />}
    </div>
  );
}

/** Carte d'accueil : salutation, progression du jour (anneau) et repères, sur un paysage aux couleurs du thème. */
function DayHero({ hour, open, done, reported, next, onSuggest }: { hour: number; open: number; done: number; reported: number; next?: string; onSuggest: () => void }) {
  const total = open + done;
  const p = total ? done / total : 0;
  const R = 30, C = 2 * Math.PI * R;
  const settings = useSettings();
  const account = useSync();
  const hello = greeting(hour, greetName(settings, account.user));
  return (
    <section className="byk-dayhero" aria-label="Résumé de la journée">
      <Scenery className="byk-dayhero__scene" />
      <div className="byk-dayhero__body">
        <div className="byk-dayhero__ring" role="img" aria-label={total ? `${done} sur ${total} tâches terminées` : 'Aucune tâche prévue'}>
          <svg width="76" height="76" viewBox="0 0 76 76" aria-hidden>
            <circle cx="38" cy="38" r={R} className="byk-dayhero__track" />
            <circle cx="38" cy="38" r={R} className="byk-dayhero__val" strokeDasharray={C} strokeDashoffset={C * (1 - p)} transform="rotate(-90 38 38)" />
          </svg>
          <span><strong>{Math.round(p * 100)}</strong><small>%</small></span>
        </div>
        <div className="byk-dayhero__text">
          <p className="byk-dayhero__hello">{hello}</p>
          <p className="byk-dayhero__line">{total === 0 ? <>Rien de prévu pour l’instant. <button type="button" className="byk-link" onClick={onSuggest}>Voir les suggestions</button></>
            : open === 0 ? 'Tout est fait pour aujourd’hui. Belle journée.' : next ? <>Prochaine : <strong>{next}</strong></> : null}</p>
          <ul className="byk-plain byk-dayhero__stats">
            <li><strong>{open}</strong><span>à faire</span></li>
            <li><strong>{done}</strong><span>terminée{done > 1 ? 's' : ''}</span></li>
            {reported > 0 && <li><strong>{reported}</strong><span>reportée{reported > 1 ? 's' : ''}</span></li>}
          </ul>
        </div>
      </div>
    </section>
  );
}

function SuggestionsDialog({ groups, today, listName, onClose }: { groups: ReturnType<typeof suggestions>; today: string; listName: Map<string, string>; onClose: () => void }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const add = async (ids: string[]) => { await A.addToMyDay(ids, today); toast(`${ids.length} tâche${ids.length > 1 ? 's' : ''} ajoutée${ids.length > 1 ? 's' : ''} à Ma journée.`); setSel((s) => { const n = new Set(s); ids.forEach((i) => n.delete(i)); return n; }); };
  return (
    <Dialog title="Suggestions" onClose={onClose} wide footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Fermer</button>
      <button type="button" className="byk-btn byk-btn--accent" disabled={!sel.size} onClick={() => void add([...sel]).then(onClose)}>Ajouter {sel.size || ''} à Ma journée</button>
    </>}>
      {groups.length === 0 && <p className="byk-muted">Aucune suggestion pour le moment : rien en retard, rien d'échu, rien d'important en attente.</p>}
      {groups.map((g) => (
        <section key={g.kind} className="byk-section">
          <h3 className="byk-section__title">{SUGGESTION_LABEL[g.kind]} <span className="byk-count">{g.tasks.length}</span></h3>
          <ul className="byk-plain">{g.tasks.map((t) => (
            <li key={t.id} className="byk-pick">
              <label className="byk-pick__label"><input type="checkbox" checked={sel.has(t.id)} onChange={() => toggle(t.id)} />
                <span><span className="byk-pick__title">{t.title}</span><span className="byk-pick__meta">{listName.get(t.listId)}{t.dueDate ? ` · échéance ${relDay(t.dueDate, today).toLowerCase()}` : ''}{t.important ? ' · ★' : ''}</span></span>
              </label>
              <button type="button" className="byk-iconbtn" aria-label={`Ajouter « ${t.title} » à Ma journée`} onClick={() => void add([t.id])}><Icon name="plus" size={20} /></button>
            </li>
          ))}</ul>
        </section>
      ))}
      <p className="byk-hint">Choisies par règles fixes, rien n’est ajouté sans toi.</p>
    </Dialog>
  );
}

function ArbitrationDialog({ date, today, tasks, onClose }: { date: string; today: string; tasks: Task[]; onClose: () => void }) {
  const days = useDays();
  const candidates = arbitrationCandidates(tasks, days, date);
  // Tant que l'utilisateur n'a rien décoché, toutes les tâches candidates sont sélectionnées
  // (les données arrivent de façon asynchrone après l'ouverture du dialogue).
  const [picked, setSel] = useState<Set<string> | null>(null);
  const sel = picked ?? new Set(candidates.map((t) => t.id));
  const [moveDue, setMoveDue] = useState(false);
  const [custom, setCustom] = useState(addDays(date, 2));
  const next = addDays(date, 1);
  const ids = [...sel].filter((id) => candidates.some((t) => t.id === id));
  const nextLabel = next === today ? "Reprendre aujourd'hui" : next === addDays(today, 1) ? 'Reporter à demain' : `Reporter au ${longDay(next).toLowerCase()}`;

  const run = async (d: A.Decision, msg: string) => {
    await A.arbitrate(date, ids, d, today);
    toast(msg);
    setSel(new Set());
    if (candidates.length - ids.length <= 0) onClose();
  };
  const toggle = (id: string) => { const n = new Set(sel); if (n.has(id)) n.delete(id); else n.add(id); setSel(n); };

  return (
    <Dialog title={date === today ? 'Arbitrage du soir' : `Arbitrage de ${relDay(date, today).toLowerCase()}`} onClose={onClose} wide footer={
      <button type="button" className="byk-btn" onClick={onClose}>Décider plus tard</button>
    }>
      {candidates.length === 0 ? <p className="byk-muted">Rien à arbitrer : toutes les tâches de cette journée ont une décision.</p> : <>
        <p className="byk-hint">Aucune tâche n'est supprimée ni close sans ton choix. Le report ajoute la tâche à une autre journée ; son échéance ne change que si tu le demandes.</p>
        <label className="byk-pick__label byk-pick__all"><input type="checkbox" checked={ids.length === candidates.length} onChange={(e) => setSel(e.target.checked ? new Set(candidates.map((t) => t.id)) : new Set())} /> Tout sélectionner ({candidates.length})</label>
        <ul className="byk-plain">{candidates.map((t) => (
          <li key={t.id} className="byk-pick"><label className="byk-pick__label"><input type="checkbox" checked={sel.has(t.id)} onChange={() => toggle(t.id)} />
            <span><span className="byk-pick__title">{t.title}</span>{t.dueDate && <span className="byk-pick__meta">Échéance {relDay(t.dueDate, today).toLowerCase()}</span>}</span></label></li>
        ))}</ul>
        <div className="byk-arbitrate">
          <label className="byk-pick__label"><input type="checkbox" checked={moveDue} onChange={(e) => setMoveDue(e.target.checked)} /> Déplacer aussi l'échéance (si elle existe)</label>
          <div className="byk-arbitrate__actions">
            <button type="button" className="byk-btn byk-btn--accent" disabled={!ids.length} onClick={() => void run({ kind: 'report', to: next, moveDue }, 'Reporté.')}>{nextLabel}</button>
            <span className="byk-arbitrate__date">
              <input type="date" className="byk-input" value={custom} min={next} onChange={(e) => setCustom(e.target.value)} aria-label="Autre date d'exécution" />
              <button type="button" className="byk-btn" disabled={!ids.length || !custom} onClick={() => void run({ kind: 'report', to: custom, moveDue }, `Reporté au ${longDay(custom).toLowerCase()}.`)}>Reporter à cette date</button>
            </span>
            <button type="button" className="byk-btn" disabled={!ids.length} onClick={() => void run({ kind: 'remove' }, 'Retiré de Ma journée, conservé dans sa liste.')}>Retirer de Ma journée</button>
            <button type="button" className="byk-btn" disabled={!ids.length} onClick={() => void run({ kind: 'done' }, 'Marqué comme terminé.')}>Marquer terminé</button>
            <button type="button" className="byk-btn byk-btn--danger" disabled={!ids.length} onClick={() => void run({ kind: 'cancel' }, 'Tâche annulée (rétablissable depuis sa fiche).')}>Annuler la tâche</button>
          </div>
        </div>
      </>}
    </Dialog>
  );
}
