import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTestDb, type BykDB } from '../src/data/db';
import * as A from '../src/data/actions';
import { filterSmart } from '../src/domain/views';
import { addMonthsAnchored, describeRecurrence, nextDue, rollTarget } from '../src/domain/recurrence';
import { bucketCount, periodFrom } from '../src/ui/ChartCard';
import { isIncomplete, isTracked } from '../src/domain/goals';
import type { Goal } from '../src/data/types';
import { blankGoal } from '../src/data/goals';

let db: BykDB;
let n = 0;
beforeEach(async () => { db = useTestDb(`v310-${n++}`); await db.open(); });

describe('3.10 : règles de récurrence', () => {
  it('le 31 devient le dernier jour du mois, sans dérive', () => {
    const r = { kind: 'monthly' as const, interval: 1, unit: 'month' as const, anchorDay: 31 };
    expect(nextDue(r, '2027-01-31')).toBe('2027-02-28');
    expect(nextDue(r, '2027-02-28')).toBe('2027-03-31');
    expect(nextDue(r, '2027-03-31')).toBe('2027-04-30');
    expect(addMonthsAnchored('2028-01-30', 1, 30)).toBe('2028-02-29');
    expect(describeRecurrence(r)).toContain('dernier jour du mois');
  });

  it('jours programmés : lun, mer, ven', () => {
    const r = { kind: 'weekly' as const, interval: 1, unit: 'week' as const, mode: 'days' as const, days: [1, 3, 5] };
    expect(nextDue(r, '2026-12-11')).toBe('2026-12-14'); // ven → lun
    expect(nextDue(r, '2026-12-14')).toBe('2026-12-16'); // lun → mer
    expect(describeRecurrence(r)).toBe('Chaque lun, mer, ven');
  });

  it('date fixe : un paiement en retard ne décale pas la date suivante', async () => {
    const t = await A.createTask('Loyer');
    await A.setDue(t.id, '2026-12-05');
    await A.setRecurrence((await db.tasks.get(t.id))!, { kind: 'monthly', interval: 1, unit: 'month' }, '2026-12-01');
    const res = await A.completeTask(t.id, '2026-12-10');
    expect(res.next!.dueDate).toBe('2027-01-05');
  });

  it('après réalisation : la suivante part du jour de clôture', async () => {
    const t = await A.createTask('Arroser');
    await A.setDue(t.id, '2026-12-05');
    await A.setRecurrence((await db.tasks.get(t.id))!, { kind: 'custom', interval: 3, unit: 'day', mode: 'after' }, '2026-12-01');
    const res = await A.completeTask(t.id, '2026-12-10');
    expect(res.next!.dueDate).toBe('2026-12-13');
  });

  it('une seule occurrence ouverte : la manquée passe à l’historique, la suivante s’ouvre', async () => {
    const t = await A.createTask('Sport');
    await A.setDue(t.id, '2026-12-07');
    await A.setRecurrence((await db.tasks.get(t.id))!, { kind: 'daily', interval: 1, unit: 'day' }, '2026-12-07');
    expect(rollTarget((await db.tasks.get(t.id))!, '2026-12-10')).toBe('2026-12-10');
    await A.rollSeries('2026-12-10');
    await A.rollSeries('2026-12-10'); // idempotent
    const all = await db.tasks.toArray();
    const open = all.filter((x) => x.status === 'todo');
    expect(open.map((x) => x.dueDate)).toEqual(['2026-12-10']);
    expect(all.find((x) => x.id === t.id)).toMatchObject({ status: 'cancelled', missed: true });
    expect(filterSmart('recurring', all, 'tasks', new Set(['tasks']), '2026-12-10')).toHaveLength(1);
  });

  it('« cette occurrence » : la suivante reprend le modèle et le calendrier de la série', async () => {
    const t = await A.createTask('Rapport');
    await A.setDue(t.id, '2026-12-07');
    await A.setRecurrence((await db.tasks.get(t.id))!, { kind: 'weekly', interval: 1, unit: 'day' }, '2026-12-07');
    await A.setOccurrenceOnly((await db.tasks.get(t.id))!, true);
    await A.updateTask(t.id, { title: 'Rapport (version spéciale)' });
    await A.setSeriesDue((await db.tasks.get(t.id))!, '2026-12-09', 'this');
    const res = await A.completeTask(t.id, '2026-12-09');
    expect(res.next).toMatchObject({ title: 'Rapport', dueDate: '2026-12-14', seriesTemplate: null });
  });
});

describe('3.10 : graphiques par période', () => {
  it('période et nombre de barres', () => {
    expect(periodFrom('7j', '2026-12-12')).toBe('2026-12-06');
    expect(periodFrom('all', '2026-12-12')).toBeNull();
    expect(bucketCount('3m', 'week', '2026-12-12')).toBe(13);
    expect(bucketCount('12m', 'month', '2026-12-12')).toBe(13);
    expect(bucketCount('all', 'month', '2026-12-12', '2026-06-01')).toBe(7);
  });
});

describe('3.10 : objectifs incomplets', () => {
  it('un objectif en cours sans cible ni critères complets est un brouillon à compléter', () => {
    const g: Goal = { ...blankGoal({ title: 'Lire des livres' } as never), state: 'active', target: null };
    expect(isIncomplete(g)).toBe(true);
    expect(isTracked(g)).toBe(false);
  });
});

describe('3.10.1 : Ma journée et tags', () => {
  it('Ma journée montre toutes les tâches du jour (ajoutées et échéance du jour), importantes en tête', async () => {
    const { myDayTasks } = await import('../src/domain/views');
    const a = await A.createTask('Ajoutée', { myDay: '2026-12-12' });
    const b = await A.createTask('Échéance du jour');
    await A.setDue(b.id, '2026-12-12');
    const c = await A.createTask('Importante du jour');
    await A.setDue(c.id, '2026-12-12');
    await A.updateTask(c.id, { important: true });
    const d = await A.createTask('Retirée');
    await A.setDue(d.id, '2026-12-12');
    await A.addToMyDay([d.id], '2026-12-12');
    await A.removeFromMyDay(d.id, '2026-12-12');
    const got = myDayTasks(await db.tasks.toArray(), await db.days.toArray(), '2026-12-12', new Set(['tasks']));
    expect(got.map((t) => t.title)).toEqual(['Importante du jour', 'Ajoutée', 'Échéance du jour']);
    expect(got.some((t) => t.id === a.id)).toBe(true);
  });
  it('un tag garde toujours la même couleur parmi 3', async () => {
    const { tagTone } = await import('../src/ui/tagTone');
    expect(tagTone('finance')).toBe(tagTone('#Finance'));
    expect(new Set(['finance', 'sante', 'projet', 'maison', 'sport', 'lecture', 'travail'].map(tagTone)).size).toBeGreaterThan(1);
    expect(['a', 'b', 'c']).toContain(tagTone('x'));
  });
});
