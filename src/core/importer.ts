import { v5 as uuidv5 } from 'uuid';
import type { Repo } from '../db/repo';
import { naturalId } from '../db/repo';
import { EXPORT_FORMAT, EXPORT_VERSION, sha256 } from './exporter';
import { OBJECT_TYPES, type Data, type ObjectType } from './types';

/**
 * Import / restauration d'une sauvegarde `byakugan-export` (§15.4, SYN-10, T45, T46).
 * 1. `planImport` valide et simule, sans rien écrire ;
 * 2. `applyImport` écrit via le dépôt (donc synchronisé), en une transaction locale.
 * Aucun objet n'est supprimé ; un objet purgé n'est jamais ressuscité ; les références non résolues sont signalées, jamais inventées.
 */
export type ImportMode = 'merge' | 'restore';
export type ItemAction = 'create' | 'identical' | 'update' | 'conflict' | 'skip';
export interface PlanItem { srcId: string; id: string; type: ObjectType; naturalKey: string | null; data: Data; createdAt: string | null; action: ItemAction; reason?: string; title: string }
export interface ImportPlan {
  errors: string[];            // erreurs bloquantes (fichier illisible, format)
  lineErrors: string[];        // objets isolés (non importés), avec leur rang
  warnings: string[];
  sameOwner: boolean;
  checksum: 'ok' | 'mismatch' | 'absent';
  exportedAt: string | null;
  app: string | null;
  partial: boolean;
  items: PlanItem[];
  counts: Record<ItemAction, number>;
}

const NS = '1d0b6c0e-5b7a-4a5e-8f0e-7c1c2b3a4d5e';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const same = (a: unknown, b: unknown) => canon(a) === canon(b);
function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v as object).sort().filter((k) => (v as Data)[k] !== null && (v as Data)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canon((v as Data)[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}
const titleOfData = (d: Data) => String(d.title ?? d.text ?? d.label ?? d.description ?? d.prompt ?? d.code ?? d.kind ?? '').slice(0, 80);

function remap(v: unknown, map: Map<string, string>): unknown {
  if (typeof v === 'string') return map.get(v) ?? v;
  if (Array.isArray(v)) return v.map((x) => remap(x, map));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, remap(x, map)]));
  return v;
}
const rewriteKey = (k: string, map: Map<string, string>) => k.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, (m) => map.get(m) ?? m);

interface RawObj { id: string; type: ObjectType; data: Data; naturalKey: string | null; deleted: boolean; createdAt: string | null }

