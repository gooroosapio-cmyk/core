/** Modèle de données B.I.KUGAN V2 — Phases 1 et 2 (moteur de tâches). */

export type TaskStatus = 'todo' | 'done' | 'cancelled' | 'archived';

export interface Step {
  id: string;
  title: string;
  done: boolean;
}

export type RecurrenceKind = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly' | 'custom';
export type RecurrenceUnit = 'day' | 'week' | 'month' | 'year';

/**
 * Mode de calcul de l'occurrence suivante :
 * - fixed : date fixe (calendrier) — un retard ne décale jamais la date suivante ;
 * - after : après réalisation — la suivante part du jour où l'occurrence est terminée ;
 * - days  : jours programmés de la semaine (`days`).
 */
export type RecurrenceMode = 'fixed' | 'after' | 'days';

export interface Recurrence {
  kind: RecurrenceKind;
  /** Fréquence personnalisée : toutes les `interval` `unit`. */
  interval: number;
  unit: RecurrenceUnit;
  /** Absent = 'fixed' (données antérieures à 3.10). */
  mode?: RecurrenceMode;
  /** Mode 'days' : jours de la semaine (0 = dimanche … 6 = samedi). */
  days?: number[];
  /** Jour du mois d'ancrage (1–31) pour les répétitions mensuelles ou annuelles ; 31 = dernier jour du mois. */
  anchorDay?: number;
}

/** Ce que les occurrences suivantes reprennent quand une modification ne vaut que pour « cette occurrence ». */
export interface SeriesTemplate { title: string; description: string; important: boolean; expected: string; tags: string[]; steps: string[]; listId: string }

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
  /** Date théorique de l'occurrence dans la série (sans les décalages propres à « cette occurrence »). */
  scheduledFor?: string | null;
  /** Modèle des occurrences suivantes, posé quand une modification ne vaut que pour cette occurrence. */
  seriesTemplate?: SeriesTemplate | null;
  /** Occurrence non faite, passée à l'historique quand la suivante est arrivée (jamais affichée en retard). */
  missed?: boolean;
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
  /** Planner : heure de début « HH:MM » (fuseau configuré) et durée en minutes. Absents = tâche sans horaire. */
  startTime?: string | null;
  durationMin?: number | null;
  /** Tracker : une tâche récurrente se coche (oui/non) ou se mesure (% d'accomplissement). */
  trackKind?: TrackKind;
  /** Habitudes : icône et couleur choisies pour la série (3.20). Reprises par les occurrences suivantes. */
  trackIcon?: string;
  trackTone?: string;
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
  /** Objectif SMART principal (un seul à la fois dans cette version). */
  goalId?: string | null;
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
export interface ViewPref { sort: SortKey; showCompleted: boolean; extras?: boolean }

export type ThemeKey = 'auto' | 'clair' | 'nuit' | 'screen' | 'beige' | 'white' | 'ivory' | 'sage' | 'lavender' | 'graphite' | 'midnight' | 'forest';

/** Une notification vue ne revient que si sa version change ; « plus tard » la masque jusqu'à l'instant donné. */
export interface NotifEntry { seen?: string; snoozedUntil?: string; snoozedVersion?: string }

