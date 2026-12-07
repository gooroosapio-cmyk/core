import type { Repo } from '../db/repo';
import type { LocalObject } from './types';

/**
 * Conversion d'une pensée en action (O03 → O09) : l'original est conservé,
 * l'action naît en brouillon (aucune obligation créée), une relation trace l'origine.
 */
export async function convertThoughtToAction(repo: Repo, thought: LocalObject): Promise<string> {
  if (thought.data.convertedTo) return String(thought.data.convertedTo);
  const source = String(thought.data.clarified || thought.data.text || '').trim();
  const firstLine = source.split('\n')[0];
  const title = firstLine.length > 120 ? `${firstLine.slice(0, 117)}…` : firstLine;
  const actionId = await repo.create('action', {
    title: title || 'Action sans titre', status: 'draft', origin: 'conversion', sourceThoughtId: thought.id,
    pillar: (thought.data.pillar as string) ?? null, history: [{ at: new Date().toISOString(), note: 'Créée depuis une pensée du SAS', changes: {} }],
  });
  await repo.create('relation', { kind: 'ASSOCIE_A', fromId: actionId, fromType: 'action', toId: thought.id, toType: 'thought', origin: 'conversion' });
  await repo.updateWithHistory(thought.id, { status: 'act', convertedTo: actionId }, 'Convertie en action');
  return actionId;
}
