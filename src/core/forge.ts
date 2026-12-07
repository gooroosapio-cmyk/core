import type { Repo } from '../db/repo';
import type { Data, LocalObject } from './types';

/** Champs du raisonnement initial : figés dès que la décision est consignée (S22). */
export const REASONING_FIELDS = ['problem', 'context', 'options', 'criteria', 'facts', 'hypotheses', 'confidence', 'risks', 'consequences', 'choice', 'justification', 'expected'] as const;

export const DECISION_STATUS: Record<string, string> = {
  to_decide: 'À décider', decided: 'Consignée', superseded: 'Remplacée par une révision', abandoned: 'Abandonnée',
};
export const OUTCOME_LABEL: Record<string, string> = { confirmed: 'Confirmée', mixed: 'Mitigée', invalidated: 'Invalidée', too_early: 'Trop tôt pour juger' };

export const THOUGHT_KIND_FIELDS: Record<string, { k: string; label: string }[]> = {
  idea: [{ k: 'problemSolved', label: 'Problème résolu' }, { k: 'nextStep', label: 'Prochaine étape possible' }],
  reflection: [{ k: 'insight', label: 'Ce que j’en retiens' }],
  question: [{ k: 'answer', label: 'Réponse provisoire' }, { k: 'howToAnswer', label: 'Comment y répondre' }],
  belief: [{ k: 'evidenceFor', label: 'Ce qui la soutient' }, { k: 'evidenceAgainst', label: 'Ce qui la contredit' }, { k: 'test', label: 'Comment la tester' }],
};

/** Consigner : choix et justification obligatoires ; le raisonnement est figé dans `frozen`. */
export function recordBlockers(d: Data): string[] {
  const b: string[] = [];
  if (!String(d.problem ?? '').trim()) b.push('le problème');
  if (!String(d.choice ?? '').trim()) b.push('le choix retenu');
  if (!String(d.justification ?? '').trim()) b.push('la justification');
  return b;
}

export async function recordDecision(repo: Repo, d: LocalObject, today: string): Promise<void> {
  if (d.data.status !== 'to_decide') throw new Error('Cette décision est déjà consignée.');
  const b = recordBlockers(d.data);
  if (b.length) throw new Error(`Pour consigner, il manque : ${b.join(', ')}.`);
  const frozen: Data = Object.fromEntries(REASONING_FIELDS.map((k) => [k, d.data[k] ?? null]));
  await repo.updateWithHistory(d.id, { status: 'decided', decidedAt: today, frozen }, 'Décision consignée');
  if (typeof d.data.revises === 'string') {
    const old = await repo.get(d.data.revises);
    if (old && old.data.status === 'decided') await repo.updateWithHistory(old.id, { status: 'superseded', supersededBy: d.id }, 'Remplacée par une révision');
  }
}

/** Mise à jour sûre : refuse toute modification du raisonnement d'une décision consignée. */
export async function updateDecision(repo: Repo, d: LocalObject, patch: Data): Promise<void> {
  if (d.data.status !== 'to_decide') {
    const touched = Object.keys(patch).filter((k) => (REASONING_FIELDS as readonly string[]).includes(k) && JSON.stringify(patch[k] ?? null) !== JSON.stringify(d.data[k] ?? null));
    if (touched.length) throw new Error('Le raisonnement initial est figé. Fais un réexamen ou une révision.');
  }
  await repo.updateWithHistory(d.id, patch, 'Modifiée');
}

/** Réexamen : objet séparé, n'écrase jamais la justification d'origine. */
export async function reviewDecision(repo: Repo, d: LocalObject, r: { date: string; actual: string; outcome: string; lesson?: string | null; nextReviewDate?: string | null }): Promise<string> {
  if (d.data.status === 'to_decide') throw new Error('Consigne la décision avant de la réexaminer.');
  if (!r.actual.trim()) throw new Error('Décris ce qui s’est réellement passé.');
  const id = await repo.create('review', {
    targetId: d.id, targetType: 'decision', date: r.date, actual: r.actual.trim(), outcome: r.outcome, lesson: r.lesson?.trim() || null,
  });
  await repo.updateWithHistory(d.id, { lastReviewAt: r.date, reviewDate: r.nextReviewDate || null }, 'Réexaminée');
  return id;
}

/** Révision : nouvelle décision liée (RÉEXAMINE) ; l'ancienne reste intacte jusqu'à la consignation de la nouvelle. */
export async function reviseDecision(repo: Repo, d: LocalObject): Promise<string> {
  if (d.data.status !== 'decided') throw new Error('Seule une décision consignée peut être révisée.');
  const id = await repo.create('decision', {
    title: `${String(d.data.title)} (révision)`, problem: d.data.problem ?? null, context: d.data.context ?? null, options: d.data.options ?? null,
    criteria: d.data.criteria ?? null, status: 'to_decide', revises: d.id, history: [],
  });
  await repo.create('relation', { kind: 'REEXAMINE', fromId: id, fromType: 'decision', toId: d.id, toType: 'decision', origin: 'revision', status: 'validated' });
  return id;
}

export function decisionsDue(decisions: LocalObject[], today: string): LocalObject[] {
  return decisions.filter((d) => d.data.status === 'decided' && typeof d.data.reviewDate === 'string' && d.data.reviewDate <= today && !d.data.trashedAt);
}

export async function convertThoughtToDecision(repo: Repo, thought: LocalObject): Promise<string> {
  if (thought.data.convertedTo) return String(thought.data.convertedTo);
  const src = String(thought.data.clarified || thought.data.text || '').trim();
  const first = src.split('\n')[0];
  const id = await repo.create('decision', {
    title: first.length > 120 ? `${first.slice(0, 117)}…` : first || 'Décision sans titre', problem: src, status: 'to_decide',
    origin: 'conversion', sourceThoughtId: thought.id, history: [],
  });
  await repo.create('relation', { kind: 'ASSOCIE_A', fromId: id, fromType: 'decision', toId: thought.id, toType: 'thought', origin: 'conversion', status: 'validated' });
  await repo.updateWithHistory(thought.id, { status: 'act', convertedTo: id, convertedType: 'decision' }, 'Convertie en décision');
  return id;
}
