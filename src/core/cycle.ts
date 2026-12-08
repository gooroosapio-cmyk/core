import { naturalId, type Repo } from '../db/repo';
import type { Data, LocalObject } from './types';
import { activationErrors, cycleEnd, CYCLE_LENGTH, defaultPhases, position, type Phase } from '../domain/cycle';
import { GOAL_STATUS_LABEL, goalProgress, type GoalStatus, type Progress, type TargetType } from '../domain/goal';

/** Crée un cycle en brouillon. Aucune date de départ n'est imposée (§3.3). */
export async function createCycle(repo: Repo, input: { title: string; intention?: string; start?: string | null }): Promise<string> {
  const title = input.title.trim();
  if (!title) throw new Error('Donne un nom au cycle.');
  const start = input.start || null;
  return repo.create('cycle', {
    title, intention: input.intention?.trim() || null, start, end: start ? cycleEnd(start) : null, length: CYCLE_LENGTH,
    phases: defaultPhases() as unknown as Data[], status: 'draft', main: false, history: [],
  });
}

/** Modifie dates ou phases ; la fin suit la date de départ. */
export async function editCycle(repo: Repo, c: LocalObject, patch: { title?: string; intention?: string | null; start?: string | null; phases?: Phase[] }) {
  const p: Data = {};
  if (patch.title !== undefined) p.title = patch.title.trim();
  if (patch.intention !== undefined) p.intention = patch.intention?.trim() || null;
  if (patch.start !== undefined) { p.start = patch.start || null; p.end = patch.start ? cycleEnd(patch.start, Number(c.data.length) || CYCLE_LENGTH) : null; }
  if (patch.phases) p.phases = patch.phases.map((x) => ({ name: x.name.trim(), fromDay: x.fromDay, toDay: x.toDay, focus: x.focus?.trim() || null })) as unknown as Data[];
  await repo.updateWithHistory(c.id, p, 'Cycle modifié');
}

/** Active un cycle. Un seul cycle principal actif est recommandé : en garder deux exige un choix explicite. */
export async function activateCycle(repo: Repo, c: LocalObject, opts: { keepOtherActive?: boolean; today: string }) {
  const errs = activationErrors(c.data);
  if (errs.length) throw new Error(errs.join(' '));
  const others = (await repo.list('cycle')).filter((x) => x.id !== c.id && x.data.status === 'active');
  if (others.length && !opts.keepOtherActive) throw new Error('Un autre cycle est actif. Un seul cycle principal actif est recommandé : clôture-le ou confirme que tu en gardes deux.');
  await repo.updateWithHistory(c.id, { status: 'active', main: others.length === 0, activatedAt: opts.today }, 'Cycle démarré');
}

export async function closeCycle(repo: Repo, c: LocalObject, status: 'closed' | 'abandoned', today: string, reason: string) {
  await repo.updateWithHistory(c.id, { status, closedAt: today, main: false, closeReason: reason.trim() || null }, status === 'closed' ? 'Cycle clôturé' : 'Cycle abandonné');
}

/** Associe ou détache un objectif (champ `cycleId` de l'objectif : un objectif appartient à un cycle au plus). */
export async function setGoalCycle(repo: Repo, goal: LocalObject, cycleId: string | null) {
  await repo.updateWithHistory(goal.id, { cycleId }, cycleId ? 'Associé à un cycle' : 'Détaché du cycle');
}

export interface GoalSnapshot { id: string; title: string; status: string; statusLabel: string; progress: string; target: number | null; dueDate: string | null }

