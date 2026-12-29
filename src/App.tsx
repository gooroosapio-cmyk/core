import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { BrandLogo } from './ui/BrandLogo';
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import * as A from './data/actions';
import { db } from './data/db';
import { useDays, useGroups, useLists, useNow, useSaveState, useSettings, useTasks, useToday } from './data/hooks';
import { SYSTEM_LIST_ID, type TaskList } from './data/types';
import { filterSmart, isLive, myDayTasks } from './domain/views';
import { ListDialogs, listMenu, type ListDialog } from './ui/ListDialogs';
import { ContextMenuLayer } from './ui/ContextMenu';
import { Icon, IconButton, Menu, Toasts, type IconName } from './ui/primitives';
import { TaskDetail } from './ui/TaskDetail';
import { useOpenTask, viewPath } from './ui/nav';
import { useResources } from './data/useResources';
import { upcomingRenewals } from './domain/resources';
import { useNotifications } from './ui/useNotifications';
import { useKnowledge } from './data/useAtlas';
import { isDue } from './domain/review';
import { useGoals } from './data/useGoals';
import { useHabits, useTrackLogs } from './data/tracker';
import { dayState, logMap, trackItems } from './domain/tracker';
import { ListView } from './views/ListView';

import { MyDay } from './views/MyDay';
import { Tour } from './ui/Tour';
import { PremiumPrompt, PremiumView } from './views/PremiumView';
import { LoginView, WelcomeView, wasWelcomed } from './views/WelcomeView';
import { useSession } from './sync/controller';
import { FullscreenManager, useFullscreen } from './ui/fullscreen';
const SyncNotice = lazy(() => import('./ui/SyncNotice'));

const SearchView = lazy(() => import('./views/SearchView').then((m) => ({ default: m.SearchView })));
const HistoryView = lazy(() => import('./views/HistoryView').then((m) => ({ default: m.HistoryView })));
const TrashView = lazy(() => import('./views/TrashView').then((m) => ({ default: m.TrashView })));
const SettingsView = lazy(() => import('./views/SettingsView').then((m) => ({ default: m.SettingsView })));
const AtlasView = lazy(() => import('./views/AtlasView').then((m) => ({ default: m.AtlasView })));
const KnowledgeView = lazy(() => import('./views/KnowledgeView').then((m) => ({ default: m.KnowledgeView })));
const QuestionView = lazy(() => import('./views/QuestionView').then((m) => ({ default: m.QuestionView })));
const ReviewView = lazy(() => import('./views/ReviewView').then((m) => ({ default: m.ReviewView })));
const GoalsView = lazy(() => import('./views/GoalsView').then((m) => ({ default: m.GoalsView })));
const GoalView = lazy(() => import('./views/GoalView').then((m) => ({ default: m.GoalView })));
const ResourcesView = lazy(() => import('./views/ResourcesView').then((m) => ({ default: m.ResourcesView })));
const MaterialResourcesView = lazy(() => import('./views/ResourcesView').then((m) => ({ default: m.MaterialResourcesView })));
const ResourceView = lazy(() => import('./views/ResourceView').then((m) => ({ default: m.ResourceView })));
const DashboardView = lazy(() => import('./views/DashboardView').then((m) => ({ default: m.DashboardView })));
const TrackerView = lazy(() => import('./views/TrackerView').then((m) => ({ default: m.TrackerView })));
const JournalsView = lazy(() => import('./views/JournalsView').then((m) => ({ default: m.JournalsView })));
const VisionView = lazy(() => import('./views/VisionView').then((m) => ({ default: m.VisionView })));
const EvolutionsView = lazy(() => import('./views/EvolutionsView').then((m) => ({ default: m.EvolutionsView })));
const ProfileView = lazy(() => import('./views/ProfileView').then((m) => ({ default: m.ProfileView })));
const FinanceView = lazy(() => import('./views/FinanceView').then((m) => ({ default: m.FinanceView })));
const VaultView = lazy(() => import('./views/VaultView').then((m) => ({ default: m.VaultView })));
const ReportView = lazy(() => import('./views/ReportView').then((m) => ({ default: m.ReportView })));
const NotificationsView = lazy(() => import('./views/NotificationsView').then((m) => ({ default: m.NotificationsView })));

