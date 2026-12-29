import type { Habit, HabitSchedule, Recurrence, Task, TrackKind, TrackLog } from '../data/types';
import { addDays, daysBetween, weekday } from './dates';
import { describeRecurrence, modeOf, nextDue } from './recurrence';
import { isLive } from './views';

/**
 * Tracker : une habitude dédiée ou une série de tâches récurrentes.
 * Règle centrale : un jour où l'action n'est pas programmée est neutre, jamais « non effectué ».
 */
export interface TrackItem {
  key: string;                 // id de l'habitude, ou « s:seriesId »
  source: 'habit' | 'series';
  title: string;
  icon: string;
  tone: string;
  kind: TrackKind;
  /** Habitude favorite, ou tâche répétée marquée d'une étoile. */
  favorite: boolean;
  start: string;
  habit?: Habit;
  seriesId?: string;
  /** Occurrences de la série (toutes, y compris terminées). */
  occurrences: Task[];
  /** Jours programmés connus jusqu'à l'horizon (série : règle + échéances réelles). */
  scheduled: (d: string) => boolean;
  scheduleText: string;
}

export type DayState = 'off' | 'future' | 'pending' | 'done' | 'partial' | 'missed' | 'extra';

export const WEEKDAY_SHORT = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const WEEKDAY_LONG = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

