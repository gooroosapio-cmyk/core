import { getSettings } from './actions';
import { db, nowIso, uid } from './db';
import { saving } from './save';
import type { DomainDef, DomainTone } from './types';
import { DOMAIN_TONES, makeDomains, sameName, type Domains } from '../domain/atlas';

/** 3.19 : domaines et sous-domaines des Savoirs. Rien ici ne supprime une fiche. */
type Defs = Record<string, DomainDef>;
/** Un nom refusé (doublon, vide) n'est pas un échec d'enregistrement : l'erreur ressort après `saving`, sans l'alerte « Non enregistré ». */
class Refused extends Error {}
const edit = async <T,>(fn: (doms: Domains, defs: Defs) => Promise<T> | T): Promise<T> => {
  const r = await saving(() => db.transaction('rw', db.settings, db.knowledge, async () => {
    const s = await getSettings();
    const defs: Defs = structuredClone(s.atlasDomains ?? {});
    const out = await fn(makeDomains(defs), defs);
    await db.settings.put({ ...s, atlasDomains: defs, id: 'main' });
    return { out };
  }).catch((e: unknown) => { if (e instanceof Refused) return { refused: e }; throw e; }));
  if ('refused' in r) throw r.refused;
  return r.out;
};
const clean = (name: string) => {
  const n = name.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!n) throw new Refused('Donne un nom.');
  return n;
};
const freeDomain = (doms: Domains, name: string, except?: string) => {
  if (sameName(name, 'À classer') || doms.list.some((d) => d.key !== except && sameName(d.label, name))) throw new Refused(`« ${name} » existe déjà.`);
};
const must = (doms: Domains, key: string) => { const d = doms.get(key); if (!d) throw new Refused("Ce domaine n'existe plus."); return d; };

export const addDomain = (name: string, tone?: DomainTone) => edit((doms, defs) => {
  const label = clean(name);
  freeDomain(doms, label);
  const id = uid();
  defs[id] = { label, tone: tone ?? DOMAIN_TONES.find((t) => !doms.list.some((d) => d.tone === t)) ?? DOMAIN_TONES[doms.list.length % DOMAIN_TONES.length], subs: [], order: Math.max(0, ...Object.values(defs).map((d) => d.order ?? 0)) + 1 };
  return id;
});

export const updateDomain = (key: string, patch: { label: string; tone: DomainTone }) => edit((doms, defs) => {
  must(doms, key);
  const label = clean(patch.label);
  freeDomain(doms, label, key);
  defs[key] = { ...defs[key], label, tone: patch.tone };
});

/** Retire un domaine créé : ses fiches passent dans « À classer » et gardent leur sous-domaine. */
export const removeDomain = (key: string) => edit(async (doms, defs) => {
  if (!must(doms, key).custom) throw new Refused("Un domaine d'origine peut être renommé, pas retiré.");
  delete defs[key];
  return db.knowledge.filter((k) => k.domain === key).modify({ domain: '', updatedAt: nowIso() });
});

export const addSub = (key: string, name: string) => edit((doms, defs) => {
  const d = must(doms, key), n = clean(name);
  if (d.subs.some((s) => sameName(s, n))) throw new Refused(`« ${n} » existe déjà dans ${d.label}.`);
  defs[key] = { ...defs[key], subs: [...d.subs, n] };
});

/** Renomme dans la liste et sur toutes les fiches du domaine. */
export const renameSub = (key: string, from: string, to: string) => edit(async (doms, defs) => {
  const d = must(doms, key), n = clean(to);
  if (n === from) return 0;
  const used = await db.knowledge.filter((k) => k.domain === key).toArray();
  if ([...d.subs, ...used.map((k) => k.category)].some((s) => s !== from && sameName(s, n))) throw new Refused(`« ${n} » existe déjà dans ${d.label}.`);
  defs[key] = { ...defs[key], subs: d.subs.includes(from) ? d.subs.map((s) => (s === from ? n : s)) : [...d.subs, n] };
  return db.knowledge.filter((k) => k.domain === key && k.category === from).modify({ category: n, updatedAt: nowIso() });
});

/** Retire un sous-domaine : ses fiches restent dans le domaine, sans sous-domaine. */
export const removeSub = (key: string, name: string) => edit((doms, defs) => {
  const d = must(doms, key);
  defs[key] = { ...defs[key], subs: d.subs.filter((s) => s !== name) };
  return db.knowledge.filter((k) => k.domain === key && k.category === name).modify({ category: '', updatedAt: nowIso() });
});
