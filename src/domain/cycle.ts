import { addDays, daysBetween } from './dates';
import type { Data } from '../core/types';

/** Cycle personnel (§3.3, O40) : durée par défaut 90 jours, date de départ choisie, phases modifiables. */
export const CYCLE_LENGTH = 90;

export interface Phase { name: string; fromDay: number; toDay: number; focus?: string }

/** Phases proposées (§3.3). Simple proposition : chaque phase est modifiable. */
export function defaultPhases(length = CYCLE_LENGTH): Phase[] {
  const s = length / CYCLE_LENGTH;
  const b = (d: number) => Math.max(1, Math.round(d * s));
  return [
    { name: 'Calibration et premières actions', fromDay: 1, toDay: b(7) },
    { name: 'Stabilisation', fromDay: b(7) + 1, toDay: b(30) },
    { name: 'Consolidation', fromDay: b(30) + 1, toDay: b(60) },
    { name: 'Exploitation et bilan', fromDay: b(60) + 1, toDay: length },
  ];
}

export const cycleEnd = (start: string, length = CYCLE_LENGTH) => addDays(start, length - 1);

/** Jour du cycle (1 = date de départ). null avant le départ ; > longueur après la fin. */
export function cycleDay(start: string, today: string): number | null {
  const d = daysBetween(start, today) + 1;
  return d < 1 ? null : d;
}

/** Erreurs de découpage : phases contiguës, sans trou ni chevauchement, de J1 au dernier jour. */
export function phaseErrors(phases: Phase[], length = CYCLE_LENGTH): string[] {
  const errs: string[] = [];
  if (!phases.length) return ['Au moins une phase.'];
  phases.forEach((p, i) => {
    if (!p.name.trim()) errs.push(`Phase ${i + 1} : nom manquant.`);
    if (!Number.isInteger(p.fromDay) || !Number.isInteger(p.toDay) || p.toDay < p.fromDay) errs.push(`Phase ${i + 1} : jours invalides.`);
    const expected = i === 0 ? 1 : phases[i - 1].toDay + 1;
    if (p.fromDay !== expected) errs.push(`Phase ${i + 1} : doit commencer au jour ${expected}.`);
  });
  if (phases[phases.length - 1].toDay !== length) errs.push(`La dernière phase doit finir au jour ${length}.`);
  return errs;
}

export type CycleStatus = 'draft' | 'active' | 'closed' | 'abandoned';
export const CYCLE_STATUS_LABEL: Record<CycleStatus, string> = { draft: 'Brouillon', active: 'Actif', closed: 'Clôturé', abandoned: 'Abandonné' };

export function phasesOf(d: Data): Phase[] {
  return Array.isArray(d.phases) ? (d.phases as unknown as Phase[]) : defaultPhases(Number(d.length) || CYCLE_LENGTH);
}

export interface CyclePosition {
  state: 'not_started' | 'running' | 'over';
  day: number | null;
  length: number;
  phase: Phase | null;
  phaseIndex: number;
  remaining: number | null;
}

/** Position dans le cycle. Une phase est une indication de calendrier : elle ne présume aucun progrès. */
export function position(d: Data, today: string): CyclePosition {
  const length = Number(d.length) || CYCLE_LENGTH;
  const start = typeof d.start === 'string' ? d.start : null;
  const phases = phasesOf(d);
  if (!start) return { state: 'not_started', day: null, length, phase: null, phaseIndex: -1, remaining: null };
  const day = cycleDay(start, today);
  if (day == null) return { state: 'not_started', day: null, length, phase: null, phaseIndex: -1, remaining: null };
  if (day > length) return { state: 'over', day, length, phase: null, phaseIndex: -1, remaining: 0 };
  const phaseIndex = phases.findIndex((p) => day >= p.fromDay && day <= p.toDay);
  return { state: 'running', day, length, phase: phases[phaseIndex] ?? null, phaseIndex, remaining: length - day };
}

/** Pourquoi un cycle ne peut pas encore être activé (date de départ choisie, intention, phases valides). */
export function activationErrors(d: Data): string[] {
  const errs: string[] = [];
  if (typeof d.start !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.start)) errs.push('Choisis la date de départ.');
  if (!String(d.intention ?? '').trim()) errs.push("Écris l'intention du cycle.");
  errs.push(...phaseErrors(phasesOf(d), Number(d.length) || CYCLE_LENGTH));
  return errs;
}

/** Décisions de poursuite proposées par objectif à la revue de cycle (VIS-08). Rien n'est appliqué automatiquement. */
export const CYCLE_GOAL_DECISIONS = [
  { id: 'continue', label: 'Poursuivre au prochain cycle' },
  { id: 'reduce', label: 'Réduire la cible' },
  { id: 'extend', label: "Prolonger l'échéance" },
  { id: 'suspend', label: 'Suspendre' },
  { id: 'abandon', label: 'Abandonner' },
  { id: 'achieved', label: 'Atteint (sur preuve)' },
] as const;
export type CycleGoalDecision = (typeof CYCLE_GOAL_DECISIONS)[number]['id'];
