import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import * as A from '../data/actions';
import { addKLink, removeKLink, deleteAttachment } from '../data/atlas';
import { setListGoal } from '../data/goals';
import { useDays, useNotes } from '../data/hooks';
import { useJournals } from '../data/journals';
import * as P from '../data/projects';
import { useHabits } from '../data/tracker';
import type { Attachment, FinMove, FinMoveKind, Project, ProjectDomain, ProjectPerson, Task } from '../data/types';
import { useKnowledge } from '../data/useAtlas';
import { useGoals } from '../data/useGoals';
import { useVault, vaultKind } from '../data/vault';
import { longDay, relDay } from '../domain/dates';
import { DOMAIN_STATE_LABEL, domainHint, followUpsDue, isWorked, nextAction, PROJECT_STATUSES, projectAttention, projectBudget, projectGoalId, projectProgress, projectSubscriptions, PSTATUS_LABEL, resourceShare } from '../domain/projects';
import { CURRENCIES, fmtMoney, fmtPrice, KIND_LABEL, MAIN_CURRENCY, safeUrl } from '../domain/resources';
import { myDayEntries, sortTasks } from '../domain/views';
import { MoveDialog, num } from '../ui/FinForm';
import { Measure } from '../ui/Measure';
import { useOpenTask, viewPath } from '../ui/nav';
import { AutoField, Dialog, EmptyState, Icon, IconButton, Menu, toast, type IconName, type MenuItem } from '../ui/primitives';
import { DeleteProjectDialog, fail, followedUp, followTask, ProjectDialog, RoleDialog } from '../ui/ProjectDialogs';
import { budgetText, Initials, Progress, ProjectIcon, tickNext, useProjectData, type ProjectData } from '../ui/ProjectParts';
import { QuickAdd } from '../ui/QuickAdd';
import { ResourceDialog } from '../ui/ResourceDialog';
import { ResourceLogo } from '../ui/ResourceParts';
import { FileThumb } from '../ui/TaskAttachments';
import { TaskRow } from '../ui/TaskRow';

type Tab = 'vue' | 'taches' | 'ressources' | 'budget' | 'personnes' | 'domaines' | 'liens';
const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'vue', label: 'Vue 360', icon: 'eye' }, { key: 'taches', label: 'Tâches', icon: 'check' }, { key: 'ressources', label: 'Ressources', icon: 'box' }, { key: 'budget', label: 'Budget', icon: 'coins' },
  { key: 'personnes', label: 'Personnes', icon: 'user' }, { key: 'domaines', label: 'Domaines', icon: 'layers' }, { key: 'liens', label: 'Liens', icon: 'link' },
];
interface Ctx { p: Project; d: ProjectData; go: (t: Tab) => void }

export function ProjectView() {
  const { id } = useParams();
  const p = P.useProject(id);
  const nav = useNavigate();
  if (p === undefined) return <div className="byk-view"><div className="byk-page byk-muted">Chargement…</div></div>;
  if (p === null) return <div className="byk-view"><div className="byk-page"><EmptyState title="Projet introuvable"><button type="button" className="byk-link" onClick={() => nav('/projets')}>Retour aux projets</button></EmptyState></div></div>;
  return <ProjectSheet key={p.id} p={p} />;
}

function ProjectSheet({ p }: { p: Project }) {
  const d = useProjectData();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.key === params.get('onglet'))?.key ?? 'vue';
  const go = (t: Tab) => setParams((x) => { const n = new URLSearchParams(x); if (t === 'vue') n.delete('onglet'); else n.set('onglet', t); return n; }, { replace: true });
  const [dlg, setDlg] = useState<null | 'edit' | 'delete'>(null);
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => { const b = bar.current, on = b?.querySelector<HTMLElement>('.is-on'); if (b && on) b.scrollLeft = on.offsetLeft - b.offsetLeft - (b.clientWidth - on.clientWidth) / 2; }, [tab]);
  const ctx: Ctx = { p, d, go };
  const menu: (MenuItem | false)[] = [
    { label: 'Modifier (nom, dates, couleur)…', icon: 'edit', onSelect: () => setDlg('edit') },
    !!p.listId && { label: 'Ouvrir sa liste de tâches', icon: 'list', onSelect: () => nav(viewPath.list(p.listId!)) },
    { label: p.archived ? 'Désarchiver' : 'Archiver', icon: 'archive', onSelect: () => void P.archiveProject(p.id, !p.archived).then(() => toast(p.archived ? 'Projet restauré, avec sa liste.' : 'Projet archivé, avec sa liste. Rien n’est supprimé.'), fail) },
    { label: 'Supprimer…', icon: 'trash', danger: true, onSelect: () => setDlg('delete') },
  ];
  return (
    <div className="byk-view">
      <header className="byk-viewhead byk-pjhead">
        <div className="byk-viewhead__row">
          <IconButton icon="arrow-left" label="Retour aux projets" onClick={() => nav('/projets')} />
          <ProjectIcon p={p} size={44} />
          <div className="byk-pjhead__main">
            <AutoField value={p.title} label="Nom du projet" className="byk-ktitle byk-hand" multiline rows={1} onSave={(v) => v.trim() && void P.restyleProject(p.id, { title: v }).catch(fail)} />
            <p className="byk-viewhead__date">
              <label className="byk-hpick"><span className="byk-sr">État du projet</span>
                <select className="byk-hpick__select" value={p.status} onChange={(e) => void P.setProjectStatus(p.id, e.target.value as Project['status'], d.today).catch(fail)}>{PROJECT_STATUSES.map((s) => <option key={s} value={s}>{PSTATUS_LABEL[s]}</option>)}</select></label>
              {p.deadline && <span className={p.status !== 'done' && p.deadline < d.today ? 'byk-late' : ''}>Échéance {relDay(p.deadline, d.today).toLowerCase()}</span>}
              {p.archived && <span className="byk-tag">archivé</span>}
            </p>
          </div>
          <div className="byk-viewhead__tools"><Menu label="Options du projet" items={menu} /></div>
        </div>
      </header>
      <div className="byk-page">
        <div className="byk-segtabs byk-pjtabs" role="tablist" aria-label="Rubriques du projet" ref={bar}>
          {TABS.map((t) => <button key={t.key} type="button" role="tab" id={`pjt-${t.key}`} aria-selected={tab === t.key} aria-controls="pj-panel" className={`byk-segtabs__btn ${tab === t.key ? 'is-on' : ''}`} onClick={() => go(t.key)}><Icon name={t.icon} size={16} />{t.label}</button>)}
        </div>
        <div id="pj-panel" role="tabpanel" aria-labelledby={`pjt-${tab}`}>
          {tab === 'vue' ? <Overview {...ctx} /> : tab === 'taches' ? <Tasks {...ctx} /> : tab === 'ressources' ? <Resources {...ctx} /> : tab === 'budget' ? <Budget {...ctx} />
            : tab === 'personnes' ? <People {...ctx} /> : tab === 'domaines' ? <Domains {...ctx} /> : <Links {...ctx} />}
        </div>
      </div>
      {dlg === 'edit' && <ProjectDialog project={p} onClose={() => setDlg(null)} />}
      {dlg === 'delete' && <DeleteProjectDialog p={p} onClose={() => setDlg(null)} onDone={() => nav('/projets', { replace: true })} />}
    </div>
  );
}

