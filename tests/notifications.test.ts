import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import * as A from '../src/data/actions';
import { db } from '../src/data/db';
import { markSeen, patchNotifs, postponeTask, snooze } from '../src/data/notifs';
import { DEFAULT_SETTINGS, type Knowledge, type Settings, type Task } from '../src/data/types';
import { addDays, timeOf } from '../src/domain/dates';
import { computeNotifications, devicePushes, groupNotifications, headline, inQuietHours } from '../src/domain/notifications';
import { serverPushes, type PushData } from '../src/domain/serverPush';

const D = '2026-12-29', NOW = new Date('2026-12-29T10:00:00Z'), TZ = 'Africa/Abidjan';
const S: Settings = { ...DEFAULT_SETTINGS };
const task = (id: string, p: Partial<Task> = {}): Task => ({ id, title: id, listId: 'tasks', description: '', status: 'todo', important: false, dueDate: null, reminderAt: null, reminderSeenAt: null, recurrence: null, seriesId: null,
  steps: [], tags: [], expected: '', result: '', order: 1, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', completedAt: null, postpones: [], deletedAt: null, ...p });
const card = (id: string, next: string) => ({ id, title: id, archived: false, review: { enabled: true, j0: '2026-12-01', step: 0, next, retry: false, doneAt: null, cycle: 1 } }) as unknown as Knowledge;
const calc = (tasks: Task[], s: Settings = S, now = NOW, k: Knowledge[] = []) => { const day = now.toISOString().slice(0, 10); return computeNotifications(tasks, [], new Set(), s, now, day, timeOf(now, TZ), k); };
const one = (p: Partial<Task>, now = NOW) => calc([task('a', p)], S, now)[0];

describe('3.16 : une notification par objet, en français clair', () => {
  it('retard et rappel de la même tâche : une seule carte, le vieux rappel n’est plus cité', () => {
    const l = calc([task('XAUUSD', { dueDate: '2026-12-13', reminderAt: '2026-12-13T18:00:00Z' })]);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ key: 'task:XAUUSD', level: 'urgent', summary: 'En retard de 16 jours · prévue le 13 déc.' });
    expect(l[0].actions[0]).toBe('done');
  });

  it('phrases et niveaux des tâches', () => {
    expect(one({ dueDate: '2026-12-28' })).toMatchObject({ level: 'urgent', summary: 'En retard depuis hier' });
    expect(one({ dueDate: D })).toMatchObject({ level: 'today', summary: "À faire aujourd'hui" });
    expect(one({ reminderAt: '2026-12-29T18:00:00Z' })).toMatchObject({ level: 'today', summary: 'Rappel à 18 h' });
    expect(one({ reminderAt: '2026-12-29T18:30:00Z', dueDate: D }).summary).toBe("À faire aujourd'hui · rappel à 18 h 30");
    expect(one({ reminderAt: '2026-12-29T08:00:00Z' })).toMatchObject({ level: 'urgent', summary: 'Rappel il y a 2 h' });
    expect(one({ reminderAt: '2026-12-26T08:00:00Z' }).summary).toBe('Rappel du 26 déc. à 8 h');
    expect(one({ dueDate: '2025-12-29' }).summary).toBe('En retard de 365 jours · prévue le 29 déc. 2025');
    expect(one({ dueDate: '2027-01-05' })).toBeUndefined();
    for (const n of calc([task('a', { dueDate: '2026-12-01', reminderAt: '2026-12-29T09:59:40Z' })])) expect(n.summary).not.toMatch(/\d{4}-\d{2}|T\d{2}/);
  });

  it('heures dans le fuseau des réglages', () => {
    const l = computeNotifications([task('a', { reminderAt: '2026-12-29T17:00:00Z' })], [], new Set(), { ...S, timeZone: 'Europe/Paris' }, NOW, D, '11:00');
    expect(l[0].summary).toBe('Rappel à 18 h');
  });

  it('révisions : total et retard', () => {
    expect(calc([], S, NOW, [card('a', D)])[0]).toMatchObject({ key: `review:${D}`, level: 'today', summary: "1 fiche à réviser aujourd'hui" });
    expect(calc([], S, NOW, [card('a', D), card('b', D), card('c', '2026-12-20')])[0].summary).toBe('3 fiches, dont 1 en retard');
    expect(calc([], S, NOW, [card('a', '2026-12-20')])[0].summary).toBe('1 fiche à réviser, en retard');
  });
});

