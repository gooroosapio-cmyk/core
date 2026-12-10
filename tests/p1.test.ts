import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { BykDB } from '../src/db/db';
import { Repo, naturalId } from '../src/db/repo';
import { financeViews, levelsAt, loadCtx, seriesOf, addMeasure } from '../src/core/prisme';
import { accountsOf, saveAccount, saveTransaction, setAuthority, transactionsCsv, txsOf } from '../src/core/finance';
import { balanceAt, monthFlows, netWorthAt, resolveAuthority, txErrors, type Account, type Tx } from '../src/domain/finance';
import { CATALOG, calibrationPoints, completionCohort, startDelays, weeklySamples } from '../src/domain/metrics';
import { OBJECT_TYPES } from '../src/core/types';

const U = '66666666-ffff-4fff-8fff-666666666666';
const fresh = () => new Repo(new BykDB(`p1_${Math.random()}`), U);
const get = async (r: Repo, id: string) => (await r.get(id))!;
const TODAY = '2026-12-08';

const acc = (id: string, over: Partial<Account> = {}): Account => ({ id, label: id, kind: 'current', currency: 'XOF', openingBalance: 0, openingDate: '2026-11-01', status: 'active', ...over });
const tx = (id: string, over: Partial<Tx>): Tx => ({ id, date: '2026-11-10', kind: 'expense', amount: 1000, accountId: 'A', ...over });

describe('Finance P1 — calculs purs (§11.4, E51, T53)', () => {
  it('T53 : un transfert interne change les deux soldes et reste neutre dans le flux consolidé', () => {
    const accounts = [acc('A', { openingBalance: 100000 }), acc('B', { kind: 'savings' })];
    const txs = [tx('1', { kind: 'income', amount: 300000 }), tx('2', { kind: 'expense', amount: 50000, category: 'Logement' }), tx('3', { kind: 'transfer', amount: 80000, toAccountId: 'B' })];
    expect(balanceAt(accounts[0], txs, '2026-11-30')).toBe(100000 + 300000 - 50000 - 80000);
    expect(balanceAt(accounts[1], txs, '2026-11-30')).toBe(80000);
    const f = monthFlows(accounts, txs, '2026-11');
    expect(f).toMatchObject({ income: 300000, expenses: 50000, savings: 250000, transfers: 1, savingsRate: 83.3 });
    expect(netWorthAt(accounts, txs, '2026-11-30')).toEqual({ assets: 350000, liabilities: 0, netWorth: 350000 });
  });
  it('remboursement identifié : déduit de sa catégorie, jamais compté comme revenu', () => {
    const f = monthFlows([acc('A')], [tx('1', { amount: 20000, category: 'Santé' }), tx('2', { kind: 'refund', amount: 15000, category: 'Santé' })], '2026-11');
    expect(f.income).toBe(0);
    expect(f.expenses).toBe(5000);
    expect(f.categories).toEqual([{ category: 'Santé', amount: 5000 }]);
    expect(f.savingsRate).toBeNull(); // revenus nuls : non applicable (FIN05)
  });
  it('comptes hors FCFA : non consolidés, aucune conversion inventée', () => {
    const f = monthFlows([acc('A'), acc('E', { currency: 'EUR' })], [tx('1', { kind: 'income', amount: 10 }), tx('2', { accountId: 'E', amount: 50 })], '2026-11');
    expect(f.expenses).toBe(0);
    expect(f.otherCurrencies).toBe(1);
  });
  it('dette : un solde négatif est un passif', () => {
    expect(netWorthAt([acc('A', { openingBalance: 50000 }), acc('D', { kind: 'debt', openingBalance: -200000 })], [], '2026-11-30')).toEqual({ assets: 50000, liabilities: 200000, netWorth: -150000 });
  });
  it('contrôles de saisie : montant positif, pas de futur, comptes distincts, même devise', () => {
    const accounts = [acc('A'), acc('B'), acc('E', { currency: 'EUR' })];
    expect(txErrors({ date: '2026-12-09', kind: 'expense', amount: 1, accountId: 'A' }, accounts, TODAY)).toContain('Une transaction réelle ne peut pas être datée dans le futur.');
    expect(txErrors({ date: TODAY, kind: 'expense', amount: 0, accountId: 'A' }, accounts, TODAY)).toContain('Montant positif requis.');
    expect(txErrors({ date: TODAY, kind: 'transfer', amount: 1, accountId: 'A', toAccountId: 'A' }, accounts, TODAY)).toContain('Les deux comptes doivent être différents.');
    expect(txErrors({ date: TODAY, kind: 'transfer', amount: 1, accountId: 'A', toAccountId: 'E' }, accounts, TODAY)[0]).toMatch(/devises différentes/);
    expect(txErrors({ date: '2026-10-01', kind: 'expense', amount: 1, accountId: 'A' }, accounts, TODAY)[0]).toMatch(/antérieure au solde initial/);
  });
  it('source qui fait foi : jamais d’addition ; conflit signalé sans choix', () => {
    expect(resolveAuthority(true, true, null)).toEqual({ source: 'totals', conflict: true });
    expect(resolveAuthority(true, true, 'transactions')).toEqual({ source: 'transactions', conflict: false });
    expect(resolveAuthority(false, true, 'totals')).toEqual({ source: 'transactions', conflict: false });
    expect(resolveAuthority(false, false, null)).toEqual({ source: null, conflict: false });
  });
});

