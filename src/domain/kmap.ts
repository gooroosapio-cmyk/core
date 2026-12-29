import type { AtlasDomain, BigQuestion, Knowledge } from '../data/types';
import type { Domains } from './atlas';

/** 3.18 : carte des savoirs, un arbre de gauche à droite (Savoirs → domaine → catégorie → fiche, ou → grande question → fiche). */
export interface MapNode { id: string; label: string; kind: 'root' | 'domain' | 'category' | 'question' | 'card'; domain: AtlasDomain; k?: Knowledge; children: MapNode[] }

const alpha = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, 'fr');
const card = (k: Knowledge, under: string): MapNode => ({ id: `${under}/${k.id}`, label: k.title, kind: 'card', domain: k.domain, k, children: [] });

export function domainTree(items: Knowledge[], doms: Domains): MapNode {
  const live = items.filter((k) => !k.archived);
  const domains: AtlasDomain[] = [...doms.list.map((d) => d.key), ''];
  return {
    id: 'root', label: 'Savoirs', kind: 'root', domain: '',
    children: domains.map((d): MapNode => {
      const mine = live.filter((k) => k.domain === d), id = `d:${d || 'none'}`;
      const cats = [...new Set(mine.map((k) => k.category).filter(Boolean))].map((c): MapNode => ({ id: `${id}/${c}`, label: c, kind: 'category', domain: d, children: mine.filter((k) => k.category === c).map((k) => card(k, `${id}/${c}`)).sort(alpha) })).sort(alpha);
      // Une fiche sans catégorie s'accroche directement au domaine.
      return { id, label: doms.label(d), kind: 'domain', domain: d, children: [...cats, ...mine.filter((k) => !k.category).map((k) => card(k, id)).sort(alpha)] };
    }).filter((n) => n.children.length || doms.get(n.domain)?.custom), // un domaine créé reste visible, même vide
  };
}

export function questionTree(items: Knowledge[], questions: BigQuestion[]): MapNode {
  const live = new Map(items.filter((k) => !k.archived).map((k) => [k.id, k]));
  const qs = questions.filter((q) => !q.archived).sort((a, b) => a.order - b.order);
  const used = new Set(qs.flatMap((q) => q.knowledgeIds));
  const rest = [...live.values()].filter((k) => !used.has(k.id));
  const nodes = qs.map((q): MapNode => ({ id: `q:${q.id}`, label: q.title, kind: 'question', domain: '', children: q.knowledgeIds.map((id) => live.get(id)).filter((k): k is Knowledge => !!k).map((k) => card(k, `q:${q.id}`)) }));
  return { id: 'root', label: 'Savoirs', kind: 'root', domain: '', children: [...nodes, ...(rest.length ? [{ id: 'q:none', label: 'Sans grande question', kind: 'question' as const, domain: '' as const, children: rest.map((k) => card(k, 'q:none')).sort(alpha) }] : [])] };
}

export const countCards = (n: MapNode): number => (n.kind === 'card' ? 1 : n.children.reduce((a, c) => a + countCards(c), 0));
/** Branches repliables, de la plus proche de la racine à la plus lointaine. */
export const branches = (n: MapNode): string[] => n.children.flatMap((c) => (c.kind === 'card' ? [] : [c.id, ...branches(c)]));

export interface Placed { node: MapNode; depth: number; y: number; parent: Placed | null; open: boolean; children: Placed[] }
/** Place les branches : une ligne par extrémité visible, chaque parent au milieu de ses enfants. `y` est en lignes. */
export function layoutMap(root: MapNode, closed: ReadonlySet<string>): { root: Placed; all: Placed[]; rows: number; depth: number } {
  const all: Placed[] = [];
  let row = 0, depth = 0;
  const walk = (node: MapNode, d: number, parent: Placed | null): Placed => {
    const p: Placed = { node, depth: d, y: 0, parent, open: node.children.length > 0 && !closed.has(node.id), children: [] };
    all.push(p); depth = Math.max(depth, d);
    if (p.open) { p.children = node.children.map((c) => walk(c, d + 1, p)); p.y = (p.children[0].y + p.children[p.children.length - 1].y) / 2; } else p.y = row++;
    return p;
  };
  const r = walk(root, 0, null);
  return { root: r, all, rows: row, depth };
}
