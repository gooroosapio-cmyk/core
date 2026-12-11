import type { CurrencyRate, Debtor, FinAccount, FinAccountKind, FinBalance, FinItem, FinItemKind, FinMove, RiskLevel } from '../data/types';
import { daysBetween } from './dates';
import { MAIN_CURRENCY, rateFor, type Money } from './resources';

/**
 * Ressources financières : règles de calcul, toutes locales et explicables.
 * - Les montants de devises différentes ne sont jamais additionnés directement :
 *   les totaux sont donnés par devise, et un total converti n'existe qu'avec des taux saisis (jamais en temps réel).
 * - Les estimations (remboursement, patrimoine) sont indicatives et affichées comme telles.
 */

export const ACCOUNT_KIND_LABEL: Record<FinAccountKind, string> = {
  bank: 'Compte bancaire', mobile: 'Mobile money', cash: 'Espèces', savings: 'Épargne', invest: 'Placement', other: 'Autre',
};
export const ACCOUNT_KIND_ICON: Record<FinAccountKind, 'bank' | 'phone' | 'cash' | 'coins' | 'graph' | 'wallet'> = {
  bank: 'bank', mobile: 'phone', cash: 'cash', savings: 'coins', invest: 'graph', other: 'wallet',
};
export const ITEM_KIND_LABEL: Record<FinItemKind, string> = { asset: 'Possession', debt: 'Dette', claim: 'Créance' };
export const ITEM_KIND_PLURAL: Record<FinItemKind, string> = { asset: 'Possessions', debt: 'Dettes', claim: 'Créances' };
export const ASSET_CATEGORIES = ['Immobilier', 'Terrain', 'Véhicule', 'Équipement', 'Bijoux et objets de valeur', 'Stock / marchandises', 'Parts d’entreprise', 'Autre'];
export const ASSET_ICONS: { key: 'home' | 'land' | 'car' | 'chart' | 'gem' | 'device' | 'business' | 'receipt' | 'coins'; label: string }[] = [
  { key: 'home', label: 'Maison' }, { key: 'land', label: 'Terrain' }, { key: 'car', label: 'Véhicule' }, { key: 'chart', label: 'Actions, placements' },
  { key: 'gem', label: 'Bijoux, objets de valeur' }, { key: 'device', label: 'Équipement' }, { key: 'business', label: 'Entreprise' }, { key: 'receipt', label: 'Stock' }, { key: 'coins', label: 'Autre' },
];
const CAT_ICON: Record<string, (typeof ASSET_ICONS)[number]['key']> = { Immobilier: 'home', Terrain: 'land', Véhicule: 'car', Équipement: 'device', 'Bijoux et objets de valeur': 'gem', 'Stock / marchandises': 'receipt', 'Parts d’entreprise': 'chart' };
/** Icône d'un bien : choisie, sinon déduite de la catégorie. */
export const assetIcon = (i: { icon?: string; category: string }) => (ASSET_ICONS.find((a) => a.key === i.icon)?.key ?? CAT_ICON[i.category] ?? 'coins');
export const MOVE_CATEGORIES = ['Alimentation', 'Logement', 'Transport', 'Santé', 'Éducation', 'Famille', 'Factures', 'Communication', 'Loisirs', 'Abonnements', 'Habillement', 'Dons', 'Affaires', 'Autre'];
export const INCOME_CATEGORIES = ['Salaire', 'Affaires', 'Remboursement reçu', 'Cadeau', 'Placement', 'Autre'];

/** Profils de risque des débiteurs et taux de remboursement de base (indicatifs, modifiables plus tard). */
export const RISK: Record<RiskLevel, { label: string; hint: string; rate: number }> = {
  1: { label: 'Fiable', hint: 'Rembourse toujours, à l’heure', rate: 0.95 },
  2: { label: 'Bon payeur', hint: 'Rembourse, parfois avec du retard', rate: 0.8 },
  3: { label: 'Irrégulier', hint: 'Rembourse en partie ou très en retard', rate: 0.55 },
  4: { label: 'Difficile', hint: 'Relances nécessaires, promesses non tenues', rate: 0.3 },
  5: { label: 'Très douteux', hint: 'Injoignable ou refuse de payer', rate: 0.1 },
};

/** Effet du retard sur le remboursement attendu (une créance très en retard se recouvre moins bien). */
export function overdueFactor(due: string | null, today: string): number {
  if (!due) return 1;
  const late = daysBetween(due, today);
  if (late <= 0) return 1;
  if (late <= 30) return 0.9;
  if (late <= 90) return 0.75;
  if (late <= 365) return 0.5;
  return 0.3;
}

