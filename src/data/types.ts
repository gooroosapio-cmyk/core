/** Modèle de données BYAKUGAN V2 — Phases 1 et 2 (moteur de tâches). */

export type TaskStatus = 'todo' | 'done' | 'cancelled' | 'archived';

export interface Step {
  id: string;
  title: string;
  done: boolean;
}

export type RecurrenceKind = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly' | 'custom';
export type RecurrenceUnit = 'day' | 'week' | 'month' | 'year';

export interface Recurrence {
  kind: RecurrenceKind;
  /** Fréquence personnalisée : toutes les `interval` `unit`. */
  interval: number;
  unit: RecurrenceUnit;
}

export interface Postpone {
  at: string;        // instant de la décision (ISO)
  from: string;      // journée d'origine (AAAA-MM-JJ)
  to: string;        // journée cible (AAAA-MM-JJ)
  dueChanged: boolean;
}

export interface Task {
  id: string;
  title: string;
  listId: string;
  description: string;
  status: TaskStatus;
  important: boolean;
  dueDate: string | null;        // AAAA-MM-JJ, fuseau configuré
  reminderAt: string | null;     // instant ISO (UTC)
  reminderSeenAt: string | null;
  recurrence: Recurrence | null;
  seriesId: string | null;
  steps: Step[];
  tags: string[];
  expected: string;
  result: string;
  order: number;                 // ordre manuel dans sa liste
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  postpones: Postpone[];
  deletedAt: string | null;      // corbeille
}

export interface TaskList {
  id: string;
  title: string;
  description: string;
  icon: string;
  color: string;   // clé de couleur d'accent
  groupId: string | null;
  order: number;
  archived: boolean;
  system: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ListGroup {
  id: string;
  title: string;
  order: number;
  collapsed: boolean;
  archived: boolean;
  createdAt: string;
}

/** Sélection datée d'une tâche dans Ma journée. Une tâche n'est jamais copiée. */
export interface DayEntry {
  id: string;        // `${date}|${taskId}`
  date: string;
  taskId: string;
  order: number;
  removed: boolean;
  decision: 'reported' | 'removed' | 'done' | 'cancelled' | null;
  addedAt: string;
}

export interface Arbitration {
  date: string;      // journée arbitrée
  closedAt: string;
}

export type NoteType = '' | 'libre' | 'resume' | 'observation' | 'methode' | 'idee' | 'resultat' | 'question' | 'compte-rendu';

export interface Note {
  id: string;
  taskId: string;
  title: string;
  body: string;
  type: NoteType;
  pinned: boolean;
  archived: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export type SortKey = 'manual' | 'importance' | 'due' | 'created' | 'alpha' | 'myday' | 'status';
export interface ViewPref { sort: SortKey; showCompleted: boolean }

export type ThemeKey = 'auto' | 'ivory' | 'sage' | 'lavender' | 'graphite' | 'midnight' | 'forest';

export interface Settings {
  id: 'main';
  theme: ThemeKey;
  texture: boolean;
  largeText: boolean;
  timeZone: string;
  arbitrationTime: string;   // HH:MM
  notify: { reminders: boolean; due: boolean; arbitration: boolean; reviews: boolean };
  reviewLimit: number;       // nombre maximal de fiches par session (reprise réaliste en cas de retard)
  deviceNotifications: boolean;
  viewPrefs: Record<string, ViewPref>;
  seenNotifications: string[];
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'main',
  theme: 'ivory',
  texture: true,
  largeText: false,
  timeZone: 'Africa/Abidjan',
  arbitrationTime: '21:00',
  notify: { reminders: true, due: true, arbitration: true, reviews: true },
  reviewLimit: 15,
  deviceNotifications: false,
  viewPrefs: {},
  seenNotifications: [],
};

export const SYSTEM_LIST_ID = 'tasks';

// ---------- Pièces jointes (images, documents) ----------

export interface Attachment {
  id: string;
  noteId: string;
  taskId: string;
  name: string;
  type: string;      // type MIME
  size: number;      // octets
  blob: Blob;
  createdAt: string;
}

// ---------- ATLAS ----------

export type AtlasDomain = '' | 'human' | 'world' | 'value';
export type Mastery = 'new' | 'learning' | 'partial' | 'forgotten' | 'mastered';
export type Rating = 'forgotten' | 'partial' | 'mastered';

/** Cycle de révision : intervalles relatifs à J0 (J+1, 3, 7, 14, 30). */
export interface ReviewPlan {
  enabled: boolean;
  j0: string;            // date d'apprentissage du cycle en cours
  step: number;          // nombre d'étapes validées (0 à 5)
  next: string | null;   // prochaine révision prévue
  retry: boolean;        // nouvelle tentative (après « partiel » ou « oublié ») avant de reprendre le cycle
  doneAt: string | null; // cycle terminé (J+30 validé)
  cycle: number;         // numéro du cycle (relances)
}

export interface Knowledge {
  id: string;
  title: string;
  domain: AtlasDomain;
  category: string;
  tags: string[];
  definition: string;
  explanation: string;
  examples: string;
  application: string;
  sources: string;
  question: string;      // question de rappel actif
  answer: string;        // réponse de référence
  mastery: Mastery;
  learnedOn: string;     // date d'apprentissage initiale
  originTaskId: string | null;
  originNoteId: string | null;
  taskIds: string[];     // tâches associées (plusieurs)
  review: ReviewPlan;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Une session de révision d'une connaissance (historique conservé, jamais réécrit). */
export interface ReviewLog {
  id: string;
  knowledgeId: string;
  at: string;            // instant
  date: string;          // journée de la révision
  cycle: number;
  step: number;          // étape visée (0 = J+1 … 4 = J+30)
  scheduled: string | null; // date prévue
  rating: Rating;
  attempt: string;       // réponse tentée (facultative)
  next: string | null;   // prochaine date proposée après cette révision
}
