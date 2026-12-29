import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTestDb, type BykDB } from '../src/data/db';
import * as A from '../src/data/actions';
import * as G from '../src/data/goals';
import { buildBackup, parseBackup, restoreBackup } from '../src/data/backup';
import {
  actionProgress, currentValue, eligibleTasks, fmtValue, gapText, goalChangeMessage, goalDeadlineByList, isOverdue, parseNumber, resultProgress, smartCheck,
} from '../src/domain/goals';
import { search, suggestions } from '../src/domain/views';
import { computeNotifications } from '../src/domain/notifications';
import { DEFAULT_SETTINGS, type Goal, type GoalMeasure } from '../src/data/types';

(globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ = 'test';
let db: BykDB;
let n = 0;
beforeEach(async () => { db = useTestDb(`goals${n++}`); await db.open(); });

const TODAY = '2027-03-10';
const smart = (p: Partial<Goal> = {}): Goal => G.blankGoal({
  title: 'Épargne de précaution', specific: 'Épargner 3 mois de dépenses', outcome: 'Fonds de sécurité disponible', indicator: 'Montant épargné',
  unit: 'fcfa', initial: 0, target: 600000, means: 'Virement automatique', why: 'Sécurité', start: '2027-01-01', deadline: '2027-06-30', state: 'active', ...p,
});
const m = (goalId: string, date: string, value: number): GoalMeasure => ({ id: `${goalId}-${date}-${value}`, goalId, date, value, comment: '', at: `${date}T10:00:00Z`, editedAt: null });

describe('Test C — liste et objectif', () => {
  it('deux listes associées : terminer une tâche fait avancer les actions, une mesure fait avancer le résultat, indépendamment', async () => {
    const g = await G.createGoal(smart());
    const l1 = await G.createGoalList(g.id, 'Réduire les dépenses');
    const l2 = await A.createList('Revenus complémentaires');
    await G.attachList(g.id, l2.id);
    const t1 = await A.createTask('Résilier un abonnement inutile', { listId: l1.id });
    await A.createTask('Comparer les assurances', { listId: l1.id });
    await A.createTask('Vendre le vieux vélo', { listId: l2.id });
    await A.createTask('Courses de la semaine'); // liste Tâches : hors objectif

    const read = async () => {
      const [goal, lists, tasks, ms] = await Promise.all([db.goals.get(g.id), db.lists.toArray(), db.tasks.toArray(), db.measures.toArray()]);
      return { a: actionProgress(goal!, lists, tasks, TODAY), r: resultProgress(goal!, ms) };
    };
    let s = await read();
    expect(s.a).toEqual({ kind: 'ok', done: 0, total: 3, pct: 0 });
    expect(s.r).toMatchObject({ kind: 'ok', pct: 0, current: 0 });

    await A.completeTask(t1.id, TODAY);
    s = await read();
    expect(s.a).toMatchObject({ done: 1, total: 3 });
    expect((s.a as { pct: number }).pct).toBeCloseTo(33.33, 1);
    expect(s.r).toMatchObject({ pct: 0 });                       // la mesure n'a pas bougé

    await G.addMeasure(g.id, 150000, TODAY, 'Premier virement');
    s = await read();
    expect(s.r).toMatchObject({ kind: 'ok', pct: 25, current: 150000 });
    expect(s.a).toMatchObject({ done: 1, total: 3 });             // les actions n'ont pas bougé

    // Correction d'une mesure erronée
    const [meas] = await db.measures.where('goalId').equals(g.id).toArray();
    await G.updateMeasure(meas.id, { value: 300000 });
    s = await read();
    expect(s.r).toMatchObject({ pct: 50 });
    expect((await db.measures.get(meas.id))!.editedAt).not.toBeNull();
    expect(await db.measures.count()).toBe(1);
  });

  it('associer ou retirer une liste ne copie ni ne déplace aucune tâche', async () => {
    const g = await G.createGoal(smart());
    const l = await A.createList('Plan');
    await A.createTask('Une', { listId: l.id });
    await A.createTask('Deux', { listId: l.id });
    await G.attachList(g.id, l.id);
    expect(await db.tasks.count()).toBe(2);
    expect((await db.lists.get(l.id))!.goalId).toBe(g.id);
    expect((await db.goals.get(g.id))!.listOrder).toEqual([l.id]);
    await G.detachList(l.id);
    expect(await db.tasks.count()).toBe(2);
    expect((await db.lists.get(l.id))!.goalId).toBeNull();
    expect((await db.goals.get(g.id))!.listOrder).toEqual([]);
  });

  it('une liste n’a qu’un objectif principal : l’associer à un autre la retire du premier', async () => {
    const a = await G.createGoal(smart({ title: 'A' }));
    const b = await G.createGoal(smart({ title: 'B' }));
    const l = await A.createList('Partagée');
    await G.attachList(a.id, l.id);
    const r = await G.attachList(b.id, l.id);
    expect(r.previous?.id).toBe(a.id);
    expect((await db.lists.get(l.id))!.goalId).toBe(b.id);
    expect((await db.goals.get(a.id))!.listOrder).toEqual([]);
    await expect(G.attachList(a.id, 'tasks')).rejects.toThrow();
  });

  it('réorganiser les listes de l’objectif', async () => {
    const g = await G.createGoal(smart());
    const l1 = await G.createGoalList(g.id, 'Un');
    const l2 = await G.createGoalList(g.id, 'Deux');
    await G.moveGoalList(g.id, [l1.id, l2.id], l2.id, -1);
    expect((await db.goals.get(g.id))!.listOrder).toEqual([l2.id, l1.id]);
  });

  it('déplacer une tâche vers une autre liste change l’objectif auquel elle contribue (message explicite)', () => {
    const a = { id: 'a', title: 'Épargne' }, b = { id: 'b', title: 'Santé' };
    expect(goalChangeMessage(a, a)).toBe('');
    expect(goalChangeMessage(null, null)).toBe('');
    expect(goalChangeMessage(a, b)).toContain('« Santé » au lieu de « Épargne »');
    expect(goalChangeMessage(null, b)).toContain('« Santé »');
    expect(goalChangeMessage(a, null)).toContain('ne contribue plus');
  });
});

describe('Progression du résultat', () => {
  it('fonctionne pour un objectif à la baisse (poids 90 → 80 kg)', () => {
    const g = smart({ unit: 'kg', initial: 90, target: 80 });
    expect(resultProgress(g, [m(g.id, '2027-02-01', 85)])).toMatchObject({ kind: 'ok', pct: 50, bar: 50, reached: false });
    expect(resultProgress(g, [m(g.id, '2027-02-01', 92)])).toMatchObject({ pct: -20, bar: 0 });   // recul conservé, barre bornée
    expect(resultProgress(g, [m(g.id, '2027-02-01', 78)])).toMatchObject({ pct: 120, bar: 100, reached: true }); // dépassement conservé
    expect(gapText(g, [m(g.id, '2027-02-01', 78)])).toBe('Cible dépassée de 2 kg.');
    expect(gapText(g, [m(g.id, '2027-02-01', 85)])).toBe('Il manque 5 kg pour atteindre la cible.');
  });

  it('valeurs initiale et cible identiques : configuration à corriger ; valeurs manquantes : incomplet', () => {
    expect(resultProgress(smart({ initial: 10, target: 10 }), [])).toEqual({ kind: 'config' });
    expect(resultProgress(smart({ target: null }), [])).toEqual({ kind: 'incomplete' });
  });

  it('valeur actuelle = mesure la plus récente par date (saisie tardive comprise), sinon valeur initiale', () => {
    const g = smart({ initial: 5 });
    expect(currentValue(g, [])).toBe(5);
    expect(currentValue(g, [m(g.id, '2027-03-01', 30), m(g.id, '2027-02-01', 20)])).toBe(30);
  });

  it('formats et saisie à la française', () => {
    expect(parseNumber('1 250,5')).toBe(1250.5);
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('abc')).toBeNull();
    expect(fmtValue(600000, { unit: 'fcfa', unitLabel: '' })).toMatch(/^600\s000 FCFA$/);
    expect(fmtValue(12.5, { unit: 'percent', unitLabel: '' })).toMatch(/^12,5 %$/);
    expect(fmtValue(3, { unit: 'currency', unitLabel: 'EUR' })).toBe('3 EUR');
    expect(fmtValue(3, { unit: 'custom', unitLabel: 'séances' })).toBe('3 séances');
  });
});

