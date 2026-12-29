import { db, nowIso, uid } from './db';
import { saving } from './save';
import { DEFAULT_SETTINGS, SYSTEM_LIST_ID, type DayEntry, type ListGroup, type Note, type Recurrence, type Settings, type Step, type Task, type TaskList } from './types';
import { addDays, dayOf, timeOf, zonedToUtc } from '../domain/dates';
import { firstOnOrAfter, modeOf, nextAfterCompletion, occurrenceId, rollTarget } from '../domain/recurrence';
import { parseTags } from '../domain/views';

// ---------- Réglages ----------

export async function getSettings(): Promise<Settings> {
  const s = await db.settings.get('main');
  return { ...DEFAULT_SETTINGS, ...(s ?? {}), notify: { ...DEFAULT_SETTINGS.notify, ...(s?.notify ?? {}) } };
}
/** Lecture et écriture dans une même transaction : deux réglages changés coup sur coup ne s'écrasent pas. */
export const updateSettings = (patch: Partial<Settings>) => saving(() => db.transaction('rw', db.settings, async () => {
  const cur = await getSettings();
  await db.settings.put({ ...cur, ...patch, id: 'main' });
}));

// ---------- Tâches ----------

function blankTask(title: string, listId: string): Task {
  const now = nowIso();
  return {
    id: uid(), title, listId, description: '', status: 'todo', important: false, dueDate: null,
    reminderAt: null, reminderSeenAt: null, recurrence: null, seriesId: null, steps: [], tags: [],
    expected: '', result: '', order: Date.now(), createdAt: now, updatedAt: now, completedAt: null,
    postpones: [], deletedAt: null,
  };
}

export interface CreateOpts { listId?: string; important?: boolean; dueDate?: string | null; myDay?: string | null }

/** Création rapide : seul le titre est requis. Les #tags du titre deviennent des tags. */
export const createTask = (raw: string, opts: CreateOpts = {}) => saving(async () => {
  const { title, tags } = parseTags(raw);
  if (!title) throw new Error('Le titre est vide.');
  const t: Task = { ...blankTask(title, opts.listId ?? SYSTEM_LIST_ID), tags, important: !!opts.important, dueDate: opts.dueDate ?? null };
  await db.transaction('rw', db.tasks, db.days, async () => {
    await db.tasks.add(t);
    if (opts.myDay) await putDay(opts.myDay, t.id);
  });
  return t;
});

export const updateTask = (id: string, patch: Partial<Task>) => saving(async () => {
  await db.tasks.update(id, { ...patch, updatedAt: nowIso() });
});

/**
 * Terminer une tâche (une interaction). Pour une tâche récurrente, l'occurrence suivante
 * a un identifiant déterministe : une double validation ou une resynchronisation n'en crée qu'une.
 */
export const completeTask = (id: string, today: string) => saving(async () => {
  return db.transaction('rw', db.tasks, db.days, async () => {
    const t = await db.tasks.get(id);
    if (!t || t.status === 'done') return { next: null as Task | null, openSteps: 0 };
    const now = nowIso();
    await db.tasks.update(id, { status: 'done', completedAt: now, updatedAt: now });
    await db.days.where('taskId').equals(id).filter((e) => e.date === today && !e.removed).modify({ decision: 'done' });
    let next: Task | null = null;
    if (t.recurrence) {
      const seriesId = t.seriesId ?? t.id;
      const due = nextAfterCompletion(t, today);
      const nid = occurrenceId(seriesId, due);
      const exists = await db.tasks.get(nid);
      if (!exists) {
        next = nextOccurrence(t, seriesId, due, now);
        await db.tasks.add(next);
      }
      if (!t.seriesId) await db.tasks.update(id, { seriesId });
    }
    return { next, openSteps: t.steps.filter((s) => !s.done).length };
  });
});

/** Occurrence suivante d'une série : reprend le modèle de la série s'il existe (modifications « cette occurrence » non reportées). */
function nextOccurrence(t: Task, seriesId: string, due: string, now: string): Task {
  const tpl = t.seriesTemplate;
  const base = t.scheduledFor ?? t.dueDate;
  let reminderAt: string | null = null;
  if (t.reminderAt && base) reminderAt = new Date(new Date(t.reminderAt).getTime() + (Date.parse(due) - Date.parse(base))).toISOString();
  return {
    ...t, id: nid(seriesId, due), seriesId, status: 'todo', dueDate: due, scheduledFor: due, reminderAt, reminderSeenAt: null,
    ...(tpl ? { title: tpl.title, description: tpl.description, important: tpl.important, expected: tpl.expected, tags: [...tpl.tags], listId: tpl.listId } : {}),
    steps: (tpl ? tpl.steps : t.steps.map((s) => s.title)).map((title) => ({ id: uid(), title, done: false })),
    seriesTemplate: null, missed: false, result: '', completedAt: null, postpones: [], createdAt: now, updatedAt: now, deletedAt: null,
  };
}
const nid = occurrenceId;

