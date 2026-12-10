import type { Repo } from '../db/repo';
import type { LocalObject } from './types';

/** VIS-04 — pensée → projet brouillon, avec référence à l'original ; activation explicite. */
export async function convertThoughtToProject(repo: Repo, thought: LocalObject): Promise<string> {
  const src = String(thought.data.clarified || thought.data.text || '').trim();
  const first = src.split('\n')[0];
  const id = await repo.create('project', {
    title: first.length > 120 ? `${first.slice(0, 117)}…` : first || 'Projet sans titre', problem: src, status: 'draft',
    origin: 'conversion', sourceThoughtId: thought.id, pillar: (thought.data.pillar as string) ?? null, history: [],
  });
  await repo.create('relation', { kind: 'ASSOCIE_A', fromId: id, fromType: 'project', toId: thought.id, toType: 'thought', origin: 'conversion', status: 'validated' });
  await repo.updateWithHistory(thought.id, { status: 'act', convertedTo: id, convertedType: 'project' }, 'Convertie en projet');
  return id;
}

/** VIS-06 — un jalon se termine sur preuve ou validation explicite, jamais implicitement. */
export async function validateMilestone(repo: Repo, m: LocalObject, input: { proof: string; explicit: boolean; date: string }) {
  if (m.data.proofRequired === true && !input.proof.trim()) throw new Error('Ce jalon exige une preuve.');
  if (!input.proof.trim() && !input.explicit) throw new Error('Ajoute une preuve ou confirme explicitement la validation.');
  let proofId: string | null = null;
  if (input.proof.trim()) proofId = await repo.create('proof', { description: input.proof.trim(), status: 'declared', targetIds: [m.id], date: input.date, kind: 'milestone' });
  await repo.updateWithHistory(m.id, { status: 'done', doneAt: input.date, proofId, validation: proofId ? 'proof' : 'explicit' }, 'Jalon validé');
}