describe('Progression des actions', () => {
  it('sans tâche : « Non calculable », pas 0 %', () => {
    const g = smart();
    expect(actionProgress(g, [], [], TODAY)).toEqual({ kind: 'none' });
  });

  it('exclut annulées, corbeille et occurrences récurrentes futures ; garde les terminées archivées', async () => {
    const g = await G.createGoal(smart());
    const l = await G.createGoalList(g.id, 'Plan');
    const base = await A.createTask('Base', { listId: l.id });
    const cancelled = await A.createTask('Annulée', { listId: l.id });
    await A.setStatus(cancelled.id, 'cancelled');
    const trashed = await A.createTask('Corbeille', { listId: l.id });
    await A.trashTask(trashed.id);
    const archivedDone = await A.createTask('Faite puis archivée', { listId: l.id });
    await A.completeTask(archivedDone.id, TODAY);
    await A.updateTask(archivedDone.id, { status: 'archived' });
    const weekly = await A.createTask('Bilan hebdo', { listId: l.id });
    const wt = (await db.tasks.get(weekly.id))!;
    await A.setRecurrence(wt, { kind: 'weekly', interval: 1, unit: 'week' }, TODAY);
    await A.completeTask(weekly.id, TODAY);                       // crée l'occurrence suivante (dans 7 jours)

    const tasks = await db.tasks.toArray();
    const el = eligibleTasks(tasks, new Set([l.id]), TODAY);
    expect(el.map((t) => t.title).sort()).toEqual(['Base', 'Bilan hebdo', 'Faite puis archivée']);
    expect(el.filter((t) => t.title === 'Bilan hebdo')).toHaveLength(1); // seule l'occurrence terminée compte
    const p = actionProgress((await db.goals.get(g.id))!, await db.lists.toArray(), tasks, TODAY);
    expect(p).toMatchObject({ done: 2, total: 3 });
    // Une fois la date de l'occurrence suivante arrivée, elle devient éligible
    expect(eligibleTasks(tasks, new Set([l.id]), '2027-03-17')).toHaveLength(4);
    void base;
  });
});

