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
