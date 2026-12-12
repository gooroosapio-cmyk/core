import type { Recurrence, RecurrenceMode, Task } from '../data/types';
import { addDays, weekday } from './dates';

export const RECURRENCE_LABEL: Record<Recurrence['kind'], string> = {
  daily: 'Tous les jours', weekdays: 'Jours ouvrables', weekly: 'Toutes les semaines',
  monthly: 'Tous les mois', yearly: 'Tous les ans', custom: 'Personnalisée',
};
export const MODE_LABEL: Record<RecurrenceMode, string> = { fixed: 'Date fixe', after: 'Après réalisation', days: 'Jours programmés' };
export const MODE_HINT: Record<RecurrenceMode, string> = {
  fixed: 'Calendrier fixe : un retard ne décale jamais la date suivante (loyer, facture…).',
  after: 'La suivante part du jour où tu termines (ex. arroser 3 jours après la dernière fois).',
  days: 'Seulement les jours de la semaine choisis.',
};
export const WEEKDAYS_SHORT = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

const UNIT_PLURAL = { day: 'jours', week: 'semaines', month: 'mois', year: 'ans' } as const;
const UNIT_ONE = { day: 'Tous les jours', week: 'Toutes les semaines', month: 'Tous les mois', year: 'Tous les ans' } as const;

export const modeOf = (r: Recurrence): RecurrenceMode => r.mode ?? 'fixed';

function base(r: Recurrence): string {
  if (r.kind !== 'custom') return RECURRENCE_LABEL[r.kind];
  const n = Math.max(1, Math.floor(r.interval) || 1);
  if (n === 1) return UNIT_ONE[r.unit];
  return `${r.unit === 'week' ? 'Toutes les' : 'Tous les'} ${n} ${UNIT_PLURAL[r.unit]}`;
}

export function describeRecurrence(r: Recurrence): string {
  const mode = modeOf(r);
  if (mode === 'days') {
    const d = [...new Set(r.days ?? [])];
    if (!d.length) return 'Jours programmés';
    if (d.length === 7) return 'Tous les jours';
    return `Chaque ${WEEK_ORDER.filter((x) => d.includes(x)).map((x) => WEEKDAYS_SHORT[x].toLowerCase()).join(', ')}`;
  }
  const monthly = r.kind === 'monthly' || r.kind === 'yearly' || (r.kind === 'custom' && (r.unit === 'month' || r.unit === 'year'));
  const anchor = monthly && mode === 'fixed' && r.anchorDay ? (r.anchorDay >= 31 ? ' (dernier jour du mois)' : r.anchorDay >= 29 ? ` (le ${r.anchorDay}, ou le dernier jour)` : '') : '';
  return `${base(r)}${anchor}${mode === 'after' ? ', après réalisation' : ''}`;
}

/** Ajout de mois avec un jour d'ancrage : le 31 (ou un jour absent du mois) devient le dernier jour du mois. */
export function addMonthsAnchored(day: string, n: number, anchor?: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(anchor ?? d, last));
  return target.toISOString().slice(0, 10);
}

/** Jour suivant (strictement après `from`) parmi les jours de la semaine choisis. */
function nextWeekday(from: string, days: number[]): string {
  const set = new Set(days.length ? days : [weekday(from)]);
  let d = addDays(from, 1);
  for (let i = 0; i < 7 && !set.has(weekday(d)); i++) d = addDays(d, 1);
  return d;
}

/** Prochaine échéance d'une série après la date `from` (occurrence close, ou jour de réalisation en mode « après »). */
export function nextDue(r: Recurrence, from: string): string {
  if (modeOf(r) === 'days') return nextWeekday(from, r.days ?? []);
  const a = r.anchorDay;
  switch (r.kind) {
    case 'daily': return addDays(from, 1);
    case 'weekdays': return nextWeekday(from, [1, 2, 3, 4, 5]);
    case 'weekly': return addDays(from, 7);
    case 'monthly': return addMonthsAnchored(from, 1, a);
    case 'yearly': return addMonthsAnchored(from, 12, a);
    case 'custom': {
      const n = Math.max(1, Math.floor(r.interval) || 1);
      if (r.unit === 'day') return addDays(from, n);
      if (r.unit === 'week') return addDays(from, 7 * n);
      if (r.unit === 'month') return addMonthsAnchored(from, n, a);
      return addMonthsAnchored(from, 12 * n, a);
    }
  }
}

/** Le jour donné fait-il partie du calendrier de la série ? (utile pour aligner la première occurrence en mode « jours programmés ») */
export function firstOnOrAfter(r: Recurrence, day: string): string {
  if (modeOf(r) !== 'days' || !(r.days ?? []).length) return day;
  return (r.days ?? []).includes(weekday(day)) ? day : nextWeekday(day, r.days ?? []);
}

/** Date théorique de l'occurrence (base de calcul en date fixe). */
export const scheduleOf = (t: Task, today: string) => t.scheduledFor ?? t.dueDate ?? today;

/**
 * Date de l'occurrence suivante à la clôture.
 * - après réalisation : à partir du jour de clôture ;
 * - date fixe / jours programmés : à partir de la date théorique ; jamais dans le passé (pas de rafale d'occurrences).
 */
export function nextAfterCompletion(t: Task, today: string): string {
  const r = t.recurrence!;
  if (modeOf(r) === 'after') return nextDue(r, today);
  let due = nextDue(r, scheduleOf(t, today));
  for (let i = 0; due < today && i < 5000; i++) due = nextDue(r, due);
  return due;
}

/**
 * Une seule occurrence ouverte par série : si la date suivante du calendrier est déjà arrivée,
 * l'occurrence ouverte est « manquée » (historique, sans rouge) et la plus récente date échue devient l'occurrence ouverte.
 * Renvoie null si rien ne change (mode « après réalisation », pas d'échéance, ou suivante pas encore arrivée).
 */
export function rollTarget(t: Task, today: string): string | null {
  const r = t.recurrence;
  if (!r || t.status !== 'todo' || !t.dueDate || t.dueDate >= today || modeOf(r) === 'after') return null;
  let next = nextDue(r, scheduleOf(t, today));
  if (next > today) return null;
  for (let i = 0; i < 5000; i++) { const n2 = nextDue(r, next); if (n2 > today) break; next = n2; }
  return next;
}

/** Identifiant déterministe de l'occurrence suivante : une double validation ne peut pas créer deux occurrences. */
export const occurrenceId = (seriesId: string, due: string) => `${seriesId}@${due}`;

/** Une ligne par série (l'occurrence ouverte la plus proche), pour la vue Récurrentes. */
export function onePerSeries(tasks: Task[]): Task[] {
  const by = new Map<string, Task>();
  for (const t of tasks) {
    const k = t.seriesId ?? t.id;
    const cur = by.get(k);
    if (!cur || (t.dueDate ?? '9999') < (cur.dueDate ?? '9999')) by.set(k, t);
  }
  return [...by.values()];
}
