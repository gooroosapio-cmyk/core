import { db, nowIso, uid } from './db';
import { saving } from './save';
import type { BigQuestion } from './types';

/** 3.14 : grandes questions. Une question ne copie jamais une fiche : elle garde seulement la liste ordonnée de leurs identifiants. */

export const createQuestion = (title: string, context = '') => saving(async () => {
  const now = nowIso();
  const order = ((await db.questions.orderBy('order').last())?.order ?? 0) + 1;
  const q: BigQuestion = { id: uid(), title: title.trim() || 'Question sans titre', context: context.trim(), knowledgeIds: [], archived: false, order, createdAt: now, updatedAt: now };
  await db.questions.add(q);
  return q;
});

export const updateQuestion = (id: string, patch: Partial<Pick<BigQuestion, 'title' | 'context' | 'archived'>>) => saving(async () => {
  await db.questions.update(id, { ...patch, updatedAt: nowIso() });
});

const editIds = (id: string, fn: (ids: string[]) => string[]) => saving(async () => {
  await db.transaction('rw', db.questions, async () => {
    const q = await db.questions.get(id);
    if (!q) return;
    await db.questions.update(id, { knowledgeIds: fn(q.knowledgeIds), updatedAt: nowIso() });
  });
});

export const addToQuestion = (id: string, knowledgeId: string) => editIds(id, (ids) => (ids.includes(knowledgeId) ? ids : [...ids, knowledgeId]));
export const removeFromQuestion = (id: string, knowledgeId: string) => editIds(id, (ids) => ids.filter((x) => x !== knowledgeId));
export const moveInQuestion = (id: string, knowledgeId: string, dir: -1 | 1) => editIds(id, (ids) => {
  const i = ids.indexOf(knowledgeId), j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const next = [...ids];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
});

export const deleteQuestion = (id: string) => saving(async () => { await db.questions.delete(id); });
