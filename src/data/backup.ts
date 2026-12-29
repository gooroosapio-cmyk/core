import { makeDomains } from '../domain/atlas';
import Dexie from 'dexie';
import { db, nowIso } from './db';
import { saving } from './save';
import { DEFAULT_SETTINGS, SYSTEM_LIST_ID, type Settings, type Task, type TaskList, type VaultDoc } from './types';

export const BACKUP_FORMAT = 'byakugan-v2-backup';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** Base64 sans dépendance (navigateur et tests). */
export function bytesToB64(u: Uint8Array): string {
  let out = '';
  for (let i = 0; i < u.length; i += 3) {
    const n = (u[i] << 16) | ((u[i + 1] ?? 0) << 8) | (u[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < u.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < u.length ? B64[n & 63] : '=');
  }
  return out;
}
export function b64ToBytes(s: string): Uint8Array {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n = (B64.indexOf(clean[i]) << 18) | (B64.indexOf(clean[i + 1]) << 12) | ((B64.indexOf(clean[i + 2] ?? 'A') & 63) << 6) | (B64.indexOf(clean[i + 3] ?? 'A') & 63);
    out[o++] = (n >> 16) & 255;
    if (i + 2 < clean.length) out[o++] = (n >> 8) & 255;
    if (i + 3 < clean.length) out[o++] = n & 255;
  }
  return out.slice(0, o);
}

export interface FileRecord { id: string; noteId: string; taskId: string; name: string; type: string; size: number; createdAt: string; data: string }

export interface VaultFileRecord { id: string; docId: string; name: string; type: string; size: number; createdAt: string; data: string }
/** Sauvegarde complète. Le coffre n'y figure que sur demande explicite (`vault: true`). */
export async function buildBackup(opts: { vault?: boolean } = {}) {
  const [tasks, lists, groups, days, arbitrations, notes, settings, knowledge, reviews, rawFiles, goals, measures, resources, habits, trackLogs, journals, entries, vision, metrics, finAccounts, finBalances, finPoints, finItems, debtors, finMoves] = await Promise.all([
    db.tasks.toArray(), db.lists.toArray(), db.groups.toArray(), db.days.toArray(), db.arbitrations.toArray(), db.notes.toArray(), db.settings.toArray(),
    db.knowledge.toArray(), db.reviews.toArray(), db.files.toArray(), db.goals.toArray(), db.measures.toArray(), db.resources.toArray(),
    db.habits.toArray(), db.trackLogs.toArray(), db.journals.toArray(), db.entries.toArray(), db.vision.toArray(), db.metrics.toArray(),
    db.finAccounts.toArray(), db.finBalances.toArray(), db.finPoints.toArray(), db.finItems.toArray(), db.debtors.toArray(), db.finMoves.toArray(),
  ]);
  const questions = await db.questions.toArray(); // 3.14
  const [projects, people] = await Promise.all([db.projects.toArray(), db.people.toArray()]); // 3.18
  const files: FileRecord[] = [];
  for (const f of rawFiles) {
    const { blob, ...meta } = f;
    files.push({ ...meta, data: bytesToB64(new Uint8Array(await blob.arrayBuffer())) });
  }
  let vault: VaultDoc[] | undefined, vaultFiles: VaultFileRecord[] | undefined;
  if (opts.vault) {
    vault = await db.vault.toArray();
    vaultFiles = [];
    for (const f of await db.vaultFiles.toArray()) { const { blob, ...meta } = f; vaultFiles.push({ ...meta, data: bytesToB64(new Uint8Array(await blob.arrayBuffer())) }); }
  }
  return { format: BACKUP_FORMAT, version: __APP_VERSION__, exportedAt: nowIso(), data: { tasks, lists, groups, days, arbitrations, notes, settings, knowledge, reviews, files, goals, measures, resources, habits, trackLogs, journals, entries, vision, metrics, finAccounts, finBalances, finPoints, finItems, debtors, finMoves, questions, projects, people, vault, vaultFiles } };
}
export type Backup = Awaited<ReturnType<typeof buildBackup>>;