/**
 * Une seule occurrence ouverte par série : les occurrences dépassées par la date suivante du calendrier
 * passent à l'historique comme « manquées » (jamais en rouge), et l'occurrence du jour échu le plus récent est ouverte.
 * Idempotent et sans conflit entre appareils (identifiants déterministes).
 */
export const rollSeries = (today: string) => saving(async () => {
  const open = await db.tasks.filter((t) => !!t.recurrence && t.status === 'todo' && !t.deletedAt && !!t.dueDate && t.dueDate < today).toArray();
  let rolled = 0;
  for (const t of open) {
    const due = rollTarget(t, today);
    if (!due) continue;
    const now = nowIso();
    const seriesId = t.seriesId ?? t.id;
    await db.transaction('rw', db.tasks, async () => {
      const cur = await db.tasks.get(t.id);
      if (!cur || cur.status !== 'todo') return;
      await db.tasks.update(t.id, { status: 'cancelled', missed: true, seriesId, updatedAt: now });
      const id = occurrenceId(seriesId, due);
      if (!(await db.tasks.get(id))) await db.tasks.add(nextOccurrence(cur, seriesId, due, now));
    });
    rolled++;
  }
  return rolled;
});

export const reopenTask = (id: string) => saving(async () => {
  await db.tasks.update(id, { status: 'todo', completedAt: null, updatedAt: nowIso() });
  await db.days.where('taskId').equals(id).filter((e) => e.decision === 'done').modify({ decision: null });
});

export const setStatus = (id: string, status: Task['status']) => saving(async () => {
  await db.tasks.update(id, { status, updatedAt: nowIso(), completedAt: status === 'done' ? nowIso() : null });
});

export const toggleImportant = (t: Task) => updateTask(t.id, { important: !t.important });

/** Déplacer conserve identifiant, notes, étapes et historique. */
export const moveTask = (id: string, listId: string) => updateTask(id, { listId, order: Date.now() });

/** Duplication volontaire : nouvelle tâche, étapes réinitialisées, sans notes ni historique. */
export const duplicateTask = (id: string) => saving(async () => {
  const t = await db.tasks.get(id);
  if (!t) return null;
  const copy: Task = {
    ...blankTask(t.title, t.listId), description: t.description, important: t.important, dueDate: t.dueDate,
    recurrence: t.recurrence, tags: [...t.tags], expected: t.expected,
    steps: t.steps.map((s) => ({ id: uid(), title: s.title, done: false })), order: t.order + 1,
  };
  await db.transaction('rw', db.tasks, db.resources, async () => {
    await db.tasks.add(copy);
    // la copie utilise les mêmes ressources (association, jamais de copie de ressource)
    await db.resources.where('taskIds').equals(id).modify((r) => { r.taskIds = [...r.taskIds, copy.id]; });
  });
  return copy;
});

export const trashTask = (id: string) => saving(async () => {
  await db.tasks.update(id, { deletedAt: nowIso(), updatedAt: nowIso() });
});
export const restoreTask = (id: string) => saving(async () => {
  const t = await db.tasks.get(id);
  if (!t) return;
  const list = await db.lists.get(t.listId);
  await db.tasks.update(id, { deletedAt: null, listId: list ? t.listId : SYSTEM_LIST_ID, updatedAt: nowIso() });
});
/** Suppression définitive : la tâche, ses sélections et (sur choix explicite) ses notes. */
export const purgeTask = (id: string, keepNotes: boolean) => saving(async () => {
  // Les connaissances ATLAS liées ne sont jamais supprimées : elles gardent la trace de leur tâche d'origine.
  await db.transaction('rw', [db.tasks, db.days, db.notes, db.files, db.resources], async () => {
    await db.tasks.delete(id);
    // les ressources sont conservées : seule l'association disparaît
    await db.resources.where('taskIds').equals(id).modify((r) => { r.taskIds = r.taskIds.filter((x) => x !== id); });
    await db.days.where('taskId').equals(id).delete();
    if (!keepNotes) {
      await db.notes.where('taskId').equals(id).delete();
      await db.files.where('taskId').equals(id).delete();
    }
  });
});

