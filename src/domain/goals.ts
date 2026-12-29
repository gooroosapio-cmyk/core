import type { Goal, GoalHorizon, GoalMeasure, GoalPriority, GoalState, GoalUnit, Task, TaskList } from '../data/types';
import { daysBetween } from './dates';

export const STATE_LABEL: Record<GoalState, string> = {
  draft: 'Brouillon', active: 'Actif', paused: 'En pause', achieved: 'Atteint', abandoned: 'Abandonné', archived: 'Archivé',
};
export const PRIORITY_LABEL: Record<GoalPriority, string> = { low: 'Basse', normal: 'Normale', high: 'Haute' };
export const UNIT_LABEL: Record<GoalUnit, string> = {
  number: 'Nombre', percent: 'Pourcentage (%)', kg: 'Kilogrammes (kg)', km: 'Kilomètres (km)', hours: 'Heures (h)',
  pages: 'Pages', fcfa: 'FCFA', currency: 'Autre devise', custom: 'Unité personnalisée',
};
const UNIT_SUFFIX: Partial<Record<GoalUnit, string>> = { percent: '%', kg: 'kg', km: 'km', hours: 'h', pages: 'pages', fcfa: 'FCFA' };

export const unitSuffix = (g: Pick<Goal, 'unit' | 'unitLabel'>) =>
  g.unit === 'currency' || g.unit === 'custom' ? g.unitLabel.trim() : UNIT_SUFFIX[g.unit] ?? '';

/** Nombre au format français, unité comprise (FCFA sans décimales). */
export function fmtValue(v: number | null, g: Pick<Goal, 'unit' | 'unitLabel'>): string {
  if (v === null || !Number.isFinite(v)) return '—';
  const digits = g.unit === 'fcfa' ? 0 : 2;
  const n = v.toLocaleString('fr-FR', { maximumFractionDigits: digits });
  const u = unitSuffix(g);
  return u ? `${n}${u === '%' ? ' %' : ` ${u}`}` : n;
}

/** Lecture d'un nombre saisi à la française (« 1 250,5 »). `null` si vide ou invalide. */
export function parseNumber(s: string): number | null {
  const t = s.replace(/[\s  ]/g, '').replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

// ---------- Complétude SMART ----------

export type SmartKey = 'S' | 'M' | 'A' | 'R' | 'T';
export const SMART_NAMES: Record<SmartKey, string> = { S: 'Spécifique', M: 'Mesurable', A: 'Atteignable', R: 'Réaliste et pertinent', T: 'Temporel' };

/**
 * Vérifie que les champs nécessaires sont renseignés. Ne prétend pas juger si l'objectif est atteignable :
 * c'est une vérification de complétude, pas une garantie.
 */
export function smartCheck(g: Goal): { ok: Record<SmartKey, boolean>; missing: Record<SmartKey, string[]>; complete: boolean } {
  const missing: Record<SmartKey, string[]> = { S: [], M: [], A: [], R: [], T: [] };
  if (!g.title.trim()) missing.S.push('titre');
  if (!g.specific.trim()) missing.S.push('objectif précis');
  if (!g.outcome.trim()) missing.S.push('résultat souhaité');
  if (!g.indicator.trim()) missing.M.push('indicateur');
  if ((g.unit === 'currency' || g.unit === 'custom') && !g.unitLabel.trim()) missing.M.push(g.unit === 'currency' ? 'devise' : 'unité');
  if (g.initial === null) missing.M.push('valeur initiale');
  if (g.target === null) missing.M.push('valeur cible');
  if (g.initial !== null && g.target !== null && g.initial === g.target) missing.M.push('valeurs initiale et cible différentes');
  if (!g.means.trim()) missing.A.push('moyens disponibles');
  if (!g.why.trim()) missing.R.push('importance');
  if (!g.start) missing.T.push('date de début');
  if (!g.deadline) missing.T.push('date limite');
  if (g.start && g.deadline && g.deadline < g.start) missing.T.push('date limite postérieure au début');
  const ok = Object.fromEntries((Object.keys(missing) as SmartKey[]).map((k) => [k, missing[k].length === 0])) as Record<SmartKey, boolean>;
  return { ok, missing, complete: Object.values(ok).every(Boolean) };
}

// ---------- Mesures et progression du résultat ----------

/** Mesures triées chronologiquement (date, puis instant de saisie). */
export const sortMeasures = (ms: GoalMeasure[]) => [...ms].sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));

