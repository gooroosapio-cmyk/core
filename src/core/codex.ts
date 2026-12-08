import type { Repo } from '../db/repo';
import type { LocalObject } from './types';

export const REFS = [
  { id: 'R01', title: 'Identité', hint: 'Parcours, aspirations, valeurs, préférences', kind: 'declared' },
  { id: 'R02', title: 'Cognition', hint: 'Attention déclarée, hypothèses de fonctionnement (pas de diagnostic)', kind: 'declared' },
  { id: 'R03', title: 'Compétences', hint: 'Niveau déclaré et niveau démontré', kind: 'derived' },
  { id: 'R04', title: 'Comportement', hint: 'Habitudes, déclencheurs, obstacles, reprises', kind: 'declared' },
  { id: 'R05', title: 'Finances', hint: 'Situation initiale, objectifs ; données privées', kind: 'declared' },
  { id: 'R06', title: 'Objectifs', hint: 'Vision, objectifs actifs, suspendus, atteints', kind: 'derived' },
  { id: 'R07', title: 'Connaissances', hint: 'Domaines, concepts, révisions', kind: 'derived' },
  { id: 'R08', title: 'Décisions', hint: 'Choix, justifications, réexamens', kind: 'derived' },
  { id: 'R09', title: 'Résultats', hint: 'Preuves, jalons, accomplissements', kind: 'derived' },
  { id: 'R10', title: 'Principes', hint: 'Règles personnelles, versionnées', kind: 'declared' },
] as const;

/** Préremplissage R10 proposé par le cahier des charges (§3.1), à confirmer un par un : rien n'est enregistré sans choix. */
export const R10_PROPOSALS = [
  'Maîtriser ses réactions sans nier ses émotions',
  'Répondre fermement au manque de respect',
  'Distinguer pardon et rétablissement de la confiance',
  'Privilégier les relations mutuellement bénéfiques',
  'Construire quelque chose qui dépasse sa personne',
  'Liberté financière',
  'Évaluer les décisions selon leurs conséquences à long terme',
];

export async function addEntry(repo: Repo, ref: string, text: string, source: string, today: string) {
  if (!text.trim()) throw new Error('Le texte est vide.');
  if (ref === 'R10') return repo.create('principle', { text: text.trim(), status: 'confirmed', source, date: today, history: [] });
  return repo.create('profile_entry', { ref, text: text.trim(), status: 'confirmed', source, date: today, history: [] });
}

/** Confirme une proposition R10 (éventuellement reformulée). Idempotent par clé métier. */
export async function confirmProposal(repo: Repo, i: number, text: string, today: string) {
  return repo.upsertNatural('principle', `r10:proposal:${i}`, { text: text.trim() || R10_PROPOSALS[i], status: 'confirmed', source: 'Proposition du cahier des charges, confirmée', proposalIndex: i, date: today, trashedAt: null, history: [] });
}
export async function dismissProposal(repo: Repo, i: number, current: number[]) {
  return repo.upsertNatural('setting', 'codex', { dismissedR10: [...new Set([...current, i])] });
}

/** Modification versionnée : l'ancienne formulation reste dans l'historique. */
export async function reviseEntry(repo: Repo, o: LocalObject, text: string, today: string) {
  if (!text.trim()) throw new Error('Le texte est vide.');
  const prev = Array.isArray(o.data.versions) ? (o.data.versions as unknown[]) : [];
  await repo.updateWithHistory(o.id, { text: text.trim(), date: today, versions: [...prev, { text: o.data.text, date: o.data.date }] as never }, 'Reformulé');
}
