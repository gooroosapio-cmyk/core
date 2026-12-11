import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import * as A from './data/actions';
import { useDays, useGroups, useLists, useNow, useSaveState, useSettings, useTasks, useToday } from './data/hooks';
import { SYSTEM_LIST_ID, type TaskList } from './data/types';
import { filterSmart, isLive, myDayEntries } from './domain/views';
import { ListDialogs, listMenu, type ListDialog } from './ui/ListDialogs';
import { Icon, IconButton, Menu, Toasts, type IconName } from './ui/primitives';
import { TaskDetail } from './ui/TaskDetail';
import { useOpenTask, viewPath } from './ui/nav';
import { useResources } from './data/useResources';
import { upcomingRenewals } from './domain/resources';
import { useNotifications } from './ui/useNotifications';
import { useKnowledge } from './data/useAtlas';
import { isDue } from './domain/review';
import { useGoals } from './data/useGoals';
import { ListView } from './views/ListView';
import { MyDay } from './views/MyDay';

const SearchView = lazy(() => import('./views/SearchView').then((m) => ({ default: m.SearchView })));
const HistoryView = lazy(() => import('./views/HistoryView').then((m) => ({ default: m.HistoryView })));
const TrashView = lazy(() => import('./views/TrashView').then((m) => ({ default: m.TrashView })));
const SettingsView = lazy(() => import('./views/SettingsView').then((m) => ({ default: m.SettingsView })));
const AtlasView = lazy(() => import('./views/AtlasView').then((m) => ({ default: m.AtlasView })));
const KnowledgeView = lazy(() => import('./views/KnowledgeView').then((m) => ({ default: m.KnowledgeView })));
const ReviewView = lazy(() => import('./views/ReviewView').then((m) => ({ default: m.ReviewView })));
const GoalsView = lazy(() => import('./views/GoalsView').then((m) => ({ default: m.GoalsView })));
const GoalView = lazy(() => import('./views/GoalView').then((m) => ({ default: m.GoalView })));
const ResourcesView = lazy(() => import('./views/ResourcesView').then((m) => ({ default: m.ResourcesView })));
const ResourceView = lazy(() => import('./views/ResourceView').then((m) => ({ default: m.ResourceView })));
const NotificationsView = lazy(() => import('./views/NotificationsView').then((m) => ({ default: m.NotificationsView })));

export type Layout = 'narrow' | 'medium' | 'wide';
const layoutOf = (w: number): Layout => (w < 600 ? 'narrow' : w < 1000 ? 'medium' : 'wide');

