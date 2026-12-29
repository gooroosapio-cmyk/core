import { db, nowIso, uid } from './db';
import { saving } from './save';
import { SYSTEM_LIST_ID, type Annotation, type Attachment, type KBlock, type KBlockType, type KLink, type Knowledge, type Rating, type ReviewLog, type Task } from './types';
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
    ...(d.links?.length ? { links: d.links } : {}), ...(d.blocks?.length ? { blocks: d.blocks } : {}),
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
  await db.transaction('rw', [db.knowledge, db.reviews, db.files, db.questions], async () => {
    await db.reviews.where('knowledgeId').equals(id).delete();
    // 3.14 : la fiche quitte aussi les grandes questions qui la contenaient.
    await db.questions.filter((q) => q.knowledgeIds.includes(id)).modify((q) => { q.knowledgeIds = q.knowledgeIds.filter((x) => x !== id); q.updatedAt = nowIso(); });
    await db.files.filter((f) => f.knowledgeId === id).delete();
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
  const title = `Réviser ${count} connaissance${count > 1 ? 's' : ''}`;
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

// ---------- Blocs, annotations et rattachements d'une fiche ----------

export const KBLOCK_LABEL: Record<KBlockType, string> = {
  text: 'Texte', heading: 'Titre', quote: 'Citation', list: 'Liste', image: 'Image', file: 'Pièce jointe',
  example: 'Exemple personnel', question: 'Question de rappel', table: 'Tableau', formula: 'Formule', code: 'Code',
};

export function newKBlock(type: KBlockType): KBlock {
  const id = uid();
  switch (type) {
    case 'quote': return { id, type, text: '', source: '' };
    case 'list': return { id, type, items: [''], ordered: false };
    case 'image': case 'file': return { id, type, fileId: null, caption: '' };
    case 'question': return { id, type, q: '', a: '' };
    case 'table': return { id, type, rows: [['', ''], ['', '']] };
    case 'code': return { id, type, text: '', lang: '' };
    default: return { id, type, text: '' };
  }
}

const editBlocks = (id: string, fn: (b: KBlock[]) => KBlock[]) => editKnowledge(id, (k) => ({ blocks: fn(k.blocks ?? []) }));
export const addKBlock = (id: string, type: KBlockType) => editBlocks(id, (bs) => [...bs, newKBlock(type)]);
export const updateKBlock = (id: string, blockId: string, patch: Partial<KBlock>) =>
  editBlocks(id, (bs) => bs.map((b) => (b.id === blockId ? ({ ...b, ...patch } as KBlock) : b)));
export const moveKBlock = (id: string, blockId: string, dir: -1 | 1) => editBlocks(id, (bs) => {
  const i = bs.findIndex((b) => b.id === blockId), j = i + dir;
  if (i < 0 || j < 0 || j >= bs.length) return bs;
  const n = [...bs]; [n[i], n[j]] = [n[j], n[i]]; return n;
});
export const removeKBlock = (id: string, blockId: string) => saving(async () => {
  await db.transaction('rw', db.knowledge, db.files, async () => {
    const k = await db.knowledge.get(id);
    if (!k) return;
    const b = (k.blocks ?? []).find((x) => x.id === blockId);
    if (b && (b.type === 'image' || b.type === 'file') && b.fileId) await db.files.delete(b.fileId);
    await db.knowledge.update(id, { blocks: (k.blocks ?? []).filter((x) => x.id !== blockId), annotations: (k.annotations ?? []).filter((a) => a.blockId !== blockId), updatedAt: nowIso() });
  });
});

/** Image ou pièce jointe d'un bloc : stockée dans les pièces jointes (synchronisées comme celles des tâches). */
export const setKBlockFile = (id: string, blockId: string, file: Blob & { name: string; type: string; size: number }) => {
  if (file.size > MAX_FILE) return Promise.reject(new Error(`« ${file.name} » dépasse 20 Mo.`));
  return saving(async () => {
    await db.transaction('rw', db.knowledge, db.files, async () => {
      const k = await db.knowledge.get(id);
      const b = (k?.blocks ?? []).find((x) => x.id === blockId);
      if (!k || !b || (b.type !== 'image' && b.type !== 'file')) return;
      if (b.type === 'image' && !file.type.startsWith('image/')) throw new Error(`« ${file.name} » n'est pas une image.`);
      const a: Attachment = { id: uid(), noteId: '', taskId: '', knowledgeId: id, name: file.name || 'fichier', type: file.type || 'application/octet-stream', size: file.size, blob: file, createdAt: nowIso() };
      await db.files.add(a);
      if (b.fileId) await db.files.delete(b.fileId);
      await db.knowledge.update(id, { blocks: (k.blocks ?? []).map((x) => (x.id === blockId ? { ...x, fileId: a.id } as KBlock : x)), updatedAt: nowIso() });
    });
  });
};

export const addKAnnotation = (id: string, a: Omit<Annotation, 'id' | 'createdAt'>) => {
  const quote = a.quote.trim().slice(0, 400), text = a.text.trim().slice(0, 2000);
  if (!quote) throw new Error('Sélectionne un passage à annoter.');
  return editKnowledge(id, (k) => ({ annotations: [...(k.annotations ?? []), { ...a, quote, text, id: uid(), createdAt: nowIso() }] }));
};
export const updateKAnnotation = (id: string, aid: string, patch: Partial<Pick<Annotation, 'text' | 'color'>>) =>
  editKnowledge(id, (k) => ({ annotations: (k.annotations ?? []).map((a) => (a.id === aid ? { ...a, ...patch } : a)) }));
export const removeKAnnotation = (id: string, aid: string) => editKnowledge(id, (k) => ({ annotations: (k.annotations ?? []).filter((a) => a.id !== aid) }));

export const addKLink = (id: string, l: KLink) => editKnowledge(id, (k) => ({ links: [...(k.links ?? []).filter((x) => !(x.kind === l.kind && x.id === l.id)), l] }));
export const removeKLink = (id: string, l: KLink) => editKnowledge(id, (k) => ({ links: (k.links ?? []).filter((x) => !(x.kind === l.kind && x.id === l.id)) }));
