import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTestDb, type BykDB } from '../src/data/db';
import * as A from '../src/data/actions';
import * as T from '../src/data/tracker';
import { buildBackup, restoreBackup } from '../src/data/backup';
import { addDays, weekday } from '../src/domain/dates';
import { dayState, habitScheduled, logMap, scheduleText, streak, successRate, trackItems, weekGrid } from '../src/domain/tracker';
import { dayTasks } from '../src/ui/Planner';

(globalThis as Record<string, unknown>).__APP_VERSION__ = 'test';

let db: BykDB;
let n = 0;
const D = '2026-12-11'; // vendredi
beforeEach(async () => { db = useTestDb(`trk${n++}`); await db.open(); });
const live = async () => new Set((await db.lists.toArray()).filter((l) => !l.archived).map((l) => l.id));
const items = async (today = D) => trackItems(await db.habits.toArray(), await db.tasks.toArray(), await live(), today);
const logs = async () => logMap(await db.trackLogs.toArray());

describe('Tracker — jours programmés', () => {
  it('un jour non programmé est neutre, jamais « non effectué »', async () => {
    const h = await T.createHabit({ ...T.blankHabit(addDays(D, -14)), title: 'Sport', schedule: { kind: 'days', days: [1, 3, 5] } });
    expect(scheduleText(h.schedule)).toBe('Lundi, mercredi, vendredi');
    const [it] = await items();
    const L = await logs();
    const tuesday = addDays(D, -3);
    expect(weekday(tuesday)).toBe(2);
    expect(dayState(it, tuesday, D, L)).toBe('off');
    expect(dayState(it, addDays(D, -2), D, L)).toBe('missed'); // mercredi passé, non pointé
    expect(dayState(it, D, D, L)).toBe('pending');            // aujourd'hui : à faire, pas « non fait »
    expect(dayState(it, addDays(D, 3), D, L)).toBe('future');
    expect(dayState(it, addDays(D, -20), D, L)).toBe('off');  // avant le début
  });

  it('oui/non, mesure partielle, série et taux de réussite', async () => {
    const h = await T.createHabit({ ...T.blankHabit(addDays(D, -6)), title: 'Lire', kind: 'measure' });
    let [it] = await items();
    for (let i = 6; i >= 1; i--) await T.markDay(it, addDays(D, -i), i === 3 ? 40 : 100, D);
    [it] = await items();
    let L = await logs();
    expect(dayState(it, addDays(D, -3), D, L)).toBe('partial');
    expect(streak(it, D, L)).toBe(6); // aujourd'hui non pointé ne casse pas la série
    expect(Math.round(successRate(it, D, L)!)).toBe(90);
    await T.markDay(it, addDays(D, -1), 0, D);
    L = await logs();
    expect(dayState(it, addDays(D, -1), D, L)).toBe('missed');
    expect(streak(it, D, L)).toBe(0);
    await T.clearDay(it, addDays(D, -1));
    expect(dayState(it, addDays(D, -1), D, await logs())).toBe('missed'); // passé et non pointé
    expect(habitScheduled({ schedule: { kind: 'every', n: 3 }, start: D }, addDays(D, 3))).toBe(true);
    expect(habitScheduled({ schedule: { kind: 'every', n: 3 }, start: D }, addDays(D, 4))).toBe(false);
    await T.deleteHabit(h.id);
    expect(await db.trackLogs.count()).toBe(0);
  });

  it('une tâche récurrente apparaît dans le tracker ; la pointer termine l’occurrence du jour', async () => {
    const t = await A.createTask('Méditer', { dueDate: D });
    await A.setRecurrence((await db.tasks.get(t.id))!, { kind: 'daily', interval: 1, unit: 'day' }, D);
    let [it] = await items();
    expect(it.source).toBe('series');
    expect(dayState(it, D, D, await logs())).toBe('pending');
    expect(dayState(it, addDays(D, -1), D, await logs())).toBe('off'); // avant la première échéance
    await T.markDay(it, D, 100, D);
    expect((await db.tasks.get(t.id))!.status).toBe('done');
    [it] = await items();
    expect(dayState(it, D, D, await logs())).toBe('done');
    expect(await db.tasks.where('seriesId').equals(it.seriesId!).filter((x) => x.status === 'todo').count()).toBe(1);
    // annuler : l'occurrence est rouverte et l'occurrence suivante intacte disparaît
    await T.clearDay(it, D);
    expect((await db.tasks.get(t.id))!.status).toBe('todo');
    expect(await db.tasks.filter((x) => x.status === 'todo' && !x.deletedAt).count()).toBe(1);
    // mesure partielle : l'occurrence est terminée, le % est conservé
    [it] = await items();
    await T.setTrackKind(it, 'measure');
    [it] = await items();
    expect(it.kind).toBe('measure');
    await T.markDay(it, D, 60, D);
    [it] = await items();
    expect(dayState(it, D, D, await logs())).toBe('partial');
  });

  it('grille : la dernière semaine contient aujourd’hui, du lundi au dimanche', () => {
    const g = weekGrid(D, 4);
    expect(g).toHaveLength(4);
    expect(weekday(g[3][0])).toBe(1);
    expect(g[3]).toContain(D);
  });

  it('sauvegarde : habitudes et pointages', async () => {
    const h = await T.createHabit({ ...T.blankHabit(D), title: 'Eau' });
    const [it] = await items();
    await T.markDay(it, D, 100, D);
    const b = await buildBackup();
    await db.habits.clear(); await db.trackLogs.clear();
    await restoreBackup(JSON.parse(JSON.stringify(b)));
    expect((await db.habits.get(h.id))!.title).toBe('Eau');
    expect(await db.trackLogs.count()).toBe(1);
  });
});

describe('Planner', () => {
  it('tâches du jour : Ma journée et échéance ; l’horaire est porté par l’occurrence suivante', async () => {
    const a = await A.createTask('Réunion', { myDay: D });
    await A.updateTask(a.id, { startTime: '10:40', durationMin: 60 });
    const b = await A.createTask('Sport', { dueDate: D });
    await A.updateTask(b.id, { startTime: '11:59', durationMin: 60 });
    await A.setRecurrence((await db.tasks.get(b.id))!, { kind: 'daily', interval: 1, unit: 'day' }, D);
    await A.createTask('Sans horaire', { dueDate: addDays(D, 1) });
    const list = dayTasks(await db.tasks.toArray(), await db.days.toArray(), D);
    expect(list.map((t) => t.title).sort()).toEqual(['Réunion', 'Sport']);
    await A.completeTask(b.id, D);
    const next = (await db.tasks.toArray()).find((t) => t.title === 'Sport' && t.status === 'todo')!;
    expect(next.dueDate).toBe(addDays(D, 1));
    expect(next.startTime).toBe('11:59');
    expect(next.durationMin).toBe(60);
  });
});
