/** Types de la synchronisation (lot C). */

/** Dernier état connu du serveur pour une ligne locale : sert de base à la fusion champ par champ. */
export interface SyncShadow {
  k: string;          // `${table}:${pk}`
  table: string;
  pk: string;
  objectId: string;   // identifiant serveur (UUID déterministe)
  rev: number;        // révision serveur
  data: Record<string, unknown>;
}

/** Différence signalée à l'utilisateur : rien n'est perdu sans qu'il le sache. */
export interface SyncConflict {
  id: string;
  at: string;
  table: string;
  pk: string;
  kind: 'field' | 'deleted_remotely' | 'restored'; // restored : supprimé ici mais modifié ailleurs, donc remis en place
  fields: Record<string, { local: unknown; remote: unknown }>;
  kept: 'local' | 'remote';
  newPk?: string;     // copie conservée sous un nouvel identifiant (élément supprimé ailleurs)
}

export interface RemoteRow { id: string; type: string; natural_key: string | null; data: Record<string, unknown>; rev: number; deleted: boolean }
export interface PushOp {
  op_id: string; object_id: string; type: string; kind: 'upsert' | 'delete';
  natural_key: string; patch?: Record<string, unknown>; base?: Record<string, unknown>; base_rev?: number | null;
}
export interface PushResult { op_id: string; object_id: string; status: 'applied' | 'conflict' | 'rejected'; conflict_kind?: string; rev: number }

/** Ce dont le moteur a besoin du serveur ; une version factice sert aux tests. */
export interface Remote {
  uid: string;
  pull(since: number, max: number): Promise<RemoteRow[]>;
  push(ops: PushOp[]): Promise<PushResult[]>;
  upload(path: string, blob: Blob): Promise<void>;
  download(path: string): Promise<Blob>;
  remove?(path: string): Promise<void>;
}