describe('Finance P1 — objets et indicateurs', () => {
  it('account et transaction sont des types autorisés', () => {
    expect(OBJECT_TYPES).toEqual(expect.arrayContaining(['account', 'transaction', 'experiment', 'hypothesis', 'board']));
  });
  it('transactions → FIN01/FIN03/FIN04/FIN05 ; totaux et transactions jamais additionnés', async () => {
    const r = fresh();
    const a = await saveAccount(r, { label: 'Banque', kind: 'current', currency: 'XOF', openingBalance: 100000, openingDate: '2026-10-01', status: 'active' });
    const b = await saveAccount(r, { label: 'Épargne', kind: 'savings', currency: 'xof', openingBalance: 0, openingDate: '2026-10-01', status: 'active' });
    let ctx = await loadCtx(r, TODAY);
    const accounts = accountsOf(ctx.accounts);
    expect(accounts.find((x) => x.id === b)!.currency).toBe('XOF');
    await saveTransaction(r, accounts, { date: '2026-11-05', kind: 'income', amount: 400000, accountId: a, category: 'Salaire' }, TODAY);
    await saveTransaction(r, accounts, { date: '2026-11-06', kind: 'expense', amount: 100000, accountId: a, category: 'Logement' }, TODAY);
    await saveTransaction(r, accounts, { date: '2026-11-07', kind: 'transfer', amount: 200000, accountId: a, toAccountId: b, category: 'ignorée' }, TODAY);
    await expect(saveTransaction(r, accounts, { date: '2026-12-09', kind: 'expense', amount: 1, accountId: a }, TODAY)).rejects.toThrow(/futur/);
    await r.upsertNatural('journal', 'finance:2026-11:real', { kind: 'finance_month', month: '2026-11', status: 'real', income: 999999, expenses: 1, assets: null, liabilities: null });
    ctx = await loadCtx(r, TODAY);
    let nov = financeViews(ctx).find((m) => m.month === '2026-11')!;
    expect(nov).toMatchObject({ source: 'totals', conflict: true, income: 999999 });
    await setAuthority(r, {}, '2026-11', 'transactions');
    ctx = await loadCtx(r, TODAY);
    nov = financeViews(ctx).find((m) => m.month === '2026-11')!;
    expect(nov).toMatchObject({ source: 'transactions', conflict: false, income: 400000, expenses: 100000, savings: 300000, savingsRate: 75, netWorth: 400000 });
    const v = async (code: string) => seriesOf(ctx, await get(r, await r.create('variable', { code, title: code })), '2026-11-01', TODAY);
    expect((await v('FIN01')).points).toEqual([{ date: '2026-11-01', value: 300000 }]);
    expect((await v('FIN03')).points).toEqual([{ date: '2026-11-01', value: 400000 }]);
    expect((await v('FIN04')).points).toEqual([{ date: '2026-11-01', value: 100000 }]);
    expect((await v('FIN05')).points).toEqual([{ date: '2026-11-01', value: 75 }]);
    const tr = ctx.transactions!.find((t) => t.data.kind === 'transfer')!;
    expect(tr.data.category).toBeNull();
    const csv = transactionsCsv(accountsOf(ctx.accounts), txsOf(ctx.transactions, accountsOf(ctx.accounts)));
    expect(csv.split('\n')[0]).toBe('date;type;montant;devise;compte;compte_destination;categorie;note;id');
    expect(csv).toContain('2026-11-07;transfer;200000;XOF;Banque;Épargne;;;');
    expect((await r.get(naturalId(U, 'setting', 'finance')))!.data.authority).toEqual({ '2026-11': 'transactions' });
  });
  it('une transaction à la corbeille sort des calculs', async () => {
    const r = fresh();
    const a = await saveAccount(r, { label: 'Cash', kind: 'cash', currency: 'XOF', openingBalance: 0, openingDate: '2026-11-01', status: 'active' });
    const ctx0 = await loadCtx(r, TODAY);
    const id = await saveTransaction(r, accountsOf(ctx0.accounts), { date: '2026-12-01', kind: 'expense', amount: 500, accountId: a, category: 'Transport' }, TODAY);
    await r.trash(id);
    const ctx = await loadCtx(r, TODAY);
    expect(financeViews(ctx)).toEqual([]);
  });
});