describe('Création guidée, états et clôture', () => {
  it('complétude SMART vérifiée champ par champ, brouillon possible', async () => {
    const draft = await G.createGoal({ title: 'Courir un semi-marathon' });
    expect(draft.state).toBe('draft');
    const c = smartCheck(draft);
    expect(c.complete).toBe(false);
    expect(c.ok.S).toBe(false);
    expect(c.missing.M).toContain('valeur cible');
    expect(smartCheck(smart()).complete).toBe(true);
    expect(smartCheck(smart({ initial: 5, target: 5 })).ok.M).toBe(false);
    expect(smartCheck(smart({ deadline: '2026-12-01' })).missing.T).toContain('date limite postérieure au début');
    expect(smartCheck(smart({ unit: 'currency', unitLabel: '' })).missing.M).toContain('devise');
  });

  it('échéance dépassée = information dérivée, l’objectif reste actif', () => {
    const g = smart({ deadline: '2027-03-01' });
    expect(isOverdue(g, TODAY)).toBe(true);
    expect(g.state).toBe('active');
    expect(isOverdue({ ...g, state: 'achieved' }, TODAY)).toBe(false);
  });

  it('terminer toutes les tâches ne clôture pas l’objectif ; la clôture avec bilan conserve listes, tâches et mesures', async () => {
    const g = await G.createGoal(smart());
    const l = await G.createGoalList(g.id, 'Plan');
    const t = await A.createTask('Seule action', { listId: l.id });
    await A.completeTask(t.id, TODAY);
    expect((await db.goals.get(g.id))!.state).toBe('active');
    await G.addMeasure(g.id, 600000, TODAY);
    await G.closeGoal(g.id, 'achieved', { result: '600 000 FCFA', gap: 'Cible atteinte exactement.', difficulties: '', lessons: 'Automatiser', knowledge: 'Se payer en premier' }, TODAY);
    const closed = (await db.goals.get(g.id))!;
    expect(closed).toMatchObject({ state: 'achieved', achievedAt: TODAY, closedAt: TODAY });
    expect(closed.review?.lessons).toBe('Automatiser');
    expect(await db.lists.get(l.id)).toBeTruthy();
    expect(await db.tasks.get(t.id)).toBeTruthy();
    expect(await db.measures.count()).toBe(1);
  });

  it('archiver conserve l’historique ; désarchiver rétablit l’état précédent ; rouvrir garde le bilan', async () => {
    const g = await G.createGoal(smart());
    await G.addMeasure(g.id, 10, TODAY);
    await G.closeGoal(g.id, 'abandoned', { result: '', gap: '', difficulties: 'Revenus irréguliers', lessons: '', knowledge: '' }, TODAY);
    await G.setGoalState(g.id, 'archived', TODAY);
    expect((await db.goals.get(g.id))!).toMatchObject({ state: 'archived', archivedFrom: 'abandoned' });
    expect(await db.measures.count()).toBe(1);
    await G.unarchiveGoal(g.id);
    expect((await db.goals.get(g.id))!.state).toBe('abandoned');
    await G.setGoalState(g.id, 'active', TODAY);
    const reopened = (await db.goals.get(g.id))!;
    expect(reopened).toMatchObject({ state: 'active', closedAt: null });
    expect(reopened.review?.difficulties).toBe('Revenus irréguliers');
  });

  it('supprimer un objectif libère ses listes sans toucher aux tâches', async () => {
    const g = await G.createGoal(smart());
    const l = await G.createGoalList(g.id, 'Plan');
    await A.createTask('Action', { listId: l.id });
    await G.addMeasure(g.id, 1, TODAY);
    await G.deleteGoal(g.id);
    expect(await db.goals.count()).toBe(0);
    expect(await db.measures.count()).toBe(0);
    expect((await db.lists.get(l.id))!.goalId).toBeNull();
    expect(await db.tasks.count()).toBe(1);
  });

  it('dupliquer une liste ne la rattache pas à l’objectif (pas de double comptage)', async () => {
    const g = await G.createGoal(smart());
    const l = await G.createGoalList(g.id, 'Plan');
    await A.createTask('Action', { listId: l.id });
    const copy = await A.duplicateList(l.id);
    expect(copy!.goalId).toBeNull();
  });
});

