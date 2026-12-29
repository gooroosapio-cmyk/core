import type { Goal, Knowledge, Person, Project, Resource, DayEntry, Note, SortKey, Task, TaskList } from '../data/types';
import { projectText, PSTATUS_LABEL } from './projects';
import { goalText, STATE_LABEL } from './goals';
import { addDays, daysBetween, periodOf, type Period } from './dates';
import { onePerSeries } from './recurrence';

/** Tâche visible dans les vues actives (ni supprimée, ni archivée). */
export const isLive = (t: Task) => !t.deletedAt && t.status !== 'archived';
export const isOpen = (t: Task) => isLive(t) && t.status === 'todo';

export type SmartView = 'myday' | 'important' | 'planned' | 'overdue' | 'recurring' | 'tasks' | 'all' | 'completed';

export const SMART_TITLES: Record<SmartView, string> = {
  myday: 'Ma journée', important: 'Important', planned: 'Planifié', overdue: 'En retard', recurring: 'Récurrentes', tasks: 'Tâches', all: 'Toutes les tâches', completed: 'Terminées',
};

/** Les listes intelligentes sont des filtres : elles ne contiennent jamais de copie. */
export function filterSmart(view: Exclude<SmartView, 'myday'>, tasks: Task[], systemListId: string, liveListIds: Set<string>, today = ''): Task[] {
  const inLiveList = (t: Task) => liveListIds.has(t.listId);
  switch (view) {
    case 'important': return tasks.filter((t) => isLive(t) && t.important && t.status !== 'cancelled' && inLiveList(t));
    case 'planned': return tasks.filter((t) => isOpen(t) && !!t.dueDate && inLiveList(t));
    case 'overdue': return tasks.filter((t) => isOpen(t) && !!t.dueDate && !!today && t.dueDate < today && inLiveList(t));
    // Une ligne par série : l'occurrence ouverte (l'historique des occurrences reste dans la fiche de la tâche).
    case 'recurring': return onePerSeries(tasks.filter((t) => isOpen(t) && !!t.recurrence && inLiveList(t)));
    case 'tasks': return tasks.filter((t) => isLive(t) && t.listId === systemListId);
    case 'all': return tasks.filter((t) => isLive(t) && t.status !== 'cancelled' && inLiveList(t));
    case 'completed': return tasks.filter((t) => !t.deletedAt && t.status === 'done');
  }
}

export function groupPlanned(tasks: Task[], ref: string): { period: Period; tasks: Task[] }[] {
  const order: Period[] = ['overdue', 'today', 'tomorrow', 'week', 'later'];
  const by = new Map<Period, Task[]>();
  for (const t of tasks) {
    if (!t.dueDate) continue;
    const p = periodOf(t.dueDate, ref);
    by.set(p, [...(by.get(p) ?? []), t]);
  }
  return order.filter((p) => by.has(p)).map((p) => ({ period: p, tasks: by.get(p)!.sort((a, b) => a.dueDate!.localeCompare(b.dueDate!) || a.order - b.order) }));
}

const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

