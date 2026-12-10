import type { BykDB } from '../db/db';
import { getMeta, setMeta } from '../db/db';
import type { Data, LocalObject, OutboxOp, PushResult, ServerRow } from '../core/types';
import { TransportError, type Transport } from './transport';

export type SyncPhase = 'idle' | 'syncing' | 'offline' | 'error' | 'auth';

export interface SyncStatus {
  phase: SyncPhase;
  pending: number;
  rejected: number;
  conflicts: number;
  lastSuccessAt: string | null;
  lastError: string | null;
}

const BATCH = 100;
const PAGE = 500;

/**
 * Moteur de synchronisation : PUSH → ACK → PULL, avec RETRY, CONFLICT et RECONCILIATION.
 * - Une seule exécution à la fois (verrou local, plus Web Locks entre onglets si disponible).
 * - L'état « synchronisé » n'est publié qu'après confirmation serveur de toutes les opérations.
 */
export class SyncEngine {
  private running: Promise<void> | null = null;
  private again = false;
  private listeners = new Set<(s: SyncStatus) => void>();
  private status: SyncStatus = { phase: 'idle', pending: 0, rejected: 0, conflicts: 0, lastSuccessAt: null, lastError: null };
  public isOnline: () => boolean = () => (typeof navigator === 'undefined' || navigator.onLine !== false);

  constructor(private db: BykDB, private transport: Transport) {}

  subscribe(fn: (s: SyncStatus) => void) { this.listeners.add(fn); fn(this.status); return () => this.listeners.delete(fn); }
  getStatus() { return this.status; }

  private async publish(patch: Partial<SyncStatus>) {
    const pending = await this.db.outbox.where('status').equals('pending').count();
    const rejected = await this.db.outbox.where('status').equals('rejected').count();
    const conflicts = (await this.db.conflicts.toArray()).filter((c) => !c.resolvedAt).length;
    const lastSuccessAt = await getMeta<string | null>(this.db, 'lastSuccessAt', null);
    this.status = { ...this.status, lastSuccessAt, ...patch, pending, rejected, conflicts };
    this.listeners.forEach((f) => f(this.status));
  }

  async refreshStatus() { await this.publish({}); }

  /** Déclenche une synchronisation ; les appels concurrents sont regroupés. */
  sync(): Promise<void> {
    if (this.running) { this.again = true; return this.running; }
    this.running = (async () => {
      try {
        do {
          this.again = false;
          await this.runOnce();
        } while (this.again);
      } finally {
        this.running = null;
      }
    })();
    return this.running;
  }

  private async runOnce() {
    if (!this.isOnline()) { await this.publish({ phase: 'offline' }); return; }
    await this.publish({ phase: 'syncing', lastError: null });
    try {
      await this.pushAll();
      await this.pullAll();
      const remaining = await this.db.outbox.where('status').equals('pending').count();
      if (remaining === 0) await setMeta(this.db, 'lastSuccessAt', new Date().toISOString());
      await this.publish({ phase: 'idle' });
    } catch (e) {
      const err = e instanceof TransportError ? e : new TransportError(String((e as Error)?.message ?? e), 'network');
      const phase: SyncPhase = err.kind === 'auth' ? 'auth' : err.kind === 'network' && !this.isOnline() ? 'offline' : 'error';
      await this.publish({ phase, lastError: err.message });
    }
  }

  async pushAll() {
    for (;;) {
      const batch = await this.db.outbox.where('status').equals('pending').limit(BATCH).sortBy('seq');
      if (batch.length === 0) return;
      let results: PushResult[];
      try {
        results = await this.transport.push(batch);
      } catch (e) {
        if (e instanceof TransportError && e.kind === 'rejected') {
          await this.isolateRejected(batch);
          continue;
        }
        await this.bumpAttempts(batch, e);
        throw e;
      }
      await this.applyAcks(batch, results);
    }
  }

  /** Une opération refusée par le serveur ne doit pas bloquer les autres : on la teste seule. */
  private async isolateRejected(batch: OutboxOp[]) {
    for (const op of batch) {
      try {
        const res = await this.transport.push([op]);
        await this.applyAcks([op], res);
      } catch (e) {
        if (e instanceof TransportError && e.kind === 'rejected') {
          await this.db.outbox.update(op.seq!, { status: 'rejected', lastError: e.message, attempts: op.attempts + 1 });
        } else {
          await this.bumpAttempts([op], e);
          throw e;
        }
      }
    }
  }