describe('Intégrations', () => {
  it('recherche : objectifs trouvés sans accents, listes indiquant leur objectif', async () => {
    const g = await G.createGoal(smart());
    await G.createGoalList(g.id, 'Plan budget');
    const data = { tasks: [], notes: [], lists: await db.lists.toArray(), goals: await db.goals.toArray() };
    const hits = search('epargne', data, false);
    expect(hits.find((h) => h.kind === 'goal')?.id).toBe(g.id);
    expect(search('plan budget', data, false)[0].origin).toContain('Épargne de précaution');
  });

  it('suggestions de Ma journée : tâches d’objectifs proches de leur échéance', async () => {
    const g = await G.createGoal(smart({ deadline: '2027-03-15' }));
    const l = await G.createGoalList(g.id, 'Plan');
    const t = await A.createTask('Ouvrir un compte épargne', { listId: l.id });
    await db.tasks.update(t.id, { createdAt: '2027-01-01T00:00:00Z' });
    const lists = await db.lists.toArray();
    const byList = goalDeadlineByList(await db.goals.toArray(), lists, TODAY);
    const s = suggestions(await db.tasks.toArray(), [], TODAY, new Set(lists.map((x) => x.id)), byList);
    expect(s.find((x) => x.kind === 'goal')?.tasks.map((x) => x.id)).toEqual([t.id]);
    expect(goalDeadlineByList(await db.goals.toArray(), lists, '2027-01-01').size).toBe(0); // trop loin
  });

  it('notifications : échéance d’objectif proche et cible atteinte à valider', () => {
    const g = smart({ deadline: '2027-03-12' });
    const settings = { ...DEFAULT_SETTINGS };
    const out = computeNotifications([], [], new Set(), settings, new Date('2027-03-10T09:00:00Z'), TODAY, '09:00', [], [g], [m(g.id, TODAY, 600000)]);
    expect(out.map((x) => x.summary)).toEqual(["Cible atteinte : tu peux valider l'objectif"]); // un objectif = une notification
    const near = computeNotifications([], [], new Set(), settings, new Date('2027-03-10T09:00:00Z'), TODAY, '09:00', [], [g], []);
    expect(near.map((x) => x.summary)).toEqual(['Échéance dans 2 jours']);
    const off = computeNotifications([], [], new Set(), { ...settings, notify: { ...settings.notify, goals: false } }, new Date(), TODAY, '09:00', [], [g], []);
    expect(off.some((x) => x.kind === 'goal')).toBe(false);
  });

  it('sauvegarde : objectifs, mesures et rattachements restaurés ; anciennes sauvegardes acceptées', async () => {
    const g = await G.createGoal(smart());
    const l = await G.createGoalList(g.id, 'Plan');
    await G.addMeasure(g.id, 42, TODAY, 'ok');
    const backup = parseBackup(JSON.stringify(await buildBackup()));
    await db.goals.clear(); await db.measures.clear();
    await restoreBackup(backup);
    expect((await db.goals.get(g.id))!.title).toBe('Épargne de précaution');
    expect((await db.measures.toArray())[0]).toMatchObject({ value: 42, comment: 'ok' });
    expect((await db.lists.get(l.id))!.goalId).toBe(g.id);
    const old = { ...backup, data: { ...backup.data } } as Record<string, unknown> & { data: Record<string, unknown> };
    delete old.data.goals; delete old.data.measures;
    await restoreBackup(old as never);
    expect(await db.goals.count()).toBe(0);
  });
});

