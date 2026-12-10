/**
 * Finance P1 (§11.4, O35, O36, E51, T53) — calculs purs.
 * Comptes manuels, transactions (revenu, dépense, remboursement, transfert interne), catégories.
 * Aucun accès bancaire, aucun ordre. Un transfert interne est UN enregistrement qui produit deux mouvements
 * liés : il change les soldes des deux comptes et reste neutre dans le flux consolidé. Un remboursement est
 * identifié comme tel et vient en déduction des dépenses de sa catégorie (jamais compté comme revenu).
 * Seuls les comptes en FCFA (XOF) sont consolidés : aucune conversion n'est inventée.
 */
export const BASE_CURRENCY = 'XOF';
export type AccountKind = 'current' | 'savings' | 'mobile' | 'cash' | 'investment' | 'debt';
export const ACCOUNT_KIND_LABEL: Record<AccountKind, string> = {
  current: 'Compte courant', savings: 'Épargne', mobile: 'Mobile money', cash: 'Espèces', investment: 'Placement', debt: 'Dette (prêt, crédit)',
};
export type TxKind = 'income' | 'expense' | 'refund' | 'transfer';
export const TX_KIND_LABEL: Record<TxKind, string> = { income: 'Revenu', expense: 'Dépense', refund: 'Remboursement reçu', transfer: 'Transfert interne' };

export interface Account { id: string; label: string; kind: AccountKind; currency: string; openingBalance: number; openingDate: string; status: 'active' | 'closed' }
export interface Tx { id: string; date: string; kind: TxKind; amount: number; accountId: string; toAccountId?: string | null; category?: string | null; note?: string | null }

/** Contrôles de saisie d'une transaction. */
export function txErrors(t: Partial<Tx>, accounts: Account[], today: string): string[] {
  const e: string[] = [];
  if (!t.date) e.push('Date requise.');
  else if (t.date > today) e.push('Une transaction réelle ne peut pas être datée dans le futur.');
  if (typeof t.amount !== 'number' || !Number.isFinite(t.amount) || t.amount <= 0) e.push('Montant positif requis.');
  const from = accounts.find((a) => a.id === t.accountId);
  if (!from) e.push('Compte requis.');
  if (t.kind === 'transfer') {
    const to = accounts.find((a) => a.id === t.toAccountId);
    if (!to) e.push('Compte de destination requis.');
    else if (to.id === t.accountId) e.push('Les deux comptes doivent être différents.');
    else if (from && from.currency !== to.currency) e.push('Transfert entre devises différentes : non pris en charge (aucune conversion inventée).');
  }
  if (from && t.date && t.date < from.openingDate) e.push(`Date antérieure au solde initial du compte (${from.openingDate}).`);
  return e;
}

/** Mouvements d'un compte : signe selon le type ; une dette augmente quand on emprunte (dépense payée avec la dette). */
export function movements(t: Tx): { accountId: string; delta: number }[] {
  switch (t.kind) {
    case 'income': case 'refund': return [{ accountId: t.accountId, delta: t.amount }];
    case 'expense': return [{ accountId: t.accountId, delta: -t.amount }];
    case 'transfer': return [{ accountId: t.accountId, delta: -t.amount }, { accountId: t.toAccountId!, delta: t.amount }];
  }
}

/** Solde d'un compte à une date (incluse) : solde initial + mouvements datés à partir de l'ouverture. */
export function balanceAt(a: Account, txs: Tx[], date: string): number | null {
  if (date < a.openingDate) return null;
  let b = a.openingBalance;
  for (const t of txs) if (t.date >= a.openingDate && t.date <= date) for (const m of movements(t)) if (m.accountId === a.id) b += m.delta;
  return b;
}

const inMonth = (d: string, month: string) => d.slice(0, 7) === month;

/**
 * Flux consolidés d'un mois (comptes XOF) : revenus, dépenses nettes des remboursements, par catégorie.
 * Les transferts internes sont exclus (neutres). Un transfert vers ou depuis un compte d'une autre devise n'existe pas.
 */
export function monthFlows(accounts: Account[], txs: Tx[], month: string) {
  const xof = new Set(accounts.filter((a) => a.currency === BASE_CURRENCY).map((a) => a.id));
  const mine = txs.filter((t) => inMonth(t.date, month) && xof.has(t.accountId));
  let income = 0, expenses = 0;
  const byCat = new Map<string, number>();
  for (const t of mine) {
    const cat = t.category?.trim() || 'Sans catégorie';
    if (t.kind === 'income') income += t.amount;
    else if (t.kind === 'expense') { expenses += t.amount; byCat.set(cat, (byCat.get(cat) ?? 0) + t.amount); }
    else if (t.kind === 'refund') { expenses -= t.amount; byCat.set(cat, (byCat.get(cat) ?? 0) - t.amount); }
  }
  const categories = [...byCat.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
  const savings = income - expenses;
  return {
    count: mine.length, income, expenses, savings, categories,
    savingsRate: income > 0 ? Math.round((savings / income) * 1000) / 10 : null,
    transfers: mine.filter((t) => t.kind === 'transfer').length,
    otherCurrencies: txs.filter((t) => inMonth(t.date, month) && !xof.has(t.accountId)).length,
  };
}

/** Patrimoine à une date à partir des comptes XOF : actifs (soldes hors dettes) et passifs (dettes : solde négatif = montant dû). */
export function netWorthAt(accounts: Account[], txs: Tx[], date: string) {
  let assets = 0, liabilities = 0, n = 0;
  for (const a of accounts.filter((x) => x.currency === BASE_CURRENCY)) {
    const b = balanceAt(a, txs, date);
    if (b == null) continue;
    n += 1;
    if (a.kind === 'debt') liabilities += Math.max(0, -b); else assets += b;
  }
  return n === 0 ? null : { assets, liabilities, netWorth: assets - liabilities };
}

export type Authority = 'totals' | 'transactions';
/**
 * Source faisant autorité pour un mois (§11.4) : jamais l'addition d'un total manuel et des transactions qu'il couvre.
 * Choix explicite s'il existe ; sinon la seule source présente ; si les deux existent sans choix, conflit à trancher
 * (les totaux saisis restent affichés, signalés).
 */
export function resolveAuthority(hasTotals: boolean, hasTx: boolean, chosen: Authority | null | undefined): { source: Authority | null; conflict: boolean } {
  if (chosen === 'totals' && hasTotals) return { source: 'totals', conflict: false };
  if (chosen === 'transactions' && hasTx) return { source: 'transactions', conflict: false };
  if (hasTotals && hasTx) return { source: 'totals', conflict: true };
  if (hasTotals) return { source: 'totals', conflict: false };
  if (hasTx) return { source: 'transactions', conflict: false };
  return { source: null, conflict: false };
}

/** Dernier jour d'un mois AAAA-MM. */
export function monthEnd(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
