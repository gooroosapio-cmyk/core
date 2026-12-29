import type { FinMove, Goal, Person, Project, ProjectDomain, ProjectStatus, Resource, Task, TaskList } from '../data/types';
import { addDays, daysBetween } from './dates';
import { eligibleTasks, type ActionProgress } from './goals';
import { isBilled, monthlyCost, type Money } from './resources';
import { isOpen } from './views';

export const PROJECT_STATUSES: ProjectStatus[] = ['idea', 'prep', 'active', 'paused', 'done'];
export const PSTATUS_LABEL: Record<ProjectStatus, string> = { idea: 'Idée', prep: 'Préparation', active: 'En cours', paused: 'En pause', done: 'Terminé' };
export const DOMAIN_STATE_LABEL: Record<ProjectDomain['state'], string> = { todo: 'À faire', doing: 'En cours', done: 'Prêt' };

/** Base commune des domaines (chacun peut être masqué, d'autres peuvent être ajoutés). */
export const BASE_DOMAINS: { id: string; label: string; hint: string }[] = [
  { id: 'strategy', label: 'Stratégie et business plan', hint: 'Business plan, étude de marché, offre' },
  { id: 'identity', label: 'Identité visuelle', hint: 'Logo, charte graphique, couleurs' },
  { id: 'templates', label: 'Modèles', hint: 'Contrats types, présentations, publications' },
  { id: 'marketing', label: 'Marketing', hint: 'Canaux, contenus, publicité' },
  { id: 'legal', label: 'Juridique', hint: 'Statuts, contrats, autorisations' },
  { id: 'finance', label: 'Finances', hint: 'Prévisionnel, devis, tarifs' },
];
export const domainHint = (id: string) => BASE_DOMAINS.find((d) => d.id === id)?.hint ?? 'Notes, fichiers et liens';

/** Projet vivant : ni terminé, ni archivé. */
export const isLiveProject = (p: Project) => !p.archived && p.status !== 'done';
/** Projet sur lequel on travaille : il doit avoir une prochaine action et passe à la revue. */
export const isWorked = (p: Project) => !p.archived && (p.status === 'active' || p.status === 'prep');

export function projectProgress(p: Project, tasks: Task[], today: string): ActionProgress {
  if (!p.listId) return { kind: 'none' };
  const el = eligibleTasks(tasks, new Set([p.listId]), today);
  if (!el.length) return { kind: 'none' };
  const done = el.filter((t) => t.status === 'done' || t.status === 'archived').length;
  return { kind: 'ok', done, total: el.length, pct: (done / el.length) * 100 };
}

export const projectOpenTasks = (p: Project, tasks: Task[]) => (p.listId ? tasks.filter((t) => t.listId === p.listId && isOpen(t)) : []);

/** Prochaine action : celle choisie si elle est encore à faire, sinon la plus urgente (échéance, puis importance, puis ordre de la liste). */
export function nextAction(p: Project, tasks: Task[]): { task: Task; chosen: boolean } | null {
  const open = projectOpenTasks(p, tasks);
  const picked = open.find((t) => t.id === p.nextTaskId);
  if (picked) return { task: picked, chosen: true };
  const first = [...open].sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || Number(b.important) - Number(a.important) || a.order - b.order)[0];
  return first ? { task: first, chosen: false } : null;
}

/** Objectif servi : celui de la liste de tâches du projet. */
export const projectGoalId = (p: Project, lists: TaskList[]) => (p.listId ? lists.find((l) => l.id === p.listId)?.goalId ?? null : null);
export const goalProjects = (g: Pick<Goal, 'id'>, projects: Project[], lists: TaskList[]) => projects.filter((p) => !p.archived && projectGoalId(p, lists) === g.id);

// ---------- Argent (jamais d'addition entre devises) ----------

