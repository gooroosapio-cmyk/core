import type {
  BillingFrequency, CurrencyRate, Goal, Resource, ResourceKind, ResourceStatus, SubDecision, SubEvaluation, SubStatus, Subscription, Task, TaskList,
} from '../data/types';
import { addDays, addMonths, daysBetween } from './dates';
import { normalize } from './views';

export const KIND_LABEL: Record<ResourceKind, string> = { tool: 'Outil', account: 'Compte', subscription: 'Abonnement' };
export const KIND_PLURAL: Record<ResourceKind, string> = { tool: 'Outils', account: 'Comptes', subscription: 'Abonnements' };
export const STATUS_LABEL: Record<ResourceStatus, string> = { active: 'Utilisé', occasional: 'Usage ponctuel', unused: 'Inutilisé', closed: 'Fermé' };
export const SUB_STATUS_LABEL: Record<SubStatus, string> = {
  active: 'Actif', trial: 'Essai', suspended: 'Suspendu', cancelling: 'Résiliation programmée', expired: 'Expiré', cancelled: 'Résilié',
};
export const FREQ_LABEL: Record<BillingFrequency, string> = {
  weekly: 'Hebdomadaire', monthly: 'Mensuelle', quarterly: 'Trimestrielle', semiannual: 'Semestrielle', annual: 'Annuelle', custom: 'Personnalisée',
};
export const PER_LABEL: Record<BillingFrequency, string> = { weekly: 'semaine', monthly: 'mois', quarterly: 'trimestre', semiannual: 'semestre', annual: 'an', custom: '' };
export const UNIT_LABEL = { day: 'jour(s)', week: 'semaine(s)', month: 'mois', year: 'an(s)' } as const;
export const DECISION_LABEL: Record<SubDecision, string> = { keep: 'Conserver', review: 'Réévaluer', cancel: 'Résilier' };

/** Devise principale : FCFA (XOF). Les autres sont libres (code ISO à 3 lettres). */
export const MAIN_CURRENCY = 'XOF';
export const CURRENCIES: { code: string; label: string }[] = [
  { code: 'XOF', label: 'FCFA (XOF)' }, { code: 'EUR', label: 'Euro (EUR)' }, { code: 'USD', label: 'Dollar US (USD)' },
  { code: 'XAF', label: 'FCFA CEMAC (XAF)' }, { code: 'GBP', label: 'Livre sterling (GBP)' }, { code: 'CAD', label: 'Dollar canadien (CAD)' },
  { code: 'CHF', label: 'Franc suisse (CHF)' }, { code: 'NGN', label: 'Naira (NGN)' }, { code: 'GHS', label: 'Cedi (GHS)' }, { code: 'MAD', label: 'Dirham (MAD)' },
];
export const currencyName = (c: string) => (c === 'XOF' ? 'FCFA' : c);

