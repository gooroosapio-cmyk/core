import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTestDb, type BykDB } from '../src/data/db';
import * as J from '../src/data/journals';
import * as P from '../src/data/perso';
import * as V from '../src/data/vision';
import * as T from '../src/data/tracker';
import { buildBackup, restoreBackup } from '../src/data/backup';
import { addDays } from '../src/domain/dates';
import { checkProgress, entryExcerpt, entryText, MODELS, searchEntries } from '../src/domain/journals';
import { bmi, bmiBand, bmiSeries, kpis, recentAverage, savingsSeries, validateMetric } from '../src/domain/perso';
import { doneByWeek, mondayOf, paymentsByMonth, trackerByWeek, weekStarts } from '../src/domain/evolutions';
import { logMap, trackItems } from '../src/domain/tracker';
import { search } from '../src/domain/views';
import type { Metric, Resource, Task } from '../src/data/types';

(globalThis as Record<string, unknown>).__APP_VERSION__ = 'test';

let db: BykDB;
let n = 0;
const D = '2026-12-11'; // vendredi
beforeEach(async () => { db = useTestDb(`lotb${n++}`); await db.open(); });

describe('Journaux', () => {
  it('7 modèles avec couverture et blocs de départ', () => {
    expect(MODELS.map((m) => m.label)).toEqual(['Quotidien', 'Projet', 'Lecture et apprentissage', 'Finances et trading', 'Voyage', 'Check-list', 'Page libre']);
    for (const m of MODELS) { expect(m.template().length).toBeGreaterThan(0); expect(m.motif).toBeTruthy(); }
  });

  it('créer un journal, une page du modèle, modifier les blocs sans perte, favoris', async () => {
    const j = await J.createJournal('', 'daily');
    expect(j.title).toBe('Quotidien'); // titre par défaut = modèle
    const e = await J.createEntry(j.id, D);
    expect(e.blocks.map((b) => b.type)).toEqual(['mood', 'rating', 'checklist', 'text', 'text']);
    const cl = e.blocks.find((b) => b.type === 'checklist')!;
    // Deux modifications rapides de la même liste : aucune perte.
    await Promise.all([
      J.editBlock(e.id, cl.id, (b: Extract<typeof cl, { type: 'checklist' }>) => ({ items: b.items.map((x, i) => (i === 0 ? { ...x, text: 'Sport', done: true } : x)) })),
      J.editBlock(e.id, cl.id, (b: Extract<typeof cl, { type: 'checklist' }>) => ({ items: b.items.map((x, i) => (i === 1 ? { ...x, text: 'Lire' } : x)) })),
    ]);
    const mood = e.blocks.find((b) => b.type === 'mood')!;
    await J.updateBlock(e.id, mood.id, { value: 4 });
    await J.addBlock(e.id, 'quote', mood.id);
    await J.moveBlock(e.id, mood.id, 1);
    await J.updateEntry(e.id, { favorite: true });
    await J.updateJournal(j.id, { favorite: true });
    const got = (await db.entries.get(e.id))!;
    expect(got.blocks[0].type).toBe('quote');
    expect(got.blocks[1]).toMatchObject({ type: 'mood', value: 4 });
    expect(checkProgress(got)).toEqual({ done: 1, total: 2 });
    expect(entryExcerpt(got)).toBe('1/2 · Sport');
    expect(entryText(got)).toContain('Lire');
    expect(got.favorite).toBe(true);
    expect((await db.journals.get(j.id))!.favorite).toBe(true);
    await expect(J.updateJournal(j.id, { title: '  ' })).rejects.toThrow();
  });

  it('autocollants, image, suppression en cascade et recherche', async () => {
    const j = await J.createJournal('Voyage à Dakar', 'travel');
    const e = await J.createEntry(j.id, D);
    await J.addSticker(e.id, '🌿');
    let got = (await db.entries.get(e.id))!;
    await J.updateSticker(e.id, got.stickers[0].id, { x: 12, y: 30 });
    const img = got.blocks.find((b) => b.type === 'image')!;
    const blob = Object.assign(new Blob(['x'], { type: 'image/png' }), { name: 'plage.png' });
    await J.setBlockImage(e.id, img.id, blob);
    got = (await db.entries.get(e.id))!;
    expect(got.stickers[0]).toMatchObject({ emoji: '🌿', x: 12, y: 30 });
    const fileId = (got.blocks.find((b) => b.id === img.id) as { fileId: string }).fileId;
    expect((await db.files.get(fileId))?.entryId).toBe(e.id);
    await J.updateBlock(e.id, got.blocks[0].id, { text: 'Île de Gorée' });
    got = (await db.entries.get(e.id))!;
    expect(searchEntries([got], 'goree').length).toBe(1);
    const hits = search('goree', { tasks: [], notes: [], lists: [], pages: [{ id: e.id, journalId: j.id, journal: j.title, archived: false, title: 'Voyage', text: entryText(got) }] }, false);
    expect(hits[0]).toMatchObject({ kind: 'journal', path: `/journaux/${j.id}/${e.id}` });
    await J.deleteJournal(j.id);
    expect(await db.entries.count()).toBe(0);
    expect(await db.files.get(fileId)).toBeUndefined();
  });
});

