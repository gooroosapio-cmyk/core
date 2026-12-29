import { useSharedItem, useSharedList } from './live';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';

export const useKnowledge = () => useSharedList('knowledge', () => db.knowledge.toArray());
/** undefined pendant le chargement, null si la fiche n'existe pas. */
export const useKnowledgeItem = (id: string | undefined) => useSharedItem('knowledge', () => db.knowledge.toArray(), id);
export const useReviewLogs = (kid: string) => useLiveQuery(() => db.reviews.where('knowledgeId').equals(kid).toArray(), [kid]) ?? [];
export const useQuestions = () => useSharedList('questions', () => db.questions.orderBy('order').toArray());
/** undefined pendant le chargement, null si la question n'existe pas. */
export const useQuestion = (id: string | null | undefined) => useSharedItem('questions', () => db.questions.orderBy('order').toArray(), id);
