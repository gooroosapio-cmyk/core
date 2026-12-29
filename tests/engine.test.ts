import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTestDb, type BykDB } from '../src/data/db';
import * as A from '../src/data/actions';
import { buildBackup, mapV1, parseBackup, restoreBackup } from '../src/data/backup';
import { SYSTEM_LIST_ID } from '../src/data/types';
import { addDays, dayOf, periodOf, zonedToUtc, nextMonday } from '../src/domain/dates';
import { describeRecurrence, nextDue } from '../src/domain/recurrence';
import { arbitrationCandidates, filterSmart, groupPlanned, myDayEntries, parseTags, search, sortTasks, suggestions } from '../src/domain/views';

(globalThis as Record<string, unknown>).__APP_VERSION__ = 'test';

let db: BykDB;
let n = 0;
const D = '2026-12-11';
beforeEach(async () => { db = useTestDb(`t${n++}`); await db.open(); });

const all = () => db.tasks.toArray();
const live = async () => new Set((await db.lists.toArray()).filter((l) => !l.archived).map((l) => l.id));

describe('Test A — parcours quotidien', () => {
  it('une tâche créée dans Ma journée appartient à Tâches et reste cohérente dans toutes les vues', async () => {
    const t = await A.createTask('Lire le chapitre 3 #lecture', { myDay: D });
    expect(t.listId).toBe(SYSTEM_LIST_ID);
    expect(t.title).toBe('Lire le chapitre 3');
    expect(t.tags).toEqual(['lecture']);
    expect(myDayEntries(await db.days.toArray(), D).map((e) => e.taskId)).toEqual([t.id]);

    await A.toggleImportant(t);
    const ids = await live();
    expect(filterSmart('important', await all(), SYSTEM_LIST_ID, ids).map((x) => x.id)).toEqual([t.id]);
    expect(filterSmart('tasks', await all(), SYSTEM_LIST_ID, ids)).toHaveLength(1);

    await A.completeTask(t.id, D);
    const tasks = await all();
    expect(tasks).toHaveLength(1);
    expect(tasks[0].status).toBe('done');
    expect(filterSmart('completed', tasks, SYSTEM_LIST_ID, ids)).toHaveLength(1);
    expect(filterSmart('planned', tasks, SYSTEM_LIST_ID, ids)).toHaveLength(0);
    // Reste dans la sélection du jour (section « terminées »), sans copie.
    expect(myDayEntries(await db.days.toArray(), D)).toHaveLength(1);

    await A.reopenTask(t.id);
    expect((await db.tasks.get(t.id))!.status).toBe('todo');
  });

  it('retirer de Ma journée ne supprime pas la tâche et ne touche pas son échéance', async () => {
    const t = await A.createTask('Appeler la banque', { myDay: D, dueDate: '2026-12-15' });
    await A.removeFromMyDay(t.id, D);
    expect(myDayEntries(await db.days.toArray(), D)).toHaveLength(0);
    const after = (await db.tasks.get(t.id))!;
    expect(after.deletedAt).toBeNull();
    expect(after.dueDate).toBe('2026-12-15');
  });
});