export function scheduleText(s: HabitSchedule): string {
  if (s.kind === 'daily') return 'Tous les jours';
  if (s.kind === 'every') return s.n <= 1 ? 'Tous les jours' : `Tous les ${s.n} jours`;
  const days = [...s.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  if (days.length === 7) return 'Tous les jours';
  if (days.length === 5 && !days.includes(0) && !days.includes(6)) return 'Du lundi au vendredi';
  return days.map((d) => WEEKDAY_LONG[d]).join(', ').replace(/^./, (c) => c.toUpperCase());
}

export function habitScheduled(h: Pick<Habit, 'schedule' | 'start'>, d: string): boolean {
  if (d < h.start) return false;
  const s = h.schedule;
  if (s.kind === 'daily') return true;
  if (s.kind === 'days') return s.days.includes(weekday(d));
  return daysBetween(h.start, d) % Math.max(1, Math.floor(s.n) || 1) === 0;
}

/** Répétition d'une tâche exprimée comme les jours d'une habitude ; null = répétition plus riche (mensuelle, après réalisation…), à garder telle quelle. */
export function toSchedule(r: Recurrence): HabitSchedule | null {
  const mode = modeOf(r);
  if (mode === 'days') return { kind: 'days', days: r.days ?? [] };
  if (mode === 'after') return null;
  if (r.kind === 'daily') return { kind: 'daily' };
  if (r.kind === 'weekdays') return { kind: 'days', days: [1, 2, 3, 4, 5] };
  if (r.kind === 'custom' && r.unit === 'day') return r.interval > 1 ? { kind: 'every', n: r.interval } : { kind: 'daily' };
  return null;
}
export function toRecurrence(s: HabitSchedule): Recurrence {
  if (s.kind === 'days') return { kind: 'weekly', interval: 1, unit: 'week', mode: 'days', days: [...s.days].sort((a, b) => a - b) };
  if (s.kind === 'every' && s.n > 1) return { kind: 'custom', interval: s.n, unit: 'day', mode: 'fixed' };
  return { kind: 'daily', interval: 1, unit: 'day', mode: 'fixed' };
}
/** La série porte encore cette occurrence ouverte (celle qui donne son nom, sa couleur et son rythme à la carte). */
export const openTask = (item: TrackItem) => item.occurrences.find((t) => isLive(t) && t.status === 'todo' && !!t.recurrence);

const seriesKey = (t: Task) => t.seriesId ?? t.id;

/** Habitudes actives + séries récurrentes actives (une occurrence ouverte dans une liste vivante). */
export function trackItems(habits: Habit[], tasks: Task[], liveListIds: Set<string>, horizon: string): TrackItem[] {
  const out: TrackItem[] = habits.filter((h) => !h.archived).sort((a, b) => a.order - b.order).map((h) => ({
    key: h.id, source: 'habit', title: h.title, icon: h.icon, tone: h.tone, kind: h.kind, favorite: !!h.favorite, start: h.start, habit: h,
    occurrences: [], scheduled: (d: string) => habitScheduled(h, d), scheduleText: scheduleText(h.schedule),
  }));
  const series = new Map<string, Task[]>();
  for (const t of tasks) {
    if (t.deletedAt || (!t.recurrence && !t.seriesId)) continue;
    const k = seriesKey(t);
    series.set(k, [...(series.get(k) ?? []), t]);
  }
  for (const [sid, occ] of series) {
    const open = occ.find((t) => isLive(t) && t.status === 'todo' && !!t.recurrence && liveListIds.has(t.listId));
    if (!open) continue;
    const dues = occ.map((t) => t.dueDate).filter(Boolean) as string[];
    const start = dues.length ? dues.reduce((a, b) => (a < b ? a : b)) : open.createdAt.slice(0, 10);
    const days = new Set<string>(dues);
    let d = start;
    for (let i = 0; i < 800 && d <= horizon; i++) { days.add(d); d = nextDue(open.recurrence!, d); }
    out.push({
      key: `s:${sid}`, source: 'series', title: (open.seriesTemplate ?? open).title, icon: open.trackIcon ?? '', tone: open.trackTone ?? 'sauge', kind: open.trackKind ?? 'check', favorite: (open.seriesTemplate ?? open).important, start,
      seriesId: sid, occurrences: occ, scheduled: (x: string) => x >= start && days.has(x), scheduleText: describeRecurrence(open.recurrence!),
    });
  }
  return out;
}

export const TONES = ['sauge', 'lavande', 'rose', 'lin', 'ciel', 'graphite'];
export type TrackSort = 'rank' | 'tone';
export interface TrackGroup { key: string; label: string; tone?: string; items: TrackItem[] }
const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

/**
 * Ordre d'affichage : favoris en tête, puis « du jour » et « libres » (rank) ou une couleur après l'autre (tone).
 * Dans chaque groupe, les habitudes sont rangées par couleur, sinon dans leur ordre d'origine. Pointer ne déplace rien.
 */
export function trackGroups(items: TrackItem[], today: string, sort: TrackSort): TrackGroup[] {
  const toneAt = (i: TrackItem) => { const n = TONES.indexOf(i.tone); return n < 0 ? TONES.length : n; };
  const groups = new Map<string, TrackGroup>([['fav', { key: 'fav', label: 'Favoris', items: [] }]]);
  if (sort === 'rank') { groups.set('today', { key: 'today', label: 'Du jour', items: [] }); groups.set('free', { key: 'free', label: "Libres aujourd'hui", items: [] }); }
  for (const i of [...items].sort((a, b) => toneAt(a) - toneAt(b))) {
    const key = i.favorite ? 'fav' : sort === 'tone' ? i.tone : i.scheduled(today) ? 'today' : 'free';
    if (!groups.has(key)) groups.set(key, { key, label: cap(i.tone), tone: i.tone, items: [] });
    groups.get(key)!.items.push(i);
  }
  return [...groups.values()].filter((g) => g.items.length);
}

/** Valeur du jour : pointage explicite, sinon occurrence terminée (100 %), sinon rien. */
export function dayValue(item: TrackItem, d: string, logs: Map<string, number>): number | null {
  const v = logs.get(`${item.key}|${d}`);
  if (v !== undefined) return v;
  if (item.source === 'series') {
    const done = item.occurrences.some((t) => t.dueDate === d && !t.deletedAt && (t.status === 'done' || (t.status === 'archived' && !!t.completedAt)));
    if (done) return 100;
  }
  return null;
}

export function dayState(item: TrackItem, d: string, today: string, logs: Map<string, number>): DayState {
  const v = dayValue(item, d, logs);
  if (!item.scheduled(d)) return v && v > 0 ? 'extra' : 'off';
  if (v !== null) return v >= 100 ? 'done' : v > 0 ? 'partial' : 'missed';
  if (d > today) return 'future';
  if (d === today) return 'pending';
  return 'missed';
}

export const logMap = (logs: TrackLog[]) => new Map(logs.map((l) => [l.id, l.value]));

/** Série en cours : jours programmés consécutifs réussis (partiel compris) ; aujourd'hui non pointé ne casse rien. */
export function streak(item: TrackItem, today: string, logs: Map<string, number>): number {
  let n = 0;
  let d = today;
  for (let i = 0; i < 730 && d >= item.start; i++, d = addDays(d, -1)) {
    if (!item.scheduled(d)) continue;
    const s = dayState(item, d, today, logs);
    if (s === 'pending') continue;
    if (s === 'done' || s === 'partial') n++;
    else break;
  }
  return n;
}

/** Taux de réussite sur les N derniers jours programmés et passés (aujourd'hui inclus s'il est pointé). */
export function successRate(item: TrackItem, today: string, logs: Map<string, number>, days = 30): number | null {
  let sum = 0, count = 0;
  for (let i = 0, d = today; i < days; i++, d = addDays(d, -1)) {
    if (d < item.start) break;
    if (!item.scheduled(d)) continue;
    const s = dayState(item, d, today, logs);
    if (s === 'pending') continue;
    count++;
    sum += s === 'done' ? 100 : s === 'partial' ? (dayValue(item, d, logs) ?? 0) : 0;
  }
  return count ? sum / count : null;
}

/** Grille calendrier : colonnes = semaines (lundi → dimanche), la dernière contient aujourd'hui. */
export function weekGrid(today: string, weeks: number): string[][] {
  const monday = addDays(today, -((weekday(today) + 6) % 7));
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(monday, (w - weeks + 1) * 7 + i)));
}

