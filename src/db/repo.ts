import { v4 as uuidv4, v5 as uuidv5 } from 'uuid';
import type { BykDB } from './db';
import type { Data, LocalObject, ObjectType, OutboxOp } from '../core/types';

const nowIso = () => new Date().toISOString();
const clone = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const NS = '6f1b6c1e-6a0e-4c55-9f8f-2b7e3d1a9c40';

/** Identifiant déterministe pour un objet métier unique (occurrence du jour, jalon de révision…). */
export function naturalId(ownerId: string, type: ObjectType, naturalKey: string) {
  return uuidv5(`${ownerId}|${type}|${naturalKey}`, NS);
}

export type WriteListener = () => void;

/**
 * Dépôt local : toute écriture met à jour l'objet ET ajoute une opération à la file
 * persistante dans la même transaction (atomicité locale).
 */
export class Repo {
  private listeners = new Set<WriteListener>();
  constructor(public db: BykDB, public ownerId: string) {}

  onWrite(fn: WriteListener) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  private quiet = 0;
  private dirty = false;
  private emit() { if (this.quiet > 0) { this.dirty = true; return; } this.listeners.forEach((f) => f()); }
  /** Regroupe de nombreuses écritures (import) : une seule notification au moteur de synchro à la fin. */
  async batch<T>(fn: () => Promise<T>): Promise<T> {
    this.quiet += 1;
    try { return await fn(); } finally { this.quiet -= 1; if (this.quiet === 0 && this.dirty) { this.dirty = false; this.emit(); } }
  }

  async create(type: ObjectType, data: Data, opts: { id?: string; naturalKey?: string; createdAt?: string } = {}): Promise<string> {
    const id = opts.id ?? (opts.naturalKey ? naturalId(this.ownerId, type, opts.naturalKey) : uuidv4());
    const ts = nowIso();
    const body: Data = { ...clone(data), createdAt: (data.createdAt as string) ?? ts };
    await this.db.transaction('rw', this.db.objects, this.db.outbox, async () => {
      const existing = await this.db.objects.get(id);
      if (existing && !existing.deleted) {
        // Objet métier déjà présent (ex. occurrence) : on traite comme une modification.
        await this.updateInTx(existing, body);
        return;
      }
      const obj: LocalObject = {
        id, type, data: body, naturalKey: opts.naturalKey ?? null, server: existing?.server ?? null,
        deleted: false, createdAt: opts.createdAt ?? ts, updatedAt: ts, pending: 1,
      };
      await this.db.objects.put(obj);
      await this.db.outbox.add(this.op(obj, 'upsert', body, {}, existing?.server?.rev ?? null));
    });
    this.emit();
    return id;
  }

  async update(id: string, patch: Data): Promise<void> {
    await this.db.transaction('rw', this.db.objects, this.db.outbox, async () => {
      const obj = await this.db.objects.get(id);
      if (!obj || obj.deleted) throw new Error(`Objet introuvable: ${id}`);
      await this.updateInTx(obj, patch);
    });
    this.emit();
  }

  private async updateInTx(obj: LocalObject, patch: Data) {
    const changed: Data = {};
    const base: Data = {};
    for (const [k, v] of Object.entries(patch)) {
      if (JSON.stringify(obj.data[k] ?? null) !== JSON.stringify(v ?? null)) {
        changed[k] = clone(v);
        base[k] = clone(obj.data[k] ?? null);
      }
    }
    if (Object.keys(changed).length === 0) return;
    const ts = nowIso();
    const next: LocalObject = { ...obj, data: { ...obj.data, ...changed }, updatedAt: ts, pending: obj.pending + 1 };
    await this.db.objects.put(next);
    await this.db.outbox.add(this.op(next, 'upsert', changed, base, obj.server?.rev ?? null));
  }

  /** Objet métier unique (mission du jour, bilan du jour…) : crée ou modifie l'objet de clé donnée. */
  async upsertNatural(type: ObjectType, naturalKey: string, patch: Data): Promise<string> {
    const id = naturalId(this.ownerId, type, naturalKey);
    const existing = await this.db.objects.get(id);
    if (existing && !existing.deleted) { await this.update(id, patch); return id; }
    return this.create(type, patch, { naturalKey });
  }

