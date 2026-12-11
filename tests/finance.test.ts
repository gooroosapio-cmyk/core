import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTestDb, type BykDB } from '../src/data/db';
import * as F from '../src/data/finance';
import { buildBackup, restoreBackup } from '../src/data/backup';
import { balanceAt, convert, debtorSummary, expectedRecovery, lastMonths, monthlyTotals, overdueFactor, recoveryRate, remainingOf, sensitiveCheck, spendBetween, wealthAt } from '../src/domain/finance';
import { FINANCE_TABLES, PERSONAL_TABLES } from '../src/sync/engine';

(globalThis as Record<string, unknown>).__APP_VERSION__ = 'test';

let db: BykDB;
let n = 0;
beforeEach(async () => { db = useTestDb(`fin${n++}`); await db.open(); });

const all = async () => ({
  accounts: await db.finAccounts.toArray(), balances: await db.finBalances.toArray(), items: await db.finItems.toArray(),
  debtors: await db.debtors.toArray(), moves: await db.finMoves.toArray(),
});

describe('Ressources financières', () => {
  it('soldes : un relevé par compte et par jour, dernier solde connu à une date', async () => {
    const a = await F.createAccount({ name: 'Wave', kind: 'mobile', currency: 'XOF' }, { date: '2026-12-01', amount: 50000 });
    await F.setBalance(a.id, '2026-12-08', 42000);
    await F.setBalance(a.id, '2026-12-08', 41000); // remplace, ne duplique pas
    const { balances } = await all();
    expect(balances).toHaveLength(2);
    expect(balanceAt(a.id, balances, '2026-12-07')?.amount).toBe(50000);
    expect(balanceAt(a.id, balances, '2026-12-10')?.amount).toBe(41000);
    expect(balanceAt(a.id, balances, '2026-11-30')).toBeNull();
  });

  it('dépenses déduites entre deux points = début + revenus − fin, comparées au détail saisi', async () => {
    const bank = await F.createAccount({ name: 'Banque', kind: 'bank', currency: 'XOF' });
    const cash = await F.createAccount({ name: 'Espèces', kind: 'cash', currency: 'XOF' });
    await F.savePoint('2026-12-01', { [bank.id]: 300000, [cash.id]: 20000 }, '');
    await F.savePoint('2026-12-08', { [bank.id]: 250000, [cash.id]: 15000 }, 'Semaine chargée');
    await F.createMove({ kind: 'income', date: '2026-12-05', amount: 40000, currency: 'XOF', category: 'Affaires' });
    await F.createMove({ kind: 'expense', date: '2026-12-03', amount: 60000, currency: 'XOF', category: 'Logement' });
    await F.createMove({ kind: 'expense', date: '2026-12-01', amount: 9999, currency: 'XOF' }); // le jour du début n'est pas compté
    const { accounts, balances, moves } = await all();
    const [r] = spendBetween('2026-12-01', '2026-12-08', accounts, balances, moves);
    expect(r).toMatchObject({ currency: 'XOF', start: 320000, end: 265000, income: 40000, deduced: 95000, detailed: 60000, undetailed: 35000, accounts: 2 });
    expect((await db.finPoints.toArray())[0].note).toBe('Semaine chargée');
  });

  it('devises jamais additionnées ; conversion uniquement avec un taux saisi', async () => {
    const x = await F.createAccount({ name: 'Orange Money', kind: 'mobile', currency: 'XOF' }, { date: '2026-12-01', amount: 100000 });
    const e = await F.createAccount({ name: 'Compte euro', kind: 'bank', currency: 'EUR' }, { date: '2026-12-01', amount: 200 });
    expect(x && e).toBeTruthy();
    const { accounts, balances } = await all();
    const w = wealthAt('2026-12-10', accounts, balances, [], []);
    expect(w.accounts).toEqual([{ currency: 'XOF', amount: 100000 }, { currency: 'EUR', amount: 200 }]);
    expect(convert(w.net, [])).toEqual({ total: 100000, missing: ['EUR'], used: [] });
    expect(convert(w.net, [{ currency: 'EUR', rate: 655.957, date: '2026-12-01' }])!.total).toBeCloseTo(231191.4, 1);
    expect(convert([{ currency: 'XOF', amount: 5 }], [])).toBeNull();
  });

  it('profil de risque × retard → % de remboursement attendu', async () => {
    const good = await F.createDebtor({ name: 'Awa', risk: 1 });
    const bad = await F.createDebtor({ name: 'Moussa', risk: 4 });
    const c1 = await F.createItem({ kind: 'claim', name: 'Prêt', amount: 100000, currency: 'XOF', debtorId: good.id, date: '2026-10-01', due: '2027-01-01' });
    const c2 = await F.createItem({ kind: 'claim', name: 'Avance', amount: 50000, currency: 'XOF', debtorId: bad.id, date: '2026-06-01', due: '2026-08-01' });
    await F.addPayment(c1.id, '2026-11-01', 40000);
    const { items, debtors } = await all();
    const i1 = items.find((i) => i.id === c1.id)!, i2 = items.find((i) => i.id === c2.id)!;
    expect(remainingOf(i1)).toBe(60000);
    expect(recoveryRate(i1, good, '2026-12-11')).toBe(0.95);
    expect(expectedRecovery(i1, good, '2026-12-11')).toBe(57000);
    expect(overdueFactor('2026-08-01', '2026-12-11')).toBe(0.5); // 132 jours de retard
    expect(recoveryRate(i2, bad, '2026-12-11')).toBe(0.15);
    const s = debtorSummary(bad, items, '2026-12-11');
    expect(s.lateCount).toBe(1);
    expect(s.byCurrency[0]).toMatchObject({ remaining: 50000, expected: 7500 });
    expect(debtors).toHaveLength(2);
  });

  it('patrimoine estimé = comptes + possessions + créances attendues − dettes', async () => {
    const a = await F.createAccount({ name: 'Banque', kind: 'bank', currency: 'XOF' }, { date: '2026-12-01', amount: 500000 });
    await F.createItem({ kind: 'asset', name: 'Moto', amount: 800000, currency: 'XOF', category: 'Véhicule', date: '2026-01-01' });
    await F.createItem({ kind: 'debt', name: 'Crédit', amount: 300000, currency: 'XOF', counterpart: 'Banque', date: '2026-02-01' });
    const d = await F.createDebtor({ name: 'Ibou', risk: 2 });
    await F.createItem({ kind: 'claim', name: 'Prêt', amount: 100000, currency: 'XOF', debtorId: d.id, date: '2026-11-01' });
    const debt = (await db.finItems.where('kind').equals('debt').first())!;
    await F.addPayment(debt.id, '2026-12-01', 100000);
    const { accounts, balances, items, debtors } = await all();
    const w = wealthAt('2026-12-11', accounts, balances, items, debtors);
    expect(w.debts).toEqual([{ currency: 'XOF', amount: 200000 }]);
    expect(w.claimsExpected).toEqual([{ currency: 'XOF', amount: 80000 }]);
    expect(w.net).toEqual([{ currency: 'XOF', amount: 500000 + 800000 + 80000 - 200000 }]);
    expect(a.id).toBeTruthy();
  });

  it('graphique mensuel : total des comptes en fin de mois', async () => {
    const a = await F.createAccount({ name: 'Banque', kind: 'bank', currency: 'XOF' }, { date: '2026-10-15', amount: 100 });
    await F.setBalance(a.id, '2026-11-20', 180);
    const { accounts, balances } = await all();
    expect(lastMonths('2026-12-11', 3)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(monthlyTotals(['2026-09', '2026-10', '2026-11'], accounts, balances, [])).toEqual([
      { month: '2026-09', value: null }, { month: '2026-10', value: 100 }, { month: '2026-11', value: 180 },
    ]);
  });

  it('refuse numéros complets, codes et mots de passe', async () => {
    expect(sensitiveCheck('Carte 4970 1234 5678 9012')).toMatch(/numéro/);
    expect(sensitiveCheck('code PIN : 1234')).toBeTruthy();
    expect(sensitiveCheck('Compte se terminant par 4521')).toBeNull();
    await expect(F.createAccount({ name: 'Banque 1234567890123', kind: 'bank', currency: 'XOF' })).rejects.toThrow(/numéro/);
    expect(await db.finAccounts.count()).toBe(0);
  });

  it('sauvegarde et restauration incluent les finances ; synchronisation soumise à un accord distinct', async () => {
    const a = await F.createAccount({ name: 'Wave', kind: 'mobile', currency: 'XOF' }, { date: '2026-12-01', amount: 1000 });
    await F.createMove({ kind: 'expense', date: '2026-12-02', amount: 300, currency: 'XOF' });
    const b = await buildBackup();
    expect(b.data.finAccounts).toHaveLength(1);
    await F.deleteAccount(a.id);
    expect(await db.finBalances.count()).toBe(0);
    await restoreBackup(JSON.parse(JSON.stringify(b)));
    expect(await db.finAccounts.count()).toBe(1);
    expect(await db.finBalances.count()).toBe(1);
    expect(await db.finMoves.count()).toBe(1);
    expect(FINANCE_TABLES).toContain('finAccounts');
    expect(PERSONAL_TABLES).not.toContain('finAccounts');
  });
});
