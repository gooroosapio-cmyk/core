import { SYNC_TABLES } from '../sync/engine';
import { db, guestDb } from './db';

/** Tables copiables du mode invité vers un compte : tout sauf les réglages (le compte garde les siens) ; jamais le coffre. */
const COPY_TABLES = SYNC_TABLES.filter((t) => t !== 'settings');
const COUNTED = ['tasks', 'notes', 'knowledge', 'goals', 'journals', 'entries', 'resources', 'habits'] as const;

/** Nombre d'éléments laissés en mode invité sur cet appareil (0 si aucun, ou si l'on est déjà en invité). */
export async function guestDataCount(): Promise<number> {
  const g = await guestDb();
  if (!g) return 0;
  try {
    const n = await Promise.all(COUNTED.map((t) => g.table(t).count()));
    return n.reduce((a, b) => a + b, 0);
  } finally { g.close(); }
}

/**
 * Copie explicite (choix de l'utilisateur) des données du mode invité dans le compte ouvert.
 * N'écrase rien : seuls les éléments absents du compte sont ajoutés. Le mode invité reste intact.
 */
export async function copyGuestData(): Promise<number> {
  const g = await guestDb();
  if (!g) return 0;
  let added = 0;
  try {
    for (const t of COPY_TABLES) {
      const rows = (await g.table(t).toArray()) as { id?: string }[];
      if (!rows.length) continue;
      const pk = db.table(t).schema.primKey.keyPath as string;
      const keys = rows.map((r) => (r as Record<string, unknown>)[pk] as string);
      const existing = await db.table(t).bulkGet(keys);
      const fresh = rows.filter((_, i) => !existing[i]);
      if (fresh.length) { await db.table(t).bulkAdd(fresh); added += fresh.length; }
    }
  } finally { g.close(); }
  return added;
}
