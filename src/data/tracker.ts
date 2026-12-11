import { useLiveQuery } from 'dexie-react-hooks';
import { db, nowIso, uid } from './db';
import { saving } from './save';
import type { Habit, TrackKind } from './types';
import { completeTask, reopenTask } from './actions';
import { openOccurrence, type TrackItem } from '../domain/tracker';

export const useHabits = () => useLiveQuery(() => db.habits.toArray(), []) ?? [];
export const useTrackLogs = () => useLiveQuery(() => db.trackLogs.toArray(), []) ?? [];

export function blankHabit(today: string): Omit<Habit, 'id' | 'order' | 'createdAt' | 'updatedAt'> {
  return { title: '', icon: '', tone: 'sauge', kind: 'check', schedule: { kind: 'daily' }, start: today, archived: false };
}

export const createHabit = (h: Omit<Habit, 'id' | 'order' | 'createdAt' | 'updatedAt'>) => saving(async () => {
  if (!h.title.trim()) throw new Error("Donne un nom à l'habitude.");
  if (h.schedule.kind === 'days' && !h.schedule.days.length) throw new Error('Choisis au moins un jour.');
  const now = nowIso();
  const habit: Habit = { ...h, title: h.title.trim(), id: uid(), order: Date.now(), createdAt: now, updatedAt: now };
  await db.habits.add(habit);
  return habit;
});

export const updateHabit = (id: string, patch: Partial<Habit>) => saving(async () => {
  if (patch.schedule?.kind === 'days' && !patch.schedule.days.length) throw new Error('Choisis au moins un jour.');
  await db.habits.update(id, { ...patch, updatedAt: nowIso() });
});

/** Supprime une habitude et ses pointages (les tâches ne sont jamais touchées). */
export const deleteHabit = (id: string) => saving(async () => {
  await db.transaction('rw', db.habits, db.trackLogs, async () => {
    await db.trackLogs.where('key').equals(id).delete();
    await db.habits.delete(id);
  });
});

/** Change la façon de pointer : oui/non ou mesure en %. Pour une série, toutes les occurrences ouvertes suivent. */
export const setTrackKind = (item: TrackItem, kind: TrackKind) => saving(async () => {
  if (item.source === 'habit') { await db.habits.update(item.key, { kind, updatedAt: nowIso() }); return; }
  await db.tasks.where('seriesId').equals(item.seriesId!).filter((t) => t.status === 'todo').modify({ trackKind: kind, updatedAt: nowIso() });
  const head = await db.tasks.get(item.seriesId!);
  if (head && head.status === 'todo') await db.tasks.update(head.id, { trackKind: kind });
});

/**
 * Pointe un jour programmé. value : % d'accomplissement (100 = fait, 0 = non fait).
 * Série : une valeur > 0 termine l'occurrence du jour (l'occurrence suivante est créée comme d'habitude).
 */
export const markDay = (item: TrackItem, date: string, value: number, today: string) => saving(async () => {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const occ = item.source === 'series' ? openOccurrence(item, date, today) : undefined;
  if (occ && v > 0) await completeTask(occ.id, today);
  // Occurrence datée de ce jour terminée à 100 % : elle fait foi, pas besoin de pointage.
  if (occ && v === 100 && occ.dueDate === date) { await db.trackLogs.delete(`${item.key}|${date}`); return; }
  await db.trackLogs.put({ id: `${item.key}|${date}`, key: item.key, date, value: v, at: nowIso() });
});

/** Annule le pointage d'un jour (série : l'occurrence du jour est rouverte). */
export const clearDay = (item: TrackItem, date: string) => saving(async () => {
  await db.trackLogs.delete(`${item.key}|${date}`);
  if (item.source === 'series') {
    const occ = item.occurrences.find((t) => t.dueDate === date && t.status === 'done');
    if (occ) {
      await reopenTask(occ.id);
      // L'occurrence suivante créée automatiquement, encore intacte, disparaît : pas de doublon ouvert.
      const auto = await db.tasks.where('seriesId').equals(item.seriesId!)
        .filter((t) => t.id !== occ.id && t.status === 'todo' && !!t.dueDate && t.dueDate > date && t.createdAt === t.updatedAt && !t.deletedAt).toArray();
      await db.tasks.bulkDelete(auto.map((t) => t.id));
    }
  }
});