// ---------- Étapes ----------

export const setSteps = (id: string, steps: Step[]) => updateTask(id, { steps });
/** Modifie les tags à partir de l'état enregistré. */
export const editTags = (id: string, fn: (tags: string[]) => string[]) => saving(async () => {
  await db.transaction('rw', db.tasks, async () => {
    const t = await db.tasks.get(id);
    if (t) await db.tasks.update(id, { tags: fn(t.tags), updatedAt: nowIso() });
  });
});
/** Modifie les étapes à partir de l'état enregistré (pas d'une copie d'écran) : deux ajouts rapides ne s'écrasent pas. */
export const editSteps = (id: string, fn: (steps: Step[]) => Step[]) => saving(async () => {
  await db.transaction('rw', db.tasks, async () => {
    const t = await db.tasks.get(id);
    if (t) await db.tasks.update(id, { steps: fn(t.steps), updatedAt: nowIso() });
  });
});
export const newStep = (title: string): Step => ({ id: uid(), title, done: false });

// ---------- Échéances et rappels ----------

/** Échéance d'une tâche ; pour une occurrence de série, le calendrier de la série est conservé (« cette occurrence »). */
export const setDue = (id: string, due: string | null) => saving(async () => {
  const t = await db.tasks.get(id);
  if (!t) return;
  await db.tasks.update(id, { dueDate: due, ...(t.recurrence && t.scheduledFor == null && t.dueDate ? { scheduledFor: t.dueDate } : {}), updatedAt: nowIso() });
});
export const setReminder = (id: string, day: string | null, time: string, tz: string) =>
  updateTask(id, { reminderAt: day ? zonedToUtc(day, time, tz) : null, reminderSeenAt: null });
export const setRecurrence = (t: Task, r: Recurrence | null, today: string) =>
  updateTask(t.id, r ? recurrencePatch(t, r, today) : { recurrence: null, seriesTemplate: null });
/** Champs à écrire pour donner cette répétition à la tâche (échéance ramenée au premier jour prévu). */
export function recurrencePatch(t: Task, r: Recurrence, today: string): Partial<Task> {
  const due0 = t.dueDate ?? today;
  const due = t.status === 'todo' ? firstOnOrAfter(r, due0) : due0;
  const monthly = r.kind === 'monthly' || r.kind === 'yearly' || (r.kind === 'custom' && (r.unit === 'month' || r.unit === 'year'));
  const rec: Recurrence = { ...r, mode: r.mode ?? (t.recurrence && modeOf(t.recurrence) !== 'days' ? modeOf(t.recurrence) : 'fixed'), ...(monthly ? { anchorDay: r.anchorDay ?? Number(due.slice(8, 10)) } : { anchorDay: undefined }) };
  if (rec.mode !== 'days') delete rec.days;
  if (rec.anchorDay === undefined) delete rec.anchorDay;
  return { recurrence: rec, seriesId: t.seriesId ?? t.id, dueDate: due, scheduledFor: due };
}

/** Modèle des occurrences suivantes, figé avant une modification qui ne vaut que pour cette occurrence. */
export const templateOf = (t: Task) => ({ title: t.title, description: t.description, important: t.important, expected: t.expected, tags: [...t.tags], steps: t.steps.map((s) => s.title), listId: t.listId });
export const setOccurrenceOnly = (t: Task, only: boolean) =>
  updateTask(t.id, only ? { seriesTemplate: t.seriesTemplate ?? templateOf(t), scheduledFor: t.scheduledFor ?? t.dueDate } : { seriesTemplate: null });

/**
 * Échéance d'une occurrence de série : « cette occurrence » garde le calendrier de la série ;
 * « celle-ci et les suivantes » déplace le calendrier (et le jour d'ancrage mensuel).
 */
export function setSeriesDue(t: Task, due: string, scope: 'this' | 'following') {
  if (scope === 'this') return updateTask(t.id, { dueDate: due, scheduledFor: t.scheduledFor ?? t.dueDate ?? due });
  const r = t.recurrence;
  const rec = r && r.anchorDay !== undefined ? { ...r, anchorDay: Number(due.slice(8, 10)) } : r;
  return updateTask(t.id, { dueDate: due, scheduledFor: due, recurrence: rec });
}

