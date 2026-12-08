// Copie générée de src/domain/revision.ts par scripts/sync-edge.sh — ne pas modifier ici.
import { addDays, daysBetween } from './dates.ts';

/** AT-REV §9.4 */
export const OFFSETS = [1, 3, 7, 14, 30] as const;
export const MAINTENANCE = [60, 90] as const;

export type RecallResult = 'correct' | 'hesitant' | 'partial' | 'incorrect' | 'unrated';
export const RESULT_LABEL: Record<RecallResult, string> = {
  correct: 'Correct sans aide', hesitant: 'Correct hésitant', partial: 'Partiel', incorrect: 'Incorrect', unrated: 'Non évalué',
};
export const isSuccess = (r: RecallResult) => r === 'correct' || r === 'hesitant';

/** Tentative enregistrée (objet `review_log`). */
export interface ReviewLog {
  id: string;
  conceptId: string;
  date: string;               // date locale effective de la tentative
  offset: number | null;      // jalon travaillé (J+n), null = consolidation seule
  caughtUp: number[];         // jalons plus anciens rattrapés par regroupement (pas des réussites)
  consolidation: boolean;     // la tentative servait (aussi) une consolidation
  result: RecallResult;
  helpUsed: boolean;
  createdAt: string;
}

export type MilestoneState = 'done' | 'caught_up' | 'due' | 'overdue' | 'upcoming' | 'failed_open';
export interface Milestone { offset: number; date: string; state: MilestoneState; lateDays: number }

export interface Schedule {
  milestones: Milestone[];
  /** Date de la consolidation due (lendemain d'un échec), si une est ouverte. */
  consolidationDue: string | null;
  /** Jalon à traiter maintenant (le plus récent échu non validé), s'il y en a un. */
  current: Milestone | null;
  /** Jalons échus plus anciens qui seront marqués rattrapés si on traite `current`. */
  toCatchUp: number[];
  due: boolean;
}

/** Dates de révision à partir de J0 (jours calendaires). */
export const milestoneDates = (j0: string) => OFFSETS.map((o) => ({ offset: o, date: addDays(j0, o) }));

/**
 * Échéancier dérivé des seules tentatives enregistrées : aucun objet de révision n'est stocké,
 * donc aucun doublon possible entre appareils, et les jalons futurs restent ancrés à J0.
 */
export function schedule(j0: string | null, logs: ReviewLog[], today: string, active = true): Schedule | null {
  if (!j0) return null; // fiche non validée : aucune échéance (AT-REV 1)
  const sorted = [...logs].sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? -1 : 1) : a.date < b.date ? -1 : 1));
  const success = new Set<number>();
  const caught = new Set<number>();
  for (const l of sorted) {
    if (l.offset != null && isSuccess(l.result)) success.add(l.offset);
    if (l.offset != null) for (const c of l.caughtUp) if (!success.has(c)) caught.add(c);
  }
  // Maintenance J+60 / J+90 après réussite de J+30 (AT-REV 5)
  const offsets: number[] = [...OFFSETS];
  if (success.has(30)) {
    const j30log = sorted.find((l) => l.offset === 30 && isSuccess(l.result))!;
    for (const m of MAINTENANCE) {
      const d = addDays(j0, m);
      offsets.push(d > j30log.date ? m : daysBetween(j0, addDays(j30log.date, 30)));
    }
  }
  const failedOpen = new Set<number>();
  for (const l of sorted) if (l.offset != null && !isSuccess(l.result) && l.result !== 'unrated' && !success.has(l.offset)) failedOpen.add(l.offset);

  const milestones: Milestone[] = [...new Set(offsets)].sort((a, b) => a - b).map((o) => {
    const date = addDays(j0, o);
    const late = Math.max(0, daysBetween(date, today));
    let state: MilestoneState;
    if (success.has(o)) state = 'done';
    else if (caught.has(o)) state = 'caught_up';
    else if (failedOpen.has(o)) state = 'failed_open';
    else if (date > today) state = 'upcoming';
    else state = date === today ? 'due' : 'overdue';
    return { offset: o, date, state, lateDays: state === 'due' || state === 'overdue' ? late : 0 };
  });

  // Consolidation : lendemain du dernier échec (partiel/incorrect), tant qu'aucune réussite ne l'a suivie.
  let consolidationDue: string | null = null;
  for (const l of sorted) {
    if (l.result === 'partial' || l.result === 'incorrect') consolidationDue = addDays(l.date, 1);
    else if (isSuccess(l.result) && consolidationDue && l.date >= consolidationDue) consolidationDue = null;
  }
  const pendingDue = milestones.filter((m) => m.state === 'due' || m.state === 'overdue');
  const current = pendingDue.at(-1) ?? null;
  const toCatchUp = pendingDue.slice(0, -1).map((m) => m.offset);
  const consolidationNow = consolidationDue !== null && consolidationDue <= today;
  return { milestones, consolidationDue, current, toCatchUp, due: active && (current !== null || consolidationNow) };
}

/**
 * Ce qu'une tentative couvre : le jalon échu le plus récent, les jalons plus anciens rattrapés,
 * et la consolidation due le même jour (une seule tentative statistique).
 */
export function attemptScope(s: Schedule, today: string): { offset: number | null; caughtUp: number[]; consolidation: boolean } {
  return { offset: s.current?.offset ?? null, caughtUp: s.toCatchUp, consolidation: s.consolidationDue !== null && s.consolidationDue <= today };
}

/** Priorité dans la file (AT-REV 6) : consolidations, puis retards les plus anciens, puis dus du jour. */
export function queueRank(s: Schedule, today: string): number {
  if (s.consolidationDue && s.consolidationDue <= today) return 0;
  return s.current ? 1 + Math.max(0, 1000 - s.current.lateDays) : 9999;
}

/** Niveaux de maîtrise (§9.3) */
export const LEVELS = ['N0 Capturé', 'N1 Compris', 'N2 Retenu', 'N3 Connecté', 'N4 Appliqué', 'N5 Maîtrisé'] as const;

/**
 * Niveau démontré, calculé uniquement à partir de preuves (évaluations séparées du niveau déclaré).
 * N1 : reformulation personnelle validée ; N2 : rappel correct sans aide à ≥ J+1 ;
 * N3 : au moins une relation validée vers un autre objet du savoir ; N4 : application avec preuve non rejetée ;
 * N5 : N4 + réussite à J+30 + évaluation critique/transmission enregistrée.
 */
export function demonstratedLevel(input: { reformulated: boolean; j0: string | null; logs: ReviewLog[]; relations: number; applications: number; transmission: boolean }): number {
  if (!input.reformulated) return 0;
  let lvl = 1;
  const retained = input.j0 != null && input.logs.some((l) => l.result === 'correct' && !l.helpUsed && daysBetween(input.j0!, l.date) >= 1);
  if (!retained) return lvl;
  lvl = 2;
  if (input.relations < 1) return lvl;
  lvl = 3;
  if (input.applications < 1) return lvl;
  lvl = 4;
  const durable = input.logs.some((l) => l.offset === 30 && isSuccess(l.result));
  return durable && input.transmission ? 5 : lvl;
}