export async function planImport(repo: Repo, text: string, mode: ImportMode): Promise<ImportPlan> {
  const plan: ImportPlan = { errors: [], lineErrors: [], warnings: [], sameOwner: true, checksum: 'absent', exportedAt: null, app: null, partial: false, items: [], counts: { create: 0, identical: 0, update: 0, conflict: 0, skip: 0 } };
  let j: Record<string, unknown>;
  try { j = JSON.parse(text); } catch { plan.errors.push('Fichier illisible : ce n’est pas du JSON valide.'); return plan; }
  if (!j || typeof j !== 'object' || j.format !== EXPORT_FORMAT) { plan.errors.push(`Format inattendu (${String((j as Data)?.format ?? 'absent')}) : seul un export « ${EXPORT_FORMAT} » peut être restauré.`); return plan; }
  if (typeof j.version !== 'number' || j.version > EXPORT_VERSION) { plan.errors.push(`Version ${String(j.version)} non prise en charge (maximum ${EXPORT_VERSION}).`); return plan; }
  if (!Array.isArray(j.objects)) { plan.errors.push('Liste d’objets absente.'); return plan; }
  plan.exportedAt = typeof j.exportedAt === 'string' ? j.exportedAt : null;
  plan.app = typeof j.app === 'string' ? j.app : null;
  plan.partial = j.partial === true;
  if (plan.partial) plan.warnings.push('Export partiel : seules les données qu’il contient peuvent être restaurées.');
  if (typeof j.sha256 === 'string') {
    const body = JSON.stringify({ objects: j.objects, pendingOps: j.pendingOps, conflicts: j.conflicts });
    plan.checksum = (await sha256(body)) === j.sha256 ? 'ok' : 'mismatch';
    if (plan.checksum === 'mismatch') plan.warnings.push('Empreinte différente : le fichier a été modifié depuis l’export. Vérifie l’aperçu avant d’importer.');
  } else plan.warnings.push('Aucune empreinte : intégrité non vérifiable.');
  plan.sameOwner = j.ownerId === repo.ownerId;
  if (!plan.sameOwner) plan.warnings.push('Sauvegarde d’un autre compte : les identifiants sont convertis pour ce compte (un second import reste sans doublon).');

  // 1. Validation ligne par ligne
  const raws: RawObj[] = [];
  const seen = new Set<string>();
  (j.objects as unknown[]).forEach((o, i) => {
    const n = `Objet n° ${i + 1}`;
    if (!o || typeof o !== 'object') return void plan.lineErrors.push(`${n} : illisible.`);
    const r = o as Data;
    if (typeof r.id !== 'string' || !UUID.test(r.id)) return void plan.lineErrors.push(`${n} : identifiant invalide.`);
    if (!(OBJECT_TYPES as readonly string[]).includes(String(r.type))) return void plan.lineErrors.push(`${n} (${r.id.slice(0, 8)}) : type inconnu « ${String(r.type)} ».`);
    if (r.deleted !== true && (!r.data || typeof r.data !== 'object' || Array.isArray(r.data))) return void plan.lineErrors.push(`${n} (${r.id.slice(0, 8)}) : contenu absent.`);
    if (seen.has(r.id)) return void plan.lineErrors.push(`${n} (${r.id.slice(0, 8)}) : identifiant en double dans le fichier.`);
    seen.add(r.id);
    raws.push({ id: r.id, type: r.type as ObjectType, data: (r.data ?? {}) as Data, naturalKey: typeof r.naturalKey === 'string' ? r.naturalKey : null, deleted: r.deleted === true, createdAt: typeof r.createdAt === 'string' ? r.createdAt : null });
  });

  // 2. Identifiants cibles (inchangés pour le même compte ; dérivés de façon déterministe sinon)
  const map = new Map<string, string>();
  if (!plan.sameOwner) {
    for (const r of raws) if (!r.naturalKey) map.set(r.id, uuidv5(`${repo.ownerId}|restore|${r.id}`, NS));
    for (const r of raws) if (r.naturalKey) map.set(r.id, naturalId(repo.ownerId, r.type, rewriteKey(r.naturalKey, map)));
  }
  const target = (r: RawObj) => map.get(r.id) ?? r.id;
  const local = new Map((await repo.db.objects.toArray()).map((o) => [o.id, o]));
  // Présents après import : vivants ici, ou apportés par la sauvegarde sans avoir été purgés ici.
  const importedIds = new Set(raws.filter((r) => !r.deleted && !local.get(target(r))?.deleted).map(target));
  const exists = (id: string) => importedIds.has(id) || (local.has(id) && !local.get(id)!.deleted);
  let unresolved = 0;

  for (const r of raws) {
    const id = target(r);
    const data = plan.sameOwner ? r.data : (remap(r.data, map) as Data);
    // Pièce jointe d'un autre compte : le fichier n'est pas accessible ici, il est signalé absent (jamais « disponible »).
    if (!plan.sameOwner && r.type === 'attachment' && !r.deleted) Object.assign(data, { path: `${repo.ownerId}/${id}`, uploaded: false });
    const naturalKey = r.naturalKey && !plan.sameOwner ? rewriteKey(r.naturalKey, map) : r.naturalKey;
    const item: PlanItem = { srcId: r.id, id, type: r.type, naturalKey, data, createdAt: r.createdAt, action: 'create', title: titleOfData(data) };
    const l = local.get(id);
    if (r.deleted) { item.action = 'skip'; item.reason = 'Supprimé définitivement dans la sauvegarde : rien à restaurer.'; }
    else if (l?.deleted) { item.action = 'skip'; item.reason = 'Purgé définitivement depuis : il n’est pas ressuscité.'; }
    else if (r.type === 'relation' && (!exists(String(data.fromId)) || !exists(String(data.toId)))) { item.action = 'skip'; item.reason = 'Relation vers un objet absent : isolée, non importée.'; }
    else if (!l) item.action = 'create';
    else if (same(l.data, data)) item.action = 'identical';
    else if (mode === 'restore') { item.action = 'update'; item.reason = 'Remplacé par la version de la sauvegarde.'; }
    else { item.action = 'conflict'; item.reason = 'Différent sur cet appareil : ta version actuelle est conservée.'; }
    if (item.action === 'create' || item.action === 'update') {
      for (const [k, v] of Object.entries(data)) if (/Id$/.test(k) && typeof v === 'string' && UUID.test(v) && !exists(v)) unresolved += 1;
    }
    plan.items.push(item);
    plan.counts[item.action] += 1;
  }
  if (unresolved) plan.warnings.push(`${unresolved} référence(s) vers des objets absents de la sauvegarde et de cet appareil : conservées telles quelles, signalées comme introuvables.`);
  return plan;
}

/** Applique un plan (créations et, en restauration, remplacements). Idempotent : un second import ne crée rien. */
export async function applyImport(repo: Repo, plan: ImportPlan): Promise<{ created: number; updated: number }> {
  let created = 0, updated = 0;
  await repo.batch(() => repo.db.transaction('rw', repo.db.objects, repo.db.outbox, async () => {
    for (const it of plan.items) {
      if (it.action === 'create') {
        await repo.create(it.type, it.data, { id: it.id, naturalKey: it.naturalKey ?? undefined, createdAt: it.createdAt ?? undefined });
        created += 1;
      } else if (it.action === 'update') {
        const cur = await repo.db.objects.get(it.id);
        if (!cur || cur.deleted) continue;
        const patch: Data = { ...it.data };
        for (const k of Object.keys(cur.data)) if (!(k in patch)) patch[k] = null;
        await repo.update(it.id, patch);
        updated += 1;
      }
    }
  }));
  return { created, updated };
}
