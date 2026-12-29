import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import * as A from '../data/actions';
import { useDays, useLists, useNotes, useSettings, useTasks, useToday } from '../data/hooks';
import { SYSTEM_LIST_ID, type SortKey, type Task, type ViewPref } from '../data/types';
import { fmtInstant, PERIOD_LABEL } from '../domain/dates';
import { filterSmart, groupPlanned, isLive, myDayEntries, SMART_TITLES, sortTasks, SORT_LABEL, type SmartView } from '../domain/views';
import { EmptyState, Icon, Menu, toast, type MenuItem } from '../ui/primitives';
import { QuickAddDock } from '../ui/QuickAdd';
import { ProjectLine } from '../ui/ProjectParts';
import { TaskRow } from '../ui/TaskRow';
import { useOpenTask, viewPath } from '../ui/nav';
import { ListDialogs, listMenu, type ListDialog } from '../ui/ListDialogs';
import { useGoals } from '../data/useGoals';
import { ListExtras } from '../ui/ListExtras';

type Kind = Exclude<SmartView, 'myday'> | 'list';

const EMPTY: Partial<Record<Kind, [string, string]>> = {
  important: ['Aucune tâche importante', "Touche l'étoile d'une tâche pour la retrouver ici."],
  overdue: ['Rien en retard', 'Toutes les échéances passées sont tenues. Belle page !'],
  recurring: ['Aucune tâche récurrente', 'Donne une répétition à une tâche (fiche → Répéter) pour la retrouver ici.'],
};

