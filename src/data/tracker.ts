import { useSharedList } from './live';
import { db, nowIso, uid } from './db';
import { saving } from './save';
import type { Habit, HabitSchedule, Task, TrackKind } from './types';
import { completeTask, recurrencePatch, reopenTask } from './actions';
import { openOccurrence, toRecurrence, type TrackItem } from '../domain/tracker';

export const useHabits = () => useSharedList('habits', () => db.habits.toArray());
export const useTrackLogs = () => useSharedList('trackLogs', () => db.trackLogs.toArray());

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
  if (patch.title !== undefined && !patch.title.trim()) throw new Error("Donne un nom à l'habitude.");
  if (patch.schedule?.kind === 'days' && !patch.schedule.days.length) throw new Error('Choisis au moins un jour.');
  await db.habits.update(id, { ...patch, updatedAt: nowIso() });
});

export interface SeriesPatch { title: string; icon: string; tone: string; kind: TrackKind; /** Absent = rythme inchangé. */ schedule?: HabitSchedule }
/**
 * Modifie une habitude née d'une tâche répétée : la tâche ouverte change, les suivantes en héritent.
 * La dernière occurrence terminée suit aussi : si on annule son pointage, elle rouvre avec les mêmes réglages.
 */
export const updateSeries = (item: TrackItem, p: SeriesPatch, today: string) => saving(async () => {
  const title = p.title.trim();
  if (!title) throw new Error("Donne un nom à l'habitude.");
  if (p.schedule?.kind === 'days' && !p.schedule.days.length) throw new Error('Choisis au moins un jour.');
  await patchSeries(item, (t) => ({
    title, trackIcon: p.icon, trackTone: p.tone, trackKind: p.kind, ...(t.seriesTemplate ? { seriesTemplate: { ...t.seriesTemplate, title } } : {}),
    ...(p.schedule && t.recurrence ? recurrencePatch(t, toRecurrence(p.schedule), today) : {}),
  }));
});

/** Applique un changement à la tâche ouverte de la série et à la dernière occurrence terminée. */
const patchSeries = (item: TrackItem, patch: (t: Task) => Partial<Task>) => db.transaction('rw', db.tasks, async () => {
  const all = (await db.tasks.bulkGet(item.occurrences.map((t) => t.id))).filter((t): t is Task => !!t && !t.deletedAt);
  const last = all.filter((t) => t.status === 'done').sort((a, b) => (a.completedAt ?? '').localeCompare(b.completedAt ?? '')).pop();
  for (const t of all.filter((x) => x.status === 'todo' || x === last)) {
    // Occurrence créée d'office et jamais touchée : elle le reste, pour que « annuler le pointage » puisse la retirer.
    await db.tasks.update(t.id, { ...patch(t), ...(t.createdAt === t.updatedAt && last ? {} : { updatedAt: nowIso() }) });
  }
});

/** Favori : habitude mise en tête ; pour une tâche répétée, c'est son étoile « importante », reprise par les suivantes. */
export const setFavorite = (item: TrackItem, on: boolean) => saving(async () => {
  if (item.source === 'habit') { await db.habits.update(item.key, { favorite: on, updatedAt: nowIso() }); return; }
  await patchSeries(item, (t) => ({ important: on, ...(t.seriesTemplate ? { seriesTemplate: { ...t.seriesTemplate, important: on } } : {}) }));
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