/** Part (en %) d'une ressource payée par ce projet. Les projets sans part corrigée se répartissent le reste à égalité. */
export function resourceShare(p: Project, resourceId: string, projects: Project[]): { pct: number; users: number; fixed: boolean } {
  const users = projects.filter((x) => isLiveProject(x) && x.resources.some((r) => r.id === resourceId));
  const mine = p.resources.find((r) => r.id === resourceId);
  if (!mine || !users.some((x) => x.id === p.id)) return { pct: 0, users: users.length, fixed: false };
  if (mine.share !== null) return { pct: mine.share, users: users.length, fixed: true };
  const shares = users.map((x) => x.resources.find((r) => r.id === resourceId)!.share);
  const fixed = shares.reduce<number>((a, s) => a + (s ?? 0), 0);
  return { pct: Math.max(0, 100 - fixed) / shares.filter((s) => s === null).length, users: users.length, fixed: false };
}

/** Coût mensuel des abonnements facturés utilisés par le projet, selon sa part, par devise. */
export function projectSubscriptions(p: Project, projects: Project[], resources: Resource[]): Money[] {
  const by = new Map<string, number>();
  for (const { id } of p.resources) {
    const s = resources.find((r) => r.id === id && !r.archived)?.sub;
    const m = s && isBilled(s) ? monthlyCost(s) : null;
    if (!m) continue;
    const part = (m * resourceShare(p, id, projects).pct) / 100;
    if (part) by.set(s!.currency, (by.get(s!.currency) ?? 0) + part);
  }
  return [...by].map(([currency, amount]) => ({ currency, amount }));
}

export interface BudgetLine { currency: string; planned: number | null; spent: number; income: number; left: number | null }
/** Prévu, investi, revenus et reste, une ligne par devise. */
export function projectBudget(p: Project, moves: FinMove[]): BudgetLine[] {
  const by = new Map<string, BudgetLine>();
  const line = (c: string) => { let l = by.get(c); if (!l) { l = { currency: c, planned: null, spent: 0, income: 0, left: null }; by.set(c, l); } return l; };
  for (const b of p.budget) { const l = line(b.currency); l.planned = (l.planned ?? 0) + b.amount; }
  for (const m of moves) if (m.projectId === p.id) line(m.currency)[m.kind === 'income' ? 'income' : 'spent'] += m.amount;
  for (const l of by.values()) if (l.planned !== null) l.left = l.planned - l.spent;
  return [...by.values()];
}

// ---------- Suivi ----------

export const REVIEW_DAYS = 7;
export const reviewDue = (p: Project, today: string) => isWorked(p) && daysBetween(p.reviewedAt ?? addDays(p.createdAt.slice(0, 10), 0), today) >= REVIEW_DAYS;

export type AttentionKind = 'late' | 'today' | 'soon' | 'follow' | 'next' | 'budget' | 'tasks';
export interface Attention { kind: AttentionKind; text: string; severe: boolean }

const j = (n: number) => `${n} jour${n > 1 ? 's' : ''}`;
/** Personnes à relancer aujourd'hui ou avant. */
export const followUpsDue = (p: Project, today: string) => (isLiveProject(p) ? p.people.filter((x) => x.followUp && x.followUp <= today) : []);

