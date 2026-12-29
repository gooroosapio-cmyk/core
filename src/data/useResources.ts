import { useSharedItem, useSharedList } from './live';
import { db } from './db';

export const useResources = () => useSharedList('resources', () => db.resources.toArray());
/** `undefined` pendant le chargement, `null` si la ressource n'existe pas. */
export const useResource = (id: string | undefined) => useSharedItem('resources', () => db.resources.toArray(), id);
