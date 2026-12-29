import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTestDb, type BykDB } from '../src/data/db';
import * as A from '../src/data/actions';
import * as T from '../src/data/tracker';
import { buildBackup, restoreBackup } from '../src/data/backup';
import { addDays, weekday } from '../src/domain/dates';
import { dayState, habitScheduled, logMap, scheduleText, streak, successRate, toSchedule, trackGroups, trackItems, weekGrid } from '../src/domain/tracker';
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

describe('3.20 : modifier une habitude née d’une tâche', () => {
  const daily = { kind: 'daily', interval: 1, unit: 'day' } as const;
  const make = async () => {
    const t = await A.createTask('Lire');
    await A.updateTask(t.id, { dueDate: D });
    await A.setRecurrence((await db.tasks.get(t.id))!, daily, D);
    return t.id;
  };
  const one = async (today = D) => (await items(today))[0];

  it('nom, icône, couleur et pointage : gardés par les occurrences suivantes, historique intact', async () => {
    await make();
    await T.markDay(await one(), D, 100, D);
    await T.updateSeries(await one(), { title: ' Lecture ', icon: '📖', tone: 'ciel', kind: 'measure' }, D);
    const D1 = addDays(D, 1);
    let it = await one(D1);
    expect([it.title, it.icon, it.tone, it.kind, it.scheduleText]).toEqual(['Lecture', '📖', 'ciel', 'measure', 'Tous les jours']);
    expect(dayState(it, D, D1, await logs())).toBe('done');
    await T.markDay(it, D1, 100, D1);
    it = await one(addDays(D, 2));
    expect([it.title, it.icon, it.tone, it.kind]).toEqual(['Lecture', '📖', 'ciel', 'measure']);
  });

  it('annuler le pointage après une modification : pas de doublon ouvert, réglages gardés', async () => {
    await make();
    await T.markDay(await one(), D, 100, D);
    await T.updateSeries(await one(), { title: 'Lecture', icon: '📖', tone: 'rose', kind: 'check' }, D);
    await T.clearDay(await one(), D);
    const open = (await db.tasks.toArray()).filter((t) => t.status === 'todo' && !t.deletedAt);
    expect(open.map((t) => [t.title, t.trackTone, t.dueDate])).toEqual([['Lecture', 'rose', D]]);
  });

  it('changer le rythme : échéance au prochain jour prévu ; rythme mensuel jamais touché sans le demander', async () => {
    const id = await make();
    const look = { title: 'Lire', icon: '', tone: 'lin', kind: 'check' as const };
    await T.updateSeries(await one(), { ...look, schedule: { kind: 'days', days: [1, 3] } }, D);
    expect((await db.tasks.get(id))!.dueDate).toBe(addDays(D, 3)); // lundi
    expect(toSchedule((await db.tasks.get(id))!.recurrence!)).toEqual({ kind: 'days', days: [1, 3] });
    await A.setRecurrence((await db.tasks.get(id))!, { kind: 'monthly', interval: 1, unit: 'month', mode: 'fixed' }, D);
    const before = (await db.tasks.get(id))!;
    expect(toSchedule(before.recurrence!)).toBeNull();
    await T.updateSeries(await one(addDays(D, 40)), look, D);
    const after = (await db.tasks.get(id))!;
    expect([after.recurrence, after.dueDate]).toEqual([before.recurrence, before.dueDate]);
  });

  it('nom vide ou aucun jour : refusé, rien ne change', async () => {
    const id = await make();
    const look = { icon: '', tone: 'lin', kind: 'check' as const };
    await expect(T.updateSeries(await one(), { ...look, title: ' ' }, D)).rejects.toThrow('nom');
    await expect(T.updateSeries(await one(), { ...look, title: 'X', schedule: { kind: 'days', days: [] } }, D)).rejects.toThrow('jour');
    expect((await db.tasks.get(id))!.title).toBe('Lire');
  });
});

describe('3.21 : favoris, couleurs et groupes', () => {
  const add = (title: string, tone: string, days?: number[]) => T.createHabit({ ...T.blankHabit(D), title, tone, ...(days ? { schedule: { kind: 'days' as const, days } } : {}) });
  const view = async (sort: 'rank' | 'tone') => trackGroups(await items(), D, sort).map((g) => `${g.label} : ${g.items.map((i) => i.title).join(', ')}`);

  it('favoris, du jour, libres ; ou favoris puis une couleur après l’autre', async () => {
    await add('Eau', 'ciel'); await add('Piano', 'rose', [1]); await add('Lire', 'sauge'); await add('Sport', 'ciel', [1]);
    expect(await view('rank')).toEqual(['Du jour : Lire, Eau', "Libres aujourd'hui : Piano, Sport"]);
    await T.setFavorite((await items()).find((i) => i.title === 'Sport')!, true);
    expect(await view('rank')).toEqual(['Favoris : Sport', 'Du jour : Lire, Eau', "Libres aujourd'hui : Piano"]);
    expect(await view('tone')).toEqual(['Favoris : Sport', 'Sauge : Lire', 'Rose : Piano', 'Ciel : Eau']);
    await T.markDay((await items()).find((i) => i.title === 'Lire')!, D, 100, D);
    expect((await view('rank'))[1]).toBe('Du jour : Lire, Eau'); // pointer ne déplace rien
    expect(trackGroups([], D, 'tone')).toEqual([]);
  });

  it('tâche répétée : l’étoile fait le favori, gardée par la suivante, et annuler un pointage ne crée pas de doublon', async () => {
    const t = await A.createTask('Loyer');
    await A.updateTask(t.id, { dueDate: D });
    await A.setRecurrence((await db.tasks.get(t.id))!, { kind: 'daily', interval: 1, unit: 'day' }, D);
    await A.toggleImportant((await db.tasks.get(t.id))!);
    expect((await items())[0].favorite).toBe(true);
    await T.markDay((await items())[0], D, 100, D);
    expect((await items())[0].favorite).toBe(true);
    await T.setFavorite((await items())[0], false);
    expect((await db.tasks.toArray()).every((x) => !x.important)).toBe(true);
    await T.clearDay((await items())[0], D);
    const open = (await db.tasks.toArray()).filter((x) => x.status === 'todo' && !x.deletedAt);
    expect(open.map((x) => [x.id, x.important])).toEqual([[t.id, false]]);
  });
});