export interface Settings {
  id: 'main';
  theme: ThemeKey;
  texture: boolean;
  largeText: boolean;
  timeZone: string;
  arbitrationTime: string;   // HH:MM
  notify: { reminders: boolean; due: boolean; arbitration: boolean; reviews: boolean; goals: boolean; renewals: boolean; projects?: boolean };
  resourceCategories: string[];  // catégories de ressources, modifiables
  rates: CurrencyRate[];         // taux de conversion saisis (jamais en temps réel)
  reviewLimit: number;       // nombre maximal de fiches par session (reprise réaliste en cas de retard)
  deviceNotifications: boolean;
  viewPrefs: Record<string, ViewPref>;
  firstName?: string;        // prénom affiché dans la salutation (sinon celui du compte Google)
  seenNotifications: string[]; // avant 3.16 : identifiants lus, seulement relus (voir notifState)
  notifState: Record<string, NotifEntry>; // 3.16 : vu ou « plus tard », par clé de notification
  morningTime: string;       // heure du résumé du matin sur l'appareil (HH:MM)
  quietHours: { on: boolean; from: string; to: string }; // aucune notification de l'appareil pendant ces heures
  soonDays: 3 | 7;           // section « Bientôt » : nombre de jours avant
  visionHidden?: string[];   // images d'objectifs retirées du vision board
  persoCurrency?: string;    // devise des dépenses et revenus (défaut XOF)
  cardArt?: boolean;         // décor paysage discret au bas des cartes (défaut : oui)
  fullscreen?: boolean;      // ouvrir en plein écran (au premier geste, exigence des navigateurs ; défaut : oui)
  accent?: AccentKey;        // couleur d'accent (défaut : celle du thème)
  tones?: ToneMode;          // couleurs secondaires douces ou vives (défaut : selon le thème)
  colorMode?: ColorMode;     // 3.9 : clair, sombre ou selon le système (défaut : déduit de theme)
  lightTheme?: ThemeKey;     // style utilisé en mode clair
  darkTheme?: ThemeKey;      // style utilisé en mode sombre
  tourSeen?: boolean;        // 3.14 : présentation (carrousel) déjà vue avec ce compte
  vaultSync?: boolean;       // 3.14 : accord pour enregistrer le Coffre dans le compte (défaut : non)
  projectView?: ProjectLayout; // 3.18 : affichage choisi pour la page Projets
  atlasDomains?: Record<string, DomainDef>; // 3.19 : domaines des Savoirs créés ou retouchés, par identifiant
  projectSkip?: string[];    // 3.18 : listes que l'utilisateur ne veut pas transformer en projet
  navFold?: string[];        // sections de la navigation repliées (« views », « memory », « lists »)
}

export type ColorMode = 'light' | 'dark' | 'system';

export type AccentKey = 'theme' | 'violet' | 'bleu' | 'turquoise' | 'vert' | 'orange' | 'rose' | 'ardoise';
export type ToneMode = 'auto' | 'soft' | 'vivid';

export const DEFAULT_SETTINGS: Settings = {
  id: 'main',
  theme: 'clair',
  texture: true,
  largeText: false,
  timeZone: 'Africa/Abidjan',
  arbitrationTime: '21:00',
  notify: { reminders: true, due: true, arbitration: true, reviews: true, goals: true, renewals: true, projects: true },
  resourceCategories: ['Intelligence artificielle', 'Finance', 'Trading', 'Formation', 'Productivité', 'Stockage', 'Communication', 'Développement', 'Administration'],
  rates: [],
  reviewLimit: 15,
  deviceNotifications: false,
  viewPrefs: {},
  seenNotifications: [],
  notifState: {},
  morningTime: '08:00',
  quietHours: { on: true, from: '22:00', to: '07:00' },
  soonDays: 7,
};

export const SYSTEM_LIST_ID = 'tasks';

// ---------- Pièces jointes (images, documents) ----------

export interface Attachment {
  id: string;
  noteId: string;
  taskId: string;
  goalId?: string;   // image de visualisation d'un objectif (noteId et taskId vides)
  resourceId?: string; // logo d'une ressource
  entryId?: string;    // image d'une page de journal
  knowledgeId?: string; // image ou pièce jointe d'un bloc de savoir
  projectId?: string;   // fichier rangé dans un domaine de projet (3.18)
  domainId?: string;
  name: string;
  type: string;      // type MIME
  size: number;      // octets
  blob: Blob;
  createdAt: string;
}

// ---------- ATLAS ----------

/** '' (à classer), 'human', 'world', 'value', ou l'identifiant d'un domaine créé par l'utilisateur (3.19, voir Settings.atlasDomains). */
export type AtlasDomain = string;
export type DomainTone = 'lavande' | 'sauge' | 'lin' | 'ciel' | 'rose' | 'graphite';
/** Domaine créé, ou retouche d'un domaine d'origine. `subs` : sous-domaines (Knowledge.category), liste complète. */
export interface DomainDef { label?: string; tone?: DomainTone; subs?: string[]; order?: number }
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

