import Dexie, { type Table } from 'dexie';
import type { SyncConflict, SyncShadow } from '../sync/types';
import { DEFAULT_SETTINGS, SYSTEM_LIST_ID, type Arbitration, type Attachment, type BigQuestion, type Person, type Project, type Goal, type GoalMeasure, type DayEntry, type Knowledge, type ReviewLog, type Resource, type Habit, type TrackLog, type Journal, type JournalEntry, type VisionNote, type Metric, type FinAccount, type FinBalance, type FinPoint, type FinItem, type Debtor, type FinMove, type ListGroup, type Note, type Settings, type Task, type TaskList, type VaultDoc, type VaultFile } from './types';

/**
 * Base locale V2 (IndexedDB). Nom distinct de la V1 (`byakugan_*`) : les données V1
 * ne sont jamais modifiées par la V2.
 */
export class BykDB extends Dexie {
  tasks!: Table<Task, string>;
  lists!: Table<TaskList, string>;
  groups!: Table<ListGroup, string>;
  days!: Table<DayEntry, string>;
  arbitrations!: Table<Arbitration, string>;
  notes!: Table<Note, string>;
  settings!: Table<Settings, string>;
  files!: Table<Attachment, string>;
  knowledge!: Table<Knowledge, string>;
  questions!: Table<BigQuestion, string>;
  projects!: Table<Project, string>;
  people!: Table<Person, string>;
  reviews!: Table<ReviewLog, string>;
  goals!: Table<Goal, string>;
  measures!: Table<GoalMeasure, string>;
  resources!: Table<Resource, string>;
  habits!: Table<Habit, string>;
  trackLogs!: Table<TrackLog, string>;
  journals!: Table<Journal, string>;
  entries!: Table<JournalEntry, string>;
  vision!: Table<VisionNote, string>;
  metrics!: Table<Metric, string>;
  finAccounts!: Table<FinAccount, string>;
  finBalances!: Table<FinBalance, string>;
  finPoints!: Table<FinPoint, string>;
  finItems!: Table<FinItem, string>;
  debtors!: Table<Debtor, string>;
  finMoves!: Table<FinMove, string>;
  vault!: Table<VaultDoc, string>;
  vaultFiles!: Table<VaultFile, string>;
  syncShadow!: Table<SyncShadow, string>;
  syncMeta!: Table<{ key: string; value: unknown }, string>;
  syncConflicts!: Table<SyncConflict, string>;

