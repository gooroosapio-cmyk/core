import Dexie, { type Table } from 'dexie';
import { DEFAULT_SETTINGS, SYSTEM_LIST_ID, type Arbitration, type DayEntry, type ListGroup, type Note, type Settings, type Task, type TaskList } from './types';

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

  constructor(name = 'byakugan-v2') {
    super(name);
    this.version(1).stores({
      tasks: 'id, listId, status, important, dueDate, seriesId, deletedAt, updatedAt',
      lists: 'id, groupId, order',
      groups: 'id, order',
      days: 'id, date, taskId',
      arbitrations: 'date',
      notes: 'id, taskId, updatedAt',
      settings: 'id',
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

export let db = new BykDB();

/** Tests uniquement : base isolée. */
export function useTestDb(name: string) {
  db = new BykDB(name);
  return db;
}

export const uid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