// ---------- Vue 360 ----------

function Tile({ icon, label, onClick, children, alert }: { icon: IconName; label: string; onClick: () => void; children: ReactNode; alert?: boolean }) {
  return (
    <li><button type="button" className={`byk-pjtile ${alert ? 'is-alert' : ''}`} onClick={onClick}>
      <span className="byk-pjtile__lbl"><Icon name={icon} size={16} />{label}<Icon name="chevron-right" size={14} className="byk-pjtile__go" /></span>
      <span className="byk-pjtile__body">{children}</span>
    </button></li>
  );
}

function Overview({ p, d, go }: Ctx) {
  const { open } = useOpenTask();
  const goals = useGoals();
  const knowledge = useKnowledge();
  const next = nextAction(p, d.tasks);
  const marks = projectAttention(p, d.tasks, d.people, d.moves, d.today);
  const lines = projectBudget(p, d.moves);
  const subs = projectSubscriptions(p, d.projects, d.resources);
  const res = p.resources.map((r) => d.resources.find((x) => x.id === r.id)).filter((r) => !!r);
  const who = p.people.map((x) => d.people.find((y) => y.id === x.personId)).filter((x) => !!x);
  const goal = goals.find((g) => g.id === projectGoalId(p, d.lists));
  const doms = p.domains.filter((x) => !x.hidden);
  const kn = knowledge.filter((k) => k.links?.some((l) => l.kind === 'project' && l.id === p.id)).length;
  const links = kn + p.journalIds.length + p.habitIds.length + p.vaultIds.length;
  const save = (k: 'purpose' | 'outcome' | 'risks') => (v: string) => void P.updateProject(p.id, { [k]: v }).catch(fail);
  return (
    <>
      {marks.length > 0 && <p className="byk-pjmarks is-block" role="status">{marks.map((a) => <span key={a.kind} className={a.severe ? 'is-severe' : ''}><Icon name={a.severe ? 'warning' : a.kind === 'next' ? 'info' : 'clock'} size={16} />{a.text}</span>)}</p>}
      <section className="byk-pjfocus" aria-label="Prochaine action">
        <small>Prochaine action{next && !next.chosen ? ' (proposée)' : ''}</small>
        {next ? (
          <div className="byk-pjnext">
            <button type="button" className="byk-check" role="checkbox" aria-checked={false} aria-label={`Terminer « ${next.task.title} »`} onClick={() => void tickNext(next.task.id, d.today).catch(fail)}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><circle cx="12" cy="12" r="9.2" /><path d="M7.6 12.4l3 3 5.8-6.4" /></svg></button>
            <button type="button" className="byk-pjnext__txt" onClick={() => open(next.task.id)}><span>{next.task.title}</span>{next.task.dueDate && <small className={next.task.dueDate < d.today ? 'byk-late' : ''}>{relDay(next.task.dueDate, d.today)}</small>}</button>
          </div>
        ) : p.listId && d.lists.some((l) => l.id === p.listId) ? <QuickAdd opts={{ listId: p.listId }} placeholder={isWorked(p) ? 'Quelle est la prochaine action ?' : 'Ajouter une tâche'} /> : <NoList p={p} />}
      </section>
      <ul className="byk-pjtiles">
        <Tile icon="check" label="Tâches" onClick={() => go('taches')}><Progress p={projectProgress(p, d.tasks, d.today)} /></Tile>
        <Tile icon="coins" label="Budget" onClick={() => go('budget')} alert={lines.some((l) => l.left !== null && l.left < 0)}>
          {lines.length ? lines.map((l) => <span key={l.currency}>{budgetText(l)}{l.left !== null && <small>{l.left < 0 ? `Dépassé de ${fmtMoney(-l.left, l.currency)}` : `Reste ${fmtMoney(l.left, l.currency)}`}</small>}</span>) : <em>À définir</em>}
          {subs.length > 0 && <small>+ {subs.map((m) => fmtMoney(m.amount, m.currency)).join(' · ')} d'abonnements par mois</small>}
        </Tile>
        <Tile icon="box" label="Ressources" onClick={() => go('ressources')}>{res.length ? <span className="byk-pjrow">{res.slice(0, 5).map((r) => <ResourceLogo key={r.id} r={r} size={28} />)}{res.length > 5 && <small>+{res.length - 5}</small>}</span> : <em>Aucune</em>}</Tile>
        <Tile icon="user" label="Personnes" onClick={() => go('personnes')} alert={followUpsDue(p, d.today).length > 0}>{who.length ? <><span className="byk-pjrow">{who.slice(0, 5).map((x) => <Initials key={x.id} name={x.name} />)}{who.length > 5 && <small>+{who.length - 5}</small>}</span>{followUpsDue(p, d.today).length > 0 && <small>{followUpsDue(p, d.today).length} à relancer</small>}</> : <em>Aucune</em>}</Tile>
        <Tile icon="layers" label="Domaines" onClick={() => go('domaines')}>{doms.length ? <><span>{doms.filter((x) => x.state === 'done').length} prêt{doms.filter((x) => x.state === 'done').length > 1 ? 's' : ''} sur {doms.length}</span><span className="byk-pjdots" aria-hidden>{doms.map((x) => <i key={x.id} className={`is-${x.state}`} />)}</span></> : <em>Aucun</em>}</Tile>
        <Tile icon="link" label="Liens" onClick={() => go('liens')}>{goal && <span>Objectif : {goal.title}</span>}{links > 0 ? <small>{links} élément{links > 1 ? 's' : ''} relié{links > 1 ? 's' : ''}</small> : !goal && <em>Aucun</em>}</Tile>
      </ul>
      <section className="byk-sheet" aria-labelledby="pj-canvas">
        <h2 id="pj-canvas" className="byk-hand byk-sheet__title">Le projet en une page</h2>
        {([['purpose', 'But', 'Pourquoi ce projet ? Que doit-il changer ?'], ['outcome', 'Résultat attendu', 'À quoi sauras-tu que c’est réussi ?'], ['risks', 'Risques', 'Qu’est-ce qui peut le bloquer ?']] as const).map(([k, label, ph]) => (
          <div key={k} className="byk-field"><span className="byk-field__label">{label}</span><AutoField multiline rows={2} value={p[k]} label={label} placeholder={ph} onSave={save(k)} /></div>
        ))}
        <p className="byk-hint">{p.start ? `Début : ${longDay(p.start).toLowerCase()}. ` : ''}{p.reviewedAt ? `Dernière revue : ${relDay(p.reviewedAt, d.today).toLowerCase()}.` : 'Pas encore passé en revue.'}</p>
      </section>
    </>
  );
}

function NoList({ p }: { p: Project }) {
  return <p>Sa liste de tâches a été supprimée. <button type="button" className="byk-btn" onClick={() => void P.giveList(p.id).catch(fail)}><Icon name="plus" size={18} />Créer une liste</button></p>;
}

// ---------- Tâches ----------

function Tasks({ p, d }: Ctx) {
  const { open } = useOpenTask();
  const days = useDays();
  const notes = useNotes();
  const [showDone, setShowDone] = useState(false);
  if (!p.listId || !d.lists.some((l) => l.id === p.listId)) return <section className="byk-sheet"><NoList p={p} /></section>;
  const mine = d.tasks.filter((t) => t.listId === p.listId && !t.deletedAt && t.status !== 'archived');
  const todo = sortTasks(mine.filter((t) => t.status === 'todo'), 'due');
  const done = mine.filter((t) => t.status !== 'todo').sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt));
  const next = nextAction(p, d.tasks);
  const inDay = new Set(myDayEntries(days, d.today).map((e) => e.taskId));
  const count = new Map<string, number>();
  for (const n of notes) if (!n.archived) count.set(n.taskId, (count.get(n.taskId) ?? 0) + 1);
  const menu = (t: Task): (MenuItem | false)[] => [
    t.status === 'todo' && (next?.chosen && next.task.id === t.id
      ? { label: 'Ne plus en faire la prochaine action', icon: 'play', onSelect: () => void P.updateProject(p.id, { nextTaskId: null }).catch(fail) }
      : { label: 'En faire la prochaine action', icon: 'play', onSelect: () => void P.updateProject(p.id, { nextTaskId: t.id }).then(() => toast('Prochaine action choisie.'), fail) }),
    inDay.has(t.id)
      ? { label: 'Retirer de Ma journée', icon: 'sun', onSelect: () => void A.removeFromMyDay(t.id, d.today) }
      : { label: 'Ajouter à Ma journée', icon: 'sun', onSelect: () => void A.addToMyDay([t.id], d.today).then(() => toast('Ajoutée à Ma journée.')) },
    { label: 'Planifier et détailler', icon: 'calendar', onSelect: () => open(t.id) },
    { label: 'Mettre à la corbeille', icon: 'trash', danger: true, onSelect: () => void A.trashTask(t.id).then(() => toast('Tâche mise à la corbeille.', [{ label: 'Annuler', run: () => void A.restoreTask(t.id) }])) },
  ];
  const row = (t: Task) => <TaskRow key={t.id} task={t} ctx={{ today: d.today, onOpen: (id) => open(id), notesCount: count.get(t.id), listName: next?.task.id === t.id ? 'Prochaine action' : undefined, inMyDay: inDay.has(t.id), menu: menu(t) }} />;
  return (
    <section className="byk-sheet" aria-labelledby="pj-tasks">
      <h2 id="pj-tasks" className="byk-hand byk-sheet__title">Tâches</h2>
      <Progress p={projectProgress(p, d.tasks, d.today)} />
      <QuickAdd opts={{ listId: p.listId }} placeholder="Ajouter une tâche au projet" />
      {!todo.length && <p className="byk-muted">{done.length ? 'Toutes les tâches sont terminées.' : 'Écris la première action : un verbe et un résultat.'}</p>}
      <ul className="byk-tasks">{todo.map(row)}</ul>
      {done.length > 0 && <><button type="button" className="byk-link" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>{showDone ? 'Masquer' : 'Afficher'} les tâches terminées ({done.length})</button>{showDone && <ul className="byk-tasks">{done.map(row)}</ul>}</>}
      <MoveIn p={p} d={d} />
    </section>
  );
}

