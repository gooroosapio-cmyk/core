import type { DayEntry, Goal, GoalMeasure, Knowledge, NotifEntry, Person, Project, Resource, Settings, Task } from '../data/types';
import { addDays, dayOf, daysBetween, timeOf, zonedToUtc } from './dates';
import { daysLeft, isOngoing, resultProgress } from './goals';
import { projectAttention, followUpsDue, isLiveProject } from './projects';
import { fmtMoney, upcomingRenewals } from './resources';
import { dueState } from './review';
import { arbitrationDue, isOpen } from './views';

export type NotifKind = 'task' | 'arbitration' | 'review' | 'goal' | 'renewal' | 'project';
/** En retard (ou à traiter tout de suite), aujourd'hui, dans les prochains jours. */
export type NotifLevel = 'urgent' | 'today' | 'soon';
export type NotifAction = 'done' | 'postpone' | 'open' | 'review' | 'validate' | 'arbitrate';

/** 3.16 : une notification = une chose à faire (une tâche, un objectif, un abonnement, les révisions, l'arbitrage). */
export interface Notif {
  /** Identité stable, sans la date du jour : elle ne change pas d'un matin à l'autre. */
  key: string;
  /** Ce qui, en changeant, fait revenir une notification déjà vue (nouvelle échéance, nouveau rappel, nouveau palier). */
  version: string;
  kind: NotifKind;
  level: NotifLevel;
  title: string;
  /** Une phrase complète en français. */
  summary: string;
  /** Heure relative, seulement quand la phrase ne la donne pas déjà. */
  when?: string;
  /** Action principale en premier. */
  actions: NotifAction[];
  /** Instant de référence pour le tri. */
  at: string;
  important?: boolean;
  /** Déjà lue avec une version précédente de l'application (`seenNotifications`). */
  legacySeen: boolean;
  /** Rappel arrivé à son heure (notifications de l'appareil). */
  reminderAt?: string;
  dueToday?: boolean;
  taskId?: string; goalId?: string; resourceId?: string; projectId?: string; date?: string;
}

// ---------- Textes ----------

const DM = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const DMY = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** « 13 déc. », avec l'année si ce n'est pas celle de `ref`. */
export const shortDay = (day: string, ref: string) => (day.slice(0, 4) === ref.slice(0, 4) ? DM : DMY).format(new Date(`${day}T00:00:00Z`)).replace(/^1 /, '1er ');
/** « 18 h », « 18 h 30 ». */
export const shortTime = (hhmm: string) => { const [h, m] = hhmm.split(':'); return `${Number(h)} h${m === '00' ? '' : ` ${m}`}`; };
const plural = (n: number) => (n > 1 ? 's' : '');
const days = (n: number) => `${n} jour${plural(n)}`;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** « à l'instant », « il y a 20 min », « il y a 2 h », « il y a 3 jours ». */
export function ago(iso: string, now: Date): string {
  const min = Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / 60_000));
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  if (min < 1440) return `il y a ${Math.floor(min / 60)} h`;
  return `il y a ${days(Math.floor(min / 1440))}`;
}

const DAY_MS = 86_400_000;

/**
 * Version d'une tâche : son échéance et son rappel, plus un repère quand l'heure du rappel arrive.
 * Sans ce repère, une tâche vue le matin ne préviendrait pas à l'heure du rappel.
 */
export const taskVersion = (t: Pick<Task, 'dueDate' | 'reminderAt'>, now: Date) =>
  `${t.dueDate ?? ''}|${t.reminderAt ?? ''}${t.reminderAt && Date.parse(t.reminderAt) <= now.getTime() ? '|!' : ''}`;

// ---------- Calcul ----------

