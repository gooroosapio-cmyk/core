import { db, nowIso, uid } from './db';
import { saving } from './save';
import { SYSTEM_LIST_ID, type Attachment, type Goal, type GoalMeasure, type GoalReview, type GoalState, type TaskList } from './types';
import { createList } from './actions';

export type GoalDraft = Partial<Omit<Goal, 'id' | 'createdAt' | 'updatedAt'>> & { title: string };

export function blankGoal(d: GoalDraft): Goal {
  const now = nowIso();
  return {
    id: uid(), description: '', domain: '', priority: 'normal', state: 'draft', archivedFrom: null,
    specific: '', outcome: '', indicator: '', unit: 'number', unitLabel: '', initial: null, target: null,
    means: '', skills: '', obstacles: '', why: '', coherence: '', constraints: '', start: null, deadline: null,
    listOrder: [], achievedAt: null, closedAt: null, review: null, order: Date.now(),
    ...d, title: d.title.trim(), createdAt: now, updatedAt: now,
  } as Goal;
}

/** Enregistre un objectif, en brouillon ou actif : aucun critère n'est imposé pour un brouillon. */
export const createGoal = (d: GoalDraft) => saving(async () => {
  const g = blankGoal(d);
  await db.goals.add(g);
  return g;
});

export const updateGoal = (id: string, patch: Partial<Goal>) => saving(async () => {
  await db.goals.update(id, { ...patch, updatedAt: nowIso() });
});

/** Modification atomique à partir de l'état enregistré. */
export const editGoal = (id: string, fn: (g: Goal) => Partial<Goal>) => saving(async () => {
  await db.transaction('rw', db.goals, async () => {
    const g = await db.goals.get(id);
    if (g) await db.goals.update(id, { ...fn(g), updatedAt: nowIso() });
  });
});

/** Changement d'état. Atteint ou abandonné : date de clôture ; l'archivage mémorise l'état d'avant. Rien n'est supprimé. */
export const setGoalState = (id: string, state: GoalState, today: string) => editGoal(id, (g) => {
  if (state === 'archived') return { state, archivedFrom: g.state === 'archived' ? g.archivedFrom : g.state };
  const closing = state === 'achieved' || state === 'abandoned';
  return {
    state, archivedFrom: null,
    closedAt: closing ? (g.closedAt ?? today) : null,
    achievedAt: state === 'achieved' ? (g.achievedAt ?? today) : null,
  };
});

export const unarchiveGoal = (id: string) => editGoal(id, (g) => ({ state: g.archivedFrom && g.archivedFrom !== 'archived' ? g.archivedFrom : 'active', archivedFrom: null }));

/** Clôture avec bilan. Les listes et tâches de l'objectif ne sont ni supprimées ni modifiées. */
export const closeGoal = (id: string, outcome: 'achieved' | 'abandoned', review: GoalReview, day: string) => editGoal(id, (g) => ({
  state: outcome, archivedFrom: null, closedAt: day, achievedAt: outcome === 'achieved' ? day : null, review,
}));

/** Supprimer un objectif : ses listes redeviennent indépendantes (tâches intactes), ses mesures sont effacées. */
export const deleteGoal = (id: string) => saving(async () => {
  await db.transaction('rw', [db.goals, db.measures, db.lists, db.files, db.resources], async () => {
    const g = await db.goals.get(id);
    await db.resources.where('goalIds').equals(id).modify((r) => { r.goalIds = r.goalIds.filter((x) => x !== id); });
    if (g?.images?.length) await db.files.bulkDelete(g.images);
    await db.lists.where('goalId').equals(id).modify({ goalId: null });
    await db.measures.where('goalId').equals(id).delete();
    await db.goals.delete(id);
  });
});

// ---------- Listes associées ----------

export interface LinkResult { previous: Goal | null }

/**
 * Associe une liste à un objectif (un seul objectif principal par liste). Si elle appartenait à un autre
 * objectif, elle le quitte : l'appelant en informe l'utilisateur. Aucune tâche n'est copiée ni déplacée.
 */
export const attachList = (goalId: string, listId: string) => saving(async () => {
  if (listId === SYSTEM_LIST_ID) throw new Error('La liste Tâches reste indépendante.');
  let previous: Goal | null = null;
  await db.transaction('rw', db.goals, db.lists, async () => {
    const l = await db.lists.get(listId);
    if (!l) return;
    if (l.goalId && l.goalId !== goalId) {
      previous = (await db.goals.get(l.goalId)) ?? null;
      if (previous) await db.goals.update(previous.id, { listOrder: previous.listOrder.filter((x) => x !== listId), updatedAt: nowIso() });
    }
    await db.lists.update(listId, { goalId, updatedAt: nowIso() });
    const g = await db.goals.get(goalId);
    if (g && !g.listOrder.includes(listId)) await db.goals.update(goalId, { listOrder: [...g.listOrder, listId], updatedAt: nowIso() });
  });
  return { previous } as LinkResult;
});