/** Rapatrie une tâche déjà écrite ailleurs (elle change de liste, sans copie). */
function MoveIn({ p, d }: { p: Project; d: ProjectData }) {
  const lists = new Map(d.lists.filter((l) => !l.archived).map((l) => [l.id, l.title]));
  const others = d.tasks.filter((t) => t.status === 'todo' && !t.deletedAt && !t.recurrence && t.listId !== p.listId && lists.has(t.listId)).sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  if (!others.length) return null;
  return (
    <select className="byk-input" aria-label="Déplacer une tâche existante dans le projet" value="" onChange={(e) => {
      const t = others.find((x) => x.id === e.target.value);
      if (t) void A.moveTask(t.id, p.listId!).then(() => toast(`« ${t.title} » est maintenant dans le projet.`, [{ label: 'Annuler', run: () => void A.moveTask(t.id, t.listId) }]));
    }}>
      <option value="">Déplacer une tâche existante…</option>
      {others.map((t) => <option key={t.id} value={t.id}>{t.title} · {lists.get(t.listId)}</option>)}
    </select>
  );
}

// ---------- Ressources ----------

function Resources({ p, d }: Ctx) {
  const nav = useNavigate();
  const [creating, setCreating] = useState(false);
  const rows = p.resources.map((x) => ({ x, r: d.resources.find((r) => r.id === x.id) })).filter((y) => !!y.r);
  const free = d.resources.filter((r) => !r.archived && !p.resources.some((x) => x.id === r.id)).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const subs = projectSubscriptions(p, d.projects, d.resources);
  return (
    <section className="byk-sheet" aria-labelledby="pj-res">
      <div className="byk-sheet__head"><h2 id="pj-res" className="byk-hand byk-sheet__title">Ressources{rows.length ? ` (${rows.length})` : ''}</h2>
        <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setCreating(true)}><Icon name="plus" size={18} />Nouvelle</button></div>
      {!rows.length && <p className="byk-muted">Outils, comptes et abonnements utilisés ici : ChatGPT, Canva, hébergeur…</p>}
      <ul className="byk-plain">{rows.map(({ x, r }) => {
        const s = resourceShare(p, x.id, d.projects);
        return (
          <li key={x.id} className="byk-pjres">
            <div className="byk-history__row">
              <button type="button" className="byk-result" onClick={() => nav(`/ressources/${x.id}`)}>
                <ResourceLogo r={r!} size={36} />
                <span className="byk-result__body"><span className="byk-result__title">{r!.name}</span><span className="byk-result__origin">{KIND_LABEL[r!.kind]}{r!.sub ? ` · ${fmtPrice(r!.sub)}` : ''}{r!.archived ? ' · archivée' : ''}</span></span>
              </button>
              <IconButton icon="close" label={`Retirer ${r!.name} du projet`} onClick={() => void P.removeProjectResource(p.id, x.id).then(() => toast(`${r!.name} retirée du projet. Sa fiche est conservée.`, [{ label: 'Annuler', run: () => void P.addProjectResource(p.id, x.id) }]), fail)} />
            </div>
            {r!.sub && s.users > 0 && <Share p={p} id={x.id} name={r!.name} pct={s.pct} fixed={s.fixed} users={s.users} />}
          </li>
        );
      })}</ul>
      {free.length > 0 && (
        <select className="byk-input" aria-label="Ajouter une ressource au projet" value="" onChange={(e) => e.target.value && void P.addProjectResource(p.id, e.target.value).catch(fail)}>
          <option value="">Choisir dans mes ressources…</option>
          {free.map((r) => <option key={r.id} value={r.id}>{r.name} · {KIND_LABEL[r.kind].toLowerCase()}</option>)}
        </select>
      )}
      {subs.length > 0 && <p className="byk-pjsum">Abonnements du projet : <strong>{subs.map((m) => fmtMoney(m.amount, m.currency)).join(' · ')}</strong> par mois (estimation)</p>}
      {creating && <ResourceDialog onClose={() => setCreating(false)} onSaved={(r) => void P.addProjectResource(p.id, r.id).catch(fail)} />}
    </section>
  );
}

