import type { Repo } from '../db/repo';
import type { Data, LocalObject } from './types';
import { BASE_CURRENCY, monthEnd, monthFlows, netWorthAt, resolveAuthority, txErrors, type Account, type Authority, type Tx } from '../domain/finance';
import { financeDerived } from '../domain/metrics';

/** Finance P1 — lecture des objets `account` et `transaction`, écritures locales (aucun accès bancaire). */
const live = (o: LocalObject) => !o.data.trashedAt;
export const toAccount = (o: LocalObject): Account => ({
  id: o.id, label: String(o.data.label ?? 'Compte'), kind: (o.data.kind as Account['kind']) ?? 'current', currency: String(o.data.currency ?? BASE_CURRENCY),
  openingBalance: Number(o.data.openingBalance ?? 0), openingDate: String(o.data.openingDate ?? '1970-01-01'), status: o.data.status === 'closed' ? 'closed' : 'active',
});
export const toTx = (o: LocalObject): Tx => ({
  id: o.id, date: String(o.data.date), kind: o.data.kind as Tx['kind'], amount: Number(o.data.amount), accountId: String(o.data.accountId),
  toAccountId: (o.data.toAccountId as string) ?? null, category: (o.data.category as string) ?? null, note: (o.data.note as string) ?? null,
});
export const accountsOf = (objs: LocalObject[] | undefined) => (objs ?? []).filter(live).map(toAccount);
/** Transactions actives dont les comptes existent encore (une transaction d'un compte supprimé sort des calculs). */
export function txsOf(objs: LocalObject[] | undefined, accounts: Account[]) {
  const ids = new Set(accounts.map((a) => a.id));
  return (objs ?? []).filter(live).map(toTx).filter((t) => ids.has(t.accountId) && (t.kind !== 'transfer' || ids.has(String(t.toAccountId))));
}

export async function saveAccount(repo: Repo, input: Omit<Account, 'id'>, id?: string): Promise<string> {
  if (!input.label.trim()) throw new Error('Nom du compte requis.');
  if (!Number.isFinite(input.openingBalance)) throw new Error('Solde initial invalide.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.openingDate)) throw new Error('Date du solde initial requise.');
  const data = { ...input, label: input.label.trim(), currency: input.currency.trim().toUpperCase() || BASE_CURRENCY } as unknown as Data;
  if (id) { await repo.updateWithHistory(id, data, 'Compte modifié'); return id; }
  return repo.create('account', data);
}

export async function saveTransaction(repo: Repo, accounts: Account[], input: Omit<Tx, 'id'>, today: string, id?: string): Promise<string> {
  const errs = txErrors(input, accounts, today);
  if (errs.length) throw new Error(errs.join(' '));
  const data: Data = {
    date: input.date, kind: input.kind, amount: input.amount, accountId: input.accountId,
    toAccountId: input.kind === 'transfer' ? input.toAccountId ?? null : null,
    category: input.kind === 'transfer' ? null : input.category?.trim() || null, note: input.note?.trim() || null,
    currency: accounts.find((a) => a.id === input.accountId)!.currency,
  };
  if (id) { await repo.updateWithHistory(id, data, 'Transaction modifiée'); return id; }
  return repo.create('transaction', data);
}

/** Choix de la source qui fait foi pour un mois (stocké dans le réglage `finance`). */
export async function setAuthority(repo: Repo, current: Record<string, Authority>, month: string, source: Authority) {
  return repo.upsertNatural('setting', 'finance', { authority: { ...current, [month]: source } });
}
export const authorityMap = (setting: LocalObject | null | undefined): Record<string, Authority> => (setting?.data.authority as Record<string, Authority>) ?? {};

export interface MonthView {
  month: string; source: Authority | null; conflict: boolean;
  income: number | null; expenses: number | null; assets: number | null; liabilities: number | null;
  savings: number | null; netWorth: number | null; savingsRate: number | null;
  flows: ReturnType<typeof monthFlows> | null;
}

/** Vue d'un mois réel : jamais l'addition d'un total manuel et des transactions qu'il couvre (§11.4). */
export function monthView(month: string, totals: LocalObject | undefined, accounts: Account[], txs: Tx[], chosen: Authority | undefined): MonthView {
  const flows = monthFlows(accounts, txs, month);
  const hasTx = flows.count > 0;
  const { source, conflict } = resolveAuthority(!!totals, hasTx, chosen);
  if (source === 'totals' && totals) {
    const f = financeDerived(totals.data as never);
    const n = (x: unknown) => (typeof x === 'number' ? x : null);
    return { month, source, conflict, income: n(totals.data.income), expenses: n(totals.data.expenses), assets: n(totals.data.assets), liabilities: n(totals.data.liabilities), ...f, flows: hasTx ? flows : null };
  }
  if (source === 'transactions') {
    const nw = netWorthAt(accounts, txs, monthEnd(month));
    return { month, source, conflict, income: flows.income, expenses: flows.expenses, assets: nw?.assets ?? null, liabilities: nw?.liabilities ?? null,
      savings: flows.savings, netWorth: nw?.netWorth ?? null, savingsRate: flows.savingsRate, flows };
  }
  return { month, source: null, conflict: false, income: null, expenses: null, assets: null, liabilities: null, savings: null, netWorth: null, savingsRate: null, flows: null };
}

/** Mois réels connus (totaux saisis ou transactions), triés. */
export function knownMonths(totals: LocalObject[], txs: Tx[]): string[] {
  return [...new Set([...totals.filter((j) => j.data.status !== 'forecast').map((j) => String(j.data.month)), ...txs.map((t) => t.date.slice(0, 7))])].sort();
}

const csvCell = (v: unknown) => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** Export CSV (séparateur « ; ») des transactions : un transfert garde ses deux comptes sur la même ligne. */
export function transactionsCsv(accounts: Account[], txs: Tx[]): string {
  const name = (id?: string | null) => accounts.find((a) => a.id === id)?.label ?? '';
  const cur = (id: string) => accounts.find((a) => a.id === id)?.currency ?? '';
  const rows = [...txs].sort((a, b) => a.date.localeCompare(b.date)).map((t) => [t.date, t.kind, t.amount, cur(t.accountId), name(t.accountId), t.kind === 'transfer' ? name(t.toAccountId) : '', t.category ?? '', t.note ?? '', t.id]);
  return [['date', 'type', 'montant', 'devise', 'compte', 'compte_destination', 'categorie', 'note', 'id'], ...rows].map((r) => r.map(csvCell).join(';')).join('\n') + '\n';
}
