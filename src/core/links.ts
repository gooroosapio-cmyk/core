import type { Repo } from '../db/repo';
import type { LocalObject, ObjectType } from './types';

/** Types de relations (§5.1). Les identifiants restent sans accent pour la stabilité des données. */
export const RELATION_KINDS = [
  { id: 'ASSOCIE_A', label: 'Associé à', inverse: 'Associé à' },
  { id: 'CONTRIBUE_A', label: 'Contribue à', inverse: 'Reçoit la contribution de' },
  { id: 'DECOMPOSE', label: 'Décompose en', inverse: 'Fait partie de' },
  { id: 'DEPEND_DE', label: 'Dépend de', inverse: 'Est requis par' },
  { id: 'A_POUR_SOURCE', label: 'A pour source', inverse: 'Est la source de' },
  { id: 'EST_PREREQUIS_DE', label: 'Est prérequis de', inverse: 'A pour prérequis' },
  { id: 'EXPLIQUE', label: 'Explique', inverse: 'Est expliqué par' },
  { id: 'ILLUSTRE', label: 'Illustre', inverse: 'Est illustré par' },
  { id: 'EST_APPLIQUE_DANS', label: 'Est appliqué dans', inverse: 'Applique' },
  { id: 'SOUTIENT', label: 'Soutient', inverse: 'Est soutenu par' },
  { id: 'CONTREDIT', label: 'Contredit', inverse: 'Est contredit par' },
  { id: 'INSPIRE', label: 'Inspire', inverse: 'Est inspiré par' },
  { id: 'EST_PREUVE_DE', label: 'Est preuve de', inverse: 'A pour preuve' },
  { id: 'REEXAMINE', label: 'Réexamine', inverse: 'Est réexaminée par' },
] as const;
export type RelationKind = (typeof RELATION_KINDS)[number]['id'];
export const kindLabel = (k: string, outgoing: boolean) => {
  const r = RELATION_KINDS.find((x) => x.id === k);
  return r ? (outgoing ? r.label : r.inverse) : k;
};

/** Types reliables et libellés. */
export const LINKABLE: { type: ObjectType; label: string; title: string }[] = [
  { type: 'knowledge', label: 'Concept', title: 'title' },
  { type: 'source', label: 'Source', title: 'title' },
  { type: 'skill', label: 'Compétence', title: 'title' },
  { type: 'vision', label: 'Vision', title: 'title' },
  { type: 'goal', label: 'Objectif', title: 'title' },
  { type: 'project', label: 'Projet', title: 'title' },
  { type: 'milestone', label: 'Jalon', title: 'title' },
  { type: 'action', label: 'Action', title: 'title' },
  { type: 'thought', label: 'Pensée', title: 'text' },
  { type: 'decision', label: 'Décision', title: 'title' },
  { type: 'routine', label: 'Routine', title: 'title' },
  { type: 'proof', label: 'Preuve', title: 'description' },
];
export const typeLabel = (t: string) => LINKABLE.find((x) => x.type === t)?.label ?? t;
export function titleOf(o: LocalObject): string {
  const f = LINKABLE.find((x) => x.type === o.type)?.title ?? 'title';
  const v = (o.type === 'thought' ? o.data.title || o.data.text : o.data[f]) ?? o.data.title ?? o.data.text;
  const s = typeof v === 'string' ? v : '';
  return s.length > 90 ? `${s.slice(0, 87)}…` : s || '(sans titre)';
}
export function hrefOf(o: { id: string; type: string }): string | null {
  switch (o.type) {
    case 'action': return `/actions?id=${o.id}`;
    case 'thought': return `/forge?t=${o.id}`;
    case 'decision': return `/forge?onglet=decisions&d=${o.id}`;
    case 'routine': return `/pulse?onglet=routines&r=${o.id}`;
    case 'knowledge': return `/cortex?c=${o.id}`;
    case 'source': return `/cortex?onglet=sources&s=${o.id}`;
    case 'skill': return `/cortex?onglet=competences&k=${o.id}`;
    case 'vision': case 'goal': case 'project': case 'milestone': return `/horizon?sel=${o.type}:${o.id}`;
    case 'variable': return `/prisme?v=${o.id}`;
    case 'cycle': return `/cycle?id=${o.id}`;
    case 'collection': return `/collections?id=${o.id}`;
    case 'board': return `/forge?onglet=tableaux&b=${o.id}`;
    case 'experiment': return `/prisme?onglet=experiences&exp=${o.id}`;
    case 'hypothesis': return '/prisme?onglet=correlations';
    case 'account': case 'transaction': return '/prisme?onglet=finance';
    case 'principle': case 'profile_entry': return '/codex';
    case 'core_exchange': return '/nexus?onglet=historique';
    default: return null;
  }
}

export interface LinkView { relation: LocalObject; other: LocalObject | null; outgoing: boolean }

/** Relations entrantes et sortantes d'un objet (lien inverse consultable sans second enregistrement — CON-02). */
export async function linksOf(repo: Repo, id: string): Promise<LinkView[]> {
  const rels = (await repo.list('relation')).filter((r) => r.data.status !== 'rejected' && (r.data.fromId === id || r.data.toId === id));
  return Promise.all(rels.map(async (r) => {
    const outgoing = r.data.fromId === id;
    const otherId = String(outgoing ? r.data.toId : r.data.fromId);
    const other = (await repo.get(otherId)) ?? null;
    return { relation: r, other: other && !other.deleted && !other.data.trashedAt ? other : null, outgoing };
  }));
}

/** O25 : deux objets existants, pas de doublon de même type et direction, pas de lien vers soi. */
export async function addLink(repo: Repo, from: LocalObject, to: LocalObject, kind: RelationKind, justification = ''): Promise<string> {
  if (from.id === to.id) throw new Error('Un objet ne peut pas être relié à lui-même.');
  const dup = (await repo.list('relation')).find((r) => r.data.kind === kind && ((r.data.fromId === from.id && r.data.toId === to.id)
    || (kind === 'ASSOCIE_A' && r.data.fromId === to.id && r.data.toId === from.id)));
  if (dup) throw new Error('Ce lien existe déjà.');
  return repo.create('relation', {
    kind, fromId: from.id, fromType: from.type, toId: to.id, toType: to.type,
    justification: justification.trim() || null, origin: 'user', status: 'validated',
  });
}
