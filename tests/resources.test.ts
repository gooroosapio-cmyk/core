import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTestDb, type BykDB } from '../src/data/db';
import * as A from '../src/data/actions';
import * as G from '../src/data/goals';
import * as R from '../src/data/resources';
import { buildBackup, parseBackup, restoreBackup } from '../src/data/backup';
import {
  addPeriod, annualCost, costSummary, fmtMoney, monthlyCost, paidSince, resourceGoals, safeUrl, searchResources, secretCheck, upcomingRenewals,
} from '../src/domain/resources';
import { computeNotifications } from '../src/domain/notifications';
import { search } from '../src/domain/views';
import { DEFAULT_SETTINGS, SYSTEM_LIST_ID, type Resource } from '../src/data/types';

(globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ = 'test';
let db: BykDB;
let n = 0;
beforeEach(async () => { db = useTestDb(`res${n++}`); await db.open(); });
const TODAY = '2027-03-10';
const sub = (name: string, s: Partial<NonNullable<Resource['sub']>>, extra: Partial<Resource> = {}) => R.blankResource({ name, kind: 'subscription', sub: s, ...extra });

describe('Test F — ressources et tâches', () => {
  it('une ressource liée à deux tâches, une seconde ressource sur l’une ; relations dans les deux sens ; suppression sans perte de tâches', async () => {
    const t1 = await A.createTask('Préparer un graphique');
    const t2 = await A.createTask('Identifier les zones techniques');
    const tv = await R.createResource({ name: 'Outil d’analyse', kind: 'tool', category: 'Trading' });
    await R.linkTask(tv.id, t1.id);
    await R.linkTask(tv.id, t2.id);
    await R.linkTask(tv.id, t2.id); // idempotent
    const ia = await R.createResource({ name: 'Assistant IA', kind: 'subscription' });
    await R.linkTask(ia.id, t2.id);
    expect((await db.resources.get(tv.id))!.taskIds.sort()).toEqual([t1.id, t2.id].sort());
    // sens inverse : ressources d'une tâche (index multi-valeurs)
    expect((await db.resources.where('taskIds').equals(t2.id).toArray()).map((r) => r.name).sort()).toEqual(['Assistant IA', 'Outil d’analyse']);
    expect((await db.resources.where('taskIds').equals(t1.id).toArray()).map((r) => r.name)).toEqual(['Outil d’analyse']);
    await R.unlinkTask(tv.id, t1.id);
    expect((await db.resources.where('taskIds').equals(t1.id).count())).toBe(0);
    expect(await db.tasks.get(t1.id)).toBeTruthy();
    await R.deleteResource(tv.id);
    expect(await db.tasks.count()).toBe(2);
    expect((await db.resources.where('taskIds').equals(t2.id).toArray()).map((r) => r.name)).toEqual(['Assistant IA']);
  });

  it('action créée depuis une ressource : vraie tâche, liste Tâches par défaut, Ma journée facultative', async () => {
    const r = await R.createResource({ name: 'Assistant IA', kind: 'tool' });
    const t = await R.createLinkedTask(r.id, 'Préparer un programme de formation #ia', { myDay: TODAY });
    expect(t).toMatchObject({ listId: SYSTEM_LIST_ID, tags: ['ia'] });
    expect((await db.resources.get(r.id))!.taskIds).toEqual([t.id]);
    expect(await db.days.get(`${TODAY}|${t.id}`)).toBeTruthy();
    const l = await A.createList('Formation');
    const t2 = await R.createLinkedTask(r.id, 'Analyser une décision', { listId: l.id });
    expect(t2.listId).toBe(l.id);
  });

  it('déplacer, dupliquer et purger une tâche gardent les ressources cohérentes', async () => {
    const r = await R.createResource({ name: 'Stockage', kind: 'account' });
    const t = await A.createTask('Archiver les factures');
    await R.linkTask(r.id, t.id);
    const l = await A.createList('Admin');
    await A.moveTask(t.id, l.id);
    expect((await db.resources.get(r.id))!.taskIds).toEqual([t.id]);
    const copy = await A.duplicateTask(t.id);
    expect((await db.resources.get(r.id))!.taskIds).toEqual([t.id, copy!.id]);
    await A.trashTask(t.id);
    await A.purgeTask(t.id, false);
    expect((await db.resources.get(r.id))!.taskIds).toEqual([copy!.id]);
    expect(await db.resources.count()).toBe(1);
  });

  it('objectifs concernés : directs et par la liste d’une tâche liée ; suppression d’objectif', async () => {
    const g = await G.createGoal({ title: 'Lancer le site' });
    const g2 = await G.createGoal({ title: 'Se former' });
    const l = await G.createGoalList(g.id, 'Site');
    const t = await A.createTask('Déployer', { listId: l.id });
    const r = await R.createResource({ name: 'Hébergeur', kind: 'subscription' });
    await R.linkTask(r.id, t.id);
    await R.linkGoal(r.id, g2.id);
    const s = (await db.resources.get(r.id))!;
    const found = resourceGoals(s, await db.goals.toArray(), await db.tasks.toArray(), await db.lists.toArray());
    expect(found.map((x) => [x.goal.title, x.direct]).sort()).toEqual([['Lancer le site', false], ['Se former', true]]);
    await G.deleteGoal(g2.id);
    expect((await db.resources.get(r.id))!.goalIds).toEqual([]);
  });

  it('archiver conserve tout ; recherche par nom, catégorie, utilité', async () => {
    const r = await R.createResource({ name: 'Outil de graphiques', kind: 'tool', category: 'Trading', utility: 'Analyse des marchés' });
    await R.archiveResource(r.id, true);
    const s = (await db.resources.get(r.id))!;
    expect(s.archived).toBe(true);
    expect(s.archivedAt).toBeTruthy();
    expect(searchResources([s], 'marches').length).toBe(1);
    const hits = search('marches', { tasks: [], notes: [], lists: [], resources: [s] }, true);
    expect(hits[0]).toMatchObject({ kind: 'resource', id: r.id, archived: true });
    expect(search('marches', { tasks: [], notes: [], lists: [], resources: [s] }, false)).toHaveLength(0);
  });
});

describe('Garde-fou : jamais de secrets', () => {
  it('refuse mots de passe, clés API, phrases de récupération, codes MFA', async () => {
    expect(secretCheck('mot de passe : Azerty123')).toBeTruthy();
    expect(secretCheck('sk-proj-abcdefghijklmnopqrstuvwx')).toBeTruthy();
    expect(secretCheck('ghp_abcdefghijklmnopqrstuvwxyz0123')).toBeTruthy();
    expect(secretCheck('abandon ability able about above absent absorb abstract absurd abuse access accident')).toBeTruthy();
    expect(secretCheck('otpauth://totp/x?secret=ABC')).toBeTruthy();
    expect(secretCheck('Identifiant client 48213 · offre pro')).toBeNull();
    expect(secretCheck('apprentissage, réflexion et supervision stratégique')).toBeNull();
    await expect(R.createResource({ name: 'Banque', kind: 'account', comment: 'password: hunter2' })).rejects.toThrow(/gestionnaire de mots de passe/);
    const r = await R.createResource({ name: 'Banque', kind: 'account', accountId: 'client-48213' });
    await expect(R.updateResource(r.id, { accountId: 'api_key=AIzaSyA1234567890abcdefghijklmnopqrs' })).rejects.toThrow(/clés API/);
    await expect(R.editSub(r.id, () => ({ plan: 'pin: 1234' }))).rejects.toThrow();
    expect((await db.resources.get(r.id))!.accountId).toBe('client-48213');
  });
  it('liens : http(s) seulement', () => {
    expect(safeUrl('exemple.com')).toBe('https://exemple.com/');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('')).toBeNull();
  });
});

