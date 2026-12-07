import type { OutboxOp, PushResult, ServerRow } from '../core/types';

export class TransportError extends Error {
  constructor(message: string, public kind: 'network' | 'auth' | 'rejected' | 'server') { super(message); }
}

/** Interface de transport : implémentée par Supabase en production et par PostgreSQL direct en test. */
export interface Transport {
  push(ops: OutboxOp[]): Promise<PushResult[]>;
  pull(since: number, max: number): Promise<ServerRow[]>;
}

export function toWire(op: OutboxOp) {
  return {
    op_id: op.opId, object_id: op.objectId, type: op.type, kind: op.kind,
    base_rev: op.baseRev, patch: op.patch, base: op.base, natural_key: op.naturalKey ?? null,
  };
}

/** Classe une erreur Postgres/PostgREST pour décider : réessayer, reconnecter ou isoler l'opération. */
export function classifyError(msg: string, status?: number): TransportError['kind'] {
  if (status === 401 || /jwt|not_authenticated|auth/i.test(msg)) return 'auth';
  if (/invalid_|forbidden|violates|duplicate key|check constraint/i.test(msg)) return 'rejected';
  if (status && status >= 500) return 'server';
  return 'network';
}