describe('Test B — report et arbitrage', () => {
  it('reporter crée une sélection pour le lendemain, sans doublon, échéance conservée', async () => {
    const t = await A.createTask('Rédiger le plan', { myDay: D, dueDate: D });
    expect(arbitrationCandidates(await all(), await db.days.toArray(), D).map((x) => x.id)).toEqual([t.id]);
    const tomorrow = addDays(D, 1);
    await A.arbitrate(D, [t.id], { kind: 'report', to: tomorrow, moveDue: false }, D);
    const tasks = await all();
    expect(tasks).toHaveLength(1);
    expect(tasks[0].dueDate).toBe(D);
    expect(tasks[0].postpones).toHaveLength(1);
    expect(myDayEntries(await db.days.toArray(), tomorrow).map((e) => e.taskId)).toEqual([t.id]);
    expect(arbitrationCandidates(tasks, await db.days.toArray(), D)).toHaveLength(0);
    expect(await db.arbitrations.get(D)).toBeTruthy();
    // Reporter deux fois vers la même journée ne duplique pas la sélection.
    await A.addToMyDay([t.id], tomorrow);
    expect(myDayEntries(await db.days.toArray(), tomorrow)).toHaveLength(1);
  });

  it("déplacer l'échéance n'arrive que sur demande explicite", async () => {
    const t = await A.createTask('Envoyer le devis', { myDay: D, dueDate: D });
    await A.arbitrate(D, [t.id], { kind: 'report', to: '2026-12-20', moveDue: true }, D);
    expect((await db.tasks.get(t.id))!.dueDate).toBe('2026-12-20');
  });

  it("sans décision, l'arbitrage reste en attente ; retirer et annuler sont tracés", async () => {
    const a = await A.createTask('A', { myDay: D });
    const b = await A.createTask('B', { myDay: D });
    await A.arbitrate(D, [a.id], { kind: 'remove' }, D);
    expect(await db.arbitrations.get(D)).toBeUndefined();
    expect(arbitrationCandidates(await all(), await db.days.toArray(), D).map((x) => x.id)).toEqual([b.id]);
    await A.arbitrate(D, [b.id], { kind: 'cancel' }, D);
    expect((await db.tasks.get(b.id))!.status).toBe('cancelled');
    expect((await db.tasks.get(a.id))!.status).toBe('todo');
    expect(await db.arbitrations.get(D)).toBeTruthy();
  });
});

describe('Test H — récurrences', () => {
  it('une seule occurrence suivante, même après double validation', async () => {
    const t = await A.createTask('Sport', { dueDate: D });
    await A.setRecurrence(t, { kind: 'daily', interval: 1, unit: 'day' }, D);
    await A.setSteps(t.id, [{ id: 's1', title: 'Échauffement', done: true }]);
    await A.updateTask(t.id, { result: '5 km' });
    await Promise.all([A.completeTask(t.id, D), A.completeTask(t.id, D)]);
    await A.reopenTask(t.id);
    await A.completeTask(t.id, D);
    const tasks = await all();
    expect(tasks).toHaveLength(2);
    const next = tasks.find((x) => x.id !== t.id)!;
    expect(next.dueDate).toBe(addDays(D, 1));
    expect(next.status).toBe('todo');
    expect(next.steps.map((s) => [s.title, s.done])).toEqual([['Échauffement', false]]);
    expect(next.result).toBe('');
    // Clore la suivante crée la suivante, toujours une seule.
    await A.completeTask(next.id, D);
    await A.completeTask(next.id, D);
    expect(await all()).toHaveLength(3);
  });

  it('règles de récurrence', () => {
    expect(nextDue({ kind: 'weekdays', interval: 1, unit: 'day' }, '2026-12-11')).toBe('2026-12-14'); // vendredi → lundi
    expect(nextDue({ kind: 'monthly', interval: 1, unit: 'month' }, '2026-01-31')).toBe('2026-02-28');
    expect(nextDue({ kind: 'yearly', interval: 1, unit: 'year' }, '2028-02-29')).toBe('2029-02-28');
    expect(nextDue({ kind: 'custom', interval: 3, unit: 'week' }, '2026-12-11')).toBe('2027-01-01');
    expect(describeRecurrence({ kind: 'custom', interval: 2, unit: 'week' })).toBe('Toutes les 2 semaines');
    expect(describeRecurrence({ kind: 'custom', interval: 1, unit: 'month' })).toBe('Tous les mois');
  });
});

