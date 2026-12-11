import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';

export const useKnowledge = () => useLiveQuery(() => db.knowledge.toArray(), []) ?? [];
export const useKnowledgeItem = (id: string | undefined) => useLiveQuery(() => (id ? db.knowledge.get(id) : undefined), [id]);
export const useReviewLogs = (kid: string) => useLiveQuery(() => db.reviews.where('knowledgeId').equals(kid).toArray(), [kid]) ?? [];
