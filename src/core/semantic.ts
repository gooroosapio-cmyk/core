import type { Repo } from '../db/repo';
import { naturalId } from '../db/repo';
import type { LocalObject } from './types';
import { LINKABLE, addLink, titleOf, type RelationKind } from './links';
import { buildIndex, pairKey, suggestConnections, type SemDoc, type SemIndex } from '../domain/semantic';

/** Corpus de la recherche par proximité et des suggestions : objets reliables, hors corbeille et fusionnés. */
const META = /(Id|Ids|At|Date)$|^(status|origin|state|kind|captureType|pillar|outcome|date|j0|targetType|parentType|fromType|toType|readingStatus|validation|url|currency)$/;
export const textOf = (o: LocalObject) => Object.entries(o.data).filter(([k, v]) => typeof v === 'string' && !META.test(k)).map(([, v]) => v as string).join(' \n ');
export const toDoc = (o: LocalObject): SemDoc => ({
  id: o.id, type: o.type, title: titleOf(o), text: textOf(o),
  aliases: ['aliases', 'tags'].flatMap((k) => (Array.isArray(o.data[k]) ? (o.data[k] as unknown[]).filter((x): x is string => typeof x === 'string') : [])),
});

export interface Corpus { ix: SemIndex; objs: Map<string, LocalObject>; relations: LocalObject[]; dismissed: Set<string> }
export async function loadCorpus(repo: Repo): Promise<Corpus> {
  const [rels, setting, ...lists] = await Promise.all([repo.list('relation'), repo.get(naturalId(repo.ownerId, 'setting', 'suggestions')), ...LINKABLE.map((t) => repo.list(t.type))]);
  const objs = new Map(lists.flat().filter((o) => o.data.status !== 'merged' && !o.data.trashedAt).map((o) => [o.id, o]));
  return { ix: buildIndex([...objs.values()].map(toDoc)), objs, relations: rels.filter((r) => !r.data.trashedAt && r.data.status !== 'rejected'), dismissed: new Set((setting?.data.dismissed as string[]) ?? []) };
}

/** Suggestions pour un objet : ni lui-même, ni un objet déjà relié (dans un sens ou l'autre), ni une paire écartée. */
export function suggestionsFor(c: Corpus, id: string, limit = 5) {
  const linked = new Set(c.relations.flatMap((r) => (r.data.fromId === id ? [String(r.data.toId)] : r.data.toId === id ? [String(r.data.fromId)] : [])));
  for (const o of c.objs.keys()) if (c.dismissed.has(pairKey(id, o))) linked.add(o);
  return suggestConnections(c.ix, id, linked, { limit });
}

/** Valider une suggestion = créer la relation choisie (origine « suggestion »), seulement sur action explicite. */
export async function acceptSuggestion(repo: Repo, from: LocalObject, to: LocalObject, kind: RelationKind, sharedTerms: string[]) {
  const id = await addLink(repo, from, to, kind, `Suggestion locale validée (termes communs : ${sharedTerms.slice(0, 5).join(', ')})`);
  await repo.update(id, { origin: 'suggestion' });
  return id;
}

/** Écarter une suggestion : la paire n'est plus proposée (réglage synchronisé, réversible). */
export async function dismissSuggestion(repo: Repo, a: string, b: string) {
  const cur = (await repo.get(naturalId(repo.ownerId, 'setting', 'suggestions')))?.data.dismissed as string[] | undefined;
  return repo.upsertNatural('setting', 'suggestions', { dismissed: [...new Set([...(cur ?? []), pairKey(a, b)])] });
}
export const resetDismissed = (repo: Repo) => repo.upsertNatural('setting', 'suggestions', { dismissed: [] });

/** Paires à examiner dans tout le corpus (concepts, pensées, sources par défaut), meilleure en tête, sans doublon de paire. */
export function topSuggestions(c: Corpus, types: string[] = ['knowledge', 'thought', 'source'], limit = 10, cap = 400) {
  const ids = [...c.objs.values()].filter((o) => types.includes(o.type)).slice(0, cap).map((o) => o.id);
  const seen = new Set<string>();
  const out: { a: string; b: string; score: number; shared: string[] }[] = [];
  for (const id of ids) for (const h of suggestionsFor(c, id, 2)) {
    if (!types.includes(c.objs.get(h.id)!.type)) continue;
    const k = pairKey(id, h.id);
    if (seen.has(k)) continue;
    seen.add(k); out.push({ a: id, b: h.id, score: h.score, shared: h.shared });
  }
  return out.sort((x, y) => y.score - x.score).slice(0, limit);
}
