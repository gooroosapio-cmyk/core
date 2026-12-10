import Dexie, { type Table } from 'dexie';
import type { ConflictRecord, LocalObject, OutboxOp } from '../core/types';

export interface MetaRow { key: string; value: unknown }
export interface DraftRow { key: string; value: unknown; updatedAt: string }
/** Fichier d'une pièce jointe gardé sur l'appareil (en attente d'envoi ou téléchargé). */
export interface BlobRow { id: string; blob: Blob; state: 'pending' | 'synced'; updatedAt: string }

/**
 * Base locale durable (IndexedDB). Une base par compte : les données de deux comptes
 * ne se mélangent jamais sur un même appareil.
 * Versionnée indépendamment du cache applicatif (le service worker ne la touche jamais).
 */
export class BykDB extends Dexie {
  objects!: Table<LocalObject, string>;
  outbox!: Table<OutboxOp, number>;
  conflicts!: Table<ConflictRecord, string>;
  meta!: Table<MetaRow, string>;
  drafts!: Table<DraftRow, string>;
  blobs!: Table<BlobRow, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      objects: 'id, type, [type+updatedAt], updatedAt, naturalKey, pending, deleted',
      outbox: '++seq, &opId, objectId, status',
      conflicts: 'opId, objectId, resolvedAt',
      meta: 'key',
      drafts: 'key',
    });
    // v2 (Lot 5) : fichiers des pièces jointes. Ajout de table seulement : aucune donnée existante n'est touchée.
    this.version(2).stores({ blobs: 'id, state' });
  }
}

export const dbNameFor = (userId: string) => `byakugan_${userId}`;

export async function getMeta<T>(db: BykDB, key: string, fallback: T): Promise<T> {
  const row = await db.meta.get(key);
  return row ? (row.value as T) : fallback;
}
export async function setMeta(db: BykDB, key: string, value: unknown) {
  await db.meta.put({ key, value });
}