/** Part du coût : égale entre les projets, ou corrigée à la main. */
function Share({ p, id, name, pct, fixed, users }: { p: Project; id: string; name: string; pct: number; fixed: boolean; users: number }) {
  const shown = String(Math.round(pct * 10) / 10).replace('.', ',');
  const save = (raw: string) => { const n = num(raw); if (!raw.trim()) void P.setShare(p.id, id, null).catch(fail); else void P.setShare(p.id, id, n).catch(fail); };
  return (
    <div className="byk-pjshare">
      <label>Part du projet <span><input key={shown} className="byk-input" inputMode="decimal" defaultValue={shown} aria-label={`Part de ${name} payée par ce projet, en %`} onBlur={(e) => { if (e.target.value !== shown) save(e.target.value); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /> %</span></label>
      <small>{fixed ? <>corrigée · <button type="button" className="byk-link" onClick={() => save('')}>parts égales</button></> : users > 1 ? `partagé à égalité entre ${users} projets` : 'seul projet à l’utiliser'}</small>
    </div>
  );
}

// ---------- Budget ----------

function Budget({ p, d }: Ctx) {
  const [move, setMove] = useState<FinMove | FinMoveKind | null>(null);
  const [plan, setPlan] = useState(false);
  const lines = projectBudget(p, d.moves);
  const subs = projectSubscriptions(p, d.projects, d.resources);
  const mine = d.moves.filter((m) => m.projectId === p.id);
  const free = d.moves.filter((m) => !m.projectId).slice(0, 60);
  return (
    <>
      <section className="byk-sheet" aria-labelledby="pj-budget">
        <div className="byk-sheet__head"><h2 id="pj-budget" className="byk-hand byk-sheet__title">Budget</h2><button type="button" className="byk-btn byk-btn--ghost" onClick={() => setPlan(true)}><Icon name="edit" size={18} />Prévu</button></div>
        {!lines.length && <p className="byk-muted">Fixe ce que tu veux investir, puis note les dépenses et les revenus du projet.</p>}
        {lines.map((l) => {
          const over = l.left !== null && l.left < 0;
          return (
            <div key={l.currency} className="byk-pjbudget">
              <dl>
                <div><dt>Prévu</dt><dd>{l.planned === null ? '—' : <Measure text={fmtMoney(l.planned, l.currency)} />}</dd></div>
                <div><dt>Investi</dt><dd><Measure text={fmtMoney(l.spent, l.currency)} /></dd></div>
                <div><dt>Revenus</dt><dd><Measure text={fmtMoney(l.income, l.currency)} /></dd></div>
                <div className={over ? 'is-over' : ''}><dt>{over ? 'Dépassement' : 'Reste'}</dt><dd>{l.left === null ? '—' : <Measure text={fmtMoney(Math.abs(l.left), l.currency)} />}</dd></div>
              </dl>
              {!!l.planned && <span className={`byk-pjprog__track ${over ? 'is-over' : ''}`} role="progressbar" aria-label={`Budget utilisé en ${l.currency}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round((l.spent / l.planned) * 100))}><i style={{ width: `${Math.min(100, (l.spent / l.planned) * 100)}%` }} /></span>}
            </div>
          );
        })}
        {lines.length > 1 && <p className="byk-hint">Une ligne par devise : elles ne sont jamais additionnées.</p>}
        {subs.length > 0 && <p className="byk-pjsum">Abonnements utilisés : <strong>{subs.map((m) => fmtMoney(m.amount, m.currency)).join(' · ')}</strong> par mois. Estimation à part, non comptée dans « Investi ».</p>}
        <div className="byk-inline byk-wrap">
          <button type="button" className="byk-btn byk-btn--accent" onClick={() => setMove('expense')}><Icon name="receipt" size={18} />Dépense</button>
          <button type="button" className="byk-btn" onClick={() => setMove('income')}><Icon name="download" size={18} />Revenu</button>
        </div>
      </section>
      <section className="byk-sheet" aria-labelledby="pj-moves">
        <h2 id="pj-moves" className="byk-hand byk-sheet__title">Opérations{mine.length ? ` (${mine.length})` : ''}</h2>
        {!mine.length && <p className="byk-muted">Aucune opération. Elles s'enregistrent aussi dans Finances.</p>}
        <ul className="byk-plain">{mine.map((m) => (
          <li key={m.id}><button type="button" className="byk-pjmove" onClick={() => setMove(m)}><span><strong>{m.label || m.category || (m.kind === 'income' ? 'Revenu' : 'Dépense')}</strong><small>{relDay(m.date, d.today)}{m.category && m.label ? ` · ${m.category}` : ''}</small></span><span className={m.kind === 'income' ? 'is-in' : ''}>{m.kind === 'income' ? '+' : '−'}{fmtMoney(m.amount, m.currency)}</span></button></li>
        ))}</ul>
        {free.length > 0 && (
          <select className="byk-input" aria-label="Rattacher une opération déjà saisie" value="" onChange={(e) => { const v = e.target.value; if (v) void import('../data/finance').then((F) => F.updateMove(v, { projectId: p.id })).then(() => toast('Opération rattachée au projet.'), fail); }}>
            <option value="">Rattacher une opération déjà saisie…</option>
            {free.map((m) => <option key={m.id} value={m.id}>{relDay(m.date, d.today)} · {m.label || m.category || (m.kind === 'income' ? 'Revenu' : 'Dépense')} · {fmtMoney(m.amount, m.currency)}</option>)}
          </select>
        )}
      </section>
      {move && <MoveDialog m={typeof move === 'string' ? null : move} kind={typeof move === 'string' ? move : move.kind} projectId={p.id} onClose={() => setMove(null)} />}
      {plan && <PlanDialog p={p} onClose={() => setPlan(false)} />}
    </>
  );
}

function PlanDialog({ p, onClose }: { p: Project; onClose: () => void }) {
  const [currency, setCurrency] = useState(p.budget[0]?.currency ?? MAIN_CURRENCY);
  const cur = p.budget.find((b) => b.currency === currency);
  const [amount, setAmount] = useState(cur ? String(cur.amount).replace('.', ',') : '');
  const [err, setErr] = useState('');
  const pick = (c: string) => { const b = p.budget.find((x) => x.currency === c); setCurrency(c); setAmount(b ? String(b.amount).replace('.', ',') : ''); };
  return (
    <Dialog title="Budget prévu" onClose={onClose} footer={<><button type="button" className="byk-btn" onClick={onClose}>Annuler</button><button type="submit" form="pj-plan" className="byk-btn byk-btn--accent">Enregistrer</button></>}>
      <form id="pj-plan" onSubmit={(e) => { e.preventDefault(); void P.setBudget(p.id, currency, amount.trim() ? num(amount) : null).then(onClose, (x: Error) => setErr(x.message)); }}>
        <div className="byk-row">
          <label className="byk-field byk-grow"><span className="byk-field__label">Montant</span><input className="byk-input" inputMode="decimal" autoFocus value={amount} onChange={(e) => { setErr(''); setAmount(e.target.value); }} /></label>
          <label className="byk-field"><span className="byk-field__label">Devise</span><select className="byk-input" value={currency} onChange={(e) => pick(e.target.value)}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</select></label>
        </div>
        <p className="byk-hint">Laisse vide pour retirer le budget dans cette devise.</p>
        {err && <p className="byk-field__error" role="alert">{err}</p>}
      </form>
    </Dialog>
  );
}

// ---------- Personnes ----------

function People({ p, d }: Ctx) {
  const [dlg, setDlg] = useState<ProjectPerson | 'new' | null>(null);
  const rows = p.people.map((x) => ({ x, who: d.people.find((y) => y.id === x.personId) })).filter((y) => !!y.who).sort((a, b) => (a.x.followUp ?? '9999').localeCompare(b.x.followUp ?? '9999'));
  return (
    <section className="byk-sheet" aria-labelledby="pj-people">
      <div className="byk-sheet__head"><h2 id="pj-people" className="byk-hand byk-sheet__title">Parties prenantes{rows.length ? ` (${rows.length})` : ''}</h2>
        <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setDlg('new')}><Icon name="plus" size={18} />Ajouter</button></div>
      {!rows.length && <p className="byk-muted">Associés, prestataires, clients : leur rôle, ce que tu attends d'eux et quand les relancer.</p>}
      <ul className="byk-plain">{rows.map(({ x, who }) => {
        const due = !!x.followUp && x.followUp <= d.today;
        return (
          <li key={x.personId} className="byk-pjperson">
            <Initials name={who!.name} size={40} />
            <div className="byk-pjperson__body">
              <strong>{who!.name}</strong>{x.role && <small>{x.role}</small>}
              {x.expects && <span>Attendu : {x.expects}</span>}
              {who!.contact && <small>{who!.contact}</small>}
              {x.followUp && <span className={`byk-pjperson__when ${due ? 'is-due' : ''}`}><Icon name="clock" size={14} />{due ? 'À relancer' : 'Relance'} {relDay(x.followUp, d.today).toLowerCase()}</span>}
              {due && <button type="button" className="byk-btn" onClick={() => void followedUp(p, x, d.today)}><Icon name="check" size={18} />Relance faite</button>}
            </div>
            <Menu label={`Actions pour ${who!.name}`} items={[
              { label: 'Modifier…', icon: 'edit', onSelect: () => setDlg(x) },
              { label: 'Créer une tâche de relance', icon: 'plus', onSelect: () => void followTask(p, who!.name, x) },
              { label: 'Retirer du projet', icon: 'close', onSelect: () => void P.removeRole(p.id, x.personId).then(() => toast(`${who!.name} reste dans ton carnet.`, [{ label: 'Annuler', run: () => void P.setRole(p.id, x) }]), fail) },
            ]} />
          </li>
        );
      })}</ul>
      {dlg && <RoleDialog p={p} x={dlg === 'new' ? undefined : dlg} people={d.people} today={d.today} onClose={() => setDlg(null)} />}
    </section>
  );
}

// ---------- Domaines ----------

function Domains({ p }: Ctx) {
  const files = P.useProjectFiles(p.id);
  const [label, setLabel] = useState('');
  const shown = p.domains.filter((x) => !x.hidden), hidden = p.domains.filter((x) => x.hidden);
  return (
    <>
      {shown.map((x) => <Domain key={x.id} p={p} x={x} files={files.filter((f) => f.domainId === x.id)} />)}
      <section className="byk-sheet" aria-label="Autres domaines">
        <form className="byk-inline" onSubmit={(e) => { e.preventDefault(); void P.addDomain(p.id, label).then(() => setLabel(''), fail); }}>
          <input className="byk-input" value={label} maxLength={60} placeholder="Autre domaine (ex. Vidéo)" aria-label="Nouveau domaine" onChange={(e) => setLabel(e.target.value)} />
          <button type="submit" className="byk-btn" disabled={!label.trim()}><Icon name="plus" size={18} />Ajouter</button>
        </form>
        {hidden.length > 0 && <div className="byk-pjhidden"><span className="byk-muted">Masqués :</span>{hidden.map((x) => <button key={x.id} type="button" className="byk-btn" onClick={() => void P.editDomain(p.id, x.id, () => ({ hidden: false })).catch(fail)}><Icon name="eye" size={16} />{x.label}</button>)}</div>}
      </section>
    </>
  );
}

function Domain({ p, x, files }: { p: Project; x: ProjectDomain; files: Attachment[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState<{ title: string; url: string } | null>(null);
  const n = files.length + x.links.length;
  const add = async (l: FileList | null) => { for (const f of Array.from(l ?? [])) { try { await P.addDomainFile(p.id, x.id, f); } catch (e) { fail(e); } } if (input.current) input.current.value = ''; };
  return (
    <details className="byk-sheet byk-details byk-pjdom" open={n > 0 || !!x.note}>
      <summary><span className="byk-pjdom__name"><strong>{x.label}</strong><small>{n || x.note ? [files.length && `${files.length} fichier${files.length > 1 ? 's' : ''}`, x.links.length && `${x.links.length} lien${x.links.length > 1 ? 's' : ''}`, x.note && 'note'].filter(Boolean).join(' · ') : domainHint(x.id)}</small></span><span className={`byk-pjdom__st is-${x.state}`}>{DOMAIN_STATE_LABEL[x.state]}</span></summary>
      <div className="byk-seg" role="radiogroup" aria-label={`Avancement : ${x.label}`}>{(['todo', 'doing', 'done'] as const).map((s) => <label key={s} className={`byk-seg__opt ${x.state === s ? 'is-on' : ''}`}><input type="radio" name={`dom-${x.id}`} checked={x.state === s} onChange={() => void P.editDomain(p.id, x.id, () => ({ state: s })).catch(fail)} />{DOMAIN_STATE_LABEL[s]}</label>)}</div>
      <AutoField multiline rows={2} value={x.note} label={`Note : ${x.label}`} placeholder="Décisions, idées, points à régler…" onSave={(v) => void P.editDomain(p.id, x.id, () => ({ note: v })).catch(fail)} />
      {files.length > 0 && <ul className="byk-plain byk-thumbs">{files.map((f) => <FileThumb key={f.id} file={f} onRemove={() => { if (confirm(`Supprimer « ${f.name} » ?`)) void deleteAttachment(f.id); }} />)}</ul>}
      {x.links.length > 0 && <ul className="byk-plain">{x.links.map((l) => (
        <li key={l.id} className="byk-history__row"><a className="byk-pjlink" href={safeUrl(l.url) ?? undefined} target="_blank" rel="noopener noreferrer"><Icon name="link" size={18} /><span>{l.title}<small>{safeUrl(l.url)?.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] ?? 'Adresse invalide'}</small></span></a>
          <IconButton icon="close" label={`Retirer le lien ${l.title}`} onClick={() => void P.editDomain(p.id, x.id, (y) => ({ links: y.links.filter((z) => z.id !== l.id) })).catch(fail)} /></li>
      ))}</ul>}
      {link ? (
        <form className="byk-pjlinkform" onSubmit={(e) => { e.preventDefault(); void P.addDomainLink(p.id, x.id, link.title, link.url).then(() => setLink(null), fail); }}>
          <input className="byk-input" autoFocus inputMode="url" value={link.url} placeholder="https://… (Drive, Canva)" aria-label="Adresse du lien" onChange={(e) => setLink({ ...link, url: e.target.value })} />
          <input className="byk-input" value={link.title} maxLength={80} placeholder="Nom (ex. Charte graphique)" aria-label="Nom du lien" onChange={(e) => setLink({ ...link, title: e.target.value })} />
          <span className="byk-inline"><button type="button" className="byk-btn" onClick={() => setLink(null)}>Annuler</button><button type="submit" className="byk-btn byk-btn--accent" disabled={!link.url.trim()}>Ajouter</button></span>
        </form>
      ) : (
        <div className="byk-inline byk-wrap">
          <button type="button" className="byk-btn" onClick={() => input.current?.click()}><Icon name="upload" size={18} />Fichier</button>
          <button type="button" className="byk-btn" onClick={() => setLink({ title: '', url: '' })}><Icon name="link" size={18} />Lien</button>
          <button type="button" className="byk-btn byk-btn--ghost" onClick={() => void P.editDomain(p.id, x.id, () => ({ hidden: true })).then(() => toast(`« ${x.label} » masqué. Son contenu est conservé.`, [{ label: 'Annuler', run: () => void P.editDomain(p.id, x.id, () => ({ hidden: false })) }]), fail)}><Icon name="eye-off" size={18} />Masquer</button>
        </div>
      )}
      <input ref={input} type="file" multiple hidden aria-label={`Ajouter des fichiers : ${x.label}`} onChange={(e) => void add(e.target.files)} />
    </details>
  );
}

// ---------- Liens ----------

interface Item { id: string; label: string; sub?: string; path: string }
function LinkGroup({ title, icon, hint, items, free, onAdd, onRemove, missing }: { title: string; icon: IconName; hint: string; items: Item[]; free: Item[]; onAdd: (id: string) => Promise<unknown>; onRemove: (id: string) => Promise<unknown>; missing?: string }) {
  const nav = useNavigate();
  return (
    <section className="byk-sheet" aria-label={title}>
      <h2 className="byk-hand byk-sheet__title">{title}{items.length ? ` (${items.length})` : ''}</h2>
      {!items.length && <p className="byk-muted">{hint}</p>}
      <ul className="byk-plain">{items.map((x) => (
        <li key={x.id} className="byk-history__row">
          <button type="button" className="byk-result" onClick={() => nav(x.path)}><Icon name={icon} size={20} /><span className="byk-result__body"><span className="byk-result__title">{x.label}</span>{x.sub && <span className="byk-result__origin">{x.sub}</span>}</span></button>
          <IconButton icon="close" label={`Détacher ${x.label}`} onClick={() => void onRemove(x.id).then(() => toast(`« ${x.label} » détaché. L’élément est conservé.`, [{ label: 'Annuler', run: () => void onAdd(x.id) }]), fail)} />
        </li>
      ))}</ul>
      {missing && <p className="byk-hint">{missing}</p>}
      {free.length > 0 && <select className="byk-input" aria-label={`Relier : ${title}`} value="" onChange={(e) => e.target.value && void onAdd(e.target.value).catch(fail)}><option value="">Relier…</option>{free.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>}
    </section>
  );
}

function Links({ p, d }: Ctx) {
  const nav = useNavigate();
  const goals = useGoals(), knowledge = useKnowledge(), journals = useJournals(), habits = useHabits(), vault = useVault();
  const goalId = projectGoalId(p, d.lists);
  const goal = goals.find((g) => g.id === goalId);
  const by = (a: Item, b: Item) => a.label.localeCompare(b.label, 'fr');
  const linked = (k: (typeof knowledge)[number]) => !!k.links?.some((l) => l.kind === 'project' && l.id === p.id);
  const kn = knowledge.map((k) => ({ id: k.id, label: k.title, sub: k.category || undefined, path: `/savoirs/${k.id}`, on: linked(k), off: k.archived })).sort(by);
  const jo = journals.map((x) => ({ id: x.id, label: x.title, path: `/journaux/${x.id}`, on: p.journalIds.includes(x.id), off: x.archived })).sort(by);
  const ha = habits.map((x) => ({ id: x.id, label: `${x.icon ? `${x.icon} ` : ''}${x.title}`, path: '/tracker', on: p.habitIds.includes(x.id), off: x.archived })).sort(by);
  const va = vault.map((x) => ({ id: x.id, label: x.title, sub: vaultKind(x.kind).label, path: `/coffre?doc=${x.id}`, on: p.vaultIds.includes(x.id), off: false })).sort(by);
  const lost = p.vaultIds.filter((v) => !vault.some((x) => x.id === v)).length;
  const split = <T extends { on: boolean; off: boolean }>(xs: T[]) => ({ items: xs.filter((x) => x.on), free: xs.filter((x) => !x.on && !x.off) });
  const hasList = !!p.listId && d.lists.some((l) => l.id === p.listId);
  return (
    <>
      <section className="byk-sheet" aria-labelledby="pj-goal">
        <h2 id="pj-goal" className="byk-hand byk-sheet__title">Objectif servi</h2>
        {goal && <button type="button" className="byk-result" onClick={() => nav(`/objectifs/${goal.id}`)}><Icon name="target" size={20} /><span className="byk-result__body"><span className="byk-result__title">{goal.title}</span><span className="byk-result__origin">Les tâches du projet comptent dans sa progression</span></span></button>}
        {hasList && <select className="byk-input" aria-label="Objectif servi par le projet" value={goalId ?? ''} onChange={(e) => void setListGoal(p.listId!, e.target.value || null).catch(fail)}><option value="">Aucun objectif</option>{goals.filter((g) => g.state !== 'archived' || g.id === goalId).map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}</select>}
      </section>
      <LinkGroup title="Savoirs" icon="savoirs" hint="Les fiches utiles à ce projet." {...split(kn)} onAdd={(id) => addKLink(id, { kind: 'project', id: p.id })} onRemove={(id) => removeKLink(id, { kind: 'project', id: p.id })} />
      <LinkGroup title="Journaux" icon="journal" hint="Un journal de bord pour noter l'avancée." {...split(jo)} onAdd={(id) => P.linkItem(p.id, 'journalIds', id)} onRemove={(id) => P.unlinkItem(p.id, 'journalIds', id)} />
      <LinkGroup title="Habitudes" icon="tracker" hint="Les routines qui font avancer le projet." {...split(ha)} onAdd={(id) => P.linkItem(p.id, 'habitIds', id)} onRemove={(id) => P.unlinkItem(p.id, 'habitIds', id)} />
      <LinkGroup title="Documents du Coffre" icon="vault" hint="Contrats et factures : ils restent dans le Coffre." {...split(va)} missing={lost ? `${lost} document${lost > 1 ? 's' : ''} absent${lost > 1 ? 's' : ''} du Coffre de cet appareil.` : undefined} onAdd={(id) => P.linkItem(p.id, 'vaultIds', id)} onRemove={(id) => P.unlinkItem(p.id, 'vaultIds', id)} />
    </>
  );
}
