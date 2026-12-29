import { useSharedItem, useSharedList } from './live';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { makeDomains, type Domains } from '../domain/atlas';
import { db } from './db';
import { useSettings } from './hooks';
import type { Knowledge } from './types';

let lastDefs: unknown = {}, lastDoms = makeDomains(undefined);
/** Domaines d'origine et domaines créés (même objet tant que rien ne change). */
export function useDomains(): Domains {
  const defs = useSettings().atlasDomains;
  if (defs !== lastDefs) { lastDefs = defs; lastDoms = makeDomains(defs); }
  return lastDoms;
}
/** Fiches ; celles d'un domaine retiré sur un autre appareil apparaissent dans « À classer ». */
export function useKnowledge(): Knowledge[] {
  const all = useSharedList('knowledge', () => db.knowledge.toArray()), doms = useDomains();
  return useMemo(() => (all.every((k) => doms.has(k.domain)) ? all : all.map((k) => (doms.has(k.domain) ? k : { ...k, domain: '' }))), [all, doms]);
}
/** undefined pendant le chargement, null si la fiche n'existe pas. */
export const useKnowledgeItem = (id: string | undefined) => useSharedItem('knowledge', () => db.knowledge.toArray(), id);
export const useReviewLogs = (kid: string) => useLiveQuery(() => db.reviews.where('knowledgeId').equals(kid).toArray(), [kid]) ?? [];
export const useQuestions = () => useSharedList('questions', () => db.questions.orderBy('order').toArray());
/** undefined pendant le chargement, null si la question n'existe pas. */
export const useQuestion = (id: string | null | undefined) => useSharedItem('questions', () => db.questions.orderBy('order').toArray(), id);