/** 3.14 : grande question, un classeur qui regroupe des fiches de domaines différents sous une question générale. */
export interface BigQuestion {
  id: string;
  title: string;          // la question (« Comment fonctionne le cerveau ? »)
  context: string;        // une ligne : pourquoi cette question
  knowledgeIds: string[]; // fiches, dans l'ordre choisi (une fiche peut être dans plusieurs questions)
  archived: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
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
  /** Espace libre sous l'essentiel : blocs typés (texte, image, tableau, formule…). */
  blocks?: KBlock[];
  /** Annotations du mode lecture (blockId = clé du champ ou identifiant du bloc). */
  annotations?: Annotation[];
  /** Rattachements à d'autres éléments (listes, objectifs, ressources, journaux) ; les tâches restent dans taskIds. */
  links?: KLink[];
}

export type KLinkKind = 'list' | 'goal' | 'resource' | 'journal' | 'project';
export interface KLink { kind: KLinkKind; id: string }

export type KBlockType = 'text' | 'heading' | 'quote' | 'list' | 'image' | 'file' | 'example' | 'question' | 'table' | 'formula' | 'code';
export type KBlock =
  | { id: string; type: 'text' | 'heading' | 'example' | 'formula'; text: string }
  | { id: string; type: 'quote'; text: string; source: string }
  | { id: string; type: 'list'; items: string[]; ordered: boolean }
  | { id: string; type: 'image' | 'file'; fileId: string | null; caption: string }
  | { id: string; type: 'question'; q: string; a: string }
  | { id: string; type: 'table'; rows: string[][] }
  | { id: string; type: 'code'; text: string; lang: string };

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

// ---------- Objectifs SMART ----------

export type GoalState = 'draft' | 'active' | 'paused' | 'achieved' | 'abandoned' | 'archived';
export type GoalUnit = 'number' | 'percent' | 'kg' | 'km' | 'hours' | 'pages' | 'fcfa' | 'currency' | 'custom';
export type GoalPriority = 'low' | 'normal' | 'high';

/** Bilan proposé à la clôture (atteint ou abandonné). */
export interface GoalReview {
  result: string;
  gap: string;
  difficulties: string;
  lessons: string;
  knowledge: string;
}

export type GoalHorizon = 'short' | 'medium' | 'long';

export interface Goal {
  id: string;
  title: string;
  description: string;
  domain: string;              // domaine personnel (libre)
  priority: GoalPriority;
  state: GoalState;
  archivedFrom: GoalState | null; // état avant archivage (pour le restaurer)
  // S — Spécifique
  specific: string;            // objectif précis
  outcome: string;             // résultat souhaité
  // M — Mesurable
  indicator: string;
  unit: GoalUnit;
  unitLabel: string;           // devise (EUR, USD…) ou unité personnalisée
  initial: number | null;
  target: number | null;
  // A — Atteignable
  means: string;
  skills: string;
  obstacles: string;
  // R — Réaliste et pertinent
  why: string;
  coherence: string;
  constraints: string;
  // T — Temporel
  start: string | null;        // AAAA-MM-JJ
  deadline: string | null;
  listOrder: string[];         // ordre des listes associées dans la fiche
  achievedAt: string | null;   // date de réalisation
  closedAt: string | null;     // clôture (atteint ou abandonné)
  review: GoalReview | null;
  // Images de visualisation (pièces stockées dans `files`, goalId renseigné) ; l'une sert de fond d'en-tête.
  images?: string[];
  coverId?: string | null;
  coverY?: number;             // cadrage vertical du fond, 0 (haut) à 100 (bas)
  /** 3.14 : horizon choisi à la main (absent ou null = calculé d'après la date limite). */
  horizon?: GoalHorizon | null;
  order: number;
  createdAt: string;
  updatedAt: string;
}

