import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { completeTask } from '../data/actions';
import { useFinMoves } from '../data/finance';
import { useLists, useTasks, useToday } from '../data/hooks';
import { addProjectResource, linkItem, removeProjectResource, unlinkItem, usePeople, useProjects, type LinkField } from '../data/projects';
import { useResources } from '../data/useResources';
import type { Goal, Project, ProjectStatus } from '../data/types';
import type { ActionProgress } from '../domain/goals';
import { relDay } from '../domain/dates';
import { goalProjects, nextAction, projectAttention, projectBudget, projectProgress, PSTATUS_LABEL, resourceShare, type BudgetLine } from '../domain/projects';
import { fmtMoney, initials } from '../domain/resources';
import { Icon, IconButton, toast } from './primitives';
import { ResourceLogo } from './ResourceParts';

/** Toutes les données utiles aux projets, lues dans les autres modules. */
export function useProjectData() {
  const projects = useProjects(), people = usePeople(), tasks = useTasks(), lists = useLists(), moves = useFinMoves(), resources = useResources(), today = useToday();
  return useMemo(() => ({ projects, people, tasks, lists, moves, resources, today }), [projects, people, tasks, lists, moves, resources, today]);
}
export type ProjectData = ReturnType<typeof useProjectData>;

export const PSTATUS_ICON: Record<ProjectStatus, 'ideas' | 'edit' | 'play' | 'pause' | 'check-double'> = { idea: 'ideas', prep: 'edit', active: 'play', paused: 'pause', done: 'check-double' };
export const StatusPill = ({ s }: { s: ProjectStatus }) => <span className={`byk-pjst is-${s}`}><Icon name={PSTATUS_ICON[s]} size={14} />{PSTATUS_LABEL[s]}</span>;
export const ProjectIcon = ({ p, size = 40 }: { p: Pick<Project, 'icon' | 'tone'>; size?: number }) => (
  <span className={`byk-pjico byk-tone--${p.tone || 'lavande'}`} style={{ width: size, height: size, fontSize: size * 0.5 }} aria-hidden>{p.icon || <Icon name="project" size={Math.round(size * 0.55)} />}</span>
);
export const Initials = ({ name, size = 32 }: { name: string; size?: number }) => <span className="byk-pjwho" style={{ width: size, height: size }} title={name}>{initials(name)}</span>;

export const progressText = (p: ActionProgress) => (p.kind === 'none' ? 'Aucune tâche' : `${Math.round(p.pct)} % · ${p.done}/${p.total} tâche${p.total > 1 ? 's' : ''}`);
export function Progress({ p, label = 'Avancement' }: { p: ActionProgress; label?: string }) {
  const v = p.kind === 'ok' ? p.pct : 0;
  return (
    <span className="byk-pjprog">
      <span className="byk-pjprog__track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)} aria-valuetext={progressText(p)}><i style={{ width: `${v}%` }} /></span>
      <span className="byk-pjprog__txt">{progressText(p)}</span>
    </span>
  );
}
export const budgetText = (l: BudgetLine) => (l.planned !== null ? `${fmtMoney(l.spent, l.currency)} sur ${fmtMoney(l.planned, l.currency)}` : l.spent || !l.income ? `${fmtMoney(l.spent, l.currency)} investis` : `${fmtMoney(l.income, l.currency)} de revenus`);

/** Coche la prochaine action sans quitter l'écran. */
export async function tickNext(taskId: string, today: string) {
  await completeTask(taskId, today);
  toast('Tâche terminée.');
}

/** Carte d'un projet : l'essentiel en un regard. */
export function ProjectCard({ p, d, compact }: { p: Project; d: ProjectData; compact?: boolean }) {
  const nav = useNavigate();
  const progress = projectProgress(p, d.tasks, d.today);
  const next = nextAction(p, d.tasks);
  const marks = projectAttention(p, d.tasks, d.people, d.moves, d.today);
  const budget = projectBudget(p, d.moves);
  const res = p.resources.map((r) => d.resources.find((x) => x.id === r.id)).filter((r) => !!r);
  const who = p.people.map((x) => d.people.find((y) => y.id === x.personId)).filter((x) => !!x);
  return (
    <article className={`byk-pjcard byk-tone--${p.tone || 'lavande'} ${compact ? 'is-compact' : ''}`}>
      <button type="button" className="byk-pjcard__main" onClick={() => nav(`/projets/${p.id}`)} aria-label={`Ouvrir le projet ${p.title}`}>
        <span className="byk-pjcard__head">
          <ProjectIcon p={p} size={compact ? 32 : 44} />
          <span className="byk-pjcard__titles"><strong>{p.title}</strong>{!compact && p.purpose && <small>{p.purpose}</small>}</span>
          {!compact && <StatusPill s={p.status} />}
        </span>
        <Progress p={progress} />
        {marks.length > 0 && <span className="byk-pjmarks">{marks.slice(0, 2).map((a) => <span key={a.kind} className={a.severe ? 'is-severe' : ''}><Icon name={a.severe ? 'warning' : a.kind === 'next' ? 'info' : 'clock'} size={14} />{a.text}</span>)}</span>}
        {!compact && (
          <span className="byk-pjcard__facts">
            {budget.map((l) => <span key={l.currency}><Icon name="coins" size={14} />{budgetText(l)}</span>)}
            {p.deadline && !marks.some((a) => ['late', 'today', 'soon'].includes(a.kind)) && <span><Icon name="calendar" size={14} />{relDay(p.deadline, d.today)}</span>}
          </span>
        )}
        {!compact && (res.length > 0 || who.length > 0) && (
          <span className="byk-pjcard__people">
            {res.slice(0, 4).map((r) => <ResourceLogo key={r.id} r={r} size={28} />)}{res.length > 4 && <small>+{res.length - 4}</small>}
            <span className="byk-grow" />
            {who.slice(0, 4).map((x) => <Initials key={x.id} name={x.name} size={28} />)}{who.length > 4 && <small>+{who.length - 4}</small>}
          </span>
        )}
      </button>
      {!compact && next && (
        <div className="byk-pjnext">
          <button type="button" className="byk-check" role="checkbox" aria-checked={false} aria-label={`Terminer « ${next.task.title} »`} onClick={() => void tickNext(next.task.id, d.today)}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><circle cx="12" cy="12" r="9.2" /><path d="M7.6 12.4l3 3 5.8-6.4" /></svg>
          </button>
          <button type="button" className="byk-pjnext__txt" onClick={() => nav(`/projets/${p.id}?t=${next.task.id}`)}><small>Prochaine action</small><span>{next.task.title}</span></button>
        </div>
      )}
    </article>
  );
}

