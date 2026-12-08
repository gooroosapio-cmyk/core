/**
 * Graphe (§5.2) — calculs purs. P0 : voisinage relationnel direct, extension à la demande (profondeur 2),
 * filtres par type de relation et d'objet. Aucune relation n'est créée ni déduite ici.
 */
export interface Edge { id: string; from: string; to: string; kind: string }
export interface GNode { id: string; depth: number; parent: string | null }

export function neighborhood(edges: Edge[], center: string, depth: 1 | 2, f: { edgeOk?: (e: Edge) => boolean; nodeOk?: (id: string) => boolean } = {}): { nodes: GNode[]; edges: Edge[] } {
  const edgeOk = f.edgeOk ?? (() => true); const nodeOk = f.nodeOk ?? (() => true);
  const nodes = new Map<string, GNode>([[center, { id: center, depth: 0, parent: null }]]);
  let frontier = [center];
  for (let d = 1; d <= depth; d++) {
    const next: string[] = [];
    for (const n of frontier) {
      for (const e of edges) {
        const other = e.from === n ? e.to : e.to === n ? e.from : null;
        if (!other || nodes.has(other) || !edgeOk(e) || !nodeOk(other)) continue;
        nodes.set(other, { id: other, depth: d, parent: n });
        next.push(other);
      }
    }
    frontier = next;
  }
  const ids = new Set(nodes.keys());
  const shown = edges.filter((e) => ids.has(e.from) && ids.has(e.to) && edgeOk(e));
  return { nodes: [...nodes.values()], edges: shown };
}

/** Disposition radiale : le centre au milieu, la profondeur 1 sur un cercle, la profondeur 2 en éventail autour de son parent. */
export function radialLayout(nodes: GNode[], size: number): Map<string, { x: number; y: number }> {
  const c = size / 2;
  const pos = new Map<string, { x: number; y: number }>();
  const ring1 = nodes.filter((n) => n.depth === 1);
  const r1 = size * (nodes.some((n) => n.depth === 2) ? 0.24 : 0.36);
  const r2 = size * 0.42;
  const angle = new Map<string, number>();
  for (const n of nodes) if (n.depth === 0) pos.set(n.id, { x: c, y: c });
  ring1.forEach((n, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, ring1.length);
    angle.set(n.id, a);
    pos.set(n.id, { x: c + r1 * Math.cos(a), y: c + r1 * Math.sin(a) });
  });
  const span = (2 * Math.PI) / Math.max(1, ring1.length);
  for (const p of ring1) {
    const kids = nodes.filter((n) => n.depth === 2 && n.parent === p.id);
    kids.forEach((k, i) => {
      const a = angle.get(p.id)! + (kids.length === 1 ? 0 : (i / (kids.length - 1) - 0.5) * span * 0.8);
      pos.set(k.id, { x: c + r2 * Math.cos(a), y: c + r2 * Math.sin(a) });
    });
  }
  return pos;
}

/** Carte globale (P1) : sous-graphe filtré, nœuds triés par degré décroissant, plafonné (le reste est compté). */
export function globalGraph(ids: string[], edges: Edge[], f: { edgeOk?: (e: Edge) => boolean; nodeOk?: (id: string) => boolean; minDegree?: number; max?: number } = {}) {
  const edgeOk = f.edgeOk ?? (() => true); const nodeOk = f.nodeOk ?? (() => true);
  const okIds = new Set(ids.filter(nodeOk));
  const es = edges.filter((e) => edgeOk(e) && okIds.has(e.from) && okIds.has(e.to));
  const deg = new Map<string, number>();
  for (const e of es) { deg.set(e.from, (deg.get(e.from) ?? 0) + 1); deg.set(e.to, (deg.get(e.to) ?? 0) + 1); }
  const ranked = [...okIds].map((id) => ({ id, degree: deg.get(id) ?? 0 })).filter((n) => n.degree >= (f.minDegree ?? 1)).sort((a, b) => b.degree - a.degree || a.id.localeCompare(b.id));
  const max = f.max ?? 80;
  const nodes = ranked.slice(0, max);
  const keep = new Set(nodes.map((n) => n.id));
  return { nodes, edges: es.filter((e) => keep.has(e.from) && keep.has(e.to)), hidden: ranked.length - nodes.length };
}

/** Disposition en anneaux concentriques : les plus reliés au centre. */
export function ringLayout(ids: string[], size: number): Map<string, { x: number; y: number }> {
  const pos = new Map<string, { x: number; y: number }>();
  const c = size / 2;
  let i = 0, ring = 0;
  while (i < ids.length) {
    const cap = ring === 0 ? 1 : ring * 8;
    const r = ring === 0 ? 0 : (size * 0.45 * ring) / Math.max(1, Math.ceil(Math.sqrt(ids.length / 4)) + 1);
    const slice = ids.slice(i, i + cap);
    slice.forEach((id, k) => { const a = -Math.PI / 2 + (2 * Math.PI * k) / slice.length; pos.set(id, { x: c + r * Math.cos(a), y: c + r * Math.sin(a) }); });
    i += cap; ring++;
  }
  return pos;
}

/** Chemin le plus court (en nombre de relations, sens ignoré) entre deux objets ; null si aucun. */
export function shortestPath(edges: Edge[], a: string, b: string, edgeOk: (e: Edge) => boolean = () => true): { nodes: string[]; edges: Edge[] } | null {
  if (a === b) return { nodes: [a], edges: [] };
  const prev = new Map<string, { node: string; edge: Edge }>();
  const seen = new Set([a]);
  let frontier = [a];
  while (frontier.length) {
    const next: string[] = [];
    for (const n of frontier) for (const e of edges) {
      if (!edgeOk(e)) continue;
      const o = e.from === n ? e.to : e.to === n ? e.from : null;
      if (!o || seen.has(o)) continue;
      seen.add(o); prev.set(o, { node: n, edge: e }); next.push(o);
      if (o === b) {
        const nodes = [b], es: Edge[] = [];
        for (let cur = b; cur !== a;) { const p = prev.get(cur)!; es.unshift(p.edge); nodes.unshift(p.node); cur = p.node; }
        return { nodes, edges: es };
      }
    }
    frontier = next;
  }
  return null;
}

/**
 * Parcours de prérequis (EST_PREREQUIS_DE : de → vers) : tous les prérequis directs et indirects d'une cible,
 * ordonnés du plus profond au plus proche (ordre d'apprentissage suggéré). Les cycles sont signalés, jamais suivis.
 */
export function prerequisitePath(edges: Edge[], target: string): { order: { id: string; depth: number }[]; cycle: boolean } {
  const pre = edges.filter((e) => e.kind === 'EST_PREREQUIS_DE');
  const depth = new Map<string, number>();
  let cycle = false;
  const visit = (id: string, d: number, stack: Set<string>) => {
    for (const e of pre.filter((x) => x.to === id)) {
      if (stack.has(e.from) || e.from === target) { cycle = true; continue; }
      if ((depth.get(e.from) ?? 0) < d) depth.set(e.from, d);
      stack.add(e.from); visit(e.from, d + 1, stack); stack.delete(e.from);
    }
  };
  visit(target, 1, new Set([target]));
  const order = [...depth.entries()].map(([id, d]) => ({ id, depth: d })).sort((a, b) => b.depth - a.depth || a.id.localeCompare(b.id));
  return { order, cycle };
}