describe('Test G — abonnements', () => {
  it('normalisation mensuelle / annuelle de chaque fréquence', () => {
    const s = (frequency: NonNullable<Resource['sub']>['frequency'], price: number, every = 1, unit: 'day' | 'week' | 'month' | 'year' = 'month') => R.blankSub({ frequency, price, every, unit });
    expect(monthlyCost(s('monthly', 12000))).toBe(12000);
    expect(annualCost(s('monthly', 12000))).toBe(144000);
    expect(monthlyCost(s('annual', 120000))).toBe(10000);
    expect(annualCost(s('annual', 120000))).toBeCloseTo(120000);
    expect(monthlyCost(s('quarterly', 30000))).toBe(10000);
    expect(monthlyCost(s('semiannual', 60000))).toBe(10000);
    expect(annualCost(s('weekly', 1000))).toBeCloseTo(52000);
    expect(monthlyCost(s('custom', 20000, 2, 'month'))).toBe(10000);
    expect(annualCost(s('custom', 50000, 2, 'year'))).toBeCloseTo(25000);
    expect(monthlyCost(R.blankSub({ price: null }))).toBeNull();
  });

  it('synthèse : statuts, essais distincts, devises jamais additionnées sans taux, conversion avec taux daté', () => {
    const rs = [
      sub('A', { price: 12000, currency: 'XOF', frequency: 'monthly', status: 'active' }, { category: 'IA' }),
      sub('B', { price: 120000, currency: 'XOF', frequency: 'annual', status: 'cancelling' }, { category: 'Stockage' }),
      sub('C', { price: 20, currency: 'USD', frequency: 'monthly', status: 'active' }, { category: 'IA' }),
      sub('D', { price: 9000, currency: 'XOF', frequency: 'monthly', status: 'trial' }),
      sub('E', { price: 5000, currency: 'XOF', frequency: 'monthly', status: 'cancelled' }),
      sub('F', { price: 5000, currency: 'XOF', frequency: 'monthly', status: 'expired' }),
      sub('G', { price: 5000, currency: 'XOF', frequency: 'monthly', status: 'suspended' }),
      sub('H', { price: 5000, currency: 'XOF', frequency: 'monthly', status: 'active' }, { archived: true }),
    ];
    const noRate = costSummary(rs, []);
    expect(noRate.activeCount).toBe(3);
    expect(noRate.trialCount).toBe(1);
    expect(noRate.suspendedCount).toBe(1);
    expect(noRate.monthlyByCurrency).toEqual([{ currency: 'XOF', amount: 22000 }, { currency: 'USD', amount: 20 }]);
    expect(noRate.annualByCurrency[0]).toEqual({ currency: 'XOF', amount: 264000 });
    expect(noRate.converted).toMatchObject({ missing: ['USD'], monthly: 22000 });
    expect(noRate.trialMonthlyByCurrency).toEqual([{ currency: 'XOF', amount: 9000 }]);
    const withRate = costSummary(rs, [{ currency: 'USD', rate: 600, date: '2027-01-02' }, { currency: 'USD', rate: 610, date: '2027-03-01' }]);
    expect(withRate.converted).toMatchObject({ monthly: 22000 + 20 * 610, missing: [], rates: [{ currency: 'USD', rate: 610, date: '2027-03-01' }] });
    expect(withRate.byCategory[0]).toEqual({ category: 'IA', monthly: 12000 + 12200, count: 2 });
    const xofOnly = costSummary(rs.filter((r) => r.sub!.currency === 'XOF'), []);
    expect(xofOnly.converted).toBeNull();
    expect(fmtMoney(12500, 'XOF')).toMatch(/^12\s500 FCFA$/);
  });

  it('renouvellements : prochaines dates, fin d’essai, notifications désactivables, confirmation qui avance la date et historise le prélèvement', async () => {
    const r = await R.createResource({ name: 'Assistant IA', kind: 'subscription', sub: { price: 12000, frequency: 'monthly', nextRenewal: '2027-03-15', reminderDate: '2027-03-12', autoRenew: false } });
    const trial = await R.createResource({ name: 'Essai', kind: 'subscription', sub: { price: 5, currency: 'EUR', status: 'trial', nextRenewal: '2027-03-11' } });
    await R.createResource({ name: 'Lointain', kind: 'subscription', sub: { price: 1, nextRenewal: '2027-06-01' } });
    let all = await db.resources.toArray();
    expect(upcomingRenewals(all, TODAY).map((u) => [u.resource.name, u.kind, u.days])).toEqual([['Essai', 'trial-end', 1], ['Assistant IA', 'renewal', 5]]);
    const ns = computeNotifications([], [], new Set(), DEFAULT_SETTINGS, new Date('2027-03-12T09:00:00Z'), '2027-03-12', '09:00', [], [], [], all);
    expect(ns.filter((x) => x.kind === 'renewal').map((x) => x.title).sort()).toEqual(['Assistant IA', 'Essai']);
    expect(computeNotifications([], [], new Set(), { ...DEFAULT_SETTINGS, notify: { ...DEFAULT_SETTINGS.notify, renewals: false } }, new Date(), '2027-03-12', '09:00', [], [], [], all)
      .filter((x) => x.kind === 'renewal')).toHaveLength(0);
    // avant la date de rappel et hors des 7 jours : rien
    expect(computeNotifications([], [], new Set(), DEFAULT_SETTINGS, new Date(), '2027-03-01', '09:00', [], [], [], all).filter((x) => x.kind === 'renewal')).toHaveLength(0);

    const s = await R.confirmRenewal(r.id, { date: '2027-03-15', amount: 12000, currency: 'XOF', note: '', completeTask: false });
    expect(s).toMatchObject({ nextRenewal: '2027-04-15', reminderDate: '2027-04-12' });
    expect(s.payments).toHaveLength(1);
    const t = await R.confirmRenewal(trial.id, { date: '2027-03-11', amount: 5, currency: 'EUR', note: 'premier mois', completeTask: false });
    expect(t).toMatchObject({ status: 'active', nextRenewal: '2027-04-11' });
    all = await db.resources.toArray();
    expect(paidSince(all, '2027-01-01')).toEqual([{ currency: 'XOF', amount: 12000 }, { currency: 'EUR', amount: 5 }]);
    // rattrapage de plusieurs périodes manquées
    const late = await R.confirmRenewal(r.id, { date: '2027-07-20', amount: null, currency: 'XOF', note: '', completeTask: false });
    expect(late.nextRenewal).toBe('2027-08-15');
    expect(late.payments).toHaveLength(1);
    expect(addPeriod({ frequency: 'monthly', every: 1, unit: 'month' }, '2027-01-31')).toBe('2027-02-28');
  });

  it('tâche de renouvellement liée, sans doublon tant qu’elle est ouverte ; jamais de résiliation automatique', async () => {
    const r = await R.createResource({ name: 'Assistant IA', kind: 'subscription', sub: { price: 12000, nextRenewal: '2027-03-15', reminderDate: '2027-03-12' } });
    const a = await R.createRenewalTask(r.id, 'renew');
    expect(a.existing).toBe(false);
    expect(a.task).toMatchObject({ listId: SYSTEM_LIST_ID, dueDate: '2027-03-12' });
    const b = await R.createRenewalTask(r.id, 'review');
    expect(b).toMatchObject({ existing: true, task: { id: a.task.id } });
    expect(await db.tasks.count()).toBe(1);
    expect((await db.resources.get(r.id))!.taskIds).toEqual([a.task.id]);
    await R.addEvaluation(r.id, { date: TODAY, score: 2, comment: 'Peu utilisé', decision: 'cancel' });
    let s = (await db.resources.get(r.id))!;
    expect(s.sub!.status).toBe('active'); // la décision « Résilier » ne résilie rien
    expect(s.sub!.evaluations).toHaveLength(1);
    await R.confirmRenewal(r.id, { date: '2027-03-15', amount: 12000, currency: 'XOF', note: '', completeTask: true });
    expect((await db.tasks.get(a.task.id))!.status).toBe('done');
    s = (await db.resources.get(r.id))!;
    expect(s.sub!.renewalTaskId).toBeNull();
    const c = await R.createRenewalTask(r.id, 'renew');
    expect(c.existing).toBe(false);
    expect(() => R.addEvaluation(r.id, { date: TODAY, score: 6, comment: '', decision: null })).toThrow();
  });

  it('catégories modifiables (renommage propagé, retrait sans suppression) et taux datés', async () => {
    const r = await R.createResource({ name: 'X', kind: 'tool', category: 'Trading' });
    await R.renameCategory('Trading', 'Marchés');
    expect((await db.resources.get(r.id))!.category).toBe('Marchés');
    expect((await A.getSettings()).resourceCategories).toContain('Marchés');
    await R.addCategory('marchés');
    expect((await A.getSettings()).resourceCategories.filter((c) => c === 'Marchés')).toHaveLength(1);
    await R.removeCategory('Marchés');
    expect((await db.resources.get(r.id))!.category).toBe('');
    await R.setRate('EUR', 655.957, '2027-03-01');
    expect((await A.getSettings()).rates).toEqual([{ currency: 'EUR', rate: 655.957, date: '2027-03-01' }]);
    await expect(R.setRate('USD', 0, '2027-03-01')).rejects.toThrow();
  });

  it('sauvegarde : ressources, abonnements, relations restaurés ; anciennes sauvegardes acceptées', async () => {
    const t = await A.createTask('Comparer les offres');
    const r = await R.createResource({ name: 'Assistant IA', kind: 'subscription', sub: { price: 12000 } });
    await R.linkTask(r.id, t.id);
    await R.confirmRenewal(r.id, { date: TODAY, amount: 12000, currency: 'XOF', note: '', completeTask: false });
    const b = parseBackup(JSON.stringify(await buildBackup()));
    expect(b.data.resources).toHaveLength(1);
    await restoreBackup(b);
    const s = (await db.resources.get(r.id))!;
    expect(s.taskIds).toEqual([t.id]);
    expect(s.sub!.payments).toHaveLength(1);
    const old = { ...b, data: { ...b.data } } as typeof b;
    delete (old.data as Partial<typeof b.data>).resources;
    await restoreBackup(old);
    expect(await db.resources.count()).toBe(0);
    expect(await db.tasks.count()).toBe(1);
  });
});