/** Mesure de l'indicateur : chaque mise à jour crée un enregistrement (corrigeable). */
export interface GoalMeasure {
  id: string;
  goalId: string;
  date: string;                // AAAA-MM-JJ
  value: number;
  comment: string;
  at: string;                  // instant de saisie
  editedAt: string | null;     // dernière correction
}

// ---------- Ressources et abonnements (phase 5) ----------

export type ResourceKind = 'tool' | 'account' | 'subscription';
/** Statut d'un outil ou d'un compte (un abonnement a son propre cycle de vie). */
export type ResourceStatus = 'active' | 'occasional' | 'unused' | 'closed';
export type SubStatus = 'active' | 'trial' | 'suspended' | 'cancelling' | 'expired' | 'cancelled';
export type BillingFrequency = 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'custom';
export type SubDecision = 'keep' | 'review' | 'cancel';

/** Taux saisi par l'utilisateur : 1 unité de `currency` = `rate` FCFA, à la date indiquée. */
export interface CurrencyRate { currency: string; rate: number; date: string }

export interface SubEvaluation { id: string; date: string; score: number; comment: string; decision: SubDecision | null }

/** Prélèvement réellement constaté (confirmé par l'utilisateur ; aucun accès aux paiements). */
export interface SubPayment { id: string; date: string; amount: number; currency: string; note: string; at: string }

/** Propriétés complémentaires d'une ressource de type abonnement. */
export interface Subscription {
  plan: string;
  price: number | null;
  currency: string;               // code ISO (XOF = FCFA)
  frequency: BillingFrequency;
  every: number;                  // fréquence personnalisée : toutes les `every` `unit`
  unit: 'day' | 'week' | 'month' | 'year';
  startDate: string | null;
  nextRenewal: string | null;     // prochaine date de renouvellement (ou fin d'essai)
  autoRenew: boolean;
  status: SubStatus;
  reminderDate: string | null;
  manageUrl: string;
  evaluations: SubEvaluation[];
  payments: SubPayment[];
  renewalTaskId: string | null;   // tâche de renouvellement ou de réévaluation générée
}

export interface Resource {
  id: string;
  name: string;
  kind: ResourceKind;
  logoId: string | null;          // image dans `files` (resourceId renseigné)
  icon: string;                   // emoji facultatif si aucun logo
  category: string;
  description: string;
  utility: string;
  website: string;
  appUrl: string;
  accountId: string;              // identifiant NON secret
  email: string;
  status: ResourceStatus;
  comment: string;
  taskIds: string[];              // plusieurs-à-plusieurs avec les tâches
  goalIds: string[];              // objectifs associés
  sub: Subscription | null;
  archived: boolean;
  archivedAt: string | null;
  order: number;
  createdAt: string;
  updatedAt: string;
}


// ---------- Tracker d'habitudes (3.0) ----------
export type TrackKind = 'check' | 'measure';
/** Jours où agir : tous les jours, certains jours de la semaine (0 = dimanche), ou tous les N jours depuis le début. */
export type HabitSchedule = { kind: 'daily' } | { kind: 'days'; days: number[] } | { kind: 'every'; n: number };

