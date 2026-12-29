/** État d'enregistrement honnête : « Enregistré » seulement après l'écriture effective dans IndexedDB. */
export type SaveState = { phase: 'idle' | 'saving' | 'saved' | 'error'; error?: string; retry?: () => Promise<unknown> };

let state: SaveState = { phase: 'idle' };
const listeners = new Set<(s: SaveState) => void>();
let pending = 0;

function emit(s: SaveState) { state = s; listeners.forEach((f) => f(s)); }
export const getSaveState = () => state;
export function onSaveState(f: (s: SaveState) => void) { listeners.add(f); return () => { listeners.delete(f); }; }

/** Enveloppe toute écriture : l'indicateur passe par « en cours », puis « enregistré » ou « erreur ». */
export async function saving<T>(fn: () => Promise<T>): Promise<T> {
  pending++;
  // Une écriture normale prend quelques millisecondes : « Enregistrement… » n'apparaît que si elle dure.
  const slow = setTimeout(() => emit({ phase: 'saving' }), 250);
  try {
    const r = await fn();
    clearTimeout(slow);
    pending--;
    if (pending === 0) emit({ phase: 'saved' });
    return r;
  } catch (e) {
    clearTimeout(slow);
    pending--;
    const msg = (e as Error)?.message ?? String(e);
    emit({ phase: 'error', error: msg, retry: () => saving(fn) });
    throw e;
  }
}