/** Valeur actuelle : dernière mesure, sinon valeur initiale. */
export function currentValue(g: Goal, ms: GoalMeasure[]): number | null {
  const s = sortMeasures(ms.filter((m) => m.goalId === g.id));
  return s.length ? s[s.length - 1].value : g.initial;
}

export type ResultProgress =
  | { kind: 'ok'; pct: number; bar: number; current: number; reached: boolean }
  | { kind: 'incomplete' }   // initiale ou cible manquante
  | { kind: 'config' };      // initiale = cible : configuration à corriger

/**
 * Progression du résultat = (actuelle − initiale) / (cible − initiale) × 100.
 * Fonctionne pour une hausse comme pour une baisse. La valeur réelle est conservée (dépassement, recul) ;
 * seule la barre est bornée entre 0 et 100.
 */
export function resultProgress(g: Goal, ms: GoalMeasure[]): ResultProgress {
  if (g.initial === null || g.target === null) return { kind: 'incomplete' };
  if (g.initial === g.target) return { kind: 'config' };
  const current = currentValue(g, ms) ?? g.initial;
  const pct = ((current - g.initial) / (g.target - g.initial)) * 100;
  return { kind: 'ok', pct, bar: Math.max(0, Math.min(100, pct)), current, reached: pct >= 100 };
}

// ---------- Progression des actions ----------

export const goalLists = (g: Goal, lists: TaskList[]) => {
  const own = lists.filter((l) => l.goalId === g.id);
  const rank = (id: string) => { const i = g.listOrder.indexOf(id); return i < 0 ? Number.MAX_SAFE_INTEGER : i; };
  return own.sort((a, b) => rank(a.id) - rank(b.id) || a.order - b.order);
};

/**
 * Tâches éligibles : dans les listes associées, hors corbeille, hors annulées, hors occurrences récurrentes
 * futures pas encore disponibles. Une tâche terminée puis archivée reste comptée (son rattachement est historique).
 */
export function eligibleTasks(tasks: Task[], listIds: Set<string>, today: string): Task[] {
  return tasks.filter((t) => {
    if (!listIds.has(t.listId) || t.deletedAt) return false;
    if (t.status === 'cancelled') return false;
    if (t.status === 'archived') return !!t.completedAt;
    if (t.status === 'todo' && t.recurrence && t.seriesId && t.id !== t.seriesId && !!t.dueDate && t.dueDate > today) return false;
    return true;
  });
}

export type ActionProgress = { kind: 'ok'; done: number; total: number; pct: number } | { kind: 'none' };

/** Tâches terminées / tâches éligibles. Sans tâche : « Non calculable », jamais 0 % ni 100 %. */
export function actionProgress(g: Goal, lists: TaskList[], tasks: Task[], today: string): ActionProgress {
  const ids = new Set(lists.filter((l) => l.goalId === g.id).map((l) => l.id));
  const el = eligibleTasks(tasks, ids, today);
  if (!el.length) return { kind: 'none' };
  const done = el.filter((t) => t.status === 'done' || (t.status === 'archived' && !!t.completedAt)).length;
  return { kind: 'ok', done, total: el.length, pct: (done / el.length) * 100 };
}

// ---------- Échéance et états ----------

export const isOngoing = (g: Goal) => g.state === 'active' || g.state === 'paused';
/** Objectif actif sans indicateur ni critères SMART (ex. titre « 45 ») : rangé avec les brouillons, hors des indicateurs suivis. */
export const isIncomplete = (g: Goal) => isOngoing(g) && g.target === null && !smartCheck(g).complete;
/** Objectif réellement suivi (compté dans les indicateurs). */
export const isTracked = (g: Goal) => isOngoing(g) && !isIncomplete(g);