/** Occurrence ouverte d'une série programmée ce jour-là ; pour aujourd'hui, une occurrence sans échéance convient aussi. */
export function openOccurrence(item: TrackItem, d: string, today?: string): Task | undefined {
  return item.occurrences.find((t) => isLive(t) && t.status === 'todo' && t.dueDate === d)
    ?? (d === today ? item.occurrences.find((t) => isLive(t) && t.status === 'todo' && !t.dueDate) : undefined);
}

/** Une journée est « tenue » si toutes les actions programmées ce jour-là sont pointées (partiel compris). */
export type DayRun = 'kept' | 'missed' | 'free' | 'pending' | 'future';

export function dayRun(items: TrackItem[], d: string, today: string, logs: Map<string, number>): DayRun {
  if (d > today) return 'future';
  const due = items.filter((i) => d >= i.start && i.scheduled(d));
  if (!due.length) return 'free';
  const ok = due.every((i) => { const s = dayState(i, d, today, logs); return s === 'done' || s === 'partial'; });
  if (ok) return 'kept';
  return d === today ? 'pending' : 'missed';
}

/**
 * Série globale façon « flamme » : jours consécutifs tenus. Un jour libre ne casse rien (il « gèle » la série),
 * aujourd'hui non terminé non plus. Record = plus longue série sur 2 ans.
 */
export function globalStreak(items: TrackItem[], today: string, logs: Map<string, number>): { current: number; best: number; keptToday: boolean; freezes: number } {
  let current = 0, best = 0, run = 0, freezes = 0, broken = false;
  const keptToday = dayRun(items, today, today, logs) === 'kept';
  for (let i = 0, d = today; i < 730; i++, d = addDays(d, -1)) {
    const r = dayRun(items, d, today, logs);
    if (r === 'pending' || r === 'future') continue;
    if (r === 'free') { if (!broken && current) freezes++; continue; }
    if (r === 'kept') { run++; if (!broken) current++; }
    else { broken = true; best = Math.max(best, run); run = 0; }
  }
  best = Math.max(best, run, current);
  return { current, best, keptToday, freezes };
}

/** Les 7 derniers jours (le dernier = aujourd'hui) pour la bande hebdomadaire. */
export function weekRuns(items: TrackItem[], today: string, logs: Map<string, number>): { date: string; run: DayRun }[] {
  return Array.from({ length: 7 }, (_, k) => { const d = addDays(today, k - 6); return { date: d, run: dayRun(items, d, today, logs) }; });
}

/** Fréquence réelle sur 4 semaines et retard : la série est-elle à jour ? */
export function seriesHealth(item: TrackItem, today: string, logs: Map<string, number>): { done: number; planned: number; late: number; status: 'ok' | 'late' | 'new' } {
  let done = 0, planned = 0, late = 0, lateRun = true;
  for (let i = 0, d = today; i < 28; i++, d = addDays(d, -1)) {
    if (d < item.start) break;
    if (!item.scheduled(d)) continue;
    const s = dayState(item, d, today, logs);
    if (s === 'pending') continue;
    planned++;
    if (s === 'done' || s === 'partial') { done++; lateRun = false; }
    else if (lateRun) late++;
  }
  return { done, planned, late, status: planned === 0 ? 'new' : late > 0 ? 'late' : 'ok' };
}
