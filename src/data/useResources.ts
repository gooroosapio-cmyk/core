import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';

export const useResources = () => useLiveQuery(() => db.resources.toArray(), []) ?? [];
/** `undefined` pendant le chargement, `null` si la ressource n'existe pas. */
export const useResource = (id: string | undefined) => useLiveQuery(async () => (id ? (await db.resources.get(id)) ?? null : null), [id]);