const FIELD: Record<'journal' | 'habit' | 'vault', LinkField> = { journal: 'journalIds', habit: 'habitIds', vault: 'vaultIds' };
type RefKind = 'resource' | 'journal' | 'habit' | 'vault';

/** Projets qui utilisent un élément d'un autre module, avec l'ajout direct. */
export function ProjectRefs({ kind, id, title = 'Projets', plain, hint }: { kind: RefKind; id: string; title?: string; plain?: boolean; hint?: string }) {
  const nav = useNavigate();
  const d = useProjectData();
  const has = (p: Project) => (kind === 'resource' ? p.resources.some((r) => r.id === id) : p[FIELD[kind]].includes(id));
  const used = d.projects.filter(has);
  const free = d.projects.filter((p) => !p.archived && !has(p));
  if (!d.projects.length) return null;
  const add = (pid: string) => (kind === 'resource' ? addProjectResource(pid, id) : linkItem(pid, FIELD[kind], id));
  const remove = (pid: string) => (kind === 'resource' ? removeProjectResource(pid, id) : unlinkItem(pid, FIELD[kind], id));
  const Head = plain ? 'h3' : 'h2';
  return (
    <section className={plain ? 'byk-pjrefs' : 'byk-sheet byk-pjrefs'} aria-label={title}>
      <Head className="byk-hand byk-sheet__title">{title}{used.length ? ` (${used.length})` : ''}</Head>
      {hint && !used.length && <p className="byk-muted">{hint}</p>}
      <ul className="byk-plain">{used.map((p) => {
        const s = kind === 'resource' ? resourceShare(p, id, d.projects) : null;
        return (
          <li key={p.id} className="byk-history__row">
            <button type="button" className="byk-result" onClick={() => nav(`/projets/${p.id}`)}>
              <ProjectIcon p={p} size={32} />
              <span className="byk-result__body"><span className="byk-result__title">{p.title}</span><span className="byk-result__origin">{PSTATUS_LABEL[p.status]}{p.archived ? ' · archivé' : ''}{s && s.users > 1 && s.pct ? ` · ${Math.round(s.pct)} % du coût` : ''}</span></span>
            </button>
            <IconButton icon="close" label={`Retirer du projet « ${p.title} »`} onClick={() => void remove(p.id)} />
          </li>
        );
      })}</ul>
      {free.length > 0 && (
        <select className="byk-input" aria-label="Relier à un projet" value="" onChange={(e) => { const v = e.target.value; if (v) void add(v).then(() => toast('Relié au projet.')); }}>
          <option value="">Relier à un projet…</option>
          {free.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
      )}
    </section>
  );
}

/** Ligne « Projet : … » pour une liste ou une tâche. */
export function ProjectLine({ listId, className = 'byk-kline' }: { listId: string | undefined; className?: string }) {
  const nav = useNavigate();
  const p = useProjects().find((x) => !!listId && x.listId === listId);
  return p ? <p className={className}><Icon name="project" size={className === 'byk-kline' ? 18 : 16} />Projet : <button type="button" className="byk-link" onClick={() => nav(`/projets/${p.id}`)}>{p.title}</button></p> : null;
}

/** Projets qui servent un objectif, avec leur avancement. */
export function GoalProjects({ g }: { g: Goal }) {
  const nav = useNavigate();
  const d = useProjectData();
  const ps = goalProjects(g, d.projects, d.lists);
  if (!ps.length) return null;
  return (
    <section className="byk-sheet" aria-labelledby="g-projects">
      <h2 id="g-projects" className="byk-hand byk-sheet__title">Projets ({ps.length})</h2>
      <ul className="byk-plain">{ps.map((p) => (
        <li key={p.id} className="byk-history__row"><button type="button" className="byk-result" onClick={() => nav(`/projets/${p.id}`)}>
          <ProjectIcon p={p} size={36} />
          <span className="byk-result__body"><span className="byk-result__title">{p.title}</span><span className="byk-result__origin">{PSTATUS_LABEL[p.status]}</span><Progress p={projectProgress(p, d.tasks, d.today)} label={`Avancement de ${p.title}`} /></span>
        </button></li>
      ))}</ul>
    </section>
  );
}
