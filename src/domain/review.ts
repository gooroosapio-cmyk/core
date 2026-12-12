import type { Knowledge, Mastery, Rating, ReviewPlan } from '../data/types';
import { addDays } from './dates';

/** Calendrier standard, relatif à J0 (et non successif) : appris le 1er → 2, 4, 8, 15 et 31. */
export const OFFSETS = [1, 3, 7, 14, 30] as const;
export const STEP_LABEL = ['J+1', 'J+3', 'J+7', 'J+14', 'J+30'] as const;

export const RATING_LABEL: Record<Rating, string> = { forgotten: 'À revoir', partial: 'Moyen', mastered: 'Maîtrisé' };
/** Effet de chaque niveau sur le cycle, affiché sous les boutons. */
export const RATING_HINT: Record<Rating, string> = { forgotten: 'nouvelle tentative demain', partial: 'nouvelle tentative demain', mastered: 'étape suivante' };
export const MASTERY_LABEL: Record<Mastery, string> = { new: 'Nouvelle', learning: 'En cours', partial: 'Partielle', forgotten: 'Oubliée', mastered: 'Maîtrisée' };

/** Date idéale de l'étape `step` du cycle commencé à `j0`. */
export const stepDate = (j0: string, step: number) => addDays(j0, OFFSETS[Math.min(step, OFFSETS.length - 1)]);

export function newPlan(j0: string, enabled: boolean, cycle = 1): ReviewPlan {
  return { enabled, j0, step: 0, next: enabled ? stepDate(j0, 0) : null, retry: false, doneAt: null, cycle };
}

export type DueState = 'off' | 'done' | 'overdue' | 'today' | 'upcoming';
export function dueState(p: ReviewPlan, today: string): DueState {
  if (p.doneAt) return 'done';
  if (!p.enabled || !p.next) return 'off';
  return p.next < today ? 'overdue' : p.next === today ? 'today' : 'upcoming';
}
export const isDue = (p: ReviewPlan, today: string) => { const s = dueState(p, today); return s === 'overdue' || s === 'today'; };

/** Toutes les dates du cycle, avec l'état de chaque étape (pour la frise de la fiche). */
export function timeline(p: ReviewPlan): { label: string; date: string; done: boolean; current: boolean }[] {
  return OFFSETS.map((_, i) => ({ label: STEP_LABEL[i], date: stepDate(p.j0, i), done: i < p.step, current: !p.doneAt && p.enabled && i === p.step }));
}

export interface RatingOutcome { plan: ReviewPlan; mastery: Mastery; step: number }

/**
 * Applique une autoévaluation.
 * - Maîtrisé : l'étape est validée ; la suivante est à sa date idéale (J0 + intervalle). Si cette date est
 *   déjà passée (retard), la reprise est réaliste : on laisse l'écart normal entre deux étapes à partir
 *   d'aujourd'hui, au lieu d'imposer toutes les révisions manquées. Après J+30 : cycle terminé.
 * - Partiel : nouvelle tentative demain, le cycle reprend ensuite au même point.
 * - Oublié : nouvelle tentative demain ; le redémarrage du cycle (nouveau J0) se fait par `restartPlan`, après confirmation.
 */
export function applyRating(p: ReviewPlan, rating: Rating, today: string): RatingOutcome {
  const step = p.step;
  if (rating !== 'mastered') {
    return { plan: { ...p, enabled: true, retry: true, next: addDays(today, 1) }, mastery: rating === 'partial' ? 'partial' : 'forgotten', step };
  }
  const nextStep = step + 1;
  if (nextStep >= OFFSETS.length) {
    return { plan: { ...p, step: OFFSETS.length, next: null, retry: false, doneAt: today }, mastery: 'mastered', step };
  }
  const ideal = stepDate(p.j0, nextStep);
  const gap = OFFSETS[nextStep] - OFFSETS[step];
  const next = ideal > today ? ideal : addDays(today, gap);
  return { plan: { ...p, enabled: true, step: nextStep, next, retry: false }, mastery: 'learning', step };
}

/** Nouveau cycle à partir d'une nouvelle date d'apprentissage (après « Oublié » confirmé, ou relance d'un cycle terminé). */
export function restartPlan(p: ReviewPlan, j0: string): ReviewPlan {
  return newPlan(j0, true, p.cycle + 1);
}

/** Active ou désactive le cycle sans perdre la progression. */
export function togglePlan(p: ReviewPlan, enabled: boolean, today: string): ReviewPlan {
  if (!enabled) return { ...p, enabled: false };
  if (p.doneAt) return p;
  const next = p.next ?? (stepDate(p.j0, p.step) >= today ? stepDate(p.j0, p.step) : today);
  return { ...p, enabled: true, next };
}

/** Connaissances à réviser, triées : les plus en retard d'abord, limitées pour une reprise réaliste. */
export function reviewQueue(items: Knowledge[], today: string, limit: number): { queue: Knowledge[]; rest: number } {
  const due = items.filter((k) => !k.archived && isDue(k.review, today)).sort((a, b) => a.review.next!.localeCompare(b.review.next!) || a.title.localeCompare(b.title));
  return { queue: due.slice(0, Math.max(1, limit)), rest: Math.max(0, due.length - Math.max(1, limit)) };
}
