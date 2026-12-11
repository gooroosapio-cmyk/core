import type { Recurrence } from '../data/types';
import { addDays, addMonths, weekday } from './dates';

export const RECURRENCE_LABEL: Record<Recurrence['kind'], string> = {
  daily: 'Tous les jours', weekdays: 'Jours ouvrables', weekly: 'Toutes les semaines',
  monthly: 'Tous les mois', yearly: 'Tous les ans', custom: 'Personnalisée',
};

const UNIT_PLURAL = { day: 'jours', week: 'semaines', month: 'mois', year: 'ans' } as const;
const UNIT_ONE = { day: 'Tous les jours', week: 'Toutes les semaines', month: 'Tous les mois', year: 'Tous les ans' } as const;

export function describeRecurrence(r: Recurrence): string {
  if (r.kind !== 'custom') return RECURRENCE_LABEL[r.kind];
  const n = Math.max(1, Math.floor(r.interval) || 1);
  if (n === 1) return UNIT_ONE[r.unit];
  return `${r.unit === 'week' ? 'Toutes les' : 'Tous les'} ${n} ${UNIT_PLURAL[r.unit]}`;
}

/** Prochaine échéance d'une série à partir de l'échéance de l'occurrence close. */
export function nextDue(r: Recurrence, from: string): string {
  switch (r.kind) {
    case 'daily': return addDays(from, 1);
    case 'weekdays': {
      let d = addDays(from, 1);
      while (weekday(d) === 0 || weekday(d) === 6) d = addDays(d, 1);
      return d;
    }
    case 'weekly': return addDays(from, 7);
    case 'monthly': return addMonths(from, 1);
    case 'yearly': return addMonths(from, 12);
    case 'custom': {
      const n = Math.max(1, Math.floor(r.interval) || 1);
      if (r.unit === 'day') return addDays(from, n);
      if (r.unit === 'week') return addDays(from, 7 * n);
      if (r.unit === 'month') return addMonths(from, n);
      return addMonths(from, 12 * n);
    }
  }
}

/** Identifiant déterministe de l'occurrence suivante : une double validation ne peut pas créer deux occurrences. */
export const occurrenceId = (seriesId: string, due: string) => `${seriesId}@${due}`;
