import type { AtlasDomain, Knowledge, Mastery } from '../data/types';
import { dueState, type DueState } from './review';
import { normalize } from './views';

export const DOMAINS: { key: Exclude<AtlasDomain, ''>; label: string; icon: 'body' | 'globe' | 'coins'; tone: string; hint: string; categories: string[] }[] = [
  { key: 'human', label: 'Humain', icon: 'body', tone: 'rose', hint: "Comprendre l'être humain : esprit, corps, relations", categories: ['Psychologie', 'Sciences', 'Santé'] },
  { key: 'world', label: 'Monde', icon: 'globe', tone: 'ciel', hint: 'Comprendre le monde : passé, territoires, raisonnement', categories: ['Histoire', 'Géographie', 'Mathématiques'] },
  { key: 'value', label: 'Finances', icon: 'coins', tone: 'lin', hint: "Comprendre l'argent et la création de valeur", categories: ['Marchés', 'Entreprise', 'Management'] },
];
export const DOMAIN_LABEL: Record<AtlasDomain, string> = { '': 'À classer', human: 'Humain', world: 'Monde', value: 'Finances' };
export const DOMAIN_ICON: Record<AtlasDomain, 'body' | 'globe' | 'coins' | 'help'> = { '': 'help', human: 'body', world: 'globe', value: 'coins' };

/** Catégories proposées : celles du domaine + toutes les catégories complémentaires déjà créées. */
export function categoriesFor(domain: AtlasDomain, items: Knowledge[]): string[] {
  const base = domain ? DOMAINS.find((d) => d.key === domain)!.categories : DOMAINS.flatMap((d) => d.categories);
  const extra = items.filter((k) => !domain || k.domain === domain).map((k) => k.category).filter(Boolean);
  return [...new Set([...base, ...extra])].sort((a, b) => a.localeCompare(b, 'fr'));
}

export type KnowledgeSort = 'learned' | 'next' | 'title' | 'updated';
export interface KnowledgeFilter { q: string; domain: AtlasDomain | 'all'; category: string; tag: string; mastery: Mastery | ''; taskId: string; due: DueState | 'due' | ''; archived: boolean }
export const EMPTY_FILTER: KnowledgeFilter = { q: '', domain: 'all', category: '', tag: '', mastery: '', taskId: '', due: '', archived: false };

export const knowledgeText = (k: Knowledge) => [k.title, k.category, k.tags.map((t) => '#' + t).join(' '), k.definition, k.explanation, k.examples, k.application, k.sources, k.question, k.answer].join('\n');

/** Navigation de la bibliothèque : par domaine, catégorie, tag, maîtrise, tâche d'origine, échéance, texte. */
export function filterKnowledge(items: Knowledge[], f: KnowledgeFilter, sort: KnowledgeSort, today: string): Knowledge[] {
  const words = normalize(f.q).trim().split(/\s+/).filter(Boolean);
  return items.filter((k) => {
    if (k.archived !== f.archived) return false;
    if (f.domain !== 'all' && k.domain !== f.domain) return false;
    if (f.category && k.category !== f.category) return false;
    if (f.tag && !k.tags.includes(f.tag)) return false;
    if (f.mastery && k.mastery !== f.mastery) return false;
    if (f.taskId && k.originTaskId !== f.taskId && !k.taskIds.includes(f.taskId)) return false;
    if (f.due === 'due') { const st = dueState(k.review, today); if (st !== 'today' && st !== 'overdue') return false; }
    else if (f.due && dueState(k.review, today) !== f.due) return false;
    if (words.length) { const n = normalize(knowledgeText(k)); if (!words.every((w) => n.includes(w))) return false; }
    return true;
  }).sort((a, b) => {
    if (sort === 'title') return a.title.localeCompare(b.title, 'fr');
    if (sort === 'updated') return b.updatedAt.localeCompare(a.updatedAt);
    if (sort === 'next') return (a.review.next ?? '9999').localeCompare(b.review.next ?? '9999') || a.title.localeCompare(b.title, 'fr');
    return b.learnedOn.localeCompare(a.learnedOn) || b.createdAt.localeCompare(a.createdAt);
  });
}

export const KNOWLEDGE_FIELDS: { key: 'definition' | 'explanation' | 'examples' | 'application' | 'sources' | 'question' | 'answer'; label: string; rows: number; hint?: string }[] = [
  { key: 'definition', label: 'Définition', rows: 2 },
  { key: 'explanation', label: 'Explication', rows: 5 },
  { key: 'examples', label: 'Exemples', rows: 3 },
  { key: 'application', label: 'Application concrète', rows: 3 },
  { key: 'sources', label: 'Sources', rows: 2, hint: 'Livre, article, lien, personne…' },
  { key: 'question', label: 'Question de rappel actif', rows: 2, hint: 'Une question à laquelle tu devras répondre de mémoire.' },
  { key: 'answer', label: 'Réponse de référence', rows: 3 },
];