/** Après l'ouverture, les autres pages sont chargées une par une, quand l'appareil est libre : elles s'affichent ensuite sans attente. */
const PAGES = [
  () => import('./views/SearchView'),
  () => import('./views/HistoryView'),
  () => import('./views/TrashView'),
  () => import('./views/SettingsView'),
  () => import('./views/AtlasView'),
  () => import('./views/KnowledgeView'),
  () => import('./views/QuestionView'),
  () => import('./views/ReviewView'),
  () => import('./views/GoalsView'),
  () => import('./views/GoalView'),
  () => import('./views/ResourcesView'),
  () => import('./views/ResourceView'),
  () => import('./views/DashboardView'),
  () => import('./views/TrackerView'),
  () => import('./views/JournalsView'),
  () => import('./views/VisionView'),
  () => import('./views/EvolutionsView'),
  () => import('./views/ProfileView'),
  () => import('./views/FinanceView'),
  () => import('./views/VaultView'),
  () => import('./views/ReportView'),
  () => import('./views/NotificationsView'),
];
export function preloadPages() {
  const idle = (f: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 3000 }) : setTimeout(f, 200));
  const next = (i: number) => { if (i < PAGES.length) idle(() => void PAGES[i]().catch(() => undefined).then(() => next(i + 1))); };
  next(0);
}

/** Anciennes adresses /atlas/:id et /connaissances/:id (favoris, notifications) → /savoirs/:id. */
function LegacyKnowledge() { const { id } = useParams(); return <Navigate to={`/savoirs/${id ?? ''}`} replace />; }

export type Layout = 'narrow' | 'medium' | 'wide';
const layoutOf = (w: number): Layout => (w < 600 ? 'narrow' : w < 1200 ? 'medium' : 'wide');