/** Notifications internes calculées sur l'appareil (aucune donnée n'est envoyée). */
export function computeNotifications(
  tasks: Task[], dayEntries: DayEntry[], closedDates: Set<string>, settings: Settings,
  now: Date, today: string, nowTime: string, knowledge: Knowledge[] = [], goals: Goal[] = [], measures: GoalMeasure[] = [], resources: Resource[] = [],
  projects: Project[] = [], people: Person[] = [],
): Notif[] {
  const out: Notif[] = [];
  const tz = settings.timeZone, nowMs = now.getTime();
  const horizon = settings.soonDays;
  const old = new Set(settings.seenNotifications);
  /** Dernier jour où l'ancien identifiant daté `prefix:<jour>` a été marqué lu. */
  const oldDays = new Map<string, string>();
  for (const id of old) {
    const m = /^([odg]:.+):(\d{4}-\d{2}-\d{2})$/.exec(id);
    if (m && m[2] > (oldDays.get(m[1]) ?? '')) oldDays.set(m[1], m[2]);
  }
  const midnight = (d: string) => zonedToUtc(d, '00:00', tz);

  for (const t of tasks) {
    if (!isOpen(t)) continue;
    const due = settings.notify.due && t.dueDate && t.dueDate <= today ? t.dueDate : null;
    const rem = settings.notify.reminders ? t.reminderAt : null;
    const passed = !!rem && Date.parse(rem) <= nowMs;
    const remToday = !!rem && dayOf(rem, tz) === today;
    if (!due && !passed && !remToday) continue;
    const late = !!due && due < today;
    const recent = passed && nowMs - Date.parse(rem!) < DAY_MS;
    const parts: string[] = [];
    if (late) {
      const n = daysBetween(due!, today);
      parts.push(n === 1 ? 'En retard depuis hier' : `En retard de ${days(n)}`);
      if (n > 1) parts.push(`prévue le ${shortDay(due!, today)}`);
    } else if (due) parts.push("À faire aujourd'hui");
    // Un rappel passé depuis plus d'un jour n'apprend plus rien si l'échéance est déjà affichée.
    if (recent) parts.push(`Rappel ${ago(rem!, now)}`);
    else if (passed && !due) parts.push(`Rappel du ${shortDay(dayOf(rem!, tz), today)} à ${shortTime(timeOf(rem!, tz))}`);
    else if (rem && !passed && remToday) parts.push(`Rappel à ${shortTime(timeOf(rem, tz))}`);
    if (!due && t.dueDate && t.dueDate > today) parts.push(`prévue le ${shortDay(t.dueDate, today)}`);
    const seenDue = !due || (late ? (oldDays.get(`o:${t.id}`) ?? '') > due : oldDays.get(`d:${t.id}`) === due);
    out.push({
      key: `task:${t.id}`, version: taskVersion(t, now), kind: 'task', level: late || passed ? 'urgent' : 'today', taskId: t.id, title: t.title,
      summary: parts.map((p, i) => (i ? lower(p) : p)).join(' · '), actions: ['done', 'postpone', 'open'], important: t.important,
      at: recent || !due ? rem! : midnight(due), reminderAt: passed ? rem! : undefined, dueToday: due === today,
      legacySeen: (!!due || passed) && seenDue && (!passed || old.has(`r:${t.id}:${rem}`)),
    });
  }

  if (settings.notify.arbitration) {
    const a = arbitrationDue(tasks, dayEntries, closedDates, today, nowTime, settings.arbitrationTime);
    if (a) {
      const at = zonedToUtc(a.date, settings.arbitrationTime, tz);
      const n = daysBetween(a.date, today);
      out.push({ key: `arb:${a.date}`, version: '1', kind: 'arbitration', level: 'urgent', date: a.date, title: 'Arbitrage du soir',
        summary: `${a.count} tâche${plural(a.count)} à décider ${n === 0 ? 'ce soir' : n === 1 ? 'pour la journée d’hier' : `pour le ${shortDay(a.date, today)}`}`,
        when: n === 0 ? ago(at, now) : undefined, actions: ['arbitrate'], at, legacySeen: old.has(`a:${a.date}`) });
    }
  }

  if (settings.notify.reviews) {
    let n = 0, late = 0;
    for (const k of knowledge) {
      if (k.archived) continue;
      const s = dueState(k.review, today);
      if (s === 'overdue') { n++; late++; } else if (s === 'today') n++;
    }
    if (n) out.push({ key: `review:${today}`, version: '1', kind: 'review', level: 'today', title: 'Révisions du jour',
      summary: !late ? `${n} fiche${plural(n)} à réviser aujourd'hui` : late === n ? `${n} fiche${plural(n)} à réviser, en retard` : `${n} fiches, dont ${late} en retard`,
      actions: ['review'], at: midnight(today), legacySeen: old.has(`v:${today}`) });
  }

  /** Palier d'une date limite : il change trois fois au plus (bientôt, le jour même, dépassée). */
  const tier = (left: number): { level: NotifLevel; step: string } => (left < 0 ? { level: 'urgent', step: 'late' } : left === 0 ? { level: 'today', step: 'day' } : { level: 'soon', step: 'soon' });

  if (settings.notify.goals) {
    for (const g of goals) {
      if (!isOngoing(g)) continue;
      const p = g.state === 'active' ? resultProgress(g, measures.filter((m) => m.goalId === g.id)) : null;
      if (p?.kind === 'ok' && p.reached) {
        out.push({ key: `goal:${g.id}`, version: `reached:${g.target}`, kind: 'goal', level: 'today', goalId: g.id, title: g.title,
          summary: "Cible atteinte : tu peux valider l'objectif", actions: ['validate', 'open'], at: g.updatedAt, legacySeen: old.has(`gt:${g.id}`) });
        continue;
      }
      const left = daysLeft(g, today);
      if (left === null || left > horizon) continue;
      const { level, step } = tier(left);
      const from = left < 0 ? addDays(g.deadline!, 1) : left === 0 ? today : addDays(g.deadline!, -7);
      const seenOn = oldDays.get(`g:${g.id}`) ?? '';
      out.push({ key: `goal:${g.id}`, version: `${step}:${g.deadline}`, kind: 'goal', level, goalId: g.id, title: g.title,
        summary: left < 0 ? `Échéance dépassée de ${days(-left)}` : left === 0 ? "Échéance aujourd'hui" : left === 1 ? 'Échéance demain' : `Échéance dans ${days(left)}`,
        actions: ['open'], at: midnight(g.deadline!), legacySeen: seenOn >= from });
    }
  }

  if (settings.notify.renewals) {
    // À partir de la date de rappel choisie sur la fiche, sinon dans la période « Bientôt » des réglages.
    for (const u of upcomingRenewals(resources, today, 400)) {
      const s = u.resource.sub!;
      const from = s.reminderDate && u.kind !== 'end' ? s.reminderDate : null;
      if (from ? today < from : u.days > horizon) continue;
      const when = u.days < 0 ? `dépassé${u.kind === 'renewal' ? '' : 'e'} de ${days(-u.days)}, à confirmer` : u.days === 0 ? "aujourd'hui" : u.days === 1 ? 'demain' : `dans ${days(u.days)}`;
      const what = u.kind === 'trial-end' ? "Fin d'essai" : u.kind === 'end' ? "Fin de l'abonnement" : s.autoRenew ? 'Renouvellement automatique' : 'Renouvellement manuel';
      const price = s.price !== null && u.kind !== 'end' ? ` · ${fmtMoney(s.price, s.currency)}` : '';
      const { level, step } = tier(u.days);
      out.push({ key: `res:${u.resource.id}:${u.date}`, version: step, kind: 'renewal', level, resourceId: u.resource.id, title: u.resource.name,
        summary: `${what} ${when}${price}`, actions: ['open'], at: midnight(u.date), legacySeen: old.has(`rn:${u.resource.id}:${u.date}`) });
    }
  }

  // 3.18 : une carte par projet (échéance, relances, prochaine action manquante). Ses tâches en retard ont déjà leur propre carte.
  if (settings.notify.projects !== false) {
    for (const p of projects) {
      if (!isLiveProject(p)) continue;
      const marks = projectAttention(p, tasks, people, [], today, horizon).filter((a) => a.kind !== 'tasks' && a.kind !== 'budget');
      if (!marks.length) continue;
      const has = (k: string) => marks.some((a) => a.kind === k);
      const level: NotifLevel = marks.some((a) => a.severe && a.kind !== 'today') ? 'urgent' : has('today') || has('follow') ? 'today' : 'soon';
      const follow = followUpsDue(p, today).map((x) => x.followUp!).sort();
      const step = marks.filter((a) => ['late', 'today', 'soon'].includes(a.kind)).map((a) => `${a.kind}:${p.deadline}`).join();
      out.push({ key: `project:${p.id}`, version: `${step}|${follow.join()}${has('next') ? '|next' : ''}`, kind: 'project', level, projectId: p.id, title: p.title,
        summary: marks.map((a, i) => (i ? lower(a.text) : a.text)).join(' · '), actions: ['open'], at: midnight(step ? p.deadline! : follow[0] ?? today), legacySeen: false });
    }
  }

  const rank: Record<NotifLevel, number> = { urgent: 0, today: 1, soon: 2 };
  // Par urgence ; puis les tâches importantes ; puis le plus récent d'abord (« Bientôt » : le plus proche d'abord).
  return out.sort((a, b) => rank[a.level] - rank[b.level] || Number(!!b.important) - Number(!!a.important)
    || (a.level === 'soon' ? a.at.localeCompare(b.at) : b.at.localeCompare(a.at)) || a.key.localeCompare(b.key));
}