/** Progression d'un objectif depuis les données (même calcul que HORIZON). */
export function progressOf(g: LocalObject, all: { measures: LocalObject[]; proofs: LocalObject[]; milestones: LocalObject[] }): Progress {
  const d = g.data;
  const ms = all.measures.filter((m) => m.data.goalId === g.id).sort((a, b) => (String(a.data.date) < String(b.data.date) ? -1 : 1));
  const proofs = all.proofs.filter((x) => Array.isArray(x.data.targetIds) && (x.data.targetIds as string[]).includes(g.id) && x.data.status !== 'rejected');
  const myMs = all.milestones.filter((m) => m.data.parentId === g.id);
  const last = ms.at(-1);
  return goalProgress({
    type: (d.targetType as TargetType) ?? null, baseline: (d.baseline as number) ?? null, target: (d.target as number) ?? null,
    targetMax: (d.targetMax as number) ?? null, current: last ? Number(last.data.value) : null,
    validatedResults: proofs.filter((x) => x.data.kind === 'result').length,
    milestones: { done: myMs.filter((m) => m.data.status === 'done').length, total: myMs.filter((m) => m.data.status !== 'cancelled').length },
    criterionMet: d.criterionValidated === true,
  });
}

const progressLabel = (p: Progress) => (p.kind === 'percent' ? `${p.value.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} % · ${p.label}` : p.label);

/** Instantané des objectifs du cycle. Un objectif suspendu reste « suspendu » : jamais compté comme échec (T55). */
export function goalSnapshots(cycleId: string, goals: LocalObject[], all: { measures: LocalObject[]; proofs: LocalObject[]; milestones: LocalObject[] }): GoalSnapshot[] {
  return goals.filter((g) => g.data.cycleId === cycleId && !g.data.trashedAt).map((g) => ({
    id: g.id, title: String(g.data.title ?? ''), status: String(g.data.status ?? 'draft'),
    statusLabel: GOAL_STATUS_LABEL[g.data.status as GoalStatus] ?? String(g.data.status ?? ''),
    progress: progressLabel(progressOf(g, all)), target: (g.data.target as number) ?? null, dueDate: (g.data.dueDate as string) ?? null,
  }));
}

/** Fenêtre de faits d'un cycle : du départ à la fin, bornée à aujourd'hui. */
export function cycleWindow(c: Data, today: string): { from: string; to: string } | null {
  if (typeof c.start !== 'string') return null;
  const end = typeof c.end === 'string' ? c.end : cycleEnd(c.start, Number(c.length) || CYCLE_LENGTH);
  const to = end < today ? end : today;
  return to < c.start ? null : { from: c.start, to };
}

export const reviewKey = (cycleId: string) => `cycle:${cycleId}`;

/**
 * Enregistre la revue de cycle (VIS-08). Les décisions par objectif sont consignées, jamais appliquées ici :
 * l'utilisateur les applique dans la revue de l'objectif. À la validation, les faits calculés sont figés
 * (`factsSnapshot`) : une correction ultérieure de mesure actualise les calculs mais pas la version validée (T34).
 */
export async function saveCycleReview(repo: Repo, c: LocalObject, input: { progress: string; resources: string; relevance: string; obstacles: string; next: string; goalDecisions: Record<string, string>; validate: boolean; facts: Data; goals: GoalSnapshot[]; today: string }) {
  const t = (s: string) => s.trim() || null;
  const patch: Data = {
    kind: 'cycle', cycleId: c.id, from: (c.data.start as string) ?? null, to: (c.data.end as string) ?? null,
    progress: t(input.progress), resources: t(input.resources), relevance: t(input.relevance), obstacles: t(input.obstacles), next: t(input.next),
    goalDecisions: input.goalDecisions,
  };
  if (input.validate) {
    const existing = await repo.db.objects.get(naturalId(repo.ownerId, 'journal', reviewKey(c.id)));
    const versions = Array.isArray(existing?.data.versions) ? [...(existing!.data.versions as Data[])] : [];
    if (existing?.data.validatedAt) versions.push({ validatedAt: existing.data.validatedAt, factsSnapshot: existing.data.factsSnapshot ?? null, goalsSnapshot: existing.data.goalsSnapshot ?? null });
    Object.assign(patch, { validatedAt: new Date().toISOString(), date: input.today, factsSnapshot: input.facts, goalsSnapshot: input.goals as unknown as Data[], versions });
  }
  return repo.upsertNatural('journal', reviewKey(c.id), patch);
}

export { position };