export const paidOf = (i: FinItem) => i.payments.reduce((s, p) => s + p.amount, 0);
/** Reste dû (dette ou créance), jamais négatif. */
export const remainingOf = (i: FinItem) => (i.closed ? 0 : Math.max(0, i.amount - paidOf(i)));

/** % de remboursement estimé d'une créance : profil du débiteur × effet du retard. */
export function recoveryRate(i: FinItem, debtor: Debtor | undefined, today: string): number {
  if (i.kind !== 'claim') return 1;
  const base = RISK[debtor?.risk ?? 3].rate;
  return Math.round(base * overdueFactor(i.due, today) * 100) / 100;
}
export const expectedRecovery = (i: FinItem, debtor: Debtor | undefined, today: string) => remainingOf(i) * recoveryRate(i, debtor, today);

/** Profil d'un débiteur : encours, attendu, % global. */
export function debtorSummary(d: Debtor, items: FinItem[], today: string) {
  const mine = items.filter((i) => i.kind === 'claim' && i.debtorId === d.id);
  const open = mine.filter((i) => remainingOf(i) > 0);
  const byCur = new Map<string, { remaining: number; expected: number; repaid: number }>();
  for (const i of mine) {
    const c = byCur.get(i.currency) ?? { remaining: 0, expected: 0, repaid: 0 };
    c.remaining += remainingOf(i); c.expected += expectedRecovery(i, d, today); c.repaid += paidOf(i);
    byCur.set(i.currency, c);
  }
  const lateCount = open.filter((i) => i.due && i.due < today).length;
  return { claims: mine, open, lateCount, byCurrency: [...byCur].map(([currency, v]) => ({ currency, ...v })) };
}

/** Dernier solde connu d'un compte à une date (incluse). */
export function balanceAt(accountId: string, balances: FinBalance[], date: string): FinBalance | null {
  let best: FinBalance | null = null;
  for (const b of balances) if (b.accountId === accountId && b.date <= date && (!best || b.date > best.date || (b.date === best.date && b.updatedAt > best.updatedAt))) best = b;
  return best;
}

const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
export const toMoney = (m: Map<string, number>): Money[] =>
  [...m].map(([currency, amount]) => ({ currency, amount })).sort((a, b) => (a.currency === MAIN_CURRENCY ? -1 : b.currency === MAIN_CURRENCY ? 1 : a.currency.localeCompare(b.currency)));

/** Conversion en FCFA avec les seuls taux saisis ; null si aucune autre devise. */
export function convert(list: Money[], rates: CurrencyRate[]): { total: number; missing: string[]; used: CurrencyRate[] } | null {
  if (!list.some((m) => m.currency !== MAIN_CURRENCY)) return null;
  let total = 0; const missing: string[] = []; const used: CurrencyRate[] = [];
  for (const m of list) {
    const r = rateFor(m.currency, rates);
    if (!r) { missing.push(m.currency); continue; }
    if (m.currency !== MAIN_CURRENCY) used.push(r);
    total += m.amount * r.rate;
  }
  return { total, missing, used };
}

export interface Wealth {
  accounts: Money[];          // soldes des comptes
  assets: Money[];            // possessions estimées
  claimsNominal: Money[];     // créances : reste dû
  claimsExpected: Money[];    // créances : remboursement attendu
  debts: Money[];             // dettes : reste dû
  net: Money[];               // patrimoine estimé = comptes + possessions + créances attendues − dettes
  accountsWithoutBalance: number;
}

/** Estimation de richesse à une date, par devise. */
export function wealthAt(date: string, accounts: FinAccount[], balances: FinBalance[], items: FinItem[], debtors: Debtor[], today = date): Wealth {
  const acc = new Map<string, number>(), ast = new Map<string, number>(), cn = new Map<string, number>(), ce = new Map<string, number>(), dbt = new Map<string, number>();
  let without = 0;
  for (const a of accounts) {
    if (a.archived) continue;
    const b = balanceAt(a.id, balances, date);
    if (!b) { without++; continue; }
    add(acc, a.currency, b.amount);
  }
  const dmap = new Map(debtors.map((d) => [d.id, d]));
  for (const i of items) {
    if (i.date > date) continue;
    if (i.kind === 'asset') { if (!i.closed) add(ast, i.currency, i.amount); continue; }
    const rem = remainingOf(i);
    if (!rem) continue;
    if (i.kind === 'debt') add(dbt, i.currency, rem);
    else { add(cn, i.currency, rem); add(ce, i.currency, expectedRecovery(i, i.debtorId ? dmap.get(i.debtorId) : undefined, today)); }
  }
  const net = new Map<string, number>();
  for (const [m, s] of [[acc, 1], [ast, 1], [ce, 1], [dbt, -1]] as const) for (const [c, v] of m) add(net, c, v * s);
  return { accounts: toMoney(acc), assets: toMoney(ast), claimsNominal: toMoney(cn), claimsExpected: toMoney(ce), debts: toMoney(dbt), net: toMoney(net), accountsWithoutBalance: without };
}

