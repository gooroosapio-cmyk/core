import { addDays, dayOf, nextMonday, timeOf, zonedToUtc } from '../domain/dates';
import { isOngoing } from '../domain/goals';
import { laterUntil, taskVersion, type Notif, type NotifState } from '../domain/notifications';
import { isOpen } from '../domain/views';
import { getSettings, reminderToday, updateTask } from './actions';
import { db } from './db';
import { saving } from './save';
import type { NotifEntry, Task } from './types';

type Patch = Record<string, NotifEntry | null>;

/** Écarte l'état des objets supprimés, terminés ou d'une date dépassée. Les clés de `keep` viennent d'être écrites. */
async function cleaned(state: NotifState, keep: Patch): Promise<NotifState> {
  const out: NotifState = {};
  const old = addDays(new Date().toISOString().slice(0, 10), -30);
  for (const [key, e] of Object.entries(state)) {
    const [kind, first, date] = key.split(':');
    const id = kind === 'res' ? first : key.slice(kind.length + 1);
    let ok = key in keep;
    if (!ok && kind === 'task') { const t = await db.tasks.get(id); ok = !!t && isOpen(t); }
    else if (!ok && kind === 'goal') { const g = await db.goals.get(id); ok = !!g && isOngoing(g); }
    else if (!ok && kind === 'project') { const p = await db.projects.get(id); ok = !!p && !p.archived && p.status !== 'done'; }
    else if (!ok && kind === 'res') { const r = await db.resources.get(id); ok = !!r && !r.archived && r.sub?.nextRenewal === date; }
    else if (!ok) ok = id >= old;
    if (ok) out[key] = e;
  }
  return out;
}

/** Écrit l'état de quelques notifications (`null` l'efface) et rend les valeurs précédentes, pour « Annuler ». */
export const patchNotifs = (patch: Patch): Promise<Patch> => saving(() => db.transaction('rw', [db.settings, db.tasks, db.goals, db.resources, db.projects], async () => {
  const s = await getSettings();
  const before: Patch = {}, next: NotifState = { ...s.notifState };
  for (const [k, e] of Object.entries(patch)) { before[k] = next[k] ?? null; if (e) next[k] = e; else delete next[k]; }
  await db.settings.put({ ...s, notifState: await cleaned(next, patch), id: 'main' });
  return before;
}));

export const markSeen = (list: Pick<Notif, 'key' | 'version'>[]) => patchNotifs(Object.fromEntries(list.map((n) => [n.key, { seen: n.version }])));
export const snooze = (n: Pick<Notif, 'key' | 'version'>, today: string, tz: string) => patchNotifs({ [n.key]: { snoozedUntil: laterUntil(today, tz), snoozedVersion: n.version } });

/** « Plus tard » demandé depuis une notification de l'appareil (seule la clé est connue). */
export async function snoozeTask(t: Task, today: string, tz: string) { return snooze({ key: `task:${t.id}`, version: taskVersion(t, new Date()) }, today, tz); }

export type PostponeTo = 'tonight' | 'tomorrow' | 'nextweek' | { day: string };

/**
 * Reporte une tâche depuis sa notification : l'échéance et le rappel existants suivent, rien n'est ajouté
 * (sauf « ce soir », qui pose un rappel). Rend la journée choisie et de quoi annuler.
 */
export async function postponeTask(id: string, to: PostponeTo, today: string, tz: string, now = new Date()): Promise<{ day: string; time: string | null; undo: () => Promise<unknown> } | null> {
  const t = await db.tasks.get(id);
  if (!t) return null;
  const tonight = to === 'tonight' ? reminderToday(tz, now) : null;
  const day = tonight ? tonight.day : to === 'tomorrow' ? addDays(today, 1) : to === 'nextweek' ? nextMonday(today) : (to as { day: string }).day;
  const reminderAt = tonight ? zonedToUtc(day, tonight.time, tz) : t.reminderAt ? zonedToUtc(day, timeOf(t.reminderAt, tz), tz) : null;
  const from = t.dueDate ?? (t.reminderAt ? dayOf(t.reminderAt, tz) : today);
  const moveDue = !!t.dueDate;
  await updateTask(id, {
    reminderAt, reminderSeenAt: null, postpones: [...t.postpones, { at: now.toISOString(), from, to: day, dueChanged: moveDue }],
    // Occurrence d'une série : le calendrier de la série ne bouge pas.
    ...(moveDue ? { dueDate: day, ...(t.recurrence && t.scheduledFor == null ? { scheduledFor: t.dueDate } : {}) } : {}),
  });
  return { day, time: tonight?.time ?? null, undo: () => updateTask(id, { dueDate: t.dueDate, reminderAt: t.reminderAt, reminderSeenAt: t.reminderSeenAt, scheduledFor: t.scheduledFor ?? null, postpones: t.postpones }) };
}