describe('3.16 : vu et plus tard', () => {
  const groups = (tasks: Task[], s: Settings, now = NOW) => groupNotifications(calc(tasks, s, now), s.notifState, now);
  const next = new Date('2026-12-30T10:00:00Z');
  const t = task('a', { dueDate: '2026-12-13' });

  it('vu : ne revient pas le lendemain, revient si l’échéance ou le rappel change', () => {
    const s = { ...S, notifState: { 'task:a': { seen: calc([t])[0].version } } };
    expect(groups([t], s).count).toBe(0);
    expect(groups([t], s, next)).toMatchObject({ count: 0, seen: [{ key: 'task:a' }] });
    expect(groups([{ ...t, dueDate: '2026-12-20' }], s).count).toBe(1);
    expect(groups([{ ...t, reminderAt: '2026-12-29T18:00:00Z' }], s).count).toBe(1);
  });

  it('vue le matin, une tâche revient à l’heure de son rappel', () => {
    const r = task('a', { dueDate: D, reminderAt: '2026-12-29T18:00:00Z' });
    const s = { ...S, notifState: { 'task:a': { seen: calc([r])[0].version } } };
    expect(groups([r], s).count).toBe(0);
    expect(groups([r], s, new Date('2026-12-29T18:01:00Z')).count).toBe(1);
  });

  it('compteur de la cloche = cartes « En retard » + « Aujourd’hui » non vues ; « Bientôt » n’y entre pas', () => {
    const g = groups([t, task('b', { dueDate: D }), task('c', { dueDate: D })], { ...S, notifState: { 'task:c': { seen: `${D}|` } } });
    expect([g.urgent.length, g.today.length, g.seen.length, g.count]).toEqual([1, 1, 1, 2]);
    expect(headline(g)).toBe('2 choses à voir, dont 1 en retard');
    expect(headline(groups([], S))).toBe('Tout est à jour');
  });

  it('reprise des anciens identifiants lus', () => {
    const r = '2026-12-13T18:00:00Z', both = task('a', { dueDate: '2026-12-13', reminderAt: r });
    const seen = (ids: string[], x = both, now = NOW) => groups([x], { ...S, seenNotifications: ids }, now).count === 0;
    expect(seen([`o:a:2026-12-28`, `r:a:${r}`])).toBe(true); // lue hier : toujours lue aujourd'hui
    expect(seen([`o:a:2026-12-28`])).toBe(false);            // le rappel n'avait pas été lu
    expect(seen([`d:b:${D}`], task('b', { dueDate: D }))).toBe(true);
    expect(seen(['o:a:2026-12-10'], t)).toBe(false);         // lue pour une échéance précédente
  });
});

describe('3.16 : enregistrement', () => {
  beforeEach(async () => { await db.delete(); await db.open(); });

  it('« Plus tard » masque jusqu’à demain 8 h, et s’annule', async () => {
    const t = await A.createTask('Relire', { dueDate: '2026-12-13' });
    const list = calc([t]);
    const before = await snooze(list[0], D, TZ);
    const s = await A.getSettings();
    const at = (iso: string) => groupNotifications(calc([t], s, new Date(iso)), s.notifState, new Date(iso)).count;
    expect(at('2026-12-29T20:00:00Z')).toBe(0);
    expect(at('2026-12-30T07:59:00Z')).toBe(0);
    expect(at('2026-12-30T08:00:00Z')).toBe(1);
    await patchNotifs(before);
    expect((await A.getSettings()).notifState).toEqual({});
  });

  it('nettoie l’état des tâches terminées ou supprimées', async () => {
    const a = await A.createTask('A', { dueDate: D }), b = await A.createTask('B', { dueDate: D });
    await markSeen(calc([a, b]));
    await A.completeTask(a.id, D);
    await markSeen([{ key: `review:${addDays(new Date().toISOString().slice(0, 10), 0)}`, version: '1' }]);
    const keys = Object.keys((await A.getSettings()).notifState);
    expect(keys).toContain(`task:${b.id}`);
    expect(keys).not.toContain(`task:${a.id}`);
  });

  it('reporter : l’échéance et le rappel suivent, « Annuler » remet tout', async () => {
    const t = await A.createTask('Relire', { dueDate: '2026-12-13' });
    await A.setReminder(t.id, '2026-12-13', '09:30', TZ);
    const r = await postponeTask(t.id, 'tomorrow', D, TZ, NOW);
    expect(await db.tasks.get(t.id)).toMatchObject({ dueDate: '2026-12-30', reminderAt: '2026-12-30T09:30:00.000Z' });
    await r!.undo();
    expect(await db.tasks.get(t.id)).toMatchObject({ dueDate: '2026-12-13', reminderAt: '2026-12-13T09:30:00.000Z', postpones: [] });
    await postponeTask(t.id, 'tonight', D, TZ, NOW);
    expect(await db.tasks.get(t.id)).toMatchObject({ dueDate: D, reminderAt: '2026-12-29T18:00:00.000Z' });
    const bare = await A.createTask('Sans date'); await A.setReminder(bare.id, D, '08:00', TZ);
    await postponeTask(bare.id, 'nextweek', D, TZ, NOW);
    expect(await db.tasks.get(bare.id)).toMatchObject({ dueDate: null, reminderAt: '2027-01-04T08:00:00.000Z' });
  });
});