describe('Variables P1 (§11.2)', () => {
  it('le catalogue contient COG04, COG05, BUS03, BUS04, FIN04, FIN05, BOD05', () => {
    expect(CATALOG.map((c) => c.code)).toEqual(expect.arrayContaining(['COG04', 'COG05', 'BUS03', 'BUS04', 'FIN04', 'FIN05', 'BOD05']));
  });
  it('COG04 : délai entre heure prévue et première session ; non planifiées exclues', () => {
    const planned = new Date('2026-12-01T09:00:00').getTime();
    const r = startDelays([
      { id: 'a', plannedDate: '2026-12-01', plannedTime: '09:00' },
      { id: 'b', plannedDate: '2026-12-02', plannedTime: '10:00' },
      { id: 'c', plannedDate: '2026-12-02' },
    ], [{ actionId: 'a', startedAt: new Date(planned + 25 * 60000).toISOString() }, { actionId: 'a', startedAt: new Date(planned + 90 * 60000).toISOString() }]);
    expect(r).toEqual({ points: [{ date: '2026-12-01', value: 25 }], notStarted: 1 });
  });
  it('COG05 : confiance moyenne − réussite ; non évalué et sans confiance exclus', () => {
    expect(calibrationPoints([
      { date: 'd', result: 'correct', confidence: 100 }, { date: 'd', result: 'incorrect', confidence: 100 },
      { date: 'd', result: 'unrated', confidence: 25 }, { date: 'd', result: 'correct' },
    ])).toEqual([{ date: 'd', value: 50, n: 2 }]);
  });
  it('BUS03 : terminées / cohorte échue, annulées et non datées à part', () => {
    const r = completionCohort([
      { dueDate: '2026-12-01', status: 'done' }, { dueDate: '2026-12-01', status: 'todo' }, { dueDate: '2026-12-01', status: 'cancelled' },
      { plannedDate: '2026-12-02', status: 'done' }, { status: 'done' }, { dueDate: '2026-12-20', status: 'todo' },
    ], TODAY);
    expect(r).toEqual({ points: [{ date: '2026-12-01', value: 1, n: 2 }, { date: '2026-12-02', value: 1, n: 1 }], cancelled: 1, undated: 1 });
  });
  it('BUS04 : type requis, compte par type ; BOD05 : échelle 1–5 et distribution', async () => {
    const r = fresh();
    const bus = await get(r, await r.create('variable', { code: 'BUS04', title: 'x' }));
    await expect(addMeasure(r, bus, { date: '2026-12-01', value: 1, today: TODAY })).rejects.toThrow(/Type/);
    await addMeasure(r, bus, { date: '2026-12-01', value: 1, today: TODAY, kind: 'prospect' });
    await addMeasure(r, bus, { date: '2026-12-02', value: 2, today: TODAY, kind: 'offer' });
    const bod = await get(r, await r.create('variable', { code: 'BOD05', title: 'x' }));
    await expect(addMeasure(r, bod, { date: '2026-12-01', value: 6, today: TODAY })).rejects.toThrow(/entre 1 et 5/);
    await addMeasure(r, bod, { date: '2026-12-01', value: 4, today: TODAY });
    const ctx = await loadCtx(r, TODAY);
    const s = seriesOf(ctx, bus, '2026-11-09', TODAY);
    expect(s.points).toHaveLength(2);
    expect(s.note).toBe('Par type : Prospect 1 · Échange 0 · Offre 2.');
    expect(seriesOf(ctx, bod, '2026-11-09', TODAY).note).toContain('4 → 1');
  });
  it('KNO04 : historique reconstitué à partir des éléments datés', async () => {
    const r = fresh();
    const k = await r.create('knowledge', { title: 'C', definition: 'déf', status: 'active', j0: '2026-11-01' }, { createdAt: '2026-11-01T08:00:00.000Z' });
    await r.create('review_log', { conceptId: k, date: '2026-11-20', offset: 1, caughtUp: [], consolidation: false, result: 'correct', helpUsed: false });
    const ctx = await loadCtx(r, TODAY);
    expect(levelsAt(ctx, '2026-11-10').counts).toEqual([0, 1, 0, 0, 0, 0]);
    expect(levelsAt(ctx, '2026-11-24').atLeastN2).toBe(1);
    expect(weeklySamples('2026-11-01', TODAY)).toEqual(['2026-11-03', '2026-11-10', '2026-11-17', '2026-11-24', '2026-12-01', '2026-12-08']);
  });
});

