import type { Repo } from '../db/repo';
import type { LocalObject } from './types';

/**
 * Collections transversales (O04, §5.2 « Bibliothèque ») : un nom, une description, 0 ou 1 parent, un ordre,
 * et N objets de tout type. Un objet peut appartenir à plusieurs collections ; retirer un objet d'une collection
 * ne le supprime jamais. Aucune classification automatique : rien n'est rangé sans action de l'utilisateur.
 */
export const itemsOf = (c: LocalObject): string[] => (Array.isArray(c.data.items) ? (c.data.items as string[]) : []);
const live = (cs: LocalObject[]) => cs.filter((c) => !c.data.trashedAt && !c.deleted);

/** Vrai si donner `parentId` comme parent à `id` créerait un cycle hiérarchique (O04 : pas de cycle). */
export function wouldCycle(cs: LocalObject[], id: string, parentId: string | null): boolean {
  const byId = new Map(cs.map((c) => [c.id, c]));
  const seen = new Set<string>();
  for (let p = parentId; p; p = (byId.get(p)?.data.parentId as string | null) ?? null) {
    if (p === id || seen.has(p)) return true;
    seen.add(p);
  }
  return false;
}

export interface CollectionNode { c: LocalObject; depth: number }
/** Arborescence aplatie (ordre manuel, puis nom). Un parent supprimé ou introuvable place la collection à la racine. */
export function tree(cs: LocalObject[]): CollectionNode[] {
  const all = live(cs);
  const ids = new Set(all.map((c) => c.id));
  const parentOf = (c: LocalObject) => { const p = c.data.parentId as string | null; return p && ids.has(p) ? p : null; };
  const sort = (a: LocalObject, b: LocalObject) => Number(a.data.order ?? 0) - Number(b.data.order ?? 0) || String(a.data.title).localeCompare(String(b.data.title), 'fr');
  const out: CollectionNode[] = [];
  const walk = (parent: string | null, depth: number, seen: Set<string>) => {
    for (const c of all.filter((x) => parentOf(x) === parent).sort(sort)) {
      if (seen.has(c.id)) continue;
      seen.add(c.id); out.push({ c, depth }); walk(c.id, depth + 1, seen);
    }
  };
  walk(null, 0, new Set());
  return out;
}

export function collectionsContaining(cs: LocalObject[], objectId: string): LocalObject[] {
  return live(cs).filter((c) => itemsOf(c).includes(objectId));
}

export async function createCollection(repo: Repo, input: { title: string; description?: string | null; parentId?: string | null }) {
  const title = input.title.trim();
  if (!title) throw new Error('Donne un nom à la collection.');
  const siblings = live(await repo.list('collection')).filter((c) => (c.data.parentId ?? null) === (input.parentId ?? null));
  const order = siblings.reduce((m, c) => Math.max(m, Number(c.data.order ?? 0)), 0) + 10;
  return repo.create('collection', { title, description: input.description?.trim() || null, parentId: input.parentId ?? null, order, items: [], history: [] });
}

export async function editCollection(repo: Repo, c: LocalObject, input: { title: string; description?: string | null; parentId: string | null }) {
  const title = input.title.trim();
  if (!title) throw new Error('Donne un nom à la collection.');
  if (input.parentId === c.id || wouldCycle(await repo.list('collection'), c.id, input.parentId)) throw new Error('Ce parent créerait une boucle dans l’arborescence.');
  await repo.updateWithHistory(c.id, { title, description: input.description?.trim() || null, parentId: input.parentId }, 'Collection modifiée');
}

export async function addToCollection(repo: Repo, c: LocalObject, objectId: string) {
  if (objectId === c.id) throw new Error('Une collection ne peut pas se contenir elle-même.');
  const fresh = (await repo.get(c.id)) ?? c;
  if (itemsOf(fresh).includes(objectId)) throw new Error('Déjà dans cette collection.');
  await repo.update(c.id, { items: [...itemsOf(fresh), objectId] });
}

export async function removeFromCollection(repo: Repo, c: LocalObject, objectId: string) {
  const fresh = (await repo.get(c.id)) ?? c;
  await repo.update(c.id, { items: itemsOf(fresh).filter((x) => x !== objectId) });
}

/** Ordre manuel des objets d'une collection (Monter / Descendre). */
export async function moveItem(repo: Repo, c: LocalObject, objectId: string, delta: -1 | 1) {
  const items = [...itemsOf((await repo.get(c.id)) ?? c)];
  const i = items.indexOf(objectId); const j = i + delta;
  if (i < 0 || j < 0 || j >= items.length) return;
  [items[i], items[j]] = [items[j], items[i]];
  await repo.update(c.id, { items });
}

/** Ordre manuel des collections sœurs : échange avec la voisine. */
export async function moveCollection(repo: Repo, c: LocalObject, delta: -1 | 1) {
  const sibs = tree(await repo.list('collection')).map((n) => n.c).filter((x) => (x.data.parentId ?? null) === (c.data.parentId ?? null));
  const i = sibs.findIndex((x) => x.id === c.id); const j = i + delta;
  if (i < 0 || j < 0 || j >= sibs.length) return;
  const renum = [...sibs]; [renum[i], renum[j]] = [renum[j], renum[i]];
  await Promise.all(renum.map((x, k) => (Number(x.data.order ?? 0) === (k + 1) * 10 ? null : repo.update(x.id, { order: (k + 1) * 10 }))));
}