describe('3.16 : notifications de l’appareil', () => {
  const go = (tasks: Task[], iso: string, s: Settings = S, sent = new Set<string>()) => { const now = new Date(iso); return devicePushes(calc(tasks, s, now), s, now, iso.slice(0, 10), timeOf(now, TZ), sent); };
  const due = task('a', { dueDate: D });

  it('échéance du jour : à l’heure du matin, une seule fois, jamais les vieux retards', () => {
    expect(go([due], '2026-12-29T07:30:00Z')).toHaveLength(0);
    const [p] = go([due], '2026-12-29T08:00:00Z');
    expect(p).toMatchObject({ tag: 'task:a', body: "À faire aujourd'hui", url: '/?t=a' });
    expect(p.actions.map((x) => x.title)).toEqual(['Terminer', 'Plus tard']);
    expect(go([due], '2026-12-29T09:00:00Z', S, new Set(p.ids))).toHaveLength(0);
    expect(go([task('b', { dueDate: '2026-12-13' })], '2026-12-29T09:00:00Z')).toHaveLength(0);
  });

  it('le rappel part même si l’échéance a déjà été annoncée ; au-delà de trois échéances, un seul résumé', () => {
    const t = task('a', { dueDate: D, reminderAt: '2026-12-29T18:00:00Z' });
    const [m] = go([t], '2026-12-29T08:00:00Z');
    expect(go([t], '2026-12-29T18:00:00Z', S, new Set(m.ids))).toHaveLength(1);
    const many = go(['a', 'b', 'c', 'd'].map((id) => task(id, { dueDate: D })), '2026-12-29T08:00:00Z');
    expect(many).toHaveLength(1);
    expect(many[0].ids).toHaveLength(4);
  });

  it('heures calmes : rien pendant, reprise ensuite', () => {
    const t = task('a', { reminderAt: '2026-12-29T23:00:00Z' });
    expect(go([t], '2026-12-29T23:01:00Z')).toHaveLength(0);
    expect(go([t], '2026-12-30T07:00:00Z')).toHaveLength(1);
    expect(inQuietHours('12:30', { on: true, from: '12:00', to: '13:00' })).toBe(true);
    expect(inQuietHours('23:00', { on: false, from: '22:00', to: '07:00' })).toBe(false);
  });

  it('« Plus tard » terminé : la notification revient une fois', () => {
    const t = task('a', { reminderAt: '2026-12-29T09:00:00Z' });
    const v = calc([t])[0].version;
    const s = { ...S, notifState: { 'task:a': { snoozedUntil: '2026-12-30T08:00:00.000Z', snoozedVersion: v } } };
    const sent = new Set([`task:a@${v}`]);
    expect(go([t], '2026-12-30T07:30:00Z', s, sent)).toHaveLength(0);
    const back = go([t], '2026-12-30T08:01:00Z', s, sent);
    expect(back).toHaveLength(1);
    expect(go([t], '2026-12-30T09:00:00Z', s, new Set([...sent, ...back[0].ids]))).toHaveLength(0);
  });
});

describe('3.17 : envoi par le serveur', () => {
  const data = (p: Partial<PushData> = {}): PushData => ({ settings: null, days: [], closed: [], tasks: [], knowledge: [], ...p });
  const at = (iso: string) => new Date(iso);
  it('même texte que dans l’application, réglages absents compris', () => {
    const [p] = serverPushes(data({ tasks: [task('a', { title: 'Appeler', reminderAt: '2026-12-29T09:59:30Z' })] }), NOW, new Set());
    expect(p).toMatchObject({ tag: 'task:a', title: 'Appeler', body: "Rappel à l'instant", url: '/?t=a' });
    expect(p.actions.map((x) => x.title)).toEqual(['Terminer', 'Plus tard']);
  });
  it('jamais deux fois, ni avant l’heure, ni pendant les heures calmes', () => {
    const d = data({ tasks: [task('a', { reminderAt: '2026-12-29T10:00:00Z' })] });
    expect(serverPushes(d, at('2026-12-29T09:59:00Z'), new Set())).toHaveLength(0);
    const [p] = serverPushes(d, NOW, new Set());
    expect(serverPushes(d, at('2026-12-29T10:01:00Z'), new Set(p.ids))).toHaveLength(0);
    expect(serverPushes(d, at('2026-12-29T23:00:00Z'), new Set())).toHaveLength(0);
  });
  it('fuseau et réglages du compte respectés', () => {
    const tasks = [task('a', { dueDate: D })];
    expect(serverPushes(data({ tasks, settings: { timeZone: 'Europe/Paris' } }), at('2026-12-29T07:00:00Z'), new Set())).toHaveLength(1);
    expect(serverPushes(data({ tasks }), at('2026-12-29T07:30:00Z'), new Set())).toHaveLength(0);
    expect(serverPushes(data({ tasks, settings: { notify: { due: false } as Settings['notify'] } }), NOW, new Set())).toHaveLength(0);
    expect(serverPushes(data({ tasks, settings: { notifState: { 'task:a': { seen: `${D}|` } } } }), NOW, new Set())).toHaveLength(0);
  });
});