import { MIN_PAIRS, analyse, pairUp, pearson, ranks, spearman } from '../src/domain/correlation';
import { addObservation, compareExperiment, concludeExperiment, dailySeries, experimentErrors, phaseOf, rejectHypothesis, saveExperiment, saveHypothesis } from '../src/core/lab';
import { addDays } from '../src/domain/dates';

const series = (from: string, n: number, f: (i: number) => number | null) => Array.from({ length: n }, (_, i) => ({ date: addDays(from, i), value: f(i) }));

describe('Laboratoire de corrélations (§12.1, T52)', () => {
  it('T52 : moins de 30 paires → aucun coefficient, données et tendance seulement', () => {
    const x = series('2026-11-01', 29, (i) => i), y = series('2026-11-01', 29, (i) => 2 * i);
    const r = analyse(x, y, { from: '2026-11-01', to: '2026-12-08', lag: 0, method: 'pearson' });
    expect(r.n).toBe(29);
    expect(r.coefficient).toBeNull();
    expect(r.reason).toMatch(/moins de 30/);
    expect(r.slope).toBe(2);
    expect(r.missingShare).toBe(Math.round(((38 - 29) / 38) * 100));
    expect(MIN_PAIRS).toBe(30);
  });
  it('variance nulle → aucun coefficient', () => {
    const r = analyse(series('2026-10-01', 40, () => 5), series('2026-10-01', 40, (i) => i), { from: '2026-10-01', to: '2026-11-09', lag: 0, method: 'spearman' });
    expect(r.coefficient).toBeNull();
    expect(r.reason).toMatch(/Variance nulle/);
  });
  it('manquants jamais remplacés par zéro ; décalage apparie X(j) avec Y(j+lag)', () => {
    const x = series('2026-11-01', 5, (i) => (i === 2 ? null : i)), y = series('2026-11-01', 6, (i) => i * 10);
    expect(pairUp(x, y, 0, '2026-11-01', '2026-11-05').map((p) => p.x)).toEqual([0, 1, 3, 4]);
    expect(pairUp(x, y, 1, '2026-11-01', '2026-11-05')[0]).toEqual({ date: '2026-11-01', x: 0, y: 10 });
  });
  it('Pearson, Spearman et rangs ex æquo', () => {
    expect(pearson([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
    expect(spearman([1, 2, 3, 4], [1, 4, 9, 100])).toBeCloseTo(1);
    expect(ranks([10, 20, 20, 30])).toEqual([1, 2.5, 2.5, 4]);
  });
  it('≥ 30 paires : coefficient publié, tendance temporelle et comparaisons multiples signalées', () => {
    const r = analyse(series('2026-10-01', 40, (i) => i + (i % 3)), series('2026-10-01', 40, (i) => i * 2 + (i % 5)), { from: '2026-10-01', to: '2026-11-09', lag: 0, method: 'pearson', comparisons: 3 });
    expect(r.coefficient).toBeGreaterThan(0.9);
    expect(r.warnings.join(' ')).toMatch(/Tendance temporelle/);
    expect(r.warnings.join(' ')).toMatch(/Comparaisons multiples \(3\)/);
    expect(r.warnings.join(' ')).toMatch(/causalité/);
  });
  it('hypothèse enregistrée, rejetée ; séries quotidiennes depuis les variables (taux en %)', async () => {
    const r = fresh();
    await expect(saveHypothesis(r, { xVar: 'a', yVar: 'b', lag: 0, method: 'spearman', from: 'x', to: 'y', statement: ' ', n: 0, coefficient: null })).rejects.toThrow();
    const id = await saveHypothesis(r, { xVar: 'a', yVar: 'b', lag: 1, method: 'spearman', from: '2026-09-10', to: TODAY, statement: 'Sommeil → focus', n: 12, coefficient: null });
    expect((await get(r, id)).data).toMatchObject({ status: 'open', coefficient: null, n: 12 });
    await rejectHypothesis(r, id, 'Trop peu de jours');
    expect((await get(r, id)).data.status).toBe('rejected');
    const v = await get(r, await r.create('variable', { code: 'BOD04', title: 'Sommeil', active: true }));
    await addMeasure(r, v, { date: '2026-12-01', value: 7.5, today: TODAY });
    const ctx = await loadCtx(r, TODAY);
    expect(dailySeries(ctx, v, '2026-11-25', TODAY)).toEqual([{ date: '2026-12-01', value: 7.5 }]);
  });
});

describe('Expériences personnelles (O34, §12.2, E58)', () => {
  it('E58 : protocole complet exigé ; référence avant intervention', () => {
    expect(experimentErrors({})).toEqual(expect.arrayContaining(['Question requise.', 'Hypothèse requise.', 'Règle d’arrêt requise.']));
    expect(experimentErrors({ question: 'q', hypothesis: 'h', intervention: 'i', mainVar: 'v', stopRule: 's', baselineFrom: '2026-12-01', baselineTo: '2026-12-07', from: '2026-12-05', to: '2026-12-20' })).toEqual(['L’intervention commence après la référence.']);
  });
  it('comparaison référence/intervention, jours atypiques exclus, hypothèse liée ; adopter = proposition brouillon', async () => {
    const r = fresh();
    const v = await get(r, await r.create('variable', { code: 'DIS03', title: 'Scrolling', active: true }));
    for (let i = 0; i < 7; i++) await addMeasure(r, v, { date: addDays('2026-11-20', i), value: 100, today: TODAY });
    for (let i = 0; i < 7; i++) await addMeasure(r, v, { date: addDays('2026-11-27', i), value: i === 3 ? 500 : 40, today: TODAY });
    const h = await saveHypothesis(r, { xVar: v.id, yVar: v.id, lag: 0, method: 'spearman', from: 'a', to: 'b', statement: 'h', n: 0, coefficient: null });
    const id = await saveExperiment(r, { question: 'Moins de réseaux ?', hypothesis: 'h', baselineFrom: '2026-11-20', baselineTo: '2026-11-26', intervention: 'Pas de réseaux avant la 1re session', from: '2026-11-27', to: '2026-12-03', mainVar: v.id, direction: 'down', secondaryVars: [], conditions: '', stopRule: 'Si gêne', hypothesisId: h });
    expect((await get(r, h)).data).toMatchObject({ status: 'tested', experimentId: id });
    let exp = await get(r, id);
    expect(phaseOf(exp.data, '2026-11-21')).toBe('baseline');
    expect(phaseOf(exp.data, TODAY)).toBe('running');
    await expect(addObservation(r, exp, { date: '2026-12-09', text: 'x', atypical: false }, TODAY)).rejects.toThrow(/futur/);
    await addObservation(r, exp, { date: '2026-11-30', text: 'Jour férié', atypical: true }, TODAY);
    exp = await get(r, id);
    const cmp = compareExperiment(await loadCtx(r, TODAY), exp.data, v.id)!;
    expect(cmp.base.value).toBe(700);
    expect(cmp.inter!.value).toBe(240);
    expect(cmp.atypical).toBe(1);
    await expect(concludeExperiment(r, exp, { conclusion: ' ', decision: 'adopt' })).rejects.toThrow();
    const prop = await concludeExperiment(r, exp, { conclusion: 'Baisse observée, cause non prouvée', decision: 'adopt' });
    expect((await get(r, prop!)).data).toMatchObject({ status: 'draft', origin: 'experiment' });
    expect((await get(r, id)).data).toMatchObject({ status: 'concluded', decision: 'adopt' });
  });
});

import { BOARD_W, CARD_W, addCard, addGroup, arrangeByGroup, boardOf, moveCard, removeCard, removeGroup, setGroup } from '../src/domain/board';
import { globalGraph, prerequisitePath, ringLayout, shortestPath, type Edge } from '../src/domain/graph';
import { applyNotes, parseNotes, planNotes } from '../src/core/noteImport';
import { applyProposal, buildPackage } from '../src/core/nexus';

describe('Tableau de pensée (O33, T54)', () => {
  it('cartes = références uniques ; positions bornées ; groupes', () => {
    let b = boardOf({ title: 'T' });
    b = addCard(b, 'obj1', 'c1'); b = addCard(b, 'obj1', 'c9'); b = addCard(b, 'obj2', 'c2');
    expect(b.cards.map((c) => c.objectId)).toEqual(['obj1', 'obj2']);
    expect(b.cards[0]).not.toEqual(expect.objectContaining({ x: b.cards[1].x, y: b.cards[1].y }));
    b = moveCard(b, 'c1', 5000, -20);
    expect(b.cards[0]).toMatchObject({ x: BOARD_W - CARD_W, y: 0 });
    b = addGroup(b, 'Pistes', 'g1');
    expect(() => addGroup(b, ' ', 'g2')).toThrow();
    b = setGroup(b, 'c2', 'g1'); b = setGroup(b, 'c1', 'inconnu');
    expect(b.cards.map((c) => c.groupId)).toEqual([null, 'g1']);
    const arranged = arrangeByGroup(b);
    expect(arranged.cards.find((c) => c.id === 'c2')!.x).toBeLessThan(arranged.cards.find((c) => c.id === 'c1')!.x);
    b = removeGroup(b, 'g1');
    expect(b.cards).toHaveLength(2);
    expect(b.cards[1].groupId).toBeNull();
  });
  it('T54 : retirer une carte conserve l’objet source et ses relations', async () => {
    const r = fresh();
    const t1 = await r.create('thought', { text: 'Idée A', status: 'inbox' });
    const t2 = await r.create('thought', { text: 'Idée B', status: 'inbox' });
    const rel = await r.create('relation', { kind: 'ASSOCIE_A', fromId: t1, fromType: 'thought', toId: t2, toType: 'thought', status: 'validated' });
    let b = addCard(addCard(boardOf({ title: 'T' }), t1, 'c1'), t2, 'c2');
    const id = await r.create('board', { title: 'T', cards: b.cards, groups: b.groups } as never);
    b = removeCard(b, 'c1');
    await r.update(id, { cards: b.cards } as never);
    expect(boardOf((await get(r, id)).data).cards.map((c) => c.objectId)).toEqual([t2]);
    expect((await get(r, t1)).data.trashedAt ?? null).toBeNull();
    expect((await get(r, rel)).data.status).toBe('validated');
  });
});

describe('CORTEX P1 (§9.6) : carte globale, chemin, parcours, import, exercices', () => {
  const E = (from: string, to: string, kind = 'ASSOCIE_A'): Edge => ({ id: `${from}-${to}`, from, to, kind });
  it('carte globale filtrée et plafonnée ; disposition sans superposition du centre', () => {
    const g = globalGraph(['a', 'b', 'c', 'd', 'e'], [E('a', 'b'), E('a', 'c'), E('a', 'd', 'EXPLIQUE'), E('b', 'c')], { edgeOk: (e) => e.kind === 'ASSOCIE_A', max: 2 });
    expect(g.nodes).toEqual([{ id: 'a', degree: 2 }, { id: 'b', degree: 2 }]);
    expect(g.hidden).toBe(1);
    expect(g.edges).toHaveLength(1);
    const pos = ringLayout(['a', 'b', 'c'], 100);
    expect(pos.get('a')).toEqual({ x: 50, y: 50 });
    expect(pos.get('b')).not.toEqual(pos.get('c'));
  });
  it('chemin le plus court, sens ignoré ; aucun chemin = null', () => {
    const es = [E('a', 'b'), E('c', 'b'), E('c', 'd'), E('a', 'x'), E('x', 'y'), E('y', 'z'), E('z', 'd')];
    expect(shortestPath(es, 'a', 'd')!.nodes).toEqual(['a', 'b', 'c', 'd']);
    expect(shortestPath(es, 'a', 'q')).toBeNull();
    expect(shortestPath(es, 'a', 'd', (e) => e.id !== 'a-b')!.nodes).toEqual(['a', 'x', 'y', 'z', 'd']);
  });
  it('parcours de prérequis : du plus profond au plus proche, boucle signalée', () => {
    const P = 'EST_PREREQUIS_DE';
    expect(prerequisitePath([E('algebre', 'calcul', P), E('arith', 'algebre', P), E('logique', 'calcul', P), E('calcul', 'autre', P)], 'calcul'))
      .toEqual({ order: [{ id: 'arith', depth: 2 }, { id: 'algebre', depth: 1 }, { id: 'logique', depth: 1 }], cycle: false });
    expect(prerequisitePath([E('a', 'b', P), E('b', 'a', P)], 'a').cycle).toBe(true);
  });
  it('import de notes : titres → concepts capturés, texte hors définition, doublons décochés, liens [[ ]]', async () => {
    const r = fresh();
    await r.create('knowledge', { title: 'Biais de confirmation', status: 'active' });
    const md = '---\ntags: x\n---\nIntro libre\n# Effet de halo\nTexte A [[Biais de confirmation]] et [[Heuristique]]\n## Heuristique\nTexte B\n# biais de confirmation\nDoublon\n';
    const parsed = parseNotes(md, 'psy.md');
    expect(parsed.map((p) => p.title)).toEqual(['psy', 'Effet de halo', 'Heuristique', 'biais de confirmation']);
    const ctx0 = await r.list('knowledge');
    const plan = planNotes(parsed, ctx0);
    expect(plan.notes.find((n) => n.title === 'biais de confirmation')).toMatchObject({ selected: false });
    expect(plan.links).toHaveLength(2);
    const res = await applyNotes(r, 'psy.md', plan);
    expect(res).toMatchObject({ concepts: 3, relations: 2 });
    const halo = (await r.list('knowledge')).find((c) => c.data.title === 'Effet de halo')!;
    expect(halo.data).toMatchObject({ status: 'captured', definition: null, origin: 'import', sourceId: res.sourceId });
    expect(String(halo.data.importedText)).toContain('Texte A');
    await expect(applyNotes(r, 'x', { notes: [], links: [] })).rejects.toThrow();
  });
  it('exercices assistés : paquet limité aux concepts choisis ; réponse = propositions de questions à valider', async () => {
    const r = fresh();
    const c = await r.create('knowledge', { title: 'Intérêts composés', definition: 'Intérêts sur intérêts', status: 'active' });
    await r.create('knowledge', { title: 'Autre', status: 'active' });
    await r.create('question', { conceptId: c, prompt: 'Définis les intérêts composés', answer: '…', status: 'active' });
    const ctx = await loadCtx(r, TODAY);
    const x = { goals: [], projects: [], concepts: await r.list('knowledge'), thoughts: [], decisions: [], principles: [], entries: [], questions: await r.list('question') };
    const { pkg, markdown } = buildPackage({ kind: 'exercises', from: '2026-11-09', to: TODAY, question: '', include: [], conceptIds: [c] }, ctx, x);
    const targets = (pkg.data as Record<string, { id: string; existingQuestions: string[] }[]>).exerciseTargets;
    expect(targets.map((t) => t.id)).toEqual([c]);
    expect(targets[0].existingQuestions).toEqual(['Définis les intérêts composés']);
    expect(markdown).toContain('propose_question');
    expect(typeof applyProposal).toBe('function');
  });
});