/** Tri propre à une vue : ne modifie jamais l'ordre stocké des autres vues. */
export function sortTasks(tasks: Task[], sort: SortKey, ctx: { myDayIds?: Set<string>; manualOrder?: (t: Task) => number } = {}): Task[] {
  const manual = ctx.manualOrder ?? ((t: Task) => t.order);
  const list = [...tasks];
  const cmp: Record<SortKey, (a: Task, b: Task) => number> = {
    manual: (a, b) => manual(a) - manual(b),
    importance: (a, b) => Number(b.important) - Number(a.important) || manual(a) - manual(b),
    due: (a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || manual(a) - manual(b),
    created: (a, b) => b.createdAt.localeCompare(a.createdAt),
    alpha: (a, b) => collator.compare(a.title, b.title),
    myday: (a, b) => Number(ctx.myDayIds?.has(b.id) ?? false) - Number(ctx.myDayIds?.has(a.id) ?? false) || manual(a) - manual(b),
    status: (a, b) => statusRank(a) - statusRank(b) || manual(a) - manual(b),
  };
  return list.sort(cmp[sort]);
}
const statusRank = (t: Task) => ({ todo: 0, done: 1, cancelled: 2, archived: 3 })[t.status];

export const SORT_LABEL: Record<SortKey, string> = {
  manual: 'Ordre manuel', importance: 'Importance', due: "Date d'échéance", created: 'Date de création',
  alpha: 'Ordre alphabétique', myday: 'Ajoutées à Ma journée', status: 'État',
};

// ---------- Ma journée ----------

export function myDayEntries(entries: DayEntry[], date: string): DayEntry[] {
  return entries.filter((e) => e.date === date && !e.removed).sort((a, b) => a.order - b.order);
}

/**
 * Tâches de Ma journée : celles ajoutées à la journée et, d'office, toutes les tâches ouvertes dont l'échéance est aujourd'hui
 * (sauf si l'utilisateur les a retirées de la journée). Les importantes passent en tête, puis l'ordre de la journée.
 */
export function myDayTasks(tasks: Task[], entries: DayEntry[], today: string, liveListIds: Set<string>): Task[] {
  const day = entries.filter((e) => e.date === today);
  const removed = new Set(day.filter((e) => e.removed).map((e) => e.taskId));
  const order = new Map(myDayEntries(entries, today).map((e, i) => [e.taskId, i]));
  const picked = tasks.filter((t) => isLive(t) && t.status !== 'cancelled' && !removed.has(t.id)
    && (order.has(t.id) || (t.status === 'todo' && t.dueDate === today && liveListIds.has(t.listId))));
  const rank = (t: Task) => order.get(t.id) ?? 1e6 + (t.startTime ? Number(t.startTime.replace(':', '')) : 2400);
  return picked.sort((a, b) => Number(b.important) - Number(a.important) || rank(a) - rank(b) || a.title.localeCompare(b.title, 'fr'));
}

export type SuggestionKind = 'yesterday' | 'due' | 'overdue' | 'important' | 'goal' | 'recurring' | 'recent';
export const SUGGESTION_LABEL: Record<SuggestionKind, string> = {
  yesterday: 'Non terminées hier', due: "Échéance aujourd'hui", overdue: 'En retard',
  important: 'Importantes', goal: 'Objectifs proches de leur échéance', recurring: 'Récurrentes disponibles', recent: 'Créées récemment',
};

/** Suggestions déterministes : rien n'est ajouté automatiquement. Une tâche n'apparaît qu'une fois. */
/** `goalByList` : listes rattachées à un objectif actif dont l'échéance approche (voir `goalDeadlineByList`). */
export function suggestions(tasks: Task[], entries: DayEntry[], date: string, liveListIds: Set<string>, goalByList: Map<string, Goal> = new Map()): { kind: SuggestionKind; tasks: Task[] }[] {
  const inToday = new Set(myDayEntries(entries, date).map((e) => e.taskId));
  const yesterday = addDays(date, -1);
  const yIds = new Set(entries.filter((e) => e.date === yesterday && !e.removed && e.decision === null).map((e) => e.taskId));
  const pool = tasks.filter((t) => isOpen(t) && !inToday.has(t.id) && liveListIds.has(t.listId));
  const rules: [SuggestionKind, (t: Task) => boolean][] = [
    ['yesterday', (t) => yIds.has(t.id)],
    ['due', (t) => t.dueDate === date],
    ['overdue', (t) => !!t.dueDate && t.dueDate < date],
    ['important', (t) => t.important],
    ['goal', (t) => goalByList.has(t.listId)],
    ['recurring', (t) => !!t.recurrence && (!t.dueDate || t.dueDate <= date)],
    ['recent', (t) => daysBetween(t.createdAt.slice(0, 10), date) <= 2],
  ];
  const used = new Set<string>();
  const out: { kind: SuggestionKind; tasks: Task[] }[] = [];
  for (const [kind, ok] of rules) {
    const hit = pool.filter((t) => !used.has(t.id) && ok(t));
    hit.forEach((t) => used.add(t.id));
    if (hit.length) out.push({ kind, tasks: hit });
  }
  return out;
}

/** Tâches encore à arbitrer pour une journée : sélectionnées, non terminées, sans décision. */
export function arbitrationCandidates(tasks: Task[], entries: DayEntry[], date: string): Task[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return myDayEntries(entries, date)
    .filter((e) => e.decision === null)
    .map((e) => byId.get(e.taskId))
    .filter((t): t is Task => !!t && isOpen(t));
}

// ---------- Recherche ----------

export const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface SearchHit { kind: 'task' | 'step' | 'note' | 'list' | 'tag' | 'knowledge' | 'goal' | 'resource' | 'journal' | 'project'; id: string; taskId?: string; path?: string; title: string; excerpt: string; origin: string; archived: boolean }

function excerpt(text: string, q: string): string {
  const n = normalize(text);
  const i = n.indexOf(q);
  if (i < 0) return text.slice(0, 120);
  const start = Math.max(0, i - 40);
  return (start > 0 ? '…' : '') + text.slice(start, i + q.length + 80).replace(/\s+/g, ' ') + (i + q.length + 80 < text.length ? '…' : '');
}

/** Recherche globale insensible aux accents et à la casse ; tous les mots doivent être présents. */
export function search(query: string, data: { tasks: Task[]; notes: Note[]; lists: TaskList[]; knowledge?: Knowledge[]; goals?: Goal[]; resources?: Resource[]; projects?: Project[]; people?: Person[]; pages?: { id: string; journalId: string; journal: string; archived: boolean; title: string; text: string }[] }, includeArchived: boolean): SearchHit[] {
  const words = normalize(query).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const has = (s: string) => { const n = normalize(s); return words.every((w) => n.includes(w)); };
  const listName = new Map(data.lists.map((l) => [l.id, l.title]));
  const taskById = new Map(data.tasks.map((t) => [t.id, t]));
  const hits: SearchHit[] = [];
  const archivedTask = (t: Task) => !!t.deletedAt || t.status === 'archived';
  for (const t of data.tasks) {
    const arch = archivedTask(t);
    if (arch && !includeArchived) continue;
    const origin = listName.get(t.listId) ?? 'Liste supprimée';
    const blob = [t.title, t.description, t.expected, t.result, t.tags.map((x) => '#' + x).join(' ')].join('\n');
    if (has(blob)) {
      // Le titre n'est affiché qu'une fois : l'extrait vient du champ où le mot a été trouvé, sinon de la description.
      const fields: [string, string][] = [['description', t.description], ['résultat attendu', t.expected], ['résultat', t.result], ['tags', t.tags.map((x) => '#' + x).join(' ')]];
      const found = fields.find(([, v]) => v && words.some((w) => normalize(v).includes(w)));
      const [where, text] = found ?? ['', t.description];
      hits.push({ kind: 'task', id: t.id, taskId: t.id, title: t.title, excerpt: text ? excerpt(text, words.find((w) => normalize(text).includes(w)) ?? words[0]) : '', origin: `${origin}${t.status === 'done' ? ' · terminée' : ''}${where ? ` · trouvé dans ${where}` : ''}`, archived: arch });
    }
    for (const s of t.steps) if (has(s.title)) hits.push({ kind: 'step', id: `${t.id}:${s.id}`, taskId: t.id, title: s.title, excerpt: `Étape de « ${t.title} »`, origin, archived: arch });
  }
  for (const n of data.notes) {
    const t = taskById.get(n.taskId);
    const arch = n.archived || !t || archivedTask(t);
    if (arch && !includeArchived) continue;
    if (has(`${n.title}\n${n.body}`)) hits.push({ kind: 'note', id: n.id, taskId: n.taskId, title: n.title || 'Note sans titre', excerpt: excerpt(n.body, words[0]), origin: t ? `Note de « ${t.title} »` : 'Note', archived: arch });
  }
  // Les connaissances restent trouvables même si leur tâche d'origine est terminée, archivée ou supprimée.
  for (const k of data.knowledge ?? []) {
    if (k.archived && !includeArchived) continue;
    const blob = [k.title, k.category, k.tags.map((x) => '#' + x).join(' '), k.definition, k.explanation, k.examples, k.application, k.sources, k.question, k.answer].join('\n');
    if (has(blob)) hits.push({ kind: 'knowledge', id: k.id, title: k.title, excerpt: excerpt(k.definition || k.explanation || blob.slice(k.title.length + 1), words[0]), origin: `Savoirs${k.category ? ` · ${k.category}` : ''}`, archived: k.archived });
  }
  for (const g of data.goals ?? []) {
    const arch = g.state === 'archived';
    if (arch && !includeArchived) continue;
    const blob = goalText(g);
    if (has(blob)) hits.push({ kind: 'goal', id: g.id, title: g.title, excerpt: excerpt(g.specific || g.description || blob.slice(g.title.length + 1), words[0]), origin: `Objectif · ${STATE_LABEL[g.state].toLowerCase()}`, archived: arch });
  }
  const RES_KIND = { tool: 'Outil', account: 'Compte', subscription: 'Abonnement' } as const;
  for (const r of data.resources ?? []) {
    if (r.archived && !includeArchived) continue;
    const blob = [r.name, RES_KIND[r.kind], r.category, r.description, r.utility, r.comment, r.website, r.accountId, r.email, r.sub?.plan ?? ''].join('\n');
    if (has(blob)) hits.push({ kind: 'resource', id: r.id, title: r.name, excerpt: excerpt(r.utility || r.description || blob.slice(r.name.length + 1), words[0]), origin: `Ressource · ${RES_KIND[r.kind].toLowerCase()}${r.category ? ` · ${r.category}` : ''}${r.archived ? ' · archivée' : ''}`, archived: r.archived });
  }
  for (const p of data.projects ?? []) {
    if (p.archived && !includeArchived) continue;
    const blob = projectText(p, data.people ?? []);
    if (has(blob)) hits.push({ kind: 'project', id: p.id, path: `/projets/${p.id}`, title: p.title, excerpt: excerpt(blob.slice(p.title.length + 1), words[0]), origin: `Projet · ${PSTATUS_LABEL[p.status].toLowerCase()}`, archived: p.archived });
  }
  for (const p of data.pages ?? []) {
    if (p.archived && !includeArchived) continue;
    if (has(p.text)) hits.push({ kind: 'journal', id: p.id, path: `/journaux/${p.journalId}/${p.id}`, title: p.title, excerpt: excerpt(p.text, words[0]), origin: `Journal « ${p.journal} »`, archived: p.archived });
  }
  const goalName = new Map((data.goals ?? []).map((g) => [g.id, g.title]));
  for (const l of data.lists) {
    if (l.archived && !includeArchived) continue;
    if (has(`${l.title}\n${l.description}`)) hits.push({ kind: 'list', id: l.id, title: l.title, excerpt: l.description, origin: l.goalId && goalName.has(l.goalId) ? `Liste · objectif « ${goalName.get(l.goalId)} »` : 'Liste', archived: l.archived });
  }
  // Jamais deux fois le même texte : un extrait identique au titre est retiré.
  for (const h of hits) if (h.excerpt && normalize(h.excerpt.replace(/…/g, '')).trim() === normalize(h.title).trim()) h.excerpt = '';
  return hits;
}

/** Extrait les #tags d'un titre saisi rapidement. Le titre est conservé sans les tags. */
export function parseTags(raw: string): { title: string; tags: string[] } {
  const tags: string[] = [];
  const title = raw.replace(/(^|\s)#([\p{L}\p{N}_-]+)/gu, (_m, sp: string, tag: string) => { tags.push(tag.toLowerCase()); return sp; }).replace(/\s+/g, ' ').trim();
  return { title: title || raw.trim(), tags: [...new Set(tags)] };
}

/**
 * Arbitrage à proposer : d'abord une journée passée restée sans décision (7 jours au plus),
 * sinon la journée en cours une fois l'heure d'arbitrage atteinte.
 */
export function arbitrationDue(tasks: Task[], entries: DayEntry[], closedDates: Set<string>, today: string, nowTime: string, arbitrationTime: string): { date: string; count: number; reason: 'pending' | 'tonight' } | null {
  for (let i = 1; i <= 7; i++) {
    const d = addDays(today, -i);
    if (closedDates.has(d)) continue;
    const c = arbitrationCandidates(tasks, entries, d).length;
    if (c) return { date: d, count: c, reason: 'pending' };
  }
  if (nowTime >= arbitrationTime && !closedDates.has(today)) {
    const c = arbitrationCandidates(tasks, entries, today).length;
    if (c) return { date: today, count: c, reason: 'tonight' };
  }
  return null;
}
