import { liveQuery, type Subscription } from 'dexie';
import { useSyncExternalStore } from 'react';

/**
 * Lectures partagées (3.15) : une seule requête vivante par liste, quel que soit le nombre d'écrans qui l'affichent.
 * Le dernier résultat reste en mémoire : changer de page affiche les données tout de suite, sans relire la base.
 * Les tableaux rendus sont partagés : ne jamais les modifier sur place (copier avant de trier).
 */
interface Store { value: unknown; sub: Subscription | null; readers: Set<() => void>; subscribe: (f: () => void) => () => void; get: () => unknown }
const stores = new Map<string, Store>();

function storeOf<T>(key: string, query: () => Promise<T>): Store {
  let s = stores.get(key);
  if (s) return s;
  const st: Store = {
    value: undefined, sub: null, readers: new Set(),
    subscribe: (f) => {
      st.readers.add(f);
      // L'abonnement reste ouvert ensuite : c'est lui qui garde la copie en mémoire à jour.
      st.sub ??= liveQuery(query).subscribe({
        next: (v) => { st.value = v; st.readers.forEach((r) => r()); },
        error: (e) => { st.sub = null; console.warn('Lecture interrompue :', key, e); },
      });
      return () => { st.readers.delete(f); };
    },
    get: () => st.value,
  };
  s = st;
  stores.set(key, s);
  return s;
}

/** `undefined` tant que la première lecture n'est pas finie. */
export function useShared<T>(key: string, query: () => Promise<T>): T | undefined {
  const s = storeOf(key, query);
  return useSyncExternalStore(s.subscribe, s.get, s.get) as T | undefined;
}
const EMPTY: never[] = [];
export const useSharedList = <T,>(key: string, query: () => Promise<T[]>): T[] => useShared(key, query) ?? EMPTY;

/** Un élément pris dans une liste partagée : `undefined` pendant le chargement, `null` s'il n'existe pas. */
export function useSharedItem<T extends { id: string }>(key: string, query: () => Promise<T[]>, id: string | null | undefined): T | null | undefined {
  const all = useShared(key, query);
  if (!id) return null;
  return all === undefined ? undefined : all.find((x) => x.id === id) ?? null;
}
