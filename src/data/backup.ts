import Dexie from 'dexie';
import { db, nowIso } from './db';
import { saving } from './save';
import { SYSTEM_LIST_ID, type Task, type TaskList } from './types';

export const BACKUP_FORMAT = 'byakugan-v2-backup';

export async function buildBackup() {
  const [tasks, lists, groups, days, arbitrations, notes, settings] = await Promise.all([
    db.tasks.toArray(), db.lists.toArray(), db.groups.toArray(), db.days.toArray(), db.arbitrations.toArray(), db.notes.toArray(), db.settings.toArray(),
  ]);
  return { format: BACKUP_FORMAT, version: __APP_VERSION__, exportedAt: nowIso(), data: { tasks, lists, groups, days, arbitrations, notes, settings } };
}
export type Backup = Awaited<ReturnType<typeof buildBackup>>;

export function download(name: string, content: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');

export async function exportJson() {
  download(`byakugan-sauvegarde-${stamp()}.json`, JSON.stringify(await buildBackup(), null, 2));
}

const csvCell = (v: unknown) => { const s = v == null ? '' : String(v); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function toCsv(rows: Record<string, unknown>[], cols: string[]) {
  return '﻿' + [cols.join(';'), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(';'))].join('\n');
}

export async function exportCsv() {
  const lists = await db.lists.toArray();
  const name = new Map(lists.map((l) => [l.id, l.title]));
  const tasks = await db.tasks.toArray();
  download(`byakugan-taches-${stamp()}.csv`, toCsv(tasks.map((t) => ({
    ...t, liste: name.get(t.listId) ?? '', etapes: t.steps.map((s) => `${s.done ? '[x]' : '[ ]'} ${s.title}`).join(' | '), tags: t.tags.join(' '),
    recurrence: t.recurrence?.kind ?? '', corbeille: t.deletedAt ? 'oui' : '',
  })), ['id', 'title', 'liste', 'status', 'important', 'dueDate', 'reminderAt', 'recurrence', 'etapes', 'tags', 'description', 'expected', 'result', 'createdAt', 'completedAt', 'corbeille']), 'text/csv');
  download(`byakugan-listes-${stamp()}.csv`, toCsv(lists as unknown as Record<string, unknown>[], ['id', 'title', 'description', 'groupId', 'archived', 'createdAt']), 'text/csv');
}

/** Vérifie une sauvegarde sans rien écrire. */
export function parseBackup(text: string): Backup {
  const b = JSON.parse(text) as Backup;
  if (b?.format !== BACKUP_FORMAT || !b.data || !Array.isArray(b.data.tasks) || !Array.isArray(b.data.lists)) throw new Error("Ce fichier n'est pas une sauvegarde BYAKUGAN V2.");
  return b;
}

/** Restauration contrôlée : remplace toutes les données (l'appelant a déjà fait confirmer et exporter l'état actuel). */
export const restoreBackup = (b: Backup) => saving(async () => {
  await db.transaction('rw', [db.tasks, db.lists, db.groups, db.days, db.arbitrations, db.notes, db.settings], async () => {
    await Promise.all([db.tasks.clear(), db.lists.clear(), db.groups.clear(), db.days.clear(), db.arbitrations.clear(), db.notes.clear(), db.settings.clear()]);
    await db.lists.bulkPut(b.data.lists);
    if (!b.data.lists.some((l) => l.id === SYSTEM_LIST_ID)) {
      await db.lists.put({ id: SYSTEM_LIST_ID, title: 'Tâches', description: '', icon: '', color: '', groupId: null, order: 0, archived: false, system: true, createdAt: nowIso(), updatedAt: nowIso() });
    }
    await db.tasks.bulkPut(b.data.tasks);
    await db.groups.bulkPut(b.data.groups ?? []);
    await db.days.bulkPut(b.data.days ?? []);
    await db.arbitrations.bulkPut(b.data.arbitrations ?? []);
    await db.notes.bulkPut(b.data.notes ?? []);
    if (b.data.settings?.length) await db.settings.bulkPut(b.data.settings);
  });
});

// ---------- Données de la V1 (lecture seule) ----------

interface V1Object { id: string; type: string; data: Record<string, unknown>; deleted: boolean; createdAt: string; updatedAt: string }
export interface V1Audit { dbName: string; total: number; byType: Record<string, number>; objects: V1Object[] }

/** Cherche les bases V1 de cet appareil (`byakugan_*`) et les lit sans jamais les modifier. */
export async function auditV1(): Promise<V1Audit[]> {
  const names = (await (indexedDB.databases?.() ?? Promise.resolve([]))).map((d) => d.name ?? '').filter((n) => n.startsWith('byakugan_'));
  const out: V1Audit[] = [];
  for (const name of names) {
    const v1 = new Dexie(name);
    try {
      await v1.open();
      if (!v1.tables.some((t) => t.name === 'objects')) continue;
      const objects = (await v1.table('objects').toArray()) as V1Object[];
      const live = objects.filter((o) => !o.deleted);
      const byType: Record<string, number> = {};
      for (const o of live) byType[o.type] = (byType[o.type] ?? 0) + 1;
      out.push({ dbName: name, total: live.length, byType, objects });
    } catch { /* base illisible : ignorée */ } finally { v1.close(); }
  }
  return out;
}

export function exportV1(a: V1Audit) {
  download(`byakugan-v1-${a.dbName}-${stamp()}.json`, JSON.stringify({ format: 'byakugan-v1-raw', dbName: a.dbName, exportedAt: nowIso(), objects: a.objects }, null, 2));
}

const V1_DONE = new Set(['done']);
const V1_CANCEL = new Set(['cancelled']);

/** Correspondance V1 → V2 : actions et pensées capturées deviennent des tâches d'une liste dédiée. Rejouable sans doublon. */
export function mapV1(a: V1Audit, listId: string): Task[] {
  const now = nowIso();
  const out: Task[] = [];
  for (const o of a.objects) {
    if (o.deleted || (o.type !== 'action' && o.type !== 'thought')) continue;
    const d = o.data ?? {};
    if (d.trashed === true) continue;
    const title = String(d.title ?? d.text ?? d.content ?? '').trim().split('\n')[0].slice(0, 200);
    if (!title) continue;
    const status = o.type === 'action' ? (V1_DONE.has(String(d.status)) ? 'done' : V1_CANCEL.has(String(d.status)) ? 'cancelled' : 'todo') : 'todo';
    const due = typeof d.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.dueDate) ? d.dueDate : null;
    out.push({
      id: `v1-${o.id}`, title, listId, description: [d.nextStep, d.notes, d.text !== title ? d.text : ''].filter((x) => typeof x === 'string' && x).join('\n').slice(0, 2000),
      status, important: d.impact === 'high' || d.priority === 1, dueDate: due, reminderAt: null, reminderSeenAt: null, recurrence: null, seriesId: null,
      steps: [], tags: [o.type === 'action' ? 'v1-action' : 'v1-pensee'], expected: typeof d.expectedProof === 'string' ? d.expectedProof : '', result: '',
      order: Date.parse(o.createdAt) || Date.now(), createdAt: o.createdAt ?? now, updatedAt: now, completedAt: status === 'done' ? (o.updatedAt ?? now) : null, postpones: [], deletedAt: null,
    });
  }
  return out;
}

export const importV1 = (a: V1Audit) => saving(async () => {
  let list = (await db.lists.toArray()).find((l) => l.title === 'Reprise V1');
  if (!list) {
    list = { id: 'v1-import', title: 'Reprise V1', description: 'Actions et pensées reprises de la première version.', icon: '📦', color: 'lin', groupId: null, order: Date.now(), archived: false, system: false, createdAt: nowIso(), updatedAt: nowIso() } satisfies TaskList;
    await db.lists.put(list);
  }
  const tasks = mapV1(a, list.id);
  const existing = new Set((await db.tasks.bulkGet(tasks.map((t) => t.id))).filter(Boolean).map((t) => t!.id));
  const fresh = tasks.filter((t) => !existing.has(t.id));
  await db.tasks.bulkAdd(fresh);
  return { added: fresh.length, skipped: tasks.length - fresh.length };
});