  /** Ajoute une entrée d'historique (journal de modifications O38) en même temps que le changement. */
  async updateWithHistory(id: string, patch: Data, note: string): Promise<void> {
    const obj = await this.db.objects.get(id);
    if (!obj) throw new Error(`Objet introuvable: ${id}`);
    const history = Array.isArray(obj.data.history) ? [...(obj.data.history as Data[])] : [];
    history.push({ at: nowIso(), note, changes: Object.keys(patch) });
    await this.update(id, { ...patch, history });
  }

  /** Corbeille réversible (opération courante). */
  async trash(id: string) { await this.update(id, { trashedAt: nowIso() }); }
  async restore(id: string) { await this.update(id, { trashedAt: null }); }

  /** Suppression définitive (purge) : propagée à tous les appareils via un marqueur. */
  async purge(id: string): Promise<void> {
    await this.db.transaction('rw', this.db.objects, this.db.outbox, async () => {
      const obj = await this.db.objects.get(id);
      if (!obj) return;
      const next: LocalObject = { ...obj, data: {}, deleted: true, updatedAt: nowIso(), pending: obj.pending + 1 };
      await this.db.objects.put(next);
      await this.db.outbox.add(this.op(next, 'delete', {}, {}, obj.server?.rev ?? null));
    });
    this.emit();
  }

  /**
   * Résolution explicite d'un conflit de champs : envoie la valeur choisie en déclarant
   * la valeur distante comme base, pour qu'elle s'applique sans nouveau conflit.
   */
  async resolveFields(id: string, chosen: Data, remote: Data): Promise<void> {
    await this.db.transaction('rw', this.db.objects, this.db.outbox, async () => {
      const obj = await this.db.objects.get(id);
      if (!obj) return;
      const ts = nowIso();
      const next: LocalObject = { ...obj, data: { ...obj.data, ...clone(chosen) }, updatedAt: ts, pending: obj.pending + 1 };
      await this.db.objects.put(next);
      await this.db.outbox.add(this.op(next, 'upsert', chosen, remote, null));
    });
    this.emit();
  }

  /** Conflit « supprimé ailleurs » : conserver ma version = la recréer comme nouvel objet. */
  async recreateFrom(id: string, data: Data): Promise<string> {
    const obj = await this.db.objects.get(id);
    const type = obj?.type ?? 'thought';
    await this.db.objects.update(id, { deleted: true, data: {} });
    return this.create(type, { ...data, recreatedFrom: id });
  }

  /** Conflit « modifié ailleurs » : annuler ma suppression et reprendre la version distante. */
  async keepRemote(id: string, remote: Data): Promise<void> {
    await this.db.objects.update(id, { data: clone(remote), deleted: false, server: null });
    this.emit();
  }

  /** Conflit « modifié ailleurs » : confirmer la suppression malgré la modification distante. */
  async confirmPurge(id: string): Promise<void> {
    await this.db.transaction('rw', this.db.objects, this.db.outbox, async () => {
      const obj = await this.db.objects.get(id);
      if (!obj) return;
      const next: LocalObject = { ...obj, data: {}, deleted: true, updatedAt: nowIso(), pending: obj.pending + 1 };
      await this.db.objects.put(next);
      await this.db.outbox.add(this.op(next, 'delete', {}, {}, null));
    });
    this.emit();
  }

  private op(obj: LocalObject, kind: OutboxOp['kind'], patch: Data, base: Data, baseRev: number | null): OutboxOp {
    return {
      opId: uuidv4(), objectId: obj.id, type: obj.type, kind, baseRev,
      patch: clone(patch), base: clone(base), naturalKey: obj.naturalKey ?? null,
      createdAt: nowIso(), attempts: 0, status: 'pending',
    };
  }

  async get(id: string) { const o = await this.db.objects.get(id); return o && !o.deleted ? o : undefined; }

  async list(type: ObjectType, opts: { includeTrashed?: boolean } = {}) {
    const rows = await this.db.objects.where('type').equals(type).toArray();
    return rows
      .filter((o) => !o.deleted && (opts.includeTrashed || !o.data.trashedAt))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }
}
