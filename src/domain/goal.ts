import type { Data } from '../core/types';

/** Types de cibles (§7.2). */
export const TARGET_TYPES = [
  { id: 'growth', label: 'Croissance', hint: 'ex. 0 → 3 prototypes' },
  { id: 'reduction', label: 'Réduction', hint: 'ex. 180 → 60 min' },
  { id: 'min', label: 'Seuil minimum', hint: 'ex. ≥ 120 min / semaine' },
  { id: 'max', label: 'Seuil maximum', hint: 'ex. ≤ 60 min / jour' },
  { id: 'range', label: 'Plage', hint: 'rester entre deux valeurs' },
  { id: 'count', label: 'Cumul de résultats', hint: 'résultats validés (preuves)' },
  { id: 'milestones', label: 'Jalons', hint: 'N jalons validés / N requis' },
  { id: 'qualitative', label: 'Qualitatif', hint: 'critère + preuve' },
] as const;
export type TargetType = (typeof TARGET_TYPES)[number]['id'];

export const GOAL_STATUSES = ['draft', 'active', 'suspended', 'achieved', 'abandoned', 'archived'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];
export const GOAL_STATUS_LABEL: Record<GoalStatus, string> = {
  draft: 'Brouillon', active: 'Actif', suspended: 'Suspendu', achieved: 'Réalisé', abandoned: 'Abandonné', archived: 'Archivé',
};

export type Progress =
  | { kind: 'percent'; value: number; bar: number; label: string; note?: string }
  | { kind: 'status'; ok: boolean | null; label: string }
  | { kind: 'unmeasurable'; label: string };