// ---------- Vu, plus tard ----------

export type NotifState = Record<string, NotifEntry>;

export const isSeen = (n: Notif, state: NotifState) => (state[n.key] ? state[n.key].seen === n.version : n.legacySeen);
export const isSnoozed = (n: Notif, state: NotifState, now: Date) => {
  const e = state[n.key];
  return !!e?.snoozedUntil && e.snoozedVersion === n.version && Date.parse(e.snoozedUntil) > now.getTime();
};
/** « Plus tard » : demain à 8 h, dans le fuseau des réglages. */
export const laterUntil = (today: string, tz: string) => zonedToUtc(addDays(today, 1), '08:00', tz);

export interface NotifGroups { urgent: Notif[]; today: Notif[]; soon: Notif[]; seen: Notif[]; count: number }
/** Sections de la page. `count` (pastille de la cloche) = cartes affichées dans « En retard » et « Aujourd'hui ». */
export function groupNotifications(list: Notif[], state: NotifState, now: Date): NotifGroups {
  const g: NotifGroups = { urgent: [], today: [], soon: [], seen: [], count: 0 };
  for (const n of list) {
    if (isSnoozed(n, state, now)) continue;
    g[isSeen(n, state) ? 'seen' : n.level].push(n);
  }
  g.count = g.urgent.length + g.today.length;
  return g;
}