export function ListView({ kind }: { kind: Kind }) {
  const { id: paramId } = useParams();
  const listId = kind === 'list' ? paramId! : kind === 'tasks' ? SYSTEM_LIST_ID : null;
  const tasks = useTasks();
  const lists = useLists();
  const days = useDays();
  const notes = useNotes();
  const settings = useSettings();
  const today = useToday();
  const { open } = useOpenTask();
  const nav = useNavigate();
  const [dialog, setDialog] = useState<ListDialog>(null);
  const [showDoneSection, setShowDoneSection] = useState(false);
  const [showCancelled, setShowCancelled] = useState(false);
  const goals = useGoals();

  const list = listId ? lists.find((l) => l.id === listId) : undefined;
  const prefKey = kind === 'list' ? `list:${listId}` : kind;
  const pref: ViewPref = Object.assign({ sort: kind === 'planned' || kind === 'overdue' ? 'due' : 'manual', showCompleted: true } as ViewPref, settings.viewPrefs[prefKey]);
  const setPref = (p: Partial<ViewPref>) => void A.updateSettings({ viewPrefs: { ...settings.viewPrefs, [prefKey]: { ...pref, ...p } } });

  const liveIds = useMemo(() => new Set(lists.filter((l) => !l.archived).map((l) => l.id)), [lists]);
  const listName = useMemo(() => new Map(lists.map((l) => [l.id, l.title])), [lists]);
  const myDayIds = useMemo(() => new Set(myDayEntries(days, today).map((e) => e.taskId)), [days, today]);
  const noteCount = useMemo(() => { const m = new Map<string, number>(); for (const n of notes) if (!n.archived) m.set(n.taskId, (m.get(n.taskId) ?? 0) + 1); return m; }, [notes]);

  if (kind === 'list' && !list && lists.length) return <EmptyState title="Liste introuvable">Elle a peut-être été supprimée.</EmptyState>;

  const base: Task[] = kind === 'list' ? tasks.filter((t) => isLive(t) && t.listId === listId) : filterSmart(kind as Exclude<SmartView, 'myday'>, tasks, SYSTEM_LIST_ID, liveIds, today);
  const sorted = sortTasks(base, pref.sort, { myDayIds });
  const openTasks = kind === 'completed' ? [] : sorted.filter((t) => t.status === 'todo');
  // Annulées : jamais mêlées aux tâches actives, rangées dans un historique replié.
  const cancelledTasks = kind === 'completed' ? [] : sorted.filter((t) => t.status === 'cancelled');
  const doneTasks = kind === 'completed' ? [...base].sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')) : sorted.filter((t) => t.status === 'done');
  const manualReorder = pref.sort === 'manual' && (kind === 'list' || kind === 'tasks');
  const title = list ? list.title : SMART_TITLES[kind as SmartView];

  const rowMenu = (t: Task, arr: Task[]): (MenuItem | false)[] => [
    myDayIds.has(t.id)
      ? { label: 'Retirer de Ma journée', icon: 'sun', onSelect: () => void A.removeFromMyDay(t.id, today) }
      : { label: 'Ajouter à Ma journée', icon: 'sun', onSelect: () => void A.addToMyDay([t.id], today) },
    manualReorder && t.status === 'todo' && { label: 'Monter', icon: 'arrow-left', onSelect: () => void A.moveInList(arr, t.id, -1) },
    manualReorder && t.status === 'todo' && { label: 'Descendre', icon: 'arrow-right', onSelect: () => void A.moveInList(arr, t.id, 1) },
    t.listId !== listId && { label: "Ouvrir la liste d'origine", icon: 'inbox', onSelect: () => nav(t.listId === SYSTEM_LIST_ID ? viewPath.tasks : viewPath.list(t.listId)) },
    { label: 'Mettre à la corbeille', icon: 'trash', danger: true, onSelect: () => { void A.trashTask(t.id); toast('Tâche placée dans la corbeille.', [{ label: 'Annuler', run: () => void A.restoreTask(t.id) }]); } },
  ];
  const row = (t: Task, arr: Task[]) => (
    <TaskRow key={t.id} task={t} ctx={{
      today, onOpen: (id) => open(id), notesCount: noteCount.get(t.id),
      listName: t.listId !== listId ? listName.get(t.listId) : undefined,
      inMyDay: myDayIds.has(t.id), menu: rowMenu(t, arr),
    }} />
  );

  const quickOpts = kind === 'list' ? { listId: listId! } : kind === 'important' ? { important: true } : kind === 'planned' ? { dueDate: today } : {};
  const reminders = kind === 'planned' ? tasks.filter((t) => t.status === 'todo' && isLive(t) && t.reminderAt && !t.dueDate).sort((a, b) => a.reminderAt!.localeCompare(b.reminderAt!)) : [];

  return (
    <div className="byk-view">
      <header className={`byk-viewhead byk-accent--${list?.color || 'none'}`}>
        <div className="byk-viewhead__row">
          <h1 className="byk-hand byk-viewhead__title" title={title}><span className="byk-highlight">{list?.icon ? `${list.icon} ` : ''}{title}</span></h1>
          <div className="byk-viewhead__tools">
            {kind !== 'completed' && (
              <Menu label={`Trier : ${SORT_LABEL[pref.sort]}`} icon="sort" items={(Object.keys(SORT_LABEL) as SortKey[]).map((k) => ({ label: `${pref.sort === k ? '✓ ' : ''}${SORT_LABEL[k]}`, onSelect: () => setPref({ sort: k }) }))} />
            )}
            {kind !== 'completed' && kind !== 'planned' && (
              <button type="button" className="byk-iconbtn" aria-pressed={pref.showCompleted} aria-label={pref.showCompleted ? 'Masquer les tâches terminées' : 'Afficher les tâches terminées'} title={pref.showCompleted ? 'Masquer les terminées' : 'Afficher les terminées'} onClick={() => setPref({ showCompleted: !pref.showCompleted })}>
                <Icon name={pref.showCompleted ? 'eye' : 'eye-off'} size={22} />
              </button>
            )}
            {(kind === 'list' || kind === 'tasks') && (
              <button type="button" className={`byk-iconbtn ${pref.extras ? 'is-on' : ''}`} aria-pressed={!!pref.extras} aria-label="Compléments : notes, ressources, connaissances, médias" title="Compléments de la liste" onClick={() => setPref({ extras: !pref.extras })}>
                <Icon name="layers" size={22} />
              </button>
            )}
            {list && !list.system && <Menu label="Options de la liste" items={listMenu(list, setDialog, nav)} />}
          </div>
        </div>
        {list?.description && <p className="byk-viewhead__desc">{list.description}</p>}
        {(() => { const g = list?.goalId ? goals.find((x) => x.id === list.goalId) : undefined; return g ? (
          <p className="byk-viewhead__goal"><Icon name="target" size={16} />Objectif : <button type="button" className="byk-link" onClick={() => nav(`/objectifs/${g.id}`)}>{g.title}</button></p>
        ) : null; })()}
        {list && <ProjectLine listId={list.id} className="byk-viewhead__goal" />}
        {kind !== 'completed' && kind !== 'planned' && <p className="byk-viewhead__count">{openTasks.length} active{openTasks.length > 1 ? 's' : ''}{doneTasks.length + cancelledTasks.length > 0 && <> · {doneTasks.length + cancelledTasks.length} dans l'historique</>}</p>}
        {pref.sort !== 'manual' && kind !== 'completed' && <p className="byk-viewhead__sort">Trié par : {SORT_LABEL[pref.sort].toLowerCase()} · <button type="button" className="byk-link" onClick={() => setPref({ sort: kind === 'planned' || kind === 'overdue' ? 'due' : 'manual' })}>réinitialiser</button></p>}
      </header>

      <div className="byk-page">
        {kind === 'planned' ? (
          <>
            {groupPlanned(openTasks.filter((t) => t.status === 'todo'), today).map((g) => (
              <section key={g.period} className="byk-section">
                <h2 className={`byk-section__title ${g.period === 'overdue' ? 'is-late' : ''}`}>{PERIOD_LABEL[g.period]} <span className="byk-count">{g.tasks.length}</span></h2>
                <ul className="byk-tasks">{g.tasks.map((t) => row(t, g.tasks))}</ul>
              </section>
            ))}
            {reminders.length > 0 && (
              <section className="byk-section">
                <h2 className="byk-section__title">Rappels programmés <span className="byk-count">{reminders.length}</span></h2>
                <ul className="byk-tasks">{reminders.map((t) => (
                  <li key={t.id} className="byk-reminderline"><Icon name="bell" size={16} /> <button type="button" className="byk-link" onClick={() => open(t.id)}>{t.title}</button> <span className="byk-muted">{fmtInstant(t.reminderAt!, settings.timeZone, today)}</span></li>
                ))}</ul>
              </section>
            )}
            {openTasks.length === 0 && reminders.length === 0 && <EmptyState title="Rien de planifié">Les tâches avec une échéance apparaissent ici, par période.</EmptyState>}
          </>
        ) : (
          <>
            {pref.extras && (kind === 'list' || kind === 'tasks') && <ListExtras tasks={base} onOpenTask={(id) => open(id)} />}
            <ul className="byk-tasks">{openTasks.map((t) => row(t, openTasks))}</ul>
            {kind === 'completed' ? (
              doneTasks.length ? <ul className="byk-tasks">{doneTasks.map((t) => row(t, doneTasks))}</ul> : <EmptyState title="Aucune tâche terminée">L'historique des tâches accomplies s'affichera ici.</EmptyState>
            ) : pref.showCompleted && doneTasks.length > 0 && (
              <section className="byk-section">
                <button type="button" className="byk-section__toggle" aria-expanded={showDoneSection} onClick={() => setShowDoneSection((s) => !s)}>
                  <Icon name={showDoneSection ? 'chevron-down' : 'chevron-right'} size={18} /> Terminées <span className="byk-count">{doneTasks.length}</span>
                </button>
                {showDoneSection && <ul className="byk-tasks">{doneTasks.map((t) => row(t, doneTasks))}</ul>}
              </section>
            )}
            {kind !== 'completed' && cancelledTasks.length > 0 && (
              <section className="byk-section">
                <button type="button" className="byk-section__toggle" aria-expanded={showCancelled} onClick={() => setShowCancelled((s) => !s)}>
                  <Icon name={showCancelled ? 'chevron-down' : 'chevron-right'} size={18} /> {cancelledTasks.some((x) => x.missed) ? 'Annulées et manquées' : 'Annulées'} <span className="byk-count">{cancelledTasks.length}</span>
                </button>
                {showCancelled && <ul className="byk-tasks">{cancelledTasks.map((t) => row(t, cancelledTasks))}</ul>}
              </section>
            )}
            {kind !== 'completed' && openTasks.length === 0 && (
              <EmptyState title={EMPTY[kind]?.[0] ?? 'Page blanche'}>
                {EMPTY[kind]?.[1] ?? 'Ajoute une première tâche avec le champ ci-dessous.'}
              </EmptyState>
            )}
          </>
        )}
      </div>

      {kind !== 'completed' && kind !== 'overdue' && kind !== 'recurring' && <QuickAddDock opts={quickOpts} placeholder={kind === 'planned' ? "Ajouter une tâche pour aujourd'hui" : kind === 'important' ? 'Ajouter une tâche importante' : 'Ajouter une tâche'} />}
      <ListDialogs dialog={dialog} setDialog={setDialog} />
    </div>
  );
}

