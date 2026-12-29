import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';

export const useKnowledge = () => useLiveQuery(() => db.knowledge.toArray(), []) ?? [];
export const useKnowledgeItem = (id: string | undefined) => useLiveQuery(() => (id ? db.knowledge.get(id) : undefined), [id]);
export const useReviewLogs = (kid: string) => useLiveQuery(() => db.reviews.where('knowledgeId').equals(kid).toArray(), [kid]) ?? [];
export const useQuestions = () => useLiveQuery(() => db.questions.orderBy('order').toArray(), []) ?? [];
/** undefined pendant le chargement, null si la question n'existe pas. */
export const useQuestion = (id: string | null | undefined) => useLiveQuery(async () => (id ? (await db.questions.get(id)) ?? null : null), [id]);