export function download(name: string, content: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');

export async function exportJson(opts: { vault?: boolean } = {}) {
  download(`byakugan-sauvegarde-${stamp()}${opts.vault ? '-avec-coffre' : ''}.json`, JSON.stringify(await buildBackup(opts), null, 2));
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
  const kn = await db.knowledge.toArray(), doms = makeDomains((await db.settings.get('main'))?.atlasDomains);
  if (kn.length) {
    download(`byakugan-atlas-${stamp()}.csv`, toCsv(kn.map((k) => ({ ...k, domain: doms.label(k.domain), tags: k.tags.join(' '), prochaine: k.review.next ?? '', etape: k.review.step, cycle_termine: k.review.doneAt ?? '' })),
      ['id', 'title', 'domain', 'category', 'tags', 'definition', 'explanation', 'examples', 'application', 'sources', 'question', 'answer', 'mastery', 'learnedOn', 'prochaine', 'etape', 'cycle_termine', 'originTaskId', 'originNoteId']), 'text/csv');
  }
  const goals = await db.goals.toArray();
  if (goals.length) {
    const gname = new Map(goals.map((g) => [g.id, g.title]));
    download(`byakugan-objectifs-${stamp()}.csv`, toCsv(goals.map((g) => ({ ...g, listes: lists.filter((l) => l.goalId === g.id).map((l) => l.title).join(' | ') })),
      ['id', 'title', 'state', 'priority', 'domain', 'specific', 'outcome', 'indicator', 'unit', 'unitLabel', 'initial', 'target', 'start', 'deadline', 'listes', 'achievedAt', 'closedAt']), 'text/csv');
    const ms = await db.measures.toArray();
    if (ms.length) download(`byakugan-mesures-${stamp()}.csv`, toCsv(ms.map((m) => ({ ...m, objectif: gname.get(m.goalId) ?? '' })), ['objectif', 'date', 'value', 'comment', 'at', 'editedAt']), 'text/csv');
  }
  const projects = await db.projects.toArray();
  if (projects.length) {
    const lname = new Map(lists.map((l) => [l.id, l.title])), rname = new Map((await db.resources.toArray()).map((r) => [r.id, r.name])), pname = new Map((await db.people.toArray()).map((p) => [p.id, p.name]));
    download(`byakugan-projets-${stamp()}.csv`, toCsv(projects.map((p) => ({
      id: p.id, titre: p.title, etat: p.status, but: p.purpose, resultat: p.outcome, risques: p.risks, debut: p.start, echeance: p.deadline, liste: p.listId ? lname.get(p.listId) ?? '' : '',
      budget: p.budget.map((b) => `${b.amount} ${b.currency}`).join(' | '), ressources: p.resources.map((r) => rname.get(r.id) ?? '').filter(Boolean).join(' | '),
      personnes: p.people.map((x) => `${pname.get(x.personId) ?? ''}${x.role ? ` (${x.role})` : ''}`).join(' | '), archive: p.archived ? 'oui' : '',
    })), ['id', 'titre', 'etat', 'but', 'resultat', 'risques', 'debut', 'echeance', 'liste', 'budget', 'ressources', 'personnes', 'archive']), 'text/csv');
  }
  const res = await db.resources.toArray();
  if (res.length) {
    const tname = new Map(tasks.map((t) => [t.id, t.title]));
    const gn = new Map(goals.map((g) => [g.id, g.title]));
    download(`byakugan-ressources-${stamp()}.csv`, toCsv(res.map((r) => ({
      ...r, taches: r.taskIds.map((id) => tname.get(id) ?? id).join(' | '), objectifs: r.goalIds.map((id) => gn.get(id) ?? id).join(' | '), archivee: r.archived ? 'oui' : '',
      offre: r.sub?.plan ?? '', prix: r.sub?.price ?? '', devise: r.sub?.currency ?? '', frequence: r.sub?.frequency ?? '', statut_abonnement: r.sub?.status ?? '',
      souscription: r.sub?.startDate ?? '', renouvellement: r.sub?.nextRenewal ?? '', automatique: r.sub ? (r.sub.autoRenew ? 'oui' : 'non') : '', rappel: r.sub?.reminderDate ?? '', gestion: r.sub?.manageUrl ?? '',
    })), ['id', 'name', 'kind', 'category', 'status', 'description', 'utility', 'website', 'appUrl', 'accountId', 'email', 'comment', 'taches', 'objectifs', 'archivee',
      'offre', 'prix', 'devise', 'frequence', 'statut_abonnement', 'souscription', 'renouvellement', 'automatique', 'rappel', 'gestion']), 'text/csv');
    const pays = res.flatMap((r) => (r.sub?.payments ?? []).map((p) => ({ ...p, ressource: r.name })));
    if (pays.length) download(`byakugan-prelevements-${stamp()}.csv`, toCsv(pays, ['ressource', 'date', 'amount', 'currency', 'note', 'at']), 'text/csv');
  }
  download(`byakugan-listes-${stamp()}.csv`, toCsv(lists.map((l) => ({ ...l, objectif: l.goalId ? (goals.find((g) => g.id === l.goalId)?.title ?? '') : '' })) as unknown as Record<string, unknown>[], ['id', 'title', 'description', 'groupId', 'objectif', 'archived', 'createdAt']), 'text/csv');
}

/** Vérifie une sauvegarde sans rien écrire. */
export function parseBackup(text: string): Backup {
  const b = JSON.parse(text) as Backup;
  if (b?.format !== BACKUP_FORMAT || !b.data || !Array.isArray(b.data.tasks) || !Array.isArray(b.data.lists)) throw new Error("Ce fichier n'est pas une sauvegarde B.I.KUGAN V2.");
  return b;
}

/** Restauration contrôlée : remplace toutes les données (l'appelant a déjà fait confirmer et exporter l'état actuel). */
export const restoreBackup = (b: Backup) => saving(async () => {
  const tables = [db.tasks, db.lists, db.groups, db.days, db.arbitrations, db.notes, db.settings, db.knowledge, db.reviews, db.files, db.goals, db.measures, db.resources, db.habits, db.trackLogs, db.journals, db.entries, db.vision, db.metrics, db.finAccounts, db.finBalances, db.finPoints, db.finItems, db.debtors, db.finMoves, db.questions, db.projects, db.people];
  await db.transaction('rw', tables, async () => {
    await Promise.all(tables.map((t) => t.clear()));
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
    // Sauvegardes antérieures à la phase 3 : ces tables sont simplement absentes.
    await db.knowledge.bulkPut(b.data.knowledge ?? []);
    await db.reviews.bulkPut(b.data.reviews ?? []);
    // Sauvegardes antérieures à la 3.14 : pas de grandes questions.
    await db.questions.bulkPut(b.data.questions ?? []);
    // Sauvegardes antérieures à la 3.18 : ni projets, ni carnet de personnes.
    await db.projects.bulkPut(b.data.projects ?? []);
    await db.people.bulkPut(b.data.people ?? []);
    await db.files.bulkPut((b.data.files ?? []).map(({ data, ...m }) => ({ ...m, blob: new Blob([b64ToBytes(data) as BlobPart], { type: m.type }) })));
    // Sauvegardes antérieures à la phase 4 : pas d'objectifs ni de mesures.
    await db.goals.bulkPut(b.data.goals ?? []);
    await db.measures.bulkPut(b.data.measures ?? []);
    // Sauvegardes antérieures à la phase 5 : pas de ressources.
    await db.resources.bulkPut(b.data.resources ?? []);
    // Sauvegardes antérieures à la 3.0 : pas d'habitudes.
    await db.habits.bulkPut(b.data.habits ?? []);
    await db.trackLogs.bulkPut(b.data.trackLogs ?? []);
    // Sauvegardes antérieures à la 3.1 : ni journaux, ni vision board, ni KPI perso.
    await db.journals.bulkPut(b.data.journals ?? []);
    await db.entries.bulkPut(b.data.entries ?? []);
    await db.vision.bulkPut(b.data.vision ?? []);
    await db.metrics.bulkPut(b.data.metrics ?? []);
    // Sauvegardes antérieures à la 3.6 : pas de ressources financières.
    await db.finAccounts.bulkPut(b.data.finAccounts ?? []);
    await db.finBalances.bulkPut(b.data.finBalances ?? []);
    await db.finPoints.bulkPut(b.data.finPoints ?? []);
    await db.finItems.bulkPut(b.data.finItems ?? []);
    await db.debtors.bulkPut(b.data.debtors ?? []);
    await db.finMoves.bulkPut(b.data.finMoves ?? []);
  });
  // Coffre : remplacé uniquement si le fichier en contient un (sinon le coffre actuel est conservé tel quel).
  if (b.data.vault) {
    await db.transaction('rw', db.vault, db.vaultFiles, async () => {
      await db.vault.clear(); await db.vaultFiles.clear();
      await db.vault.bulkPut(b.data.vault!);
      await db.vaultFiles.bulkPut((b.data.vaultFiles ?? []).map(({ data, ...m }) => ({ ...m, blob: new Blob([b64ToBytes(data) as BlobPart], { type: m.type }) })));
    });
  }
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

/**
 * Remise à zéro de cet appareil (3.7.5). L'appelant a fait confirmer et télécharger une sauvegarde.
 * Refusée tant que la synchronisation est active : sinon le compte renverrait les données effacées.
 * Les réglages (thème, fuseau…) sont conservés ; le coffre n'est effacé que si `vault` est vrai.
 */
/** Réglages propres à l'appareil (apparence, confort) : conservés quand les données d'un compte sont retirées. */
const DEVICE_SETTINGS = ['theme', 'colorMode', 'lightTheme', 'darkTheme', 'accent', 'tones', 'texture', 'largeText', 'cardArt', 'fullscreen', 'deviceNotifications', 'timeZone', 'navFold'] as const;

export const resetDevice = (opts: { vault?: boolean; syncEnabled: boolean; settings?: boolean }) => saving(async () => {
  if (opts.syncEnabled) throw new Error('Désactive d’abord la synchronisation (Paramètres › Compte).');
  if (opts.settings) {
    // Déconnexion : les réglages liés au compte (taux, catégories, préférences de vues…) repartent des valeurs par défaut.
    const cur = (await db.settings.get('main')) ?? DEFAULT_SETTINGS;
    const keep = Object.fromEntries(DEVICE_SETTINGS.filter((k) => k in cur).map((k) => [k, (cur as unknown as Record<string, unknown>)[k]]));
    await db.settings.put({ ...DEFAULT_SETTINGS, ...keep, id: 'main' } as Settings);
  }
  const tables = [db.tasks, db.lists, db.groups, db.days, db.arbitrations, db.notes, db.knowledge, db.reviews, db.files, db.goals, db.measures, db.resources, db.habits, db.trackLogs, db.journals, db.entries, db.vision, db.metrics, db.finAccounts, db.finBalances, db.finPoints, db.finItems, db.debtors, db.finMoves, db.questions, db.projects, db.people, db.syncShadow, db.syncMeta, db.syncConflicts, ...(opts.vault ? [db.vault, db.vaultFiles] : [])];
  await db.transaction('rw', tables, async () => {
    await Promise.all(tables.map((t) => t.clear()));
    await db.lists.put({ id: SYSTEM_LIST_ID, title: 'Tâches', description: '', icon: '', color: '', groupId: null, order: 0, archived: false, system: true, createdAt: nowIso(), updatedAt: nowIso() });
  });
});