describe('Vues et suggestions', () => {
  it('Planifié regroupe par période ; les vues ne dupliquent rien', async () => {
    await A.createTask('Retard', { dueDate: addDays(D, -2) });
    await A.createTask('Jour', { dueDate: D });
    await A.createTask('Demain', { dueDate: addDays(D, 1) });
    await A.createTask('Semaine', { dueDate: addDays(D, 5) });
    await A.createTask('Plus tard', { dueDate: addDays(D, 40) });
    await A.createTask('Sans date');
    const planned = filterSmart('planned', await all(), SYSTEM_LIST_ID, await live());
    expect(groupPlanned(planned, D).map((g) => [g.period, g.tasks.length])).toEqual([['overdue', 1], ['today', 1], ['tomorrow', 1], ['week', 1], ['later', 1]]);
    expect(periodOf(addDays(D, 7), D)).toBe('week');
  });

  it('suggestions déterministes, sans tâche déjà sélectionnée ni terminée', async () => {
    const y = await A.createTask('Hier', { myDay: addDays(D, -1) });
    const late = await A.createTask('En retard', { dueDate: addDays(D, -3) });
    const imp = await A.createTask('Important', { important: true });
    const done = await A.createTask('Fini', { important: true });
    await A.completeTask(done.id, D);
    const inDay = await A.createTask('Déjà là', { myDay: D, important: true });
    const s = suggestions(await all(), await db.days.toArray(), D, await live());
    const flat = s.flatMap((g) => g.tasks.map((t) => [g.kind, t.title]));
    expect(flat).toContainEqual(['yesterday', 'Hier']);
    expect(flat).toContainEqual(['overdue', 'En retard']);
    expect(flat).toContainEqual(['important', 'Important']);
    const ids = s.flatMap((g) => g.tasks.map((t) => t.id));
    expect(ids).not.toContain(done.id);
    expect(ids).not.toContain(inDay.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(y.id); expect(ids).toContain(late.id); expect(ids).toContain(imp.id);
  });

  it('le tri ne modifie pas les données', async () => {
    await A.createTask('banane'); await A.createTask('Abricot'); await A.createTask('cerise');
    const before = (await all()).map((t) => t.order);
    expect(sortTasks(await all(), 'alpha').map((t) => t.title)).toEqual(['Abricot', 'banane', 'cerise']);
    expect((await all()).map((t) => t.order)).toEqual(before);
  });
});

describe('Recherche', () => {
  it('insensible aux accents et à la casse, couvre étapes, notes et tâches terminées', async () => {
    const t = await A.createTask('Réviser la stratégie de trading');
    await A.setSteps(t.id, [A.newStep('Relire le journal')]);
    const n = await A.createNote(t.id);
    await A.updateNote(n.id, { body: 'Le RSI mesure la vitesse des mouvements de prix.' });
    await A.completeTask(t.id, D);
    const data = { tasks: await all(), notes: await db.notes.toArray(), lists: await db.lists.toArray() };
    expect(search('STRATEGIE', data, false).map((h) => h.kind)).toEqual(['task']);
    expect(search('journal', data, false).map((h) => h.kind)).toEqual(['step']);
    expect(search('rsi vitesse', data, false)[0]).toMatchObject({ kind: 'note', taskId: t.id });
    await A.trashTask(t.id);
    const data2 = { ...data, tasks: await all() };
    expect(search('stratégie', data2, false)).toHaveLength(0);
    expect(search('stratégie', data2, true)).toHaveLength(1);
  });

  it('parseTags', () => {
    expect(parseTags('Payer #Finance la facture #urgent')).toEqual({ title: 'Payer la facture', tags: ['finance', 'urgent'] });
  });
});

describe('Fuseau horaire', () => {
  it('journées et rappels dans le fuseau configuré', () => {
    expect(dayOf('2026-12-11T23:30:00Z', 'Africa/Abidjan')).toBe('2026-12-11');
    expect(dayOf('2026-12-11T23:30:00Z', 'Europe/Paris')).toBe('2026-12-12');
    expect(zonedToUtc('2026-12-11', '09:00', 'Africa/Abidjan')).toBe('2026-12-11T09:00:00.000Z');
    expect(zonedToUtc('2026-07-01', '09:00', 'Europe/Paris')).toBe('2026-07-01T07:00:00.000Z');
    expect(nextMonday('2026-12-11')).toBe('2026-12-14');
    expect(nextMonday('2026-12-14')).toBe('2026-12-21');
  });
});

describe('Corbeille, listes, sauvegarde', () => {
  it('supprimer une liste met ses tâches en corbeille ; restauration dans Tâches', async () => {
    const l = await A.createList('Trading');
    const t = await A.createTask('Analyser EURUSD', { listId: l.id });
    await A.deleteList(l.id);
    expect((await db.tasks.get(t.id))!.deletedAt).not.toBeNull();
    await A.restoreTask(t.id);
    expect((await db.tasks.get(t.id))!.listId).toBe(SYSTEM_LIST_ID);
  });

  it('supprimer un groupe garde ses listes', async () => {
    const g = await A.createGroup('Finances');
    const l = await A.createList('Budget', g.id);
    await A.deleteGroup(g.id);
    expect((await db.lists.get(l.id))!.groupId).toBeNull();
  });

  it("déplacer une tâche conserve son identité et ses notes", async () => {
    const l = await A.createList('Projet');
    const t = await A.createTask('Tâche');
    const n = await A.createNote(t.id);
    await A.moveTask(t.id, l.id);
    expect((await db.tasks.get(t.id))!.listId).toBe(l.id);
    expect((await db.notes.get(n.id))!.taskId).toBe(t.id);
  });

  it('suppression définitive : les notes ne partent que sur choix explicite', async () => {
    const t = await A.createTask('X');
    await A.createNote(t.id);
    await A.purgeTask(t.id, true);
    expect(await db.notes.count()).toBe(1);
  });

  it('export puis restauration complète', async () => {
    const t = await A.createTask('Garder', { myDay: D });
    await A.createNote(t.id);
    const b = parseBackup(JSON.stringify(await buildBackup()));
    await db.tasks.clear(); await db.notes.clear();
    await restoreBackup(b);
    expect(await db.tasks.count()).toBe(1);
    expect(await db.notes.count()).toBe(1);
    expect(await db.days.count()).toBe(1);
    expect(() => parseBackup('{"a":1}')).toThrow();
  });

  it('correspondance V1 → V2 (rejouable, sans les éléments supprimés)', () => {
    const tasks = mapV1({
      dbName: 'byakugan_local-decouverte', total: 3, byType: {},
      objects: [
        { id: 'a1', type: 'action', data: { title: 'Préparer le rapport', status: 'done', dueDate: '2026-12-01', impact: 'high' }, deleted: false, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-02T10:00:00Z' },
        { id: 't1', type: 'thought', data: { text: 'Idée : carnet\nsuite' }, deleted: false, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' },
        { id: 'x', type: 'action', data: { title: 'Supprimée' }, deleted: true, createdAt: '', updatedAt: '' },
      ],
    }, 'v1-import');
    expect(tasks.map((t) => [t.id, t.title, t.status, t.important])).toEqual([['v1-a1', 'Préparer le rapport', 'done', true], ['v1-t1', 'Idée : carnet', 'todo', false]]);
  });
});

describe("Arbitrage proposé", () => {
  it("le soir à l'heure choisie, puis en attente le lendemain", async () => {
    const { arbitrationDue } = await import('../src/domain/views');
    const t = await A.createTask('Lire', { myDay: D });
    const tasks = await all(); const days = await db.days.toArray();
    expect(arbitrationDue(tasks, days, new Set(), D, '20:59', '21:00')).toBeNull();
    expect(arbitrationDue(tasks, days, new Set(), D, '21:00', '21:00')).toMatchObject({ date: D, reason: 'tonight', count: 1 });
    expect(arbitrationDue(tasks, days, new Set(), addDays(D, 1), '08:00', '21:00')).toMatchObject({ date: D, reason: 'pending' });
    await A.arbitrate(D, [t.id], { kind: 'report', to: addDays(D, 1), moveDue: false }, addDays(D, 1));
    const closed = new Set((await db.arbitrations.toArray()).map((a) => a.date));
    expect(arbitrationDue(await all(), await db.days.toArray(), closed, addDays(D, 1), '08:00', '21:00')).toBeNull();
  });
});

describe('Saisie rapide sans perte', () => {
  it('deux ajouts d’étapes et de tags simultanés sont tous conservés', async () => {
    const t = await A.createTask('Budget');
    await Promise.all([
      A.editSteps(t.id, (s) => [...s, A.newStep('Relevés')]),
      A.editSteps(t.id, (s) => [...s, A.newStep('Tableau')]),
      A.editTags(t.id, (g) => [...g, 'finance']),
      A.editTags(t.id, (g) => [...g, 'mois']),
    ]);
    const saved = (await db.tasks.get(t.id))!;
    expect(saved.steps.map((s) => s.title).sort()).toEqual(['Relevés', 'Tableau']);
    expect(saved.tags.sort()).toEqual(['finance', 'mois']);
  });
});

describe('Notifications internes', () => {
  it('rappel échu, échéance du jour et retard, selon les réglages', async () => {
    const { computeNotifications } = await import('../src/domain/notifications');
    const { DEFAULT_SETTINGS } = await import('../src/data/types');
    const D = '2026-12-11';
    const a = await A.createTask('Rappel');
    await A.setReminder(a.id, D, '08:00', 'Africa/Abidjan');
    const b = await A.createTask('Due', { dueDate: D });
    const c = await A.createTask('Late', { dueDate: addDays(D, -2) });
    const tasks = await db.tasks.toArray();
    const now = new Date('2026-12-11T10:00:00Z');
    const list = computeNotifications(tasks, [], new Set(), DEFAULT_SETTINGS, now, D, '10:00');
    expect(list.find((x) => x.taskId === a.id)?.summary).toBe('Rappel il y a 2 h');
    expect(list.find((x) => x.taskId === b.id)?.summary).toBe("À faire aujourd'hui");
    expect(list.find((x) => x.taskId === c.id)?.summary).toBe('En retard de 2 jours · prévue le 9 déc.');
    const off = computeNotifications(tasks, [], new Set(), { ...DEFAULT_SETTINGS, notify: { reminders: false, due: false, arbitration: false, reviews: false, goals: false, renewals: false } }, now, D, '10:00');
    expect(off).toHaveLength(0);
  });
});

describe('Vues « En retard » et « Récurrentes » (2.4)', () => {
  it('regroupe sans copie les tâches en retard et les tâches récurrentes', async () => {
    const late = await A.createTask('Facture en retard', { dueDate: addDays(D, -2) });
    const ok = await A.createTask('Échéance demain', { dueDate: addDays(D, 1) });
    const rec = await A.createTask('Sport', {});
    await A.setRecurrence(rec, { kind: 'daily', interval: 1, unit: 'day' }, D);
    const ids = await live();
    expect(filterSmart('overdue', await all(), SYSTEM_LIST_ID, ids, D).map((x) => x.id)).toEqual([late.id]);
    // sans date de référence, rien n'est considéré en retard
    expect(filterSmart('overdue', await all(), SYSTEM_LIST_ID, ids)).toHaveLength(0);
    expect(filterSmart('recurring', await all(), SYSTEM_LIST_ID, ids).map((x) => x.id)).toEqual([rec.id]);
    await A.completeTask(late.id, D);
    expect(filterSmart('overdue', await all(), SYSTEM_LIST_ID, ids, D)).toHaveLength(0);
    expect(await db.tasks.count()).toBeGreaterThanOrEqual(3);
    expect(ok.id).toBeTruthy();
  });
});