describe('Modification des critères', () => {
  it('ne réécrit que les champs SMART (état et listes modifiés entre-temps conservés)', async () => {
    const g = await G.createGoal(smart());
    const snapshot = (await db.goals.get(g.id))!;            // fiche ouverte dans l'assistant
    const l = await G.createGoalList(g.id, 'Plan');           // pendant ce temps : liste ajoutée, objectif en pause
    await G.setGoalState(g.id, 'paused', TODAY);
    const { title, target } = { ...snapshot, title: 'Épargne (révisée)', target: 900000 };
    await G.updateGoal(g.id, { title, target });
    const after = (await db.goals.get(g.id))!;
    expect(after).toMatchObject({ title: 'Épargne (révisée)', target: 900000, state: 'paused', listOrder: [l.id] });
  });
});

describe('Images de visualisation', () => {
  const img = (name = 'vue.jpg', type = 'image/jpeg') => Object.assign(new Blob([new Uint8Array([1, 2, 3])], { type }), { name });
  it('la première image devient le fond ; cadrage, retrait du fond, suppression ; limite de 8', async () => {
    const g = await G.createGoal(smart());
    const r = await G.addGoalImages(g.id, [img('a.jpg'), img('b.png', 'image/png')]);
    expect(r).toEqual({ added: 2, skipped: 0 });
    let s = (await db.goals.get(g.id))!;
    expect(s.images).toHaveLength(2);
    expect(s.coverId).toBe(s.images![0]);
    expect((await db.files.get(s.images![1]))).toMatchObject({ goalId: g.id, noteId: '', taskId: '', type: 'image/png' });
    await G.setGoalCover(g.id, s.images![1], 130);
    s = (await db.goals.get(g.id))!;
    expect(s).toMatchObject({ coverId: s.images![1], coverY: 100 });
    await G.removeGoalImage(g.id, s.images![1]);
    s = (await db.goals.get(g.id))!;
    expect(s.images).toHaveLength(1);
    expect(s.coverId).toBeNull();
    expect(await db.files.count()).toBe(1);
    await expect(G.addGoalImages(g.id, [img('doc.pdf', 'application/pdf')])).rejects.toThrow(/n'est pas une image/);
    const r2 = await G.addGoalImages(g.id, Array.from({ length: 9 }, (_, i) => img(`${i}.jpg`)));
    expect(r2).toEqual({ added: 7, skipped: 2 });
    await expect(G.addGoalImages(g.id, [img()])).rejects.toThrow(/8 images au maximum/);
  });
  it('supprimer l’objectif supprime ses images ; la sauvegarde les conserve', async () => {
    const g = await G.createGoal(smart());
    await G.addGoalImages(g.id, [img()]);
    const b = parseBackup(JSON.stringify(await buildBackup()));
    await restoreBackup(b);
    const s = (await db.goals.get(g.id))!;
    expect((await db.files.get(s.coverId!))).toMatchObject({ goalId: g.id, type: 'image/jpeg' });
    await G.deleteGoal(g.id);
    expect(await db.files.count()).toBe(0);
  });
});