/** Rappel « aujourd'hui » : 18 h, ou dans une heure si 18 h est passé. */
export function reminderToday(tz: string, now = new Date()): { day: string; time: string } {
  const day = dayOf(now, tz);
  const t = timeOf(now, tz);
  if (t < '17:00') return { day, time: '18:00' };
  const later = new Date(now.getTime() + 3600_000);
  return { day: dayOf(later, tz), time: timeOf(later, tz).slice(0, 3) + '00' };
}

// ---------- Ma journée ----------

export async function putDay(date: string, taskId: string) {
  const id = `${date}|${taskId}`;
  const cur = await db.days.get(id);
  if (cur) { if (cur.removed || cur.decision) await db.days.update(id, { removed: false, decision: null }); return; }
  const last = await db.days.where('date').equals(date).toArray();
  const order = last.reduce((m, e) => Math.max(m, e.order), 0) + 1;
  await db.days.add({ id, date, taskId, order, removed: false, decision: null, addedAt: nowIso() } satisfies DayEntry);
}

export const addToMyDay = (taskIds: string[], date: string) => saving(async () => {
  await db.transaction('rw', db.days, async () => { for (const id of taskIds) await putDay(date, id); });
});

/** Retirer de Ma journée : la tâche est conservée dans sa liste, son échéance n'est pas modifiée. */
export const removeFromMyDay = (taskId: string, date: string) => saving(async () => {
  await db.days.update(`${date}|${taskId}`, { removed: true });
});

export const moveInMyDay = (date: string, taskId: string, dir: -1 | 1) => saving(async () => {
  const list = (await db.days.where('date').equals(date).toArray()).filter((e) => !e.removed).sort((a, b) => a.order - b.order);
  const i = list.findIndex((e) => e.taskId === taskId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  await db.transaction('rw', db.days, async () => {
    await db.days.update(list[i].id, { order: list[j].order });
    await db.days.update(list[j].id, { order: list[i].order });
  });
});

/** Réordonne dans une liste (ordre manuel propre à la liste). */
export const moveInList = (ordered: Task[], taskId: string, dir: -1 | 1) => saving(async () => {
  const i = ordered.findIndex((t) => t.id === taskId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ordered.length) return;
  const a = ordered[i], b = ordered[j];
  const ao = a.order === b.order ? b.order + dir : b.order;
  await db.transaction('rw', db.tasks, async () => {
    await db.tasks.update(a.id, { order: ao });
    await db.tasks.update(b.id, { order: a.order });
  });
});

// ---------- Arbitrage du soir ----------

export type Decision = { kind: 'report'; to: string; moveDue: boolean } | { kind: 'remove' } | { kind: 'done' } | { kind: 'cancel' };

/**
 * Applique une décision d'arbitrage à des tâches de la journée `date`.
 * Le report crée une sélection pour la journée cible : aucune copie, échéance inchangée sauf demande explicite.
 */
export const arbitrate = (date: string, taskIds: string[], d: Decision, today: string) => saving(async () => {
  for (const id of taskIds) {
    const entryId = `${date}|${id}`;
    if (d.kind === 'done') { await completeTask(id, today); await db.days.update(entryId, { decision: 'done' }); continue; }
    await db.transaction('rw', db.tasks, db.days, async () => {
      const t = await db.tasks.get(id);
      if (!t) return;
      if (d.kind === 'report') {
        await putDay(d.to, id);
        await db.days.update(entryId, { decision: 'reported' });
        await db.tasks.update(id, {
          postpones: [...t.postpones, { at: nowIso(), from: date, to: d.to, dueChanged: d.moveDue && !!t.dueDate }],
          ...(d.moveDue && t.dueDate ? { dueDate: d.to } : {}), updatedAt: nowIso(),
        });
      } else if (d.kind === 'remove') {
        await db.days.update(entryId, { removed: true, decision: 'removed' });
      } else {
        await db.tasks.update(id, { status: 'cancelled', updatedAt: nowIso() });
        await db.days.update(entryId, { decision: 'cancelled' });
      }
    });
  }
  const rest = (await db.days.where('date').equals(date).toArray()).filter((e) => !e.removed && e.decision === null);
  const open = await db.tasks.bulkGet(rest.map((e) => e.taskId));
  if (open.every((t) => !t || t.status !== 'todo' || t.deletedAt)) await db.arbitrations.put({ date, closedAt: nowIso() });
});

export const nextDay = (date: string) => addDays(date, 1);

// ---------- Listes et groupes ----------

export const LIST_COLORS = ['', 'lavande', 'sauge', 'lin', 'ciel', 'rose', 'graphite'] as const;
export const LIST_ICONS = ['', '📘', '🧠', '💡', '💼', '💰', '📈', '🏃', '🏠', '🎯', '🛠️', '📝', '🌿', '⭐'] as const;

export const createList = (title: string, groupId: string | null = null) => saving(async () => {
  const now = nowIso();
  const l: TaskList = { id: uid(), title: title.trim() || 'Liste sans titre', description: '', icon: '', color: 'lavande', groupId, order: Date.now(), archived: false, system: false, createdAt: now, updatedAt: now };
  await db.lists.add(l);
  return l;
});
export const updateList = (id: string, patch: Partial<TaskList>) => saving(async () => { await db.lists.update(id, { ...patch, updatedAt: nowIso() }); });

/** Duplication d'une liste : crée volontairement de nouvelles tâches (sans notes ni historique). */
export const duplicateList = (id: string) => saving(async () => {
  const l = await db.lists.get(id);
  if (!l) return null;
  const copy: TaskList = { ...l, id: uid(), title: `${l.title} (copie)`, system: false, goalId: null, order: l.order + 1, createdAt: nowIso(), updatedAt: nowIso() };
  const tasks = (await db.tasks.where('listId').equals(id).toArray()).filter((t) => !t.deletedAt && t.status === 'todo');
  await db.transaction('rw', db.lists, db.tasks, async () => {
    await db.lists.add(copy);
    for (const t of tasks) {
      await db.tasks.add({ ...blankTask(t.title, copy.id), description: t.description, important: t.important, dueDate: t.dueDate, recurrence: t.recurrence, tags: [...t.tags], expected: t.expected, steps: t.steps.map((s) => ({ id: uid(), title: s.title, done: false })), order: t.order });
    }
  });
  return copy;
});

/** Supprimer une liste : ses tâches vont dans la corbeille (restaurables dans « Tâches »). */
export const deleteList = (id: string) => saving(async () => {
  if (id === SYSTEM_LIST_ID) throw new Error('La liste Tâches ne peut pas être supprimée.');
  await db.transaction('rw', db.lists, db.tasks, async () => {
    await db.tasks.where('listId').equals(id).filter((t) => !t.deletedAt).modify({ deletedAt: nowIso() });
    await db.lists.delete(id);
  });
});

export const moveListOrder = (ordered: (TaskList | ListGroup)[], id: string, dir: -1 | 1, table: 'lists' | 'groups') => saving(async () => {
  const i = ordered.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ordered.length) return;
  const t = table === 'lists' ? db.lists : db.groups;
  const a = ordered[i], b = ordered[j];
  await db.transaction('rw', t, async () => {
    await t.update(a.id, { order: b.order === a.order ? b.order + dir : b.order });
    await t.update(b.id, { order: a.order });
  });
});