/** Disposition suivant la largeur réelle (Fold7 plié ≈ 412 px, déplié ≈ 832 px, PC ≥ 1200 px). */
function useLayout(): Layout {
  const [l, setL] = useState(() => layoutOf(window.innerWidth));
  useEffect(() => {
    const on = () => setL(layoutOf(window.innerWidth));
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return l;
}

/** Couleur de la page : la même que sa tuile dans la navigation. */
const SECTION: [RegExp, string][] = [[/^\/objectifs/, 'lavande'], [/^\/ressources/, 'lin'], [/^\/(coffre|corbeille)/, 'graphite'], [/^\/(savoirs|reviser)/, 'sauge'], [/^\/tracker/, 'ciel'], [/^\/journaux/, 'rose'],
  [/^\/important/, 'rose'], [/^\/planifie/, 'ciel'], [/^\/en-retard/, 'late'], [/^\/(recurrentes|terminees)/, 'sauge'], [/^\/toutes/, 'lavande'], [/^\/$/, 'lin']];
const sectionOf = (path: string) => SECTION.find(([re]) => re.test(path))?.[1];

/** Isolé dans son composant : une tâche modifiée ne redessine pas toute l'application. */
function ReminderWatcher() { useReminderWatcher(); return null; }

export function App() {
  const layout = useLayout();
  const settings = useSettings();
  const today = useToday();
  const { openId, open } = useOpenTask();
  const [drawer, setDrawer] = useState(false);
  const loc = useLocation();
  useEffect(() => setDrawer(false), [loc.pathname]);
  useEffect(() => { if (layout === 'wide') setDrawer(false); }, [layout]);
  // Séries récurrentes : une seule occurrence ouverte, les occurrences dépassées passent à l'historique (sans rouge).
  useEffect(() => { const h = setTimeout(() => void A.rollSeries(today), 1200); return () => clearTimeout(h); }, [today]);
  useEffect(() => { const h = setTimeout(preloadPages, 800); return () => clearTimeout(h); }, []);
  // Premier lancement sans compte : l'écran d'accueil précède la page de connexion.
  const sync = useSession();

  // Avec une fiche ouverte : en écran moyen, la fiche remplace la colonne de navigation ;
  // en écran étroit, elle occupe tout l'écran (retour = fermer).
  const detailOpen = !!openId;
  // Écran compact : la barre du haut et l'en-tête se replient quand on fait défiler vers le bas, reviennent en remontant.
  const mainRef = useRef<HTMLElement>(null);
  const [chromeHidden, setChromeHidden] = useState(false);
  useEffect(() => setChromeHidden(false), [loc.pathname]);
  useEffect(() => {
    const el = mainRef.current;
    if (!el || layout !== 'narrow') { setChromeHidden(false); return; }
    const last = new WeakMap<EventTarget, number>();
    let lockUntil = 0;
    const on = (e: Event) => {
      const t = e.target as HTMLElement;
      if (!(t instanceof HTMLElement) || !t.classList.contains('byk-page')) return;
      const y = t.scrollTop, prev = last.get(t) ?? y;
      last.set(t, y);
      if (Date.now() < lockUntil) return; // le repli change la hauteur : on ignore l'ajustement qui suit
      const room = t.scrollHeight - t.clientHeight;
      let next: boolean | null = null;
      if (y < 24) next = false;
      else if (y - prev > 6 && room > 160) next = true;
      else if (prev - y > 12) next = false;
      if (next === null) return;
      setChromeHidden((h) => { if (h !== next) lockUntil = Date.now() + 320; return next!; });
    };
    el.addEventListener('scroll', on, { capture: true, passive: true });
    return () => el.removeEventListener('scroll', on, { capture: true });
  }, [layout, sync.ready, sync.user?.id]);
  const sidebarVisible = layout === 'wide' || (layout === 'medium' && !detailOpen);

  // 3.11 : application à compte. Sans session, seules l'accueil et la connexion sont accessibles ;
  // un compte protégé par un code doit le saisir avant d'accéder à ses données.
  const authPage = loc.pathname === '/bienvenue' || loc.pathname === '/connexion';
  if (sync.configured) {
    if (!sync.ready) return <div className="byk-solo byk-splash" role="status"><BrandLogo variant="full" height={44} title="B.I.KUGAN" /><p className="byk-muted">Ouverture de ton compte…</p></div>;
    if (!sync.user && !authPage) return <Navigate to={wasWelcomed() ? '/connexion' : '/bienvenue'} replace />;
    if (sync.user && sync.mfaRequired && loc.pathname !== '/connexion') return <Navigate to="/connexion" replace />;
  }
  if (authPage) {
    return (
      <div className="byk-solo">
        <Routes>
          <Route path="/bienvenue" element={<WelcomeView />} />
          <Route path="/connexion" element={<LoginView />} />
        </Routes>
        <FullscreenManager />
        <Toasts />
      </div>
    );
  }

  return (
    <div className={`byk-app byk-app--${layout} ${detailOpen ? 'has-detail' : ''}`}>
      <a className="byk-skip" href="#byk-main">Aller au contenu</a>
      {sidebarVisible && <Sidebar />}
      {!sidebarVisible && drawer && (
        <div className="byk-drawer" onMouseDown={(e) => { if (e.target === e.currentTarget) setDrawer(false); }}>
          <Sidebar onClose={() => setDrawer(false)} />
        </div>
      )}

      <main id="byk-main" data-section={sectionOf(loc.pathname)} ref={mainRef} className={`byk-main ${chromeHidden ? 'is-chrome-hidden' : ''}`} aria-hidden={layout === 'narrow' && detailOpen ? true : undefined}>
        <TopBar onMenu={sidebarVisible ? undefined : () => setDrawer(true)} compact={layout === 'narrow'} />
        {sync.configured && <Suspense fallback={null}><SyncNotice /></Suspense>}
        <Suspense fallback={<div className="byk-page byk-skel" role="status"><span className="byk-sr">Chargement…</span><i /><i /><i /><i /></div>}>
          <Routes>
            <Route path="/" element={<MyDay />} />
            <Route path="/important" element={<ListView kind="important" />} />
            <Route path="/planifie" element={<ListView kind="planned" />} />
            <Route path="/en-retard" element={<ListView kind="overdue" />} />
            <Route path="/recurrentes" element={<ListView kind="recurring" />} />
            <Route path="/tableau-de-bord" element={<DashboardView />} />
            <Route path="/taches" element={<ListView kind="tasks" />} />
            <Route path="/toutes" element={<ListView kind="all" />} />
            <Route path="/terminees" element={<ListView kind="completed" />} />
            <Route path="/liste/:id" element={<ListView kind="list" />} />
            <Route path="/objectifs" element={<GoalsView />} />
            <Route path="/objectifs/vision" element={<VisionView />} />
            <Route path="/objectifs/:id" element={<GoalView />} />
            <Route path="/ressources" element={<ResourcesView />} />
            <Route path="/ressources/finances" element={<FinanceView />} />
            <Route path="/ressources/materielles" element={<MaterialResourcesView />} />
            <Route path="/ressources/:id" element={<ResourceView />} />
            <Route path="/savoirs" element={<AtlasView />} />
            <Route path="/savoirs/questions/:id" element={<QuestionView />} />
            <Route path="/savoirs/:id" element={<KnowledgeView />} />
            <Route path="/connaissances" element={<Navigate to="/savoirs" replace />} />
            <Route path="/connaissances/:id" element={<LegacyKnowledge />} />
            <Route path="/atlas" element={<Navigate to="/savoirs" replace />} />
            <Route path="/atlas/:id" element={<LegacyKnowledge />} />
            <Route path="/reviser" element={<ReviewView />} />
            <Route path="/tracker" element={<TrackerView />} />
            <Route path="/journaux" element={<JournalsView />} />
            <Route path="/journaux/:jid" element={<JournalsView />} />
            <Route path="/journaux/:jid/:eid" element={<JournalsView />} />
            <Route path="/recherche" element={<SearchView />} />
            <Route path="/historique" element={<HistoryView />} />
            <Route path="/tableau-de-bord/evolutions" element={<EvolutionsView />} />
            <Route path="/historique/evolutions" element={<Navigate to="/tableau-de-bord/evolutions" replace />} />
            <Route path="/profil" element={<ProfileView />} />
            <Route path="/corbeille" element={<TrashView />} />
            <Route path="/parametres" element={<SettingsView />} />
            <Route path="/notifications" element={<NotificationsView />} />
            <Route path="/premium" element={<PremiumView />} />
            <Route path="/coffre" element={<VaultView />} />
            <Route path="/rapport" element={<ReportView />} />
            <Route path="*" element={<MyDay />} />
          </Routes>
        </Suspense>
      </main>

      {detailOpen && (
        <TaskDetail key={openId} id={openId!} today={today} tz={settings.timeZone} onClose={() => open(null)} onOpen={(id) => open(id)} />
      )}
      <ReminderWatcher />
      <Tour />
      <PremiumPrompt />
      <FullscreenManager />
      <ContextMenuLayer />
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
      {shown === 'saved' && <><Icon name="check" size={16} /><span className="byk-save__txt">Enregistré</span></>}
    </span>
  );
}


function TopBar({ onMenu, compact }: { onMenu?: () => void; compact?: boolean }) {
  const nav = useNavigate();
  const { unread } = useNotifications();
  const fs = useFullscreen();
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
      {fs.supported && !compact && <IconButton icon={fs.on ? 'shrink' : 'expand'} label={fs.on ? 'Quitter le plein écran' : 'Plein écran'} onClick={fs.toggle} />}
      <IconButton icon="search" label="Rechercher" onClick={() => nav('/recherche')} />
      <button type="button" className="byk-iconbtn byk-bell" aria-label={`Notifications${unread.length ? ` (${unread.length} non lues)` : ''}`} title="Notifications" onClick={() => nav('/notifications')}>
        <Icon name="bell" size={22} />{unread.length > 0 && <span className="byk-dot">{unread.length > 9 ? '9+' : unread.length}</span>}
      </button>
    </div>
  );
}

type SmartKey = Exclude<keyof typeof viewPath, 'list'>;
/** Vues de tâches, regroupées en tuiles compactes (2 colonnes). */
const SMART: { key: SmartKey; label: string; icon: IconName; tone?: string }[] = [
  { key: 'myday', label: 'Ma journée', icon: 'sun', tone: 'lin' },
  { key: 'important', label: 'Important', icon: 'star', tone: 'rose' },
  { key: 'planned', label: 'Planifié', icon: 'calendar', tone: 'ciel' },
  { key: 'overdue', label: 'En retard', icon: 'overdue', tone: 'late' },
  { key: 'recurring', label: 'Récurrentes', icon: 'repeat', tone: 'sauge' },
  { key: 'all', label: 'Toutes', icon: 'layers', tone: 'lavande' },
  { key: 'tasks', label: 'Tâches', icon: 'inbox', tone: 'graphite' },
  { key: 'completed', label: 'Terminées', icon: 'check-double', tone: 'sauge' },
];

const GROUPED_KEY = 'byk-nav-grouped';
const readGrouped = () => { try { return localStorage.getItem(GROUPED_KEY) !== '0'; } catch { return true; } };

function Sidebar({ onClose }: { onClose?: () => void }) {
  const onAbout = useLocation().hash === '#a-propos'; // « Paramètres » et « À propos » partagent la même page : un seul est actif
  const tasks = useTasks();
  const lists = useLists();
  const groups = useGroups();
  const days = useDays();
  const today = useToday();
  const nav = useNavigate();
  const fs = useFullscreen();
  const [dialog, setDialog] = useState<ListDialog>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [grouped, setGroupedState] = useState(readGrouped);
  // Pliages : affichés tout de suite (état local), enregistrés ensuite sans indicateur « Enregistrement… » (réglage d'affichage de l'appareil).
  const savedFold = useSettings().navFold;
  const [foldLocal, setFoldLocal] = useState<string[] | null>(null);
  const fold = new Set(foldLocal ?? savedFold ?? []);
  const toggleFold = (k: string) => { const n = new Set(fold); if (n.has(k)) n.delete(k); else n.add(k); setFoldLocal([...n]); void db.settings.update('main', { navFold: [...n] }); };
  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>({});
  const isCollapsed = (g: { id: string; collapsed?: boolean }) => groupOpen[g.id] === undefined ? !!g.collapsed : !groupOpen[g.id];
  const setCollapsed = (id: string, collapsed: boolean) => { setGroupOpen((o) => ({ ...o, [id]: !collapsed })); void db.groups.update(id, { collapsed }); };
  const foldHead = (k: string, id: string, label: string, extra?: string) => (
    <button type="button" className="byk-navhead byk-navhead--btn" id={id} aria-expanded={!fold.has(k)} title={fold.has(k) ? `Déplier ${label}` : `Réduire ${label}`} onClick={() => toggleFold(k)}>
      <Icon name={fold.has(k) ? 'chevron-right' : 'chevron-down'} size={14} />{label}{extra && fold.has(k) && <span className="byk-count">{extra}</span>}
    </button>
  );
  const setGrouped = (v: boolean) => { setGroupedState(v); try { localStorage.setItem(GROUPED_KEY, v ? '1' : '0'); } catch { /* stockage indisponible */ } };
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
  const habits = useHabits();
  const trackLogs = useTrackLogs();
  const trackPending = useMemo(() => {
    const ids = new Set(lists.filter((l) => !l.archived).map((l) => l.id));
    const logs = logMap(trackLogs);
    return trackItems(habits, tasks, ids, today).filter((i) => dayState(i, today, today, logs) === 'pending').length;
  }, [habits, trackLogs, tasks, lists, today]);
  const reviewDue = knowledge.filter((k) => !k.archived && isDue(k.review, today)).length;
  const liveIds = new Set(lists.filter((l) => !l.archived).map((l) => l.id));
  const live = tasks.filter(isLive);
  const reportedToday = new Set(days.filter((e) => e.date === today && e.decision === 'reported').map((e) => e.taskId));
  const todo = (k: Exclude<SmartKey, 'myday'>) => filterSmart(k, tasks, SYSTEM_LIST_ID, liveIds, today).filter((t) => t.status === 'todo').length;
  const counts: Record<SmartKey, number> = {
    myday: myDayTasks(tasks, days, today, liveIds).filter((t) => t.status === 'todo' && !reportedToday.has(t.id)).length,
    important: todo('important'), planned: todo('planned'), overdue: todo('overdue'), recurring: todo('recurring'),
    all: todo('all'), completed: 0, tasks: todo('tasks'),
  };
  const openCount = (id: string) => live.filter((t) => t.listId === id && t.status === 'todo').length;
  const userLists = lists.filter((l) => l.id !== SYSTEM_LIST_ID && !l.system);
  const active = userLists.filter((l) => !l.archived);
  const archived = userLists.filter((l) => l.archived);
  const liveGroups = groups.filter((g) => !g.archived);
  const anyOpen = liveGroups.some((g) => !isCollapsed(g));
  const foldAll = (collapsed: boolean) => { for (const g of liveGroups) if (isCollapsed(g) !== collapsed) setCollapsed(g.id, collapsed); };

  const listLink = (l: TaskList) => (
    <li key={l.id} className="byk-nav__row">
      <NavLink to={viewPath.list(l.id)} className={`byk-nav__item byk-nav__item--list byk-tab byk-accent--${l.color || 'none'}`}>
        <span className="byk-nav__ico" aria-hidden>{l.icon || <Icon name="list" size={18} />}</span>
        <span className="byk-nav__label">{l.title}</span>
        {openCount(l.id) > 0 && <span className="byk-count">{openCount(l.id)}</span>}
      </NavLink>
      <Menu label={`Options de la liste ${l.title}`} items={listMenu(l, setDialog, nav)} className="byk-nav__more" />
    </li>
  );

  const MEMORY: { to: string; label: string; icon: IconName; tone: string; badge?: number; title: string; match?: string[] }[] = [
    { to: '/objectifs', label: 'Objectifs', icon: 'target', tone: 'lavande', title: goalsCount ? `Objectifs · ${goalsCount} en cours` : 'Objectifs' },
    { to: '/ressources', label: 'Ressources', icon: 'wallet', tone: 'lin', badge: renewSoon, title: renewSoon ? `Ressources · ${renewSoon} renouvellement(s) dans les 7 jours` : resCount ? `Ressources · ${resCount}` : 'Ressources' },
    { to: '/coffre', label: 'Coffre', icon: 'vault', tone: 'graphite', title: 'Coffre : pièces d’identité, papiers, factures' },
    { to: '/savoirs', label: 'Savoirs', icon: 'savoirs', tone: 'sauge', badge: reviewDue, title: knowledgeCount ? `${knowledgeCount} fiche(s), ${reviewDue} révision(s) due(s)` : 'Savoirs' },
    { to: '/tracker', label: 'Habitudes', icon: 'tracker', tone: 'ciel', badge: trackPending, title: `${trackPending} habitude(s) à pointer aujourd'hui` },
    { to: '/journaux', label: 'Journaux', icon: 'journal', tone: 'rose', title: 'Journaux' },
  ];

  return (
    <nav ref={ref} className="byk-sidebar" aria-label="Navigation principale">
      <div className="byk-sidebar__brand">
        <span className="byk-brand"><BrandLogo variant="full" height={28} className="byk-brand__logo" title="B.I.KUGAN" /></span>
        {onClose && <IconButton icon="close" label="Fermer la navigation" onClick={onClose} className="byk-sidebar__close" />}
      </div>

      <NavLink to="/tableau-de-bord" className="byk-dashlink"><Icon name="dashboard" size={18} /><span>Tableau de bord</span></NavLink>

      {foldHead('views', 'byk-nav-views', 'Tâches')}
      <ul className={`byk-tiles ${fold.has('views') ? 'is-folded' : ''}`} aria-labelledby="byk-nav-views">
        {SMART.map((s) => (
          <li key={s.key}>
            <NavLink end to={viewPath[s.key]} className={`byk-tile byk-tone--${s.tone}`} title={s.label} aria-label={fold.has('views') ? `${s.label}${counts[s.key] ? ` (${counts[s.key]})` : ''}` : undefined}>
              <span className="byk-tile__ico" aria-hidden><Icon name={s.icon} size={16} /></span>
              <span className="byk-tile__label">{s.label}</span>
              {counts[s.key] > 0 && <span className={`byk-tile__count ${s.key === 'overdue' ? 'is-late' : ''}`}>{counts[s.key]}</span>}
            </NavLink>
          </li>
        ))}
      </ul>

      {foldHead('memory', 'byk-nav-memory', 'Mémoire')}
      <ul className={`byk-tools ${fold.has('memory') ? 'is-folded' : ''}`} aria-labelledby="byk-nav-memory">
        {MEMORY.map((m) => (
          <li key={m.to}>
            <NavLink to={m.to} className={`byk-tool byk-tone--${m.tone}`} title={m.title} aria-label={fold.has('memory') ? m.label : undefined}>
              <span className="byk-tool__ico" aria-hidden><Icon name={m.icon} size={17} />{!!m.badge && <span className="byk-mod__badge">{m.badge > 9 ? '9+' : m.badge}</span>}</span>
              <span className="byk-tool__label">{m.label}{!!m.badge && <span className="byk-sr"> ({m.title})</span>}</span>
            </NavLink>
          </li>
        ))}
      </ul>

      <div className="byk-listhead">
        {foldHead('lists', 'byk-nav-lists', 'Mes listes', String(active.length))}
        <span className="byk-listhead__tools">
          {liveGroups.length > 0 && (
            <button type="button" className="byk-iconbtn byk-miniBtn" aria-pressed={grouped} aria-label={grouped ? 'Dégrouper les listes' : 'Grouper les listes'} title={grouped ? 'Dégrouper : une seule liste continue' : 'Grouper : afficher les groupes'} onClick={() => setGrouped(!grouped)}>
              <Icon name="layers" size={16} />
            </button>
          )}
          {grouped && liveGroups.length > 0 && (
            <button type="button" className="byk-iconbtn byk-miniBtn" aria-label={anyOpen ? 'Replier tous les groupes' : 'Déplier tous les groupes'} title={anyOpen ? 'Tout replier' : 'Tout déplier'} onClick={() => foldAll(anyOpen)}>
              <Icon name={anyOpen ? 'fold' : 'unfold'} size={16} />
            </button>
          )}
          <Menu label="Nouveau…" icon="plus" className="byk-miniBtn" items={[
            { label: 'Nouvelle liste', icon: 'list', onSelect: () => setDialog({ kind: 'new-list', groupId: null }) },
            { label: 'Nouveau groupe de listes', icon: 'layers', onSelect: () => setDialog({ kind: 'new-group' }) },
          ]} />
        </span>
      </div>

      <div className="byk-sidebar__lists" hidden={fold.has('lists')}>
        {grouped ? (
          <>
            <ul className="byk-nav">{active.filter((l) => !l.groupId || !liveGroups.some((g) => g.id === l.groupId)).map(listLink)}</ul>
            {liveGroups.map((g) => {
              const inGroup = active.filter((l) => l.groupId === g.id);
              const n = inGroup.reduce((a, l) => a + openCount(l.id), 0);
              return (
                <section key={g.id} className="byk-group">
                  <div className="byk-group__head">
                    <button type="button" className="byk-group__toggle" aria-expanded={!isCollapsed(g)} onClick={() => setCollapsed(g.id, !isCollapsed(g))}>
                      <Icon name={isCollapsed(g) ? 'chevron-right' : 'chevron-down'} size={16} /><span className="byk-group__title">{g.title}</span>
                      <span className="byk-count" title={`${inGroup.length} liste(s), ${n} tâche(s) à faire`}>{inGroup.length}</span>
                    </button>
                    <Menu label={`Options du groupe ${g.title}`} className="byk-nav__more" items={[
                      { label: 'Nouvelle liste dans ce groupe', icon: 'plus', onSelect: () => setDialog({ kind: 'new-list', groupId: g.id }) },
                      { label: 'Renommer le groupe', icon: 'edit', onSelect: () => setDialog({ kind: 'edit-group', group: g }) },
                      { label: 'Dissoudre le groupe…', icon: 'trash', danger: true, onSelect: () => setDialog({ kind: 'delete-group', group: g }) },
                    ]} />
                  </div>
                  {!isCollapsed(g) && <ul className="byk-nav byk-nav--nested">{inGroup.map(listLink)}{inGroup.length === 0 && <li className="byk-muted byk-group__empty">Groupe vide</li>}</ul>}
                </section>
              );
            })}
          </>
        ) : (
          <ul className="byk-nav">{[...active].sort((a, b) => a.title.localeCompare(b.title, 'fr')).map(listLink)}</ul>
        )}
        {active.length === 0 && <p className="byk-muted byk-group__empty">Aucune liste pour l'instant.</p>}
        {archived.length > 0 && (
          <section className="byk-group">
            <button type="button" className="byk-group__toggle" aria-expanded={showArchived} onClick={() => setShowArchived((s) => !s)}>
              <Icon name={showArchived ? 'chevron-down' : 'chevron-right'} size={16} /><span className="byk-group__title">Listes archivées</span><span className="byk-count">{archived.length}</span>
            </button>
            {showArchived && <ul className="byk-nav byk-nav--nested">{archived.map(listLink)}</ul>}
          </section>
        )}
        <button type="button" className="byk-newlist" onClick={() => setDialog({ kind: 'new-list', groupId: null })}><Icon name="plus" size={16} />Nouvelle liste</button>
      </div>

      <ul className="byk-sidebar__foot">
        <li><NavLink to="/profil" className="byk-footlink" title="Profil : mes ressources personnelles"><Icon name="user" size={18} /><span>Profil</span></NavLink></li>
        <li><NavLink to="/corbeille" className="byk-footlink" title="Corbeille"><Icon name="trash" size={18} /><span>Corbeille</span></NavLink></li>
        <li><NavLink to="/parametres" className={({ isActive }) => `byk-footlink ${isActive && !onAbout ? 'active' : ''}`} title="Paramètres"><Icon name="settings" size={18} /><span>Paramètres</span></NavLink></li>
        <li><NavLink to="/parametres#a-propos" className={({ isActive }) => `byk-footlink ${isActive && onAbout ? 'active' : ''}`} title="À propos, version et crédits"><Icon name="info" size={18} /><span>À propos</span></NavLink></li>
        {onClose && fs.supported && <li><button type="button" className="byk-footlink" onClick={() => { fs.toggle(); onClose(); }}><Icon name={fs.on ? 'shrink' : 'expand'} size={18} /><span>{fs.on ? 'Réduire' : 'Plein écran'}</span></button></li>}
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
      const body = t.dueDate ? `Échéance : ${t.dueDate}` : 'Rappel B.I.KUGAN';
      navigator.serviceWorker?.getRegistration().then((reg) => {
        if (reg) return reg.showNotification(t.title, { body, tag: `r-${t.id}`, data: { url: `/?t=${t.id}` }, icon: '/icons/icon-192.png' });
        new Notification(t.title, { body, tag: `r-${t.id}` });
      }).catch(() => undefined);
    }
  }, [now, tasks, settings.deviceNotifications, settings.notify.reminders]);
}
