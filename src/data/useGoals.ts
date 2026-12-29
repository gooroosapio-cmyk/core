import { useSharedItem, useSharedList } from './live';
import { db } from './db';

export const useGoals = () => useSharedList('goals', () => db.goals.toArray());
/** `undefined` pendant le chargement, `null` si l'objectif n'existe pas. */
export const useGoal = (id: string | undefined) => useSharedItem('goals', () => db.goals.toArray(), id);
export const useMeasures = () => useSharedList('measures', () => db.measures.toArray());
