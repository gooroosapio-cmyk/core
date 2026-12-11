import { db, nowIso, uid } from './db';
import { saving } from './save';
import { SYSTEM_LIST_ID, type Attachment, type Knowledge, type Rating, type ReviewLog, type Task } from './types';
import { applyRating, newPlan, restartPlan, togglePlan, type RatingOutcome } from '../domain/review';
import { putDay } from './actions';

// ---------- Connaissances ----------

export type KnowledgeDraft = Partial<Omit<Knowledge, 'id' | 'review' | 'createdAt' | 'updatedAt'>> & { title: string };

export function blankKnowledge(d: KnowledgeDraft, today: string, reviewEnabled: boolean): Knowledge {
  const now = nowIso();
  const learnedOn = d.learnedOn || today;
  return {
    id: uid(), title: d.title.trim() || 'Connaissance sans titre', domain: d.domain ?? '', category: d.category?.trim() ?? '',
    tags: d.tags ?? [], definition: d.definition ?? '', explanation: d.explanation ?? '', examples: d.examples ?? '',
    application: d.application ?? '', sources: d.sources ?? '', question: d.question ?? '', answer: d.answer ?? '',
    mastery: d.mastery ?? 'new', learnedOn, originTaskId: d.originTaskId ?? null, originNoteId: d.originNoteId ?? null,
    taskIds: [...new Set([...(d.taskIds ?? []), ...(d.originTaskId ? [d.originTaskId] : [])])],
    review: newPlan(learnedOn, reviewEnabled), archived: false, createdAt: now, updatedAt: now,
  };
}

/** Crée une fiche indépendante. Depuis une note : la note d'origine est conservée telle quelle, seule la relation est enregistrée. */
export const createKnowledge = (d: KnowledgeDraft, today: string, reviewEnabled: boolean) => saving(async () => {
  const k = blankKnowledge(d, today, reviewEnabled);
  await db.knowledge.add(k);
  return k;
});

export const updateKnowledge = (id: string, patch: Partial<Knowledge>) => saving(async () => {
  await db.knowledge.update(id, { ...patch, updatedAt: nowIso() });
});

/** Modification atomique à partir de l'état enregistré. */
export const editKnowledge = (id: string, fn: (k: Knowledge) => Partial<Knowledge>) => saving(async () => {
  await db.transaction('rw', db.knowledge, async () => {
    const k = await db.knowledge.get(id);
    if (k) await db.knowledge.update(id, { ...fn(k), updatedAt: nowIso() });
  });
});

/** La date d'apprentissage est J0 du premier cycle : la modifier recalcule le cycle s'il n'a pas commencé. */
export const setLearnedOn = (id: string, day: string) => editKnowledge(id, (k) => ({
  learnedOn: day,
  ...(k.review.cycle === 1 && k.review.step === 0 && !k.review.retry ? { review: newPlan(day, k.review.enabled) } : {}),
}));

export const deleteKnowledge = (id: string) => saving(async () => {
  await db.transaction('rw', db.knowledge, db.reviews, async () => {
    await db.reviews.where('knowledgeId').equals(id).delete();
    await db.knowledge.delete(id);
  });
});

export const linkTask = (kid: string, taskId: string) => editKnowledge(kid, (k) => ({ taskIds: [...new Set([...k.taskIds, taskId])] }));
export const unlinkTask = (kid: string, taskId: string) => editKnowledge(kid, (k) => ({ taskIds: k.taskIds.filter((t) => t !== taskId) }));

// ---------- Révisions ----------

/** Enregistre une autoévaluation : historique ajouté (jamais réécrit), prochaine date calculée. */
export const rateKnowledge = (id: string, rating: Rating, today: string, attempt = '') => saving(async () => {
  let out: RatingOutcome | null = null;
  await db.transaction('rw', db.knowledge, db.reviews, async () => {
    const k = await db.knowledge.get(id);
    if (!k) return;
    out = applyRating(k.review, rating, today);
    const log: ReviewLog = {
      id: uid(), knowledgeId: id, at: nowIso(), date: today, cycle: k.review.cycle, step: k.review.step,
      scheduled: k.review.next, rating, attempt: attempt.trim(), next: out.plan.next,
    };
    await db.reviews.add(log);
    await db.knowledge.update(id, { review: out.plan, mastery: out.mastery, updatedAt: nowIso() });
  });
  return out as RatingOutcome | null;
});

/** Ajuste la prochaine date (ne modifie pas l'historique). */
export const setNextReview = (id: string, day: string) => editKnowledge(id, (k) => ({ review: { ...k.review, enabled: true, next: day } }));

/** Redémarre le cycle à partir d'une nouvelle date d'apprentissage (après confirmation). L'historique est conservé. */
export const restartCycle = (id: string, j0: string) => editKnowledge(id, (k) => ({ review: restartPlan(k.review, j0), mastery: 'learning' }));

export const setReviewEnabled = (id: string, enabled: boolean, today: string) => editKnowledge(id, (k) => ({ review: togglePlan(k.review, enabled, today) }));

/** Identifiant déterministe : une seule action de révision par jour dans Ma journée. */
export const reviewTaskId = (today: string) => `review-${today}`;
export const isReviewTask = (t: Pick<Task, 'id'>) => t.id.startsWith('review-');

/** Ajoute (ou met à jour) une action unique « Réviser N connaissances » à Ma journée. Les révisions n'encombrent pas les listes. */
export const addReviewToMyDay = (today: string, count: number) => saving(async () => {
  const id = reviewTaskId(today);
  const title = `Réviser ${count} connaissance${count > 1 ? 's' : ''} ATLAS`;
  await db.transaction('rw', db.tasks, db.days, async () => {
    const t = await db.tasks.get(id);
    const now = nowIso();
    if (t) await db.tasks.update(id, { title, status: t.status === 'done' ? 'done' : 'todo', deletedAt: null, updatedAt: now });
    else {
      await db.tasks.add({
        id, title, listId: SYSTEM_LIST_ID, description: 'Ouvre la session depuis cette fiche ou depuis « Réviser ».', status: 'todo', important: false,
        dueDate: today, reminderAt: null, reminderSeenAt: null, recurrence: null, seriesId: null, steps: [], tags: ['atlas'],
        expected: '', result: '', order: Date.now(), createdAt: now, updatedAt: now, completedAt: null, postpones: [], deletedAt: null,
      });
    }
    await putDay(today, id);
  });
  return id;
});

// ---------- Pièces jointes ----------

export const MAX_FILE = 20 * 1024 * 1024;

export const addAttachment = (noteId: string, taskId: string, file: { name: string; type: string; size: number } & Blob) => saving(async () => {
  if (file.size > MAX_FILE) throw new Error(`« ${file.name} » dépasse 20 Mo.`);
  const a: Attachment = { id: uid(), noteId, taskId, name: file.name || 'fichier', type: file.type || 'application/octet-stream', size: file.size, blob: file, createdAt: nowIso() };
  await db.files.add(a);
  return a;
});
export const deleteAttachment = (id: string) => saving(async () => { await db.files.delete(id); });
