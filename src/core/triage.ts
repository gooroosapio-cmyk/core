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

/** Tri par lot (§6.4) : même opération que le tri individuel, appliquée à chaque pensée ; le texte original n'est jamais modifié. */
export async function classifyMany(repo: Repo, ids: string[], status: string, label: string): Promise<number> {
  let n = 0;
  await repo.batch(async () => {
    for (const id of ids) {
      const o = await repo.get(id);
      if (!o || o.type !== 'thought' || o.data.trashedAt || o.data.status === status) continue;
      await repo.updateWithHistory(id, { status }, `Classée (lot) : ${label}`);
      n += 1;
    }
  });
  return n;
}

/** Corbeille par lot : réversible, comme pour une pensée seule. */
export async function trashMany(repo: Repo, ids: string[]): Promise<number> {
  let n = 0;
  await repo.batch(async () => {
    for (const id of ids) {
      const o = await repo.get(id);
      if (!o || o.type !== 'thought' || o.data.trashedAt) continue;
      await repo.trash(id);
      n += 1;
    }
  });
  return n;
}