/** Retire la liste de l'objectif : elle reste dans Mes listes avec toutes ses tâches. */
export const detachList = (listId: string) => saving(async () => {
  await db.transaction('rw', db.goals, db.lists, async () => {
    const l = await db.lists.get(listId);
    if (!l?.goalId) return;
    const g = await db.goals.get(l.goalId);
    if (g) await db.goals.update(g.id, { listOrder: g.listOrder.filter((x) => x !== listId), updatedAt: nowIso() });
    await db.lists.update(listId, { goalId: null, updatedAt: nowIso() });
  });
});

/** Rattachement depuis la fenêtre d'une liste (choix « Aucun objectif » compris). */
export const setListGoal = async (listId: string, goalId: string | null) => (goalId ? attachList(goalId, listId) : (await detachList(listId), { previous: null } as LinkResult));

export const createGoalList = (goalId: string, title: string) => saving(async () => {
  const l: TaskList = await createList(title);
  await attachList(goalId, l.id);
  return l;
});

/** Réordonne les listes dans la fiche de l'objectif. */
export const moveGoalList = (goalId: string, ordered: string[], listId: string, dir: -1 | 1) => editGoal(goalId, () => {
  const arr = [...ordered];
  const i = arr.indexOf(listId), j = i + dir;
  if (i < 0 || j < 0 || j >= arr.length) return {};
  [arr[i], arr[j]] = [arr[j], arr[i]];
  return { listOrder: arr };
});

// ---------- Mesures ----------

/** Chaque mise à jour de l'indicateur crée un enregistrement (date, valeur, commentaire). */
export const addMeasure = (goalId: string, value: number, date: string, comment = '') => saving(async () => {
  if (!Number.isFinite(value)) throw new Error('Valeur invalide.');
  const m: GoalMeasure = { id: uid(), goalId, date, value, comment: comment.trim(), at: nowIso(), editedAt: null };
  await db.transaction('rw', db.measures, db.goals, async () => {
    await db.measures.add(m);
    await db.goals.update(goalId, { updatedAt: nowIso() });
  });
  return m;
});

/** Correction d'une mesure erronée (la date de correction est conservée). */
export const updateMeasure = (id: string, patch: Partial<Pick<GoalMeasure, 'value' | 'date' | 'comment'>>) => saving(async () => {
  if (patch.value !== undefined && !Number.isFinite(patch.value)) throw new Error('Valeur invalide.');
  await db.measures.update(id, { ...patch, editedAt: nowIso() });
});

export const deleteMeasure = (id: string) => saving(async () => { await db.measures.delete(id); });

// ---------- Images de visualisation ----------

export const MAX_GOAL_IMAGES = 8;
export const MAX_GOAL_IMAGE = 20 * 1024 * 1024;

/** Ajoute des images (déjà réduites par l'interface) ; la première devient le fond d'en-tête s'il n'y en a pas. */
export const addGoalImages = (goalId: string, files: ({ name: string; type: string; size: number } & Blob)[]) => saving(async () => {
  return db.transaction('rw', db.goals, db.files, async () => {
    const g = await db.goals.get(goalId);
    if (!g) throw new Error('Objectif introuvable.');
    const images = [...(g.images ?? [])];
    const room = MAX_GOAL_IMAGES - images.length;
    if (room <= 0) throw new Error(`${MAX_GOAL_IMAGES} images au maximum par objectif.`);
    const added: Attachment[] = [];
    for (const f of files.slice(0, room)) {
      if (!f.type.startsWith('image/')) throw new Error(`« ${f.name} » n'est pas une image.`);
      if (f.size > MAX_GOAL_IMAGE) throw new Error(`« ${f.name} » dépasse 20 Mo.`);
      const a: Attachment = { id: uid(), noteId: '', taskId: '', goalId, name: f.name || 'image', type: f.type, size: f.size, blob: f, createdAt: nowIso() };
      await db.files.add(a);
      added.push(a);
      images.push(a.id);
    }
    await db.goals.update(goalId, { images, coverId: g.coverId ?? added[0]?.id ?? null, coverY: g.coverY ?? 50, updatedAt: nowIso() });
    return { added: added.length, skipped: files.length - added.length };
  });
});

export const removeGoalImage = (goalId: string, fileId: string) => saving(async () => {
  await db.transaction('rw', db.goals, db.files, async () => {
    const g = await db.goals.get(goalId);
    if (!g) return;
    const images = (g.images ?? []).filter((x) => x !== fileId);
    await db.files.delete(fileId);
    await db.goals.update(goalId, { images, coverId: g.coverId === fileId ? null : g.coverId ?? null, updatedAt: nowIso() });
  });
});

/** Choisit l'image de fond (null : aucun fond, les images restent dans la galerie). */
export const setGoalCover = (goalId: string, fileId: string | null, coverY?: number) => saving(async () => {
  const patch: Partial<Goal> = { coverId: fileId, updatedAt: nowIso() };
  if (coverY !== undefined) patch.coverY = Math.max(0, Math.min(100, Math.round(coverY)));
  await db.goals.update(goalId, patch);
});