  constructor(name = 'byakugan-v2') {
    super(name, { chromeTransactionDurability: 'relaxed' });
    this.version(1).stores({
      tasks: 'id, listId, status, important, dueDate, seriesId, deletedAt, updatedAt',
      lists: 'id, groupId, order',
      groups: 'id, order',
      days: 'id, date, taskId',
      arbitrations: 'date',
      notes: 'id, taskId, updatedAt',
      settings: 'id',
    });
    // Phase 3 : pièces jointes, connaissances ATLAS et historique des révisions (aucune donnée existante modifiée).
    this.version(2).stores({
      files: 'id, noteId, taskId',
      knowledge: 'id, domain, category, *tags, *taskIds, originTaskId, originNoteId, review.next, updatedAt',
      reviews: 'id, knowledgeId, date',
    });
    // Phase 4 : objectifs SMART et historique des mesures ; index du rattachement liste → objectif.
    this.version(3).stores({
      lists: 'id, groupId, order, goalId',
      goals: 'id, state, deadline, updatedAt',
      measures: 'id, goalId, date',
    });
    // Phase 5 : ressources (outils, comptes, abonnements) ; associations multiples avec tâches et objectifs.
    this.version(4).stores({
      resources: 'id, kind, category, *taskIds, *goalIds, updatedAt',
    });
    // 3.0 : tracker d'habitudes (aucune donnée existante modifiée).
    this.version(5).stores({
      habits: 'id, order, archived',
      trackLogs: 'id, key, date',
    });
    // 3.1 : journaux, vision board, KPI personnels ; index des images de journal.
    this.version(6).stores({
      files: 'id, noteId, taskId, entryId',
      journals: 'id, order, favorite',
      entries: 'id, journalId, date, updatedAt',
      vision: 'id, order',
      metrics: 'id, key, date',
    });
    // 3.5 : synchronisation (copie du dernier état synchronisé, curseur, conflits). Aucune donnée existante modifiée.
    this.version(7).stores({
      syncShadow: 'k, table',
      syncMeta: 'key',
      syncConflicts: 'id, at',
    });
    // 3.6 : ressources financières (comptes, soldes, points hebdomadaires, bilan, débiteurs, dépenses). Aucune donnée existante modifiée.
    this.version(8).stores({
      finAccounts: 'id, order, archived',
      finBalances: 'id, accountId, date',
      finPoints: 'id, date',
      finItems: 'id, kind, debtorId, updatedAt',
      debtors: 'id, name',
      finMoves: 'id, date, kind, accountId',
    });
    // 3.7 : coffre local (jamais dans la synchronisation).
    this.version(9).stores({
      vault: 'id, kind, expires, updatedAt',
      vaultFiles: 'id, docId',
    });
    // 3.14 : grandes questions (classeurs de fiches de savoir). Aucune donnée existante modifiée.
    this.version(10).stores({
      questions: 'id, order, updatedAt',
    });
    // 3.18 : projets et carnet de personnes ; index des fichiers d'un projet. Aucune donnée existante modifiée.
    this.version(11).stores({
      projects: 'id, order, status, updatedAt',
      people: 'id, name',
      files: 'id, noteId, taskId, entryId, projectId',
    });
    this.on('populate', (tx) => {
      const now = new Date().toISOString();
      void tx.table('lists').add({
        id: SYSTEM_LIST_ID, title: 'Tâches', description: '', icon: '', color: '', groupId: null,
        order: 0, archived: false, system: true, createdAt: now, updatedAt: now,
      } satisfies TaskList);
      void tx.table('settings').add({ ...DEFAULT_SETTINGS });
    });
  }
}

/**
 * Profils hermétiques (3.10.2) : une base locale par compte, et une base pour le mode invité.
 * L'ancienne base unique (`byakugan-v2`) reste en place, intacte : elle est attribuée au compte qui y était relié
 * (sinon au mode invité). Les autres profils reçoivent une base neuve ; rien n'est copié ni mélangé automatiquement.
 */
export const LEGACY_DB = 'byakugan-v2';
export const GUEST = 'guest';
const OWNER_KEY = 'byk-db-legacy-owner';
const UID_RE = /^[0-9a-f-]{8,64}$/i;

/** Nom de la base d'un profil (`uid` null = invité), selon le propriétaire de l'ancienne base. */
export function profileDbName(uid: string | null, legacyOwner: string | null): string {
  const key = uid && UID_RE.test(uid) ? uid : GUEST;
  if (key === (legacyOwner ?? GUEST)) return LEGACY_DB;
  return `${LEGACY_DB}-${key}`;
}
const storedOwner = () => { try { return localStorage.getItem(OWNER_KEY); } catch { return null; } };

/** Compte dont la base est ouverte (null = invité). */
export let dbOwner: string | null = null;
export let db = new BykDB();

/**
 * Ouvre la base du profil courant, avant le premier affichage. La première fois, lit à qui appartient l'ancienne base
 * (compte relié par la synchronisation, sinon invité) et le mémorise sur l'appareil.
 */
export async function openProfileDb(uid: string | null) {
  let owner = storedOwner();
  if (!owner) {
    owner = GUEST;
    try {
      if (await Dexie.exists(LEGACY_DB)) {
        const old = new BykDB(LEGACY_DB);
        try { const r = await old.syncMeta.get('uid'); if (typeof r?.value === 'string' && UID_RE.test(r.value)) owner = r.value; } finally { old.close(); }
      }
    } catch { /* base illisible : l'ancienne base reste au mode invité */ }
    try { localStorage.setItem(OWNER_KEY, owner); } catch { /* indisponible */ }
  }
  dbOwner = uid && UID_RE.test(uid) ? uid : null;
  const name = profileDbName(dbOwner, owner);
  if (db.name !== name || db.hasBeenClosed()) { db.close(); db = new BykDB(name); }
  return db;
}

/** Tests uniquement : base isolée. */
export function useTestDb(name: string) {
  db = new BykDB(name);
  return db;
}

export const uid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