/** Montant dans sa devise : FCFA sans décimales, les autres au format monétaire français. */
export function fmtMoney(amount: number, currency: string): string {
  if (currency === 'XOF' || currency === 'XAF') {
    const n = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(amount));
    return `${n} ${currency === 'XOF' ? 'FCFA' : 'FCFA (XAF)'}`;
  }
  try { return new Intl.NumberFormat('fr-FR', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount); }
  catch { return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(amount)} ${currency}`; }
}

export function fmtPrice(s: Subscription): string {
  if (s.price === null) return 'Prix non renseigné';
  const per = s.frequency === 'custom' ? `${s.every > 1 ? `${s.every} ` : ''}${UNIT_LABEL[s.unit]}` : PER_LABEL[s.frequency];
  return `${fmtMoney(s.price, s.currency)} / ${per}`;
}

/** Nombre de facturations par mois (normalisation). */
export function perMonth(s: Pick<Subscription, 'frequency' | 'every' | 'unit'>): number {
  const n = Math.max(1, s.every || 1);
  switch (s.frequency) {
    case 'weekly': return 52 / 12;
    case 'monthly': return 1;
    case 'quarterly': return 1 / 3;
    case 'semiannual': return 1 / 6;
    case 'annual': return 1 / 12;
    case 'custom': return s.unit === 'day' ? 365 / 12 / n : s.unit === 'week' ? 52 / 12 / n : s.unit === 'month' ? 1 / n : 1 / (12 * n);
  }
}

/** Coût mensuel normalisé (estimation) ; annuel = mensuel × 12. */
export const monthlyCost = (s: Subscription) => (s.price === null ? null : s.price * perMonth(s));
export const annualCost = (s: Subscription) => (s.price === null ? null : s.price * perMonth(s) * 12);

/** Prochaine échéance après `from` selon la fréquence. */
export function addPeriod(s: Pick<Subscription, 'frequency' | 'every' | 'unit'>, from: string): string {
  const n = Math.max(1, s.every || 1);
  switch (s.frequency) {
    case 'weekly': return addDays(from, 7);
    case 'monthly': return addMonths(from, 1);
    case 'quarterly': return addMonths(from, 3);
    case 'semiannual': return addMonths(from, 6);
    case 'annual': return addMonths(from, 12);
    case 'custom': return s.unit === 'day' ? addDays(from, n) : s.unit === 'week' ? addDays(from, 7 * n) : s.unit === 'month' ? addMonths(from, n) : addMonths(from, 12 * n);
  }
}

/** Dépense récurrente active : payants en cours (y compris résiliation programmée jusqu'à son terme). */
export const isBilled = (s: Subscription) => s.status === 'active' || s.status === 'cancelling';
/** Un renouvellement est attendu : actif (reconduit) ou essai (fin d'essai à décider). */
export const expectsRenewal = (s: Subscription) => s.status === 'active' || s.status === 'trial';
export const isLiveSub = (r: Resource) => !r.archived && r.kind === 'subscription' && !!r.sub;

/** Taux le plus récent saisi pour une devise (1 unité = rate FCFA). */
export function rateFor(currency: string, rates: CurrencyRate[]): CurrencyRate | null {
  if (currency === MAIN_CURRENCY) return { currency, rate: 1, date: '' };
  return rates.filter((r) => r.currency === currency && r.rate > 0).sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
}

export interface Money { currency: string; amount: number }
export interface CostSummary {
  activeCount: number;
  trialCount: number;
  suspendedCount: number;
  /** Totaux normalisés par devise d'origine (jamais additionnés entre devises). */
  monthlyByCurrency: Money[];
  annualByCurrency: Money[];
  /** Total converti en FCFA, uniquement avec des taux saisis ; null si aucune autre devise que le FCFA. */
  converted: { monthly: number; annual: number; rates: CurrencyRate[]; missing: string[] } | null;
  /** Essais : coût mensuel si l'abonnement est conservé (non compté dans les dépenses). */
  trialMonthlyByCurrency: Money[];
  byCategory: { category: string; monthly: number; count: number }[];   // en FCFA (convertible uniquement)
  uncategorizedCurrencies: string[];
  noPrice: number;
}

const addTo = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
const toList = (m: Map<string, number>): Money[] => [...m].map(([currency, amount]) => ({ currency, amount })).sort((a, b) => (a.currency === MAIN_CURRENCY ? -1 : b.currency === MAIN_CURRENCY ? 1 : a.currency.localeCompare(b.currency)));

export function costSummary(resources: Resource[], rates: CurrencyRate[]): CostSummary {
  const subs = resources.filter(isLiveSub);
  const monthly = new Map<string, number>();
  const trial = new Map<string, number>();
  const cat = new Map<string, { monthly: number; count: number }>();
  const missing = new Set<string>();
  const used = new Map<string, CurrencyRate>();
  let convMonthly = 0, noPrice = 0;
  for (const r of subs) {
    const s = r.sub!;
    const m = monthlyCost(s);
    if (s.status === 'trial') { if (m !== null) addTo(trial, s.currency, m); continue; }
    if (!isBilled(s)) continue;
    if (m === null) { noPrice++; continue; }
    addTo(monthly, s.currency, m);
    const rate = rateFor(s.currency, rates);
    const key = r.category || 'Sans catégorie';
    if (!rate) { missing.add(s.currency); continue; }
    if (s.currency !== MAIN_CURRENCY) used.set(s.currency, rate);
    convMonthly += m * rate.rate;
    const c = cat.get(key) ?? { monthly: 0, count: 0 };
    cat.set(key, { monthly: c.monthly + m * rate.rate, count: c.count + 1 });
  }
  const monthlyByCurrency = toList(monthly);
  const foreign = monthlyByCurrency.some((x) => x.currency !== MAIN_CURRENCY);
  return {
    activeCount: subs.filter((r) => isBilled(r.sub!)).length,
    trialCount: subs.filter((r) => r.sub!.status === 'trial').length,
    suspendedCount: subs.filter((r) => r.sub!.status === 'suspended').length,
    monthlyByCurrency,
    annualByCurrency: monthlyByCurrency.map((x) => ({ ...x, amount: x.amount * 12 })),
    converted: foreign ? { monthly: convMonthly, annual: convMonthly * 12, rates: [...used.values()], missing: [...missing] } : null,
    trialMonthlyByCurrency: toList(trial),
    byCategory: [...cat].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.monthly - a.monthly),
    uncategorizedCurrencies: [...missing],
    noPrice,
  };
}

/** Montants réellement prélevés (confirmés) depuis `since`, par devise. */
export function paidSince(resources: Resource[], since: string): Money[] {
  const m = new Map<string, number>();
  for (const r of resources) for (const p of r.sub?.payments ?? []) if (p.date >= since) addTo(m, p.currency, p.amount);
  return toList(m);
}

export interface Upcoming { resource: Resource; date: string; days: number; kind: 'renewal' | 'trial-end' | 'end' }
/** Prochains renouvellements, fins d'essai et fins de résiliation programmée dans l'horizon (retards inclus). */
export function upcomingRenewals(resources: Resource[], today: string, horizon = 30): Upcoming[] {
  const out: Upcoming[] = [];
  for (const r of resources.filter(isLiveSub)) {
    const s = r.sub!;
    if (!s.nextRenewal) continue;
    if (!(expectsRenewal(s) || s.status === 'cancelling')) continue;
    const days = daysBetween(today, s.nextRenewal);
    if (days > horizon) continue;
    out.push({ resource: r, date: s.nextRenewal, days, kind: s.status === 'trial' ? 'trial-end' : s.status === 'cancelling' ? 'end' : 'renewal' });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function upcomingText(u: Upcoming): string {
  const when = u.days < 0 ? `dépassé de ${-u.days} jour${u.days < -1 ? 's' : ''}` : u.days === 0 ? "aujourd'hui" : u.days === 1 ? 'demain' : `dans ${u.days} jours`;
  const what = u.kind === 'trial-end' ? "Fin d'essai" : u.kind === 'end' ? 'Fin de l’abonnement' : u.resource.sub!.autoRenew ? 'Renouvellement automatique' : 'Renouvellement manuel';
  return `${what} ${when}`;
}

export const latestEvaluation = (s: Subscription | null): SubEvaluation | null =>
  s?.evaluations.length ? [...s.evaluations].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))[0] : null;

/**
 * Garde-fou : les fiches ressources ne doivent jamais contenir de mot de passe, phrase de récupération,
 * code MFA ou clé API. Retourne la raison du refus, ou null. Volontairement ciblé (peu de faux positifs).
 */
export function secretCheck(text: string): string | null {
  const t = text.trim();
  if (!t) return null;
  if (/-----BEGIN [A-Z ]*(PRIVATE KEY|CERTIFICATE)-----/.test(t)) return 'une clé privée';
  if (/\b(sk|pk|rk)[-_](live|test|proj|ant)?[-_]?[A-Za-z0-9_-]{16,}/.test(t) || /\b(ghp|gho|github_pat|glpat|xox[abpr])[-_][A-Za-z0-9_-]{16,}/.test(t) || /\bAKIA[0-9A-Z]{16}\b/.test(t) || /\bAIza[0-9A-Za-z_-]{30,}/.test(t) || /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./.test(t)) return 'une clé API ou un jeton';
  if (/\b(mot de passe|password|passwd|mdp|pwd|code pin|pin|code (mfa|2fa|otp)|otp|secret|api[ _-]?key|clé api|token|jeton)\s*[:=]\s*\S+/i.test(t)) return 'un mot de passe, un code ou une clé';
  if (/\botpauth:\/\//i.test(t)) return 'un secret MFA';
  const words = t.toLowerCase().split(/\s+/);
  if ((words.length === 12 || words.length === 15 || words.length === 18 || words.length === 21 || words.length === 24) && words.every((w) => /^[a-z]{3,8}$/.test(w))) return 'une phrase de récupération';
  if (/(phrase|seed|mnemonic|recovery)\s*(de récupération|phrase)?\s*[:=]/i.test(t)) return 'une phrase de récupération';
  return null;
}

/** Champs libres d'une ressource contrôlés par le garde-fou. */
export const SECRET_FIELDS = ['name', 'description', 'utility', 'accountId', 'email', 'comment', 'website', 'appUrl'] as const;
export function findSecret(r: Record<string, unknown>): { field: string; reason: string } | null {
  for (const f of [...SECRET_FIELDS, 'plan', 'manageUrl'] as const) {
    const v = r[f];
    if (typeof v === 'string') { const reason = secretCheck(v); if (reason) return { field: f, reason }; }
  }
  return null;
}

/** Lien web sûr (http/https uniquement), complété si le schéma manque. */
export function safeUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
  try { const u = new URL(withScheme); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null; } catch { return null; }
}

export function resourceText(r: Resource): string {
  return [r.name, KIND_LABEL[r.kind], r.category, r.description, r.utility, r.comment, r.website, r.accountId, r.email, r.sub?.plan ?? ''].join(' ');
}

export function searchResources(resources: Resource[], q: string): Resource[] {
  const words = normalize(q).split(/\s+/).filter(Boolean);
  return resources.filter((r) => words.every((w) => normalize(resourceText(r)).includes(w)));
}

/** Objectifs concernés : associés directement, ou par la liste d'une tâche liée. */
export function resourceGoals(r: Resource, goals: Goal[], tasks: Task[], lists: TaskList[]): { goal: Goal; direct: boolean }[] {
  const byId = new Map(goals.map((g) => [g.id, g]));
  const listGoal = new Map(lists.filter((l) => l.goalId).map((l) => [l.id, l.goalId!]));
  const out = new Map<string, boolean>();
  for (const id of r.goalIds) if (byId.has(id)) out.set(id, true);
  const ids = new Set(r.taskIds);
  for (const t of tasks) if (ids.has(t.id) && !t.deletedAt) { const g = listGoal.get(t.listId); if (g && byId.has(g) && !out.has(g)) out.set(g, false); }
  return [...out].map(([id, direct]) => ({ goal: byId.get(id)!, direct }));
}

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