/** Ce qui demande un geste, du plus pressant au moins pressant. */
export function projectAttention(p: Project, tasks: Task[], people: Person[], moves: FinMove[], today: string, horizon = 7): Attention[] {
  if (!isLiveProject(p)) return [];
  const out: Attention[] = [];
  const left = p.deadline ? daysBetween(today, p.deadline) : null;
  if (left !== null && p.status !== 'idea') {
    if (left < 0) out.push({ kind: 'late', text: `Échéance dépassée de ${j(-left)}`, severe: true });
    else if (left === 0) out.push({ kind: 'today', text: "Échéance aujourd'hui", severe: true });
    else if (left <= horizon) out.push({ kind: 'soon', text: left === 1 ? 'Échéance demain' : `Échéance dans ${j(left)}`, severe: false });
  }
  const due = followUpsDue(p, today);
  if (due.length) {
    const names = due.map((x) => people.find((y) => y.id === x.personId)?.name).filter(Boolean);
    out.push({ kind: 'follow', text: names.length ? `Relancer ${names.slice(0, 2).join(' et ')}${names.length > 2 ? ` et ${names.length - 2} autre${names.length > 3 ? 's' : ''}` : ''}` : 'Une relance à faire', severe: due.some((x) => x.followUp! < today) });
  }
  if (isWorked(p) && !nextAction(p, tasks)) out.push({ kind: 'next', text: 'Aucune prochaine action', severe: false });
  if (projectBudget(p, moves).some((l) => l.left !== null && l.left < 0)) out.push({ kind: 'budget', text: 'Budget dépassé', severe: true });
  const overdue = projectOpenTasks(p, tasks).filter((t) => t.dueDate && t.dueDate < today).length;
  if (overdue) out.push({ kind: 'tasks', text: `${overdue} tâche${overdue > 1 ? 's' : ''} en retard`, severe: true });
  return out;
}

const RANK: Record<ProjectStatus, number> = { active: 0, prep: 1, idea: 2, paused: 3, done: 4 };
export const sortProjects = (ps: Project[]) => [...ps].sort((a, b) => RANK[a.status] - RANK[b.status] || (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || a.order - b.order);

export const projectText = (p: Project, people: Person[]) => [p.title, p.purpose, p.outcome, p.risks,
  ...p.domains.flatMap((d) => [d.note, ...d.links.map((l) => l.title)]),
  ...p.people.flatMap((x) => [people.find((y) => y.id === x.personId)?.name ?? '', x.role, x.expects])].filter(Boolean).join('\n');

/** Listes proposées pour devenir un projet : personnelles, actives, pas déjà reliées, pas refusées. */
export const convertibleLists = (lists: TaskList[], projects: Project[], skip: string[] = []) => {
  const used = new Set(projects.map((p) => p.listId));
  return lists.filter((l) => !l.system && !l.archived && !used.has(l.id) && !skip.includes(l.id));
};

// ---------- Frise ----------

export interface TimelineBar { id: string; left: number; width: number; openStart: boolean }
/** Barres en % entre le premier et le dernier mois affichés. Un projet sans date de début part de sa création. */
export function timeline(ps: Project[], today: string): { from: string; to: string; months: { ym: string; left: number }[]; bars: TimelineBar[]; now: number; undated: string[] } {
  const dated = ps.filter((p) => p.deadline || p.start);
  const span = dated.map((p) => {
    const s = p.start ?? (p.createdAt.slice(0, 10) < p.deadline! ? p.createdAt.slice(0, 10) : p.deadline!);
    const e = p.deadline ?? (today > s ? today : s);
    return { p, s, e: e < s ? s : e };
  });
  const min = [today, ...span.map((x) => x.s)].sort()[0].slice(0, 7);
  const max = [today, ...span.map((x) => x.e)].sort().at(-1)!.slice(0, 7);
  const next = (ym: string) => { const [y, m] = ym.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; };
  let end = next(max);
  while (monthsBetween(min, end) < 3) end = next(end);
  const from = `${min}-01`, to = `${end}-01`, total = daysBetween(from, to);
  const at = (d: string) => (daysBetween(from, d) / total) * 100;
  const months: { ym: string; left: number }[] = [];
  for (let m = min; m !== end; m = next(m)) months.push({ ym: m, left: at(`${m}-01`) });
  return { from, to, months, now: at(today), undated: ps.filter((p) => !p.deadline && !p.start).map((p) => p.id),
    bars: span.map(({ p, s, e }) => ({ id: p.id, left: at(s), width: Math.max(1.5, at(addDays(e, 1)) - at(s)), openStart: !p.start })) };
}
const monthsBetween = (a: string, b: string) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + m2 - m1; };