export interface ProgressInput {
  type: TargetType | null;
  baseline: number | null;
  target: number | null;
  targetMax?: number | null; // borne haute pour une plage
  current: number | null;    // dernière mesure (ou somme de la période pour un seuil minimum)
  validatedResults?: number; // nombre de résultats distincts validés (preuves non rejetées)
  milestones?: { done: number; total: number };
  criterionMet?: boolean;    // qualitatif : critère validé explicitement avec preuve
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const pct = (v: number, label: string, note?: string): Progress => ({ kind: 'percent', value: round2(v), bar: Math.max(0, Math.min(100, v)), label, note });

/**
 * Progression d'un objectif (§7.2, T06–T09). Ne fabrique jamais de pourcentage :
 * données absentes → « non mesurable » ; base = cible → statut ; qualitatif → critère.
 */
export function goalProgress(i: ProgressInput): Progress {
  const none: Progress = { kind: 'unmeasurable', label: 'Non mesurable : donnée absente' };
  switch (i.type) {
    case null: return { kind: 'unmeasurable', label: 'Aucune cible définie' };
    case 'qualitative':
      return { kind: 'status', ok: i.criterionMet === true ? true : null, label: i.criterionMet ? 'Critère validé' : 'Critère non validé' };
    case 'milestones': {
      const m = i.milestones;
      if (!m || m.total === 0) return { kind: 'unmeasurable', label: 'Aucun jalon défini' };
      return pct((m.done / m.total) * 100, `${m.done}/${m.total} jalons validés`);
    }
    case 'count': {
      if (i.target == null || i.target <= 0) return none;
      const base = i.baseline ?? 0;
      const cur = base + (i.validatedResults ?? 0);
      if (i.target === base) return { kind: 'status', ok: cur >= i.target, label: 'Cible égale au départ' };
      return pct(((cur - base) / (i.target - base)) * 100, `${cur}/${i.target} résultats validés`);
    }
    case 'growth': case 'reduction': {
      if (i.baseline == null || i.target == null || i.current == null) return none;
      if (i.baseline === i.target) return { kind: 'status', ok: i.type === 'growth' ? i.current >= i.target : i.current <= i.target, label: i.current === i.target ? 'Maintien : cible atteinte' : 'Départ égal à la cible : suivi du maintien' };
      const v = i.type === 'growth' ? (i.current - i.baseline) / (i.target - i.baseline) : (i.baseline - i.current) / (i.baseline - i.target);
      const note = v < 0 ? 'Recul par rapport au départ' : v > 1 ? 'Cible dépassée' : undefined;
      return pct(v * 100, `${i.current} (départ ${i.baseline}, cible ${i.target})`, note);
    }
    case 'min': {
      if (i.target == null || i.target <= 0) return { kind: 'unmeasurable', label: 'Seuil manquant ou nul' };
      if (i.current == null) return none;
      return pct((i.current / i.target) * 100, `${i.current} / seuil ${i.target}`);
    }
    case 'max': {
      if (i.target == null) return { kind: 'unmeasurable', label: 'Seuil manquant' };
      if (i.current == null) return none;
      return { kind: 'status', ok: i.current <= i.target, label: i.current <= i.target ? `${i.current} ≤ ${i.target} : respecté` : `${i.current} > ${i.target} : dépassé` };
    }
    case 'range': {
      if (i.target == null || i.targetMax == null) return { kind: 'unmeasurable', label: 'Plage incomplète' };
      if (i.current == null) return none;
      const ok = i.current >= i.target && i.current <= i.targetMax;
      return { kind: 'status', ok, label: `${i.current} ${ok ? 'dans' : 'hors de'} [${i.target} ; ${i.targetMax}]` };
    }
  }
}

/** S08 — activation : un critère de réussite et une première action (ou une préparation explicite). */
export function activationBlockers(g: Data, hasAction: boolean): string[] {
  const out: string[] = [];
  const t = g.targetType as string | null;
  if (!String(g.title ?? '').trim()) out.push('Titre');
  const hasCriterion = t === 'qualitative' ? Boolean(String(g.criterion ?? '').trim())
    : t === 'milestones' ? true
    : t != null && g.target != null;
  if (!hasCriterion) out.push(t === 'qualitative' ? 'Critère de réussite' : 'Type de cible et valeur cible');
  if (!hasAction && !String(g.preparation ?? '').trim()) out.push('Une première action liée, ou un plan de préparation');
  return out;
}

/** VIS-07 — décisions possibles après une échéance manquée ou en revue. */
export const REVIEW_CHOICES = [
  { id: 'extend', label: 'Prolonger', hint: 'nouvelle échéance' },
  { id: 'reduce', label: 'Réduire', hint: 'nouvelle cible' },
  { id: 'continue', label: 'Poursuivre tel quel', hint: '' },
  { id: 'suspend', label: 'Suspendre', hint: '' },
  { id: 'abandon', label: 'Abandonner', hint: '' },
] as const;
export type ReviewChoice = (typeof REVIEW_CHOICES)[number]['id'];

/** Patch à appliquer pour une décision de revue ; la cible et l'échéance antérieures sont archivées dans `revisions`. */
export function reviewPatch(g: Data, choice: ReviewChoice, opts: { newDue?: string | null; newTarget?: number | null; reason: string; today: string }): Data {
  const revisions = Array.isArray(g.revisions) ? [...(g.revisions as Data[])] : [];
  revisions.push({ date: opts.today, choice, reason: opts.reason, previousDue: (g.dueDate as string) ?? null, previousTarget: (g.target as number) ?? null, previousStatus: (g.status as string) ?? null });
  const patch: Data = { revisions, lastReviewedAt: opts.today };
  if (choice === 'extend') patch.dueDate = opts.newDue ?? null;
  if (choice === 'reduce') { patch.target = opts.newTarget ?? null; if (opts.newDue) patch.dueDate = opts.newDue; }
  if (choice === 'suspend') patch.status = 'suspended';
  if (choice === 'abandon') patch.status = 'abandoned';
  if (choice === 'continue' && g.status === 'suspended') patch.status = 'active';
  return patch;
}

/** VIS-05 — au plus 3 projets prioritaires actifs recommandés. */
export const MAX_ACTIVE_PROJECTS = 3;