const m = (key: Metric['key'], date: string, value: number, unit = ''): Metric => ({ id: `${key}${date}${value}`, key, date, value, unit, note: '', at: `${date}T08:00:00Z` });

describe('KPI personnels', () => {
  it('IMC, taux d’épargne (même devise seulement), sommeil moyen', () => {
    expect(bmi(70, 175)).toBeCloseTo(22.86, 2);
    expect(bmiBand(22.9)).toMatch(/normale/);
    const ms = [
      m('height', '2026-10-01', 175, 'cm'), m('weight', '2026-10-02', 80, 'kg'), m('weight', '2026-12-01', 76, 'kg'),
      m('income', '2026-11-05', 500000, 'XOF'), m('expenses', '2026-11-28', 350000, 'XOF'),
      m('income', '2026-12-05', 1000, 'USD'), m('expenses', '2026-12-06', 300000, 'XOF'),
      m('sleep', addDays(D, -1), 7, 'h'), m('sleep', addDays(D, -2), 6, 'h'), m('sleep', addDays(D, -20), 4, 'h'),
    ];
    expect(bmiSeries(ms).map((p) => p.value)).toEqual([26.1, 24.8]);
    const sv = savingsSeries(ms);
    expect(sv.points).toEqual([{ date: '2026-11-01', value: 30 }]);
    expect(sv.skipped).toEqual(['2026-12']); // USD et FCFA : jamais mélangés
    expect(recentAverage(ms, 'sleep', D)).toEqual({ value: 6.5, n: 2 });
    const k = Object.fromEntries(kpis(ms, D).map((x) => [x.key, x]));
    expect(Object.keys(k)).toEqual(['weight', 'bmi', 'sleep', 'expenses', 'savings', 'activity']);
    expect(k.weight.value).toBe(76);
    expect(k.weight.delta).toBe(-4);
    expect(k.bmi.value).toBe(24.8);
    expect(k.sleep.value).toBe(6.5);
    expect(k.savings.value).toBe(30);
    expect(k.activity.value).toBeNull();
  });

  it('saisie horodatée validée, correction, suppression, sauvegarde', async () => {
    expect(validateMetric('weight', 5)).toMatch(/entre/);
    await expect(P.addMetric('sleep', D, 30, 'h')).rejects.toThrow();
    const a = await P.addMetric('expenses', D, 250000, '', 'loyer compris');
    expect(a.unit).toBe('XOF');
    const w = await P.addMetric('weight', D, 72.5, 'lb');
    expect(w.unit).toBe('kg'); // l'unité suit la donnée, jamais la saisie libre
    await P.updateMetric(w.id, { value: 72 });
    expect((await db.metrics.get(w.id))!.value).toBe(72);
    const b = await buildBackup();
    expect(b.data.metrics.length).toBe(2);
    await P.deleteMetric(a.id);
    await restoreBackup(b);
    expect(await db.metrics.count()).toBe(2);
  });
});