export const createGroup = (title: string) => saving(async () => {
  const g: ListGroup = { id: uid(), title: title.trim() || 'Groupe', order: Date.now(), collapsed: false, archived: false, createdAt: nowIso() };
  await db.groups.add(g);
  return g;
});
export const updateGroup = (id: string, patch: Partial<ListGroup>) => saving(async () => { await db.groups.update(id, patch); });
/** Supprimer un groupe ne supprime pas ses listes : elles deviennent indépendantes. */
export const deleteGroup = (id: string) => saving(async () => {
  await db.transaction('rw', db.groups, db.lists, async () => {
    await db.lists.where('groupId').equals(id).modify({ groupId: null });
    await db.groups.delete(id);
  });
});

// ---------- Notes ----------

export const createNote = (taskId: string) => saving(async () => {
  const now = nowIso();
  const n: Note = { id: uid(), taskId, title: '', body: '', type: '', pinned: false, archived: false, order: Date.now(), createdAt: now, updatedAt: now };
  await db.notes.add(n);
  return n;
});
export const updateNote = (id: string, patch: Partial<Note>) => saving(async () => { await db.notes.update(id, { ...patch, updatedAt: nowIso() }); });
/** Supprime la note et ses pièces jointes. Une connaissance issue de cette note est conservée. */
export const deleteNote = (id: string) => saving(async () => {
  await db.transaction('rw', db.notes, db.files, async () => { await db.files.where('noteId').equals(id).delete(); await db.notes.delete(id); });
});