/** Disposition suivant la largeur réelle (Fold7 plié ≈ 412 px, déplié ≈ 832 px, tablette/PC ≥ 1000 px). */
function useLayout(): Layout {
  const [l, setL] = useState(() => layoutOf(window.innerWidth));
  useEffect(() => {
    const on = () => setL(layoutOf(window.innerWidth));
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return l;
}

export function App() {
  const layout = useLayout();
  const settings = useSettings();
  const today = useToday();
  const { openId, open } = useOpenTask();
  const [drawer, setDrawer] = useState(false);
  const loc = useLocation();
  useEffect(() => setDrawer(false), [loc.pathname]);
  useEffect(() => { if (layout === 'wide') setDrawer(false); }, [layout]);
  useReminderWatcher();

  // Avec une fiche ouverte : en écran moyen, la fiche remplace la colonne de navigation ;
  // en écran étroit, elle occupe tout l'écran (retour = fermer).
  const detailOpen = !!openId;
  const sidebarVisible = layout === 'wide' || (layout === 'medium' && !detailOpen);

  return (
    <div className={`byk-app byk-app--${layout} ${detailOpen ? 'has-detail' : ''}`}>
      <a className="byk-skip" href="#byk-main">Aller au contenu</a>
      {sidebarVisible && <Sidebar />}
      {!sidebarVisible && drawer && (
        <div className="byk-drawer" onMouseDown={(e) => { if (e.target === e.currentTarget) setDrawer(false); }}>
          <Sidebar onClose={() => setDrawer(false)} />
        </div>
      )}

      <main id="byk-main" className="byk-main" aria-hidden={layout === 'narrow' && detailOpen ? true : undefined}>
        <TopBar onMenu={sidebarVisible ? undefined : () => setDrawer(true)} />
        <Suspense fallback={<div className="byk-page byk-muted">Chargement…</div>}>
          <Routes>
            <Route path="/" element={<MyDay />} />
            <Route path="/important" element={<ListView kind="important" />} />
            <Route path="/planifie" element={<ListView kind="planned" />} />
            <Route path="/taches" element={<ListView kind="tasks" />} />
            <Route path="/toutes" element={<ListView kind="all" />} />
            <Route path="/terminees" element={<ListView kind="completed" />} />
            <Route path="/liste/:id" element={<ListView kind="list" />} />
            <Route path="/objectifs" element={<GoalsView />} />
            <Route path="/objectifs/:id" element={<GoalView />} />
            <Route path="/ressources" element={<ResourcesView />} />
            <Route path="/ressources/:id" element={<ResourceView />} />
            <Route path="/atlas" element={<AtlasView />} />
            <Route path="/atlas/:id" element={<KnowledgeView />} />
            <Route path="/reviser" element={<ReviewView />} />
            <Route path="/recherche" element={<SearchView />} />
            <Route path="/historique" element={<HistoryView />} />
            <Route path="/corbeille" element={<TrashView />} />
            <Route path="/parametres" element={<SettingsView />} />
            <Route path="/notifications" element={<NotificationsView />} />
            <Route path="*" element={<MyDay />} />
          </Routes>
        </Suspense>
      </main>

      {detailOpen && (
        <TaskDetail key={openId} id={openId!} today={today} tz={settings.timeZone} onClose={() => open(null)} onOpen={(id) => open(id)} />
      )}
      {!detailOpen && layout === 'wide' && (
        <aside className="byk-detail byk-detail--empty" aria-label="Fiche de la tâche">
          <div className="byk-detail__blank">
            <img src="/brand/logo-mark.svg" alt="" width="56" height="56" />
            <p className="byk-hand">Choisis une tâche</p>
            <p className="byk-muted">Sa fiche s'ouvre ici : étapes, échéance, rappel, notes.</p>
          </div>
        </aside>
      )}
      <Toasts />
    </div>
  );
}

function SaveIndicator() {
  const s = useSaveState();
  const [shown, setShown] = useState(s.phase);
  useEffect(() => {
    setShown(s.phase);
    if (s.phase === 'saved') { const t = setTimeout(() => setShown('idle'), 2500); return () => clearTimeout(t); }
  }, [s]);
  if (shown === 'error') {
    return (
      <span className="byk-save is-error" role="alert">
        <Icon name="error" size={18} />Non enregistré
        {s.retry && <button type="button" className="byk-link" onClick={() => void s.retry!().catch(() => undefined)}>Réessayer</button>}
      </span>
    );
  }
  return (
    <span className={`byk-save is-${shown}`} role="status" aria-live="polite">
      {shown === 'saving' && <>Enregistrement…</>}
      {shown === 'saved' && <><Icon name="check" size={16} />Enregistré sur cet appareil</>}
    </span>
  );
}


function TopBar({ onMenu }: { onMenu?: () => void }) {
  const nav = useNavigate();
  const { unread } = useNotifications();
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    window.addEventListener('online', on); window.addEventListener('offline', on);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', on); };
  }, []);
  return (
    <div className="byk-topbar">
      {onMenu && <button type="button" className="byk-iconbtn" aria-label="Ouvrir la navigation" title="Navigation" onClick={onMenu}><svg className="byk-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden><path d="M4 7h16M4 12h16M4 17h11" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg></button>}
      <SaveIndicator />
      {!online && <span className="byk-offline" title="Hors ligne : tout reste enregistré sur l'appareil"><Icon name="offline" size={18} /><span className="byk-sr">Hors ligne</span></span>}
      <span className="byk-topbar__sp" />
      <IconButton icon="search" label="Rechercher" onClick={() => nav('/recherche')} />
      <button type="button" className="byk-iconbtn byk-bell" aria-label={`Notifications${unread.length ? ` (${unread.length} non lues)` : ''}`} title="Notifications" onClick={() => nav('/notifications')}>
        <Icon name="bell" size={22} />{unread.length > 0 && <span className="byk-dot">{unread.length > 9 ? '9+' : unread.length}</span>}
      </button>
    </div>
  );
}

const SMART: { key: keyof typeof viewPath; label: string; icon: IconName }[] = [
  { key: 'myday', label: 'Ma journée', icon: 'sun' },
  { key: 'important', label: 'Important', icon: 'star' },
  { key: 'planned', label: 'Planifié', icon: 'calendar' },
  { key: 'all', label: 'Toutes', icon: 'layers' },
  { key: 'completed', label: 'Terminées', icon: 'check-double' },
  { key: 'tasks', label: 'Tâches', icon: 'inbox' },
];

function Sidebar({ onClose }: { onClose?: () => void }) {
  const tasks = useTasks();
  const lists = useLists();
  const groups = useGroups();
  const days = useDays();
  const today = useToday();
  const nav = useNavigate();
  const [dialog, setDialog] = useState<ListDialog>(null);
  const [showArchived, setShowArchived] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (onClose) ref.current?.querySelector<HTMLElement>('a, button')?.focus(); }, [onClose]);
  useEffect(() => {
    if (!onClose) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);

  const knowledge = useKnowledge();
  const goalsCount = useGoals().filter((g) => g.state === 'active' || g.state === 'paused').length;
  const knowledgeCount = knowledge.filter((k) => !k.archived).length;
  const resources = useResources();
  const resCount = resources.filter((r) => !r.archived).length;
  const renewSoon = upcomingRenewals(resources, today, 7).filter((u) => u.kind !== 'end').length;
  const reviewDue = knowledge.filter((k) => !k.archived && isDue(k.review, today)).length;
  const liveIds = new Set(lists.filter((l) => !l.archived).map((l) => l.id));
  const live = tasks.filter(isLive);
  const myDayIds = new Set(myDayEntries(days, today).map((e) => e.taskId));
  const counts: Record<string, number> = {
    myday: live.filter((t) => t.status === 'todo' && myDayIds.has(t.id)).length,
    important: filterSmart('important', tasks, SYSTEM_LIST_ID, liveIds).length,
    planned: filterSmart('planned', tasks, SYSTEM_LIST_ID, liveIds).length,
    all: filterSmart('all', tasks, SYSTEM_LIST_ID, liveIds).filter((t) => t.status === 'todo').length,
    completed: 0,
    tasks: live.filter((t) => t.listId === SYSTEM_LIST_ID && t.status === 'todo').length,
  };
  const openCount = (id: string) => live.filter((t) => t.listId === id && t.status === 'todo').length;
  const userLists = lists.filter((l) => l.id !== SYSTEM_LIST_ID && !l.system);
  const active = userLists.filter((l) => !l.archived);
  const archived = userLists.filter((l) => l.archived);

  const listLink = (l: TaskList) => (
    <li key={l.id} className="byk-nav__row">
      <NavLink to={viewPath.list(l.id)} className={`byk-nav__item byk-tab byk-accent--${l.color || 'none'}`}>
        <span className="byk-nav__ico" aria-hidden>{l.icon || <Icon name="inbox" size={20} />}</span>
        <span className="byk-nav__label">{l.title}</span>
        {openCount(l.id) > 0 && <span className="byk-count">{openCount(l.id)}</span>}
      </NavLink>
      <Menu label={`Options de la liste ${l.title}`} items={listMenu(l, setDialog, nav)} className="byk-nav__more" />
    </li>
  );

  return (
    <nav ref={ref} className="byk-sidebar" aria-label="Navigation principale">
      <div className="byk-sidebar__brand">
        <img src="/brand/logo-mark.svg" alt="" width="32" height="32" className="byk-logo" />
        <span className="byk-wordmark">BYAKUGAN</span>
        {onClose && <IconButton icon="close" label="Fermer la navigation" onClick={onClose} className="byk-sidebar__close" />}
      </div>
      <ul className="byk-nav">
        {SMART.map((s) => (
          <li key={s.key} className={`byk-nav__row ${s.key === 'tasks' ? 'byk-nav__row--sep' : ''}`}>
            <NavLink end to={viewPath[s.key] as string} className="byk-nav__item">
              <span className="byk-nav__ico" aria-hidden><Icon name={s.icon} size={20} /></span>
              <span className="byk-nav__label">{s.label}</span>
              {counts[s.key] > 0 && <span className="byk-count">{counts[s.key]}</span>}
            </NavLink>
          </li>
        ))}
      </ul>

      <ul className="byk-nav byk-nav--atlas">
        <li className="byk-nav__row"><NavLink to="/objectifs" end={false} className={({ isActive }) => `byk-nav__item ${isActive ? 'active' : ''}`}><span className="byk-nav__ico" aria-hidden><Icon name="target" size={20} /></span><span className="byk-nav__label">Objectifs</span>{goalsCount > 0 && <span className="byk-count">{goalsCount}</span>}</NavLink></li>
        <li className="byk-nav__row"><NavLink to="/ressources" end={false} className={({ isActive }) => `byk-nav__item ${isActive ? 'active' : ''}`}><span className="byk-nav__ico" aria-hidden><Icon name="wallet" size={20} /></span><span className="byk-nav__label">Ressources</span>{renewSoon > 0 ? <span className="byk-badge" title="Renouvellements dans les 7 jours">{renewSoon}</span> : resCount > 0 && <span className="byk-count">{resCount}</span>}</NavLink></li>
        <li className="byk-nav__row"><NavLink to="/atlas" end={false} className={({ isActive }) => `byk-nav__item ${isActive ? 'active' : ''}`}><span className="byk-nav__ico" aria-hidden><Icon name="atlas" size={20} /></span><span className="byk-nav__label">ATLAS</span>{knowledgeCount > 0 && <span className="byk-count">{knowledgeCount}</span>}</NavLink></li>
        <li className="byk-nav__row"><NavLink to="/reviser" className="byk-nav__item"><span className="byk-nav__ico" aria-hidden><Icon name="brain" size={20} /></span><span className="byk-nav__label">Réviser</span>{reviewDue > 0 && <span className="byk-badge">{reviewDue}</span>}</NavLink></li>
      </ul>

      <div className="byk-sidebar__lists">
        <ul className="byk-nav">{active.filter((l) => !l.groupId || !groups.some((g) => g.id === l.groupId)).map(listLink)}</ul>
        {groups.filter((g) => !g.archived).map((g) => {
          const inGroup = active.filter((l) => l.groupId === g.id);
          return (
            <section key={g.id} className="byk-group">
              <div className="byk-group__head">
                <button type="button" className="byk-group__toggle" aria-expanded={!g.collapsed} onClick={() => void A.updateGroup(g.id, { collapsed: !g.collapsed })}>
                  <Icon name={g.collapsed ? 'chevron-right' : 'chevron-down'} size={18} /><span>{g.title}</span><span className="byk-count">{inGroup.length}</span>
                </button>
                <Menu label={`Options du groupe ${g.title}`} className="byk-nav__more" items={[
                  { label: 'Nouvelle liste dans ce groupe', icon: 'plus', onSelect: () => setDialog({ kind: 'new-list', groupId: g.id }) },
                  { label: 'Renommer le groupe', icon: 'edit', onSelect: () => setDialog({ kind: 'edit-group', group: g }) },
                  { label: 'Dissoudre le groupe…', icon: 'trash', danger: true, onSelect: () => setDialog({ kind: 'delete-group', group: g }) },
                ]} />
              </div>
              {!g.collapsed && <ul className="byk-nav byk-nav--nested">{inGroup.map(listLink)}{inGroup.length === 0 && <li className="byk-muted byk-group__empty">Groupe vide</li>}</ul>}
            </section>
          );
        })}
        {archived.length > 0 && (
          <section className="byk-group">
            <button type="button" className="byk-group__toggle" aria-expanded={showArchived} onClick={() => setShowArchived((s) => !s)}>
              <Icon name={showArchived ? 'chevron-down' : 'chevron-right'} size={18} /><span>Listes archivées</span><span className="byk-count">{archived.length}</span>
            </button>
            {showArchived && <ul className="byk-nav byk-nav--nested">{archived.map(listLink)}</ul>}
          </section>
        )}
      </div>

      <div className="byk-sidebar__new">
        <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setDialog({ kind: 'new-list', groupId: null })}><Icon name="plus" size={20} />Nouvelle liste</button>
        <IconButton icon="layers" label="Nouveau groupe de listes" onClick={() => setDialog({ kind: 'new-group' })} />
      </div>
      <ul className="byk-nav byk-sidebar__foot">
        <li className="byk-nav__row"><NavLink to="/historique" className="byk-nav__item"><span className="byk-nav__ico" aria-hidden><Icon name="clock" size={20} /></span><span className="byk-nav__label">Historique</span></NavLink></li>
        <li className="byk-nav__row"><NavLink to="/corbeille" className="byk-nav__item"><span className="byk-nav__ico" aria-hidden><Icon name="trash" size={20} /></span><span className="byk-nav__label">Corbeille</span></NavLink></li>
        <li className="byk-nav__row"><NavLink to="/parametres" className="byk-nav__item"><span className="byk-nav__ico" aria-hidden><Icon name="settings" size={20} /></span><span className="byk-nav__label">Paramètres</span></NavLink></li>
      </ul>
      <ListDialogs dialog={dialog} setDialog={setDialog} onCreated={(l) => nav(viewPath.list(l.id))} />
    </nav>
  );
}

/**
 * Rappels sur l'appareil : uniquement pendant que l'application est ouverte
 * (pas de serveur de push dans cette version). Chaque rappel n'est montré qu'une fois.
 */
function useReminderWatcher() {
  const settings = useSettings();
  const tasks = useTasks();
  const now = useNow(20_000);
  useEffect(() => {
    if (!settings.deviceNotifications || !settings.notify.reminders) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const iso = now.toISOString();
    const due = tasks.filter((t) => t.status === 'todo' && !t.deletedAt && t.reminderAt && t.reminderAt <= iso && t.reminderSeenAt !== t.reminderAt);
    for (const t of due) {
      void A.updateTask(t.id, { reminderSeenAt: t.reminderAt });
      const body = t.dueDate ? `Échéance : ${t.dueDate}` : 'Rappel BYAKUGAN';
      navigator.serviceWorker?.getRegistration().then((reg) => {
        if (reg) return reg.showNotification(t.title, { body, tag: `r-${t.id}`, data: { url: `/?t=${t.id}` }, icon: '/icons/icon-192.png' });
        new Notification(t.title, { body, tag: `r-${t.id}` });
      }).catch(() => undefined);
    }
  }, [now, tasks, settings.deviceNotifications, settings.notify.reminders]);
}