export function headline(g: NotifGroups): string {
  const late = g.urgent.length;
  if (g.count) return `${g.count} chose${plural(g.count)} à voir${!late ? '' : late === g.count ? ', en retard' : `, dont ${late} en retard`}`;
  if (g.soon.length) return `Rien d'urgent, ${g.soon.length} chose${plural(g.soon.length)} à venir`;
  return 'Tout est à jour';
}

// ---------- Notifications de l'appareil ----------

/** Heures calmes, y compris à cheval sur minuit (22:00 → 07:00). */
export function inQuietHours(time: string, q: Settings['quietHours']): boolean {
  if (!q.on || q.from === q.to) return false;
  return q.from < q.to ? time >= q.from && time < q.to : time >= q.from || time < q.to;
}

export interface DevicePush { tag: string; title: string; body: string; url: string; actions: { action: string; title: string }[]; ids: string[] }
const TASK_ACTIONS = [{ action: 'done', title: 'Terminer' }, { action: 'snooze', title: 'Plus tard' }];
const MAX_DUE = 3;

/**
 * Ce que l'appareil doit afficher maintenant, une seule fois par `clé@version` : rappels à l'heure (moins d'un jour),
 * échéances du jour et révisions à partir de l'heure du matin, arbitrage. Les anciens retards ne sont jamais renvoyés.
 */
export function devicePushes(list: Notif[], settings: Settings, now: Date, today: string, nowTime: string, sent: Set<string>): DevicePush[] {
  if (inQuietHours(nowTime, settings.quietHours)) return [];
  const state = settings.notifState, morning = nowTime >= settings.morningTime;
  const out: DevicePush[] = [], due: { n: Notif; id: string }[] = [];
  const push = (n: Notif, id: string, url: string, actions: DevicePush['actions']) => out.push({ tag: n.key, title: n.title, body: n.summary, url, actions, ids: [id] });
  for (const n of list) {
    if (isSeen(n, state) || isSnoozed(n, state, now)) continue;
    // « Plus tard » terminé : la notification a le droit de revenir une fois.
    const e = state[n.key];
    const back = e?.snoozedUntil && e.snoozedVersion === n.version && now.getTime() - Date.parse(e.snoozedUntil) < DAY_MS ? e.snoozedUntil : '';
    const id = `${n.key}@${n.version}${back && `#${back}`}`;
    if (sent.has(id)) continue;
    if (n.kind === 'task') {
      if (back || (n.reminderAt && now.getTime() - Date.parse(n.reminderAt) < DAY_MS)) push(n, id, `/?t=${n.taskId}`, TASK_ACTIONS);
      else if (n.dueToday && morning) due.push({ n, id });
    } else if (n.kind === 'review' && (morning || back)) push(n, id, '/reviser?seance=1', [{ action: 'review', title: 'Réviser' }]);
    else if (n.kind === 'arbitration') push(n, id, `/?arbitrer=${n.date}`, []);
  }
  if (due.length > MAX_DUE) out.push({ tag: `due:${today}`, title: "À faire aujourd'hui", body: `${due.length} tâches prévues, dont « ${due[0].n.title} »`, url: '/notifications', actions: [], ids: due.map((d) => d.id) });
  else for (const { n, id } of due) push(n, id, `/?t=${n.taskId}`, TASK_ACTIONS);
  return out;
}
