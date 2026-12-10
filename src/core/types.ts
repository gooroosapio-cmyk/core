export const OBJECT_TYPES = [
  'thought','knowledge','source','question','review','skill',
  'vision','goal','project','milestone','action','mission',
  'decision','routine','occurrence','session','review_log',
  'measure','variable','relation','proof','setting','profile_entry',
  'principle','journal','core_exchange','attachment','notification_pref','cycle','collection',
  'account','transaction','experiment','hypothesis','board',
] as const;
export type ObjectType = (typeof OBJECT_TYPES)[number];

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type Data = Record<string, Json>;

/** Objet tel que stocké localement. `data` = vue locale (serveur + modifications en attente). */
export interface LocalObject {
  id: string;
  type: ObjectType;
  data: Data;
  naturalKey?: string | null;
  /** Dernier état confirmé par le serveur (null = jamais confirmé). */
  server: { rev: number; data: Data; deleted: boolean } | null;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
  /** Nombre d'opérations locales non confirmées. */
  pending: number;
  conflict?: boolean;
}

export type OpKind = 'upsert' | 'delete';

export interface OutboxOp {
  seq?: number;
  opId: string;
  objectId: string;
  type: ObjectType;
  kind: OpKind;
  baseRev: number | null;
  patch: Data;
  base: Data;
  naturalKey?: string | null;
  createdAt: string;
  attempts: number;
  status: 'pending' | 'rejected';
  lastError?: string;
}

export interface ConflictRecord {
  opId: string;
  objectId: string;
  kind: 'field' | 'deleted_remotely' | 'modified_remotely';
  fields: Record<string, { base?: Json; local?: Json; remote?: Json }> | Data;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface ServerRow {
  id: string;
  type: ObjectType;
  data: Data;
  natural_key: string | null;
  rev: number | string;
  deleted: boolean;
  created_at: string;
  updated_at: string;
}

export interface PushResult {
  op_id: string;
  object_id: string;
  status: 'applied' | 'conflict';
  rev: number;
  replayed?: boolean;
  conflict_kind?: ConflictRecord['kind'];
  fields?: ConflictRecord['fields'];
}