describe('Vision board', () => {
  it('post-its et images masquées, inclus dans la sauvegarde', async () => {
    await expect(V.createVisionNote('  ', 'jaune', null)).rejects.toThrow();
    const n1 = await V.createVisionNote('Liberté financière', 'sauge', null);
    await V.updateVisionNote(n1.id, { color: 'rose' });
    await V.toggleVisionImage('img-1');
    expect((await db.settings.get('main'))!.visionHidden).toEqual(['img-1']);
    await V.toggleVisionImage('img-1');
    expect((await db.settings.get('main'))!.visionHidden).toEqual([]);
    const j = await J.createJournal('Lectures', 'reading');
    await J.createEntry(j.id, D);
    const b = await buildBackup();
    expect(b.data.vision[0]).toMatchObject({ text: 'Liberté financière', color: 'rose' });
    await db.vision.clear(); await db.journals.clear(); await db.entries.clear();
    await restoreBackup(b);
    expect(await db.vision.count()).toBe(1);
    expect(await db.journals.count()).toBe(1);
    expect(await db.entries.count()).toBe(1);
  });

  it('une sauvegarde antérieure à la 3.1 se restaure sans ces tables', async () => {
    const b = await buildBackup();
    const old = { ...b, data: { ...b.data } } as Record<string, unknown> & typeof b;
    delete (old.data as Record<string, unknown>).journals; delete (old.data as Record<string, unknown>).metrics; delete (old.data as Record<string, unknown>).vision; delete (old.data as Record<string, unknown>).entries;
    await restoreBackup(old);
    expect(await db.journals.count()).toBe(0);
  });
});

describe('Évolutions', () => {
  it('tâches par semaine, tracker sans jours non programmés, prélèvements par devise', async () => {
    expect(mondayOf(D)).toBe('2026-12-07');
    expect(weekStarts(D, 3)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07']);
    const t = (id: string, completedAt: string | null, status: Task['status'] = 'done') => ({ id, status, completedAt, deletedAt: null } as unknown as Task);
    const done = doneByWeek([t('a', '2026-12-08T10:00:00Z'), t('b', '2026-12-01T10:00:00Z'), t('c', '2026-12-09T10:00:00Z', 'todo'), t('d', '2026-11-02T10:00:00Z')], D, 3);
    expect(done.map((x) => x.value)).toEqual([0, 1, 1]);

    const h = await T.createHabit({ ...T.blankHabit(addDays(D, -13)), title: 'Sport', schedule: { kind: 'days', days: [1, 3, 5] } });
    let [it] = trackItems(await db.habits.toArray(), [], new Set(), D);
    await T.markDay(it, '2026-12-07', 100, D); // lundi
    await T.markDay(it, '2026-12-09', 50, D);  // mercredi
    [it] = trackItems(await db.habits.toArray(), [], new Set(), D);
    const wk = trackerByWeek([it], logMap(await db.trackLogs.toArray()), D, 2);
    // Semaine en cours : lundi 100 + mercredi 50 ; vendredi (aujourd'hui) n'est pas encore compté ; mardi, jeudi neutres.
    expect(wk[1]).toMatchObject({ scheduled: 2, value: 75 });
    expect(wk[0]).toMatchObject({ scheduled: 3, value: 0 });
    expect(h.title).toBe('Sport');

    const res = [{ sub: { payments: [
      { id: '1', date: '2026-11-03', amount: 5000, currency: 'XOF', note: '', at: '' },
      { id: '2', date: '2026-12-03', amount: 7000, currency: 'XOF', note: '', at: '' },
      { id: '3', date: '2026-12-04', amount: 10, currency: 'USD', note: '', at: '' },
    ] } }] as unknown as Resource[];
    const pays = paymentsByMonth(res, D, 2);
    expect(pays.map((p) => [p.currency, p.buckets.map((b) => b.value)])).toEqual([['USD', [0, 10]], ['XOF', [5000, 7000]]]);
  });
});