export interface Habit {
  id: string;
  title: string;
  icon: string;          // émoji facultatif
  tone: string;          // clé de couleur
  kind: TrackKind;
  schedule: HabitSchedule;
  start: string;         // AAAA-MM-JJ : aucun jour n'est attendu avant
  archived: boolean;
  favorite?: boolean;    // 3.21 : en tête de la liste (série de tâches : l'étoile de la tâche)
  order: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * Pointage d'un jour pour une habitude (clé = id) ou une série de tâches récurrentes (clé = « s:seriesId »).
 * value : pourcentage d'accomplissement (100 = fait ; 0 = explicitement non fait).
 */
export interface TrackLog {
  id: string;            // `${key}|${date}`
  key: string;
  date: string;
  value: number;
  at: string;
}

// ---------- Journaux (3.1) ----------
export type JournalModel = 'daily' | 'project' | 'reading' | 'trading' | 'travel' | 'checklist' | 'free';

export interface Journal {
  id: string;
  title: string;
  model: JournalModel;
  favorite: boolean;
  archived: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface CheckItem { id: string; text: string; done: boolean }

/** Bloc d'une page de journal : chaque type porte ses propres champs. */
export type JournalBlock =
  | { id: string; type: 'heading'; text: string }
  | { id: string; type: 'text'; label: string; text: string }
  | { id: string; type: 'field'; label: string; text: string }
  | { id: string; type: 'number'; label: string; value: number | null; unit: string }
  | { id: string; type: 'checklist'; label: string; items: CheckItem[] }
  | { id: string; type: 'mood'; label: string; value: number | null }      // 1 à 5
  | { id: string; type: 'rating'; label: string; value: number | null }    // 0 à 5 étoiles
  | { id: string; type: 'quote'; text: string; source: string }
  | { id: string; type: 'image'; fileId: string | null; caption: string }
  | { id: string; type: 'divider' };
export type BlockType = JournalBlock['type'];
/** Bloc sans identifiant (modèles, création). */
export type BlockDraft = JournalBlock extends infer B ? (B extends JournalBlock ? Omit<B, 'id'> : never) : never;

/** Autocollant posé sur une page (position en % de la page). */
export interface Sticker { id: string; emoji: string; x: number; y: number; rot: number; size: number }

/** Annotation de lecture : passage cité dans un bloc, commentaire et couleur de surlignage. */
export interface Annotation { id: string; blockId: string; quote: string; text: string; color: 'jaune' | 'rose' | 'ciel' | 'sauge'; createdAt: string }

export interface JournalEntry {
  id: string;
  journalId: string;
  date: string;          // AAAA-MM-JJ
  title: string;
  blocks: JournalBlock[];
  stickers: Sticker[];
  /** Annotations du mode lecture (3.7) : un passage surligné et un commentaire. */
  annotations?: Annotation[];
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
}

// ---------- Vision board (3.1) ----------
/** Post-it du vision board ; les images viennent des objectifs. */
export interface VisionNote {
  id: string;
  text: string;
  color: string;         // clé : jaune, rose, ciel, sauge, lavande
  goalId: string | null;
  order: number;
  createdAt: string;
  updatedAt: string;
}

// ---------- KPI personnels (3.1) ----------
export type MetricKey = 'weight' | 'height' | 'sleep' | 'expenses' | 'income' | 'activity';

/** Valeur horodatée d'un indicateur personnel (jamais transmise). */
export interface Metric {
  id: string;
  key: MetricKey;
  date: string;          // AAAA-MM-JJ
  value: number;
  unit: string;          // kg, cm, h, min, ou code devise pour l'argent
  note: string;
  at: string;
}

// ——— 3.6 : ressources financières (données personnelles : jamais synchronisées sans accord) ———

export type FinAccountKind = 'bank' | 'mobile' | 'cash' | 'savings' | 'invest' | 'other';
/** Compte où se trouve de l'argent : banque, mobile money, espèces… (jamais de numéro complet ni de code). */
export interface FinAccount {
  id: string;
  name: string;
  kind: FinAccountKind;
  institution: string;     // banque, opérateur…
  currency: string;
  note: string;
  archived: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

/** Solde relevé d'un compte à une date (les points hebdomadaires en créent un par compte). */
export interface FinBalance {
  id: string;
  accountId: string;
  date: string;            // AAAA-MM-JJ
  amount: number;
  createdAt: string;
  updatedAt: string;
}

/** Note d'un point hebdomadaire (les soldes sont dans `finBalances`, à la même date). */
export interface FinPoint {
  id: string;
  date: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export type FinItemKind = 'asset' | 'debt' | 'claim';
export interface FinPayment { id: string; date: string; amount: number; note: string }
/** Ligne du bilan : possession (bien estimé), dette (ce que je dois) ou créance (ce qu'on me doit). */
export interface FinItem {
  id: string;
  kind: FinItemKind;
  name: string;
  category: string;
  currency: string;
  amount: number;          // valeur estimée (bien) ou montant initial (dette, créance)
  date: string;            // date d'estimation ou d'origine
  due: string | null;      // échéance (dette, créance)
  counterpart: string;     // créancier (dette)
  debtorId: string | null; // débiteur (créance)
  payments: FinPayment[];  // remboursements reçus (créance) ou versés (dette)
  closed: boolean;
  note: string;
  /** Bien : icône (voiture, maison, actions…) et miniature photo compressée (data URL JPEG, ~240 px). */
  icon?: string;
  photo?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Profil de risque : de 1 (fiable) à 5 (très douteux). */
export type RiskLevel = 1 | 2 | 3 | 4 | 5;
export interface Debtor {
  id: string;
  name: string;
  contact: string;
  risk: RiskLevel;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export type FinMoveKind = 'expense' | 'income';
/** Dépense ou revenu saisi en détail. */
export interface FinMove {
  id: string;
  kind: FinMoveKind;
  date: string;
  amount: number;
  currency: string;
  category: string;
  label: string;
  accountId: string | null;
  createdAt: string;
  updatedAt: string;
  /** Projet concerné (3.18) : la dépense reste dans Finances, le projet la lit. */
  projectId?: string | null;
}

// ---------- Coffre (3.7) : documents importants, jamais synchronisés ----------
export type VaultKind = 'identite' | 'passeport' | 'permis' | 'carte' | 'facture' | 'papier' | 'autre';
export interface VaultDoc {
  id: string;
  kind: VaultKind;
  title: string;
  holder: string;               // titulaire (facultatif)
  issuer: string;               // organisme émetteur
  issued: string | null;        // AAAA-MM-JJ
  expires: string | null;       // AAAA-MM-JJ
  note: string;
  coverId: string | null;       // fichier affiché en vignette
  blur: boolean;                // vignette floutée tant qu'on ne l'ouvre pas
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface VaultFile { id: string; docId: string; name: string; type: string; size: number; blob: Blob; createdAt: string }

// ---------- Projets (3.18) ----------
export type ProjectLayout = 'cards' | 'board' | 'table' | 'timeline';
export type ProjectStatus = 'idea' | 'prep' | 'active' | 'paused' | 'done';

/** Lien vers un document hébergé ailleurs (Drive, Canva…). */
export interface ProjectLink { id: string; title: string; url: string }

/** Domaine d'un projet : stratégie, identité visuelle, modèles… Les fichiers déposés sont dans `files` (projectId, domainId). */
export interface ProjectDomain { id: string; label: string; hidden: boolean; state: 'todo' | 'doing' | 'done'; note: string; links: ProjectLink[] }

/** Ressource utilisée. `share` : part du coût en % ; null = parts égales entre les projets en cours qui l'utilisent. */
export interface ProjectResource { id: string; share: number | null }

/** Rôle d'une personne du carnet dans ce projet. */
export interface ProjectPerson { personId: string; role: string; expects: string; followUp: string | null }

/**
 * Projet : il ne copie rien, il garde seulement les identifiants des éléments des autres modules.
 * L'objectif servi est celui de sa liste de tâches ; les savoirs sont reliés depuis leur fiche (KLink « project ») ;
 * les dépenses et revenus portent `projectId`.
 */
export interface Project {
  id: string;
  title: string;
  icon: string;
  tone: string;                 // clé de couleur (byk-tone--…)
  status: ProjectStatus;
  archived: boolean;
  purpose: string;              // but
  outcome: string;              // résultat attendu
  risks: string;
  start: string | null;
  deadline: string | null;
  listId: string | null;        // sa liste de tâches
  nextTaskId: string | null;    // prochaine action choisie (sinon proposée)
  resources: ProjectResource[];
  people: ProjectPerson[];
  domains: ProjectDomain[];
  budget: { currency: string; amount: number }[]; // prévu, par devise
  journalIds: string[];
  habitIds: string[];
  vaultIds: string[];
  reviewedAt: string | null;    // jour de la dernière revue
  doneAt: string | null;
  order: number;
  createdAt: string;
  updatedAt: string;
}

/** Carnet commun : une personne peut participer à plusieurs projets. */
export interface Person { id: string; name: string; contact: string; note: string; createdAt: string; updatedAt: string }