/** Information dérivée : l'objectif n'est pas « échoué », il est simplement en retard sur sa date limite. */
export const isOverdue = (g: Goal, today: string) => isOngoing(g) && !!g.deadline && g.deadline < today;

/** Jours restants (négatif si dépassé), `null` sans échéance. */
export const daysLeft = (g: Goal, today: string) => (g.deadline ? daysBetween(today, g.deadline) : null);

/** Temps écoulé entre début et échéance, pour situer la progression (sans la fusionner avec elle). */
export function timeElapsed(g: Goal, today: string): number | null {
  if (!g.start || !g.deadline || g.deadline <= g.start) return null;
  const total = daysBetween(g.start, g.deadline);
  return Math.max(0, Math.min(100, (daysBetween(g.start, today) / total) * 100));
}

/** Écart entre résultat obtenu et cible, dans le sens de l'objectif (positif = au-delà de la cible). */
export function gapText(g: Goal, ms: GoalMeasure[]): string {
  const cur = currentValue(g, ms);
  if (cur === null || g.target === null || g.initial === null || g.initial === g.target) return '';
  const up = g.target > g.initial;
  const d = up ? cur - g.target : g.target - cur;
  if (Math.abs(d) < 1e-9) return 'Cible atteinte exactement.';
  const abs = fmtValue(Math.abs(d), g);
  return d > 0 ? `Cible dépassée de ${abs}.` : `Il manque ${abs} pour atteindre la cible.`;
}

/** Listes de l'objectif dont la date limite approche (suggestions de Ma journée). */
export function goalDeadlineByList(goals: Goal[], lists: TaskList[], today: string, horizon = 14): Map<string, Goal> {
  const near = new Map(goals.filter((g) => g.state === 'active' && g.deadline && daysBetween(today, g.deadline) <= horizon).map((g) => [g.id, g]));
  const out = new Map<string, Goal>();
  for (const l of lists) if (l.goalId && near.has(l.goalId) && !l.archived) out.set(l.id, near.get(l.goalId)!);
  return out;
}

export function goalText(g: Goal): string {
  return [g.title, g.description, g.domain, g.specific, g.outcome, g.indicator, g.means, g.skills, g.obstacles, g.why, g.coherence, g.constraints,
    g.review ? Object.values(g.review).join('\n') : ''].join('\n');
}

/** Message à afficher quand un déplacement de tâche change l'objectif auquel elle contribue (sinon chaîne vide). */
export function goalChangeMessage(from: Pick<Goal, 'id' | 'title'> | null, to: Pick<Goal, 'id' | 'title'> | null): string {
  if ((from?.id ?? null) === (to?.id ?? null)) return '';
  if (from && to) return `Elle contribue désormais à l'objectif « ${to.title} » au lieu de « ${from.title} ».`;
  if (to) return `Elle contribue désormais à l'objectif « ${to.title} ».`;
  return `Elle ne contribue plus à l'objectif « ${from!.title} ».`;
}

/** 3.14 : horizon d'un objectif. Court : échéance dans 3 mois ou moins (ou dépassée) ; moyen : 3 à 12 mois ; long : plus de 12 mois. */
export const HORIZON_LABEL: Record<GoalHorizon, string> = { short: 'Court terme', medium: 'Moyen terme', long: 'Long terme' };
export const HORIZON_SHORT: Record<GoalHorizon, string> = { short: 'Court', medium: 'Moyen', long: 'Long' };
export const HORIZONS: GoalHorizon[] = ['short', 'medium', 'long'];
export function goalHorizon(g: Pick<Goal, 'horizon' | 'deadline'>, today: string): GoalHorizon | null {
  if (g.horizon) return g.horizon;
  if (!g.deadline) return null;
  const days = daysBetween(today, g.deadline);
  return days <= 92 ? 'short' : days <= 366 ? 'medium' : 'long';
}