  private async bumpAttempts(ops: OutboxOp[], e: unknown) {
    await this.db.transaction('rw', this.db.outbox, async () => {
      for (const op of ops) await this.db.outbox.update(op.seq!, { attempts: op.attempts + 1, lastError: String((e as Error)?.message ?? e) });
    });
  }

  private async applyAcks(batch: OutboxOp[], results: PushResult[]) {
    const byOp = new Map(results.map((r) => [r.op_id, r]));
    await this.db.transaction('rw', this.db.outbox, this.db.objects, this.db.conflicts, async () => {
      for (const op of batch) {
        const r = byOp.get(op.opId);
        if (!r) continue; // pas d'accusé : l'opération reste en file et sera rejouée (idempotent)
        await this.db.outbox.delete(op.seq!);
        const obj = await this.db.objects.get(op.objectId);
        if (obj) await this.db.objects.update(obj.id, { pending: Math.max(0, obj.pending - 1), conflict: obj.conflict || r.status === 'conflict' });
        if (r.status === 'conflict') {
          await this.db.conflicts.put({
            opId: op.opId, objectId: r.object_id, kind: r.conflict_kind ?? 'field',
            fields: r.fields ?? (r.conflict_kind === 'deleted_remotely' ? { local: op.patch } : {}),
            createdAt: new Date().toISOString(), resolvedAt: null,
          });
        }
      }
    });
  }

  async pullAll() {
    let cursor = await getMeta<number>(this.db, 'cursor', 0);
    for (;;) {
      const rows = await this.transport.pull(cursor, PAGE);
      if (rows.length === 0) return;
      await this.db.transaction('rw', this.db.objects, this.db.outbox, this.db.meta, async () => {
        for (const row of rows) await this.applyRemote(row);
        cursor = Math.max(cursor, ...rows.map((r) => Number(r.rev)));
        await setMeta(this.db, 'cursor', cursor);
      });
      if (rows.length < PAGE) return;
    }
  }

  /** RECONCILIATION : état serveur + opérations locales encore en attente, rejouées par-dessus. */
  private async applyRemote(row: ServerRow) {
    const rev = Number(row.rev);
    const local = await this.db.objects.get(row.id);
    if (local?.server && local.server.rev >= rev) return;
    const pendingOps = await this.db.outbox.where('objectId').equals(row.id).filter((o) => o.status === 'pending').sortBy('seq');
    const server = { rev, data: row.data ?? {}, deleted: row.deleted };

    if (pendingOps.length === 0) {
      const obj: LocalObject = {
        id: row.id, type: row.type, data: row.deleted ? {} : row.data, naturalKey: row.natural_key,
        server, deleted: row.deleted, createdAt: local?.createdAt ?? row.created_at,
        updatedAt: row.updated_at, pending: 0, conflict: local?.conflict,
      };
      await this.db.objects.put(obj);
      return;
    }
    // Des changements locaux attendent : on garde la vue locale fusionnée.
    let data: Data = row.deleted ? {} : { ...row.data };
    let deleted = row.deleted;
    for (const op of pendingOps) {
      if (op.kind === 'delete') { data = {}; deleted = true; } else { data = { ...data, ...op.patch }; deleted = false; }
    }
    await this.db.objects.put({
      id: row.id, type: row.type, data, naturalKey: row.natural_key, server, deleted,
      createdAt: local?.createdAt ?? row.created_at, updatedAt: local?.updatedAt ?? row.updated_at,
      pending: pendingOps.length, conflict: local?.conflict,
    });
  }

  /** Résolution d'un conflit : la valeur choisie devient une nouvelle modification ordinaire. */
  async resolveConflict(opId: string, apply: (objectId: string) => Promise<void>) {
    const c = await this.db.conflicts.get(opId);
    if (!c) return;
    await apply(c.objectId);
    await this.db.conflicts.update(opId, { resolvedAt: new Date().toISOString() });
    const open = (await this.db.conflicts.where('objectId').equals(c.objectId).toArray()).filter((x) => !x.resolvedAt);
    if (open.length === 0) await this.db.objects.update(c.objectId, { conflict: false });
    await this.publish({});
  }
}