export interface SpendReport {
  currency: string;
  start: number;              // total des comptes au début
  end: number;                // total des comptes à la fin
  income: number;             // revenus saisis sur la période
  deduced: number;            // dépenses déduites = début + revenus − fin
  detailed: number;           // dépenses saisies en détail
  undetailed: number;         // part non détaillée (déduites − détaillées)
  accounts: number;           // comptes pris en compte (un solde connu aux deux dates)
}

/**
 * Dépenses déduites de l'état des comptes entre deux dates (début exclu, fin incluse) :
 * ce qui a quitté les comptes = solde au début + revenus saisis − solde à la fin.
 * Seuls les comptes ayant un solde connu aux deux dates comptent ; les virements entre comptes s'annulent.
 */
export function spendBetween(from: string, to: string, accounts: FinAccount[], balances: FinBalance[], moves: FinMove[]): SpendReport[] {
  const per = new Map<string, SpendReport>();
  const get = (c: string) => { let r = per.get(c); if (!r) { r = { currency: c, start: 0, end: 0, income: 0, deduced: 0, detailed: 0, undetailed: 0, accounts: 0 }; per.set(c, r); } return r; };
  for (const a of accounts) {
    const s = balanceAt(a.id, balances, from), e = balanceAt(a.id, balances, to);
    if (!s || !e || a.archived) continue;
    const r = get(a.currency);
    r.start += s.amount; r.end += e.amount; r.accounts++;
  }
  for (const m of moves) {
    if (m.date <= from || m.date > to) continue;
    const r = get(m.currency);
    if (m.kind === 'income') r.income += m.amount; else r.detailed += m.amount;
  }
  for (const r of per.values()) {
    r.deduced = r.accounts ? Math.max(0, r.start + r.income - r.end) : 0;
    r.undetailed = r.accounts ? Math.max(0, r.deduced - r.detailed) : 0;
  }
  return [...per.values()].sort((a, b) => (a.currency === MAIN_CURRENCY ? -1 : b.currency === MAIN_CURRENCY ? 1 : a.currency.localeCompare(b.currency)));
}

/** Dates des points (relevés groupés), de la plus récente à la plus ancienne. */
export function pointDates(balances: FinBalance[]): string[] {
  return [...new Set(balances.map((b) => b.date))].sort((a, b) => b.localeCompare(a));
}

/** Total des comptes (devise principale ou convertie) à la fin de chaque mois, pour le graphique. */
export function monthlyTotals(months: string[], accounts: FinAccount[], balances: FinBalance[], rates: CurrencyRate[]): { month: string; value: number | null }[] {
  return months.map((m) => {
    const end = lastDayOfMonth(m);
    const list = wealthAt(end, accounts, balances, [], []).accounts;
    if (!list.length) return { month: m, value: null };
    const conv = convert(list, rates);
    if (!conv) return { month: m, value: list.find((x) => x.currency === MAIN_CURRENCY)?.amount ?? null };
    return { month: m, value: conv.total };
  });
}

export function lastDayOfMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m, 0));
  return d.toISOString().slice(0, 10);
}
export function lastMonths(today: string, n: number): string[] {
  const [y, m] = today.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1)); return d.toISOString().slice(0, 7); });
}

/** Refuse ce qui ressemble à un numéro de carte ou de compte complet, ou à un code secret. */
export function sensitiveCheck(text: string): string | null {
  const digits = text.replace(/[\s-]/g, '');
  if (/\d{12,}/.test(digits)) return 'un numéro de carte ou de compte complet';
  if (/\b(pin|code secret|cvv|cvc|mot de passe|password)\b\s*[:=]?\s*\S+/i.test(text)) return 'un code ou un mot de passe';
  if (/\bFR\d{2}[A-Z0-9]{10,}/i.test(digits)) return 'un IBAN complet';
  return null;
}
