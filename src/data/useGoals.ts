import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';

export const useGoals = () => useLiveQuery(() => db.goals.toArray(), []) ?? [];
/** `undefined` pendant le chargement, `null` si l'objectif n'existe pas. */
export const useGoal = (id: string | undefined) => useLiveQuery(async () => (id ? (await db.goals.get(id)) ?? null : null), [id]);
export const useMeasures = () => useLiveQuery(() => db.measures.toArray(), []) ?? [];
