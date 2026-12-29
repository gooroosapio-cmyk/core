import type { AtlasDomain, DomainDef, DomainTone, Knowledge, Mastery } from '../data/types';
import { dueState, type DueState } from './review';
import { normalize } from './views';

export const DOMAINS: { key: Exclude<AtlasDomain, ''>; label: string; icon: 'body' | 'globe' | 'coins'; tone: DomainTone; hint: string; categories: string[] }[] = [
  { key: 'human', label: 'Humain', icon: 'body', tone: 'rose', hint: "Comprendre l'être humain : esprit, corps, relations", categories: ['Psychologie', 'Sciences', 'Santé'] },
  { key: 'world', label: 'Monde', icon: 'globe', tone: 'ciel', hint: 'Comprendre le monde : passé, territoires, raisonnement', categories: ['Histoire', 'Géographie', 'Mathématiques'] },
  { key: 'value', label: 'Finances', icon: 'coins', tone: 'lin', hint: "Comprendre l'argent et la création de valeur", categories: ['Marchés', 'Entreprise', 'Management'] },
];

/** Un domaine tel qu'il s'affiche : d'origine (éventuellement retouché) ou créé par l'utilisateur. */
export interface DomainInfo { key: string; label: string; icon: 'body' | 'globe' | 'coins' | 'savoirs'; hint: string; tone: DomainTone; subs: string[]; custom: boolean; css: string }
export interface Domains { list: DomainInfo[]; get: (d: string) => DomainInfo | undefined; has: (d: string) => boolean; label: (d: string) => string; icon: (d: string) => DomainInfo['icon'] | 'help'; css: (d: string) => string }

export const DOMAIN_TONES: DomainTone[] = ['lavande', 'sauge', 'lin', 'ciel', 'rose', 'graphite'];
/** Même nom à la casse, aux accents et aux espaces près. */
export const sameName = (a: string, b: string) => normalize(a).trim().replace(/\s+/g, ' ') === normalize(b).trim().replace(/\s+/g, ' ');

/** Domaines d'origine, puis ceux de l'utilisateur dans l'ordre de création. Un identifiant inconnu (domaine retiré ailleurs) vaut « À classer ». */
export function makeDomains(defs: Record<string, DomainDef> | undefined): Domains {
  const base = DOMAINS.map((d): DomainInfo => {
    const x = defs?.[d.key];
    return { key: d.key, label: x?.label || d.label, icon: d.icon, hint: x?.label ? '' : d.hint, tone: x?.tone ?? d.tone, subs: x?.subs ?? d.categories, custom: false, css: x?.tone && x.tone !== d.tone ? `t-${x.tone}` : d.key };
  });
  const mine = Object.entries(defs ?? {}).filter(([key, x]) => x?.label && !base.some((b) => b.key === key))
    .sort(([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0) || a.label!.localeCompare(b.label!, 'fr'))
    .map(([key, x]): DomainInfo => ({ key, label: x.label!, icon: 'savoirs', hint: '', tone: x.tone ?? 'lavande', subs: x.subs ?? [], custom: true, css: `t-${x.tone ?? 'lavande'}` }));
  const list = [...base, ...mine], by = new Map(list.map((d) => [d.key, d]));
  return { list, get: (d) => by.get(d), has: (d) => !d || by.has(d), label: (d) => by.get(d)?.label ?? 'À classer', icon: (d) => by.get(d)?.icon ?? 'help', css: (d) => by.get(d)?.css ?? 'none' };
}

/** Sous-domaines proposés : ceux du domaine, plus ceux déjà écrits sur ses fiches. Sans domaine : tous. */
export function categoriesFor(domain: AtlasDomain, items: Knowledge[], doms: Domains): string[] {
  const base = domain ? doms.get(domain)?.subs ?? [] : doms.list.flatMap((d) => d.subs);
  const extra = items.filter((k) => !domain || k.domain === domain).map((k) => k.category).filter(Boolean);
  return [...new Set([...base, ...extra])].sort((a, b) => a.localeCompare(b, 'fr'));
}
/** Reprend l'écriture existante (« santé » devient « Santé ») pour ne pas créer de doublon. */
export const matchSub = (name: string, known: string[]) => known.find((c) => sameName(c, name)) ?? name.trim();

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
