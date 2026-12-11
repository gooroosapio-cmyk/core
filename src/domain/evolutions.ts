import type { Knowledge, Resource, ReviewLog, Task } from '../data/types';
import { addDays, addMonths, weekday } from './dates';
import { dayState, dayValue, type TrackItem } from './tracker';

export interface Bucket { start: string; label: string; value: number }

const SHORT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' });
const fmt = (f: Intl.DateTimeFormat, d: string) => f.format(new Date(d + 'T12:00:00Z')).replace('.', '');

export const mondayOf = (d: string) => addDays(d, -((weekday(d) + 6) % 7));

/** Semaines (lundi) se terminant par la semaine en cours. */
export function weekStarts(today: string, n: number): string[] {
  const m = mondayOf(today);
  return Array.from({ length: n }, (_, i) => addDays(m, -7 * (n - 1 - i)));
}
export function monthStarts(today: string, n: number): string[] {
  const m = today.slice(0, 7) + '-01';
  return Array.from({ length: n }, (_, i) => addMonths(m, -(n - 1 - i)));
}

/** Tâches terminées par semaine (hors corbeille). */
export function doneByWeek(tasks: Task[], today: string, n = 12): Bucket[] {
  const starts = weekStarts(today, n);
  const counts = new Map(starts.map((s) => [s, 0]));
  for (const t of tasks) {
    if (t.deletedAt || !t.completedAt || t.status !== 'done' && t.status !== 'archived') continue;
    const w = mondayOf(t.completedAt.slice(0, 10));
    if (counts.has(w)) counts.set(w, counts.get(w)! + 1);
  }
  return starts.map((s) => ({ start: s, label: fmt(SHORT, s), value: counts.get(s)! }));
}

/** Taux de pointage du tracker par semaine : jours programmés et passés seulement (les jours non programmés ne comptent pas). */
export function trackerByWeek(items: TrackItem[], logs: Map<string, number>, today: string, n = 12): (Bucket & { scheduled: number })[] {
  return weekStarts(today, n).map((s) => {
    let sum = 0, scheduled = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(s, i);
      if (d > today) break;
      for (const it of items) {
        const st = dayState(it, d, today, logs);
        if (st === 'off' || st === 'extra' || st === 'future' || st === 'pending') continue;
        scheduled++; sum += dayValue(it, d, logs) ?? 0;
      }
    }
    return { start: s, label: fmt(SHORT, s), value: scheduled ? Math.round(sum / scheduled) : 0, scheduled };
  });
}

/** Fiches créées et révisions faites par mois. */
export function knowledgeByMonth(knowledge: Knowledge[], reviews: ReviewLog[], today: string, n = 6): { created: Bucket[]; reviewed: Bucket[] } {
  const starts = monthStarts(today, n);
  const count = (dates: string[]) => starts.map((s) => ({ start: s, label: fmt(MONTH, s), value: dates.filter((d) => d.slice(0, 7) === s.slice(0, 7)).length }));
  return { created: count(knowledge.map((k) => k.createdAt.slice(0, 10))), reviewed: count(reviews.map((r) => r.date.slice(0, 10))) };
}

/** Prélèvements confirmés par mois, une série par devise (aucune addition entre devises). */
export function paymentsByMonth(resources: Resource[], today: string, n = 6): { currency: string; buckets: Bucket[] }[] {
  const starts = monthStarts(today, n);
  const by = new Map<string, Map<string, number>>();
  for (const r of resources) for (const p of r.sub?.payments ?? []) {
    const m = by.get(p.currency) ?? new Map<string, number>();
    m.set(p.date.slice(0, 7), (m.get(p.date.slice(0, 7)) ?? 0) + p.amount);
    by.set(p.currency, m);
  }
  return [...by].sort(([a], [b]) => a.localeCompare(b)).map(([currency, m]) => ({ currency, buckets: starts.map((s) => ({ start: s, label: fmt(MONTH, s), value: m.get(s.slice(0, 7)) ?? 0 })) }));
}
