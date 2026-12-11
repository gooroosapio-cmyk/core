import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTestDb, type BykDB } from '../src/data/db';
import * as T from '../src/data/tracker';
import * as V from '../src/data/vault';
import * as J from '../src/data/journals';
import { buildBackup, restoreBackup } from '../src/data/backup';
import { addDays } from '../src/domain/dates';
import { dayRun, globalStreak, logMap, seriesHealth, trackItems, weekRuns } from '../src/domain/tracker';
import { buildReport, reportJson, reportMarkdown } from '../src/domain/report';
import { assetIcon } from '../src/domain/finance';

(globalThis as Record<string, unknown>).__APP_VERSION__ = 'test';
let db: BykDB;
let n = 0;
const D = '2026-12-11';
beforeEach(async () => { db = useTestDb(`v37-${n++}`); await db.open(); });
const live = async () => new Set((await db.lists.toArray()).filter((l) => !l.archived).map((l) => l.id));
const items = async () => trackItems(await db.habits.toArray(), await db.tasks.toArray(), await live(), D);
const logs = async () => logMap(await db.trackLogs.toArray());

describe('Séries façon flamme', () => {
  it('compte les jours tenus, ignore les jours libres et aujourd’hui en cours', async () => {
    await T.createHabit({ ...T.blankHabit(addDays(D, -10)), title: 'Sport', schedule: { kind: 'every', n: 2 } });
    let [it] = await items();
    // programmé : D, D-2, D-4, D-6, D-8, D-10
    for (const k of [2, 4, 6]) await T.markDay(it, addDays(D, -k), 100, D);
    [it] = await items();
    let L = await logs();
    expect(dayRun([it], addDays(D, -1), D, L)).toBe('free');
    expect(dayRun([it], D, D, L)).toBe('pending');
    let g = globalStreak([it], D, L);
    expect(g.current).toBe(3);
    expect(g.keptToday).toBe(false);
    expect(g.freezes).toBeGreaterThan(0);
    expect(seriesHealth(it, D, L)).toMatchObject({ done: 3, planned: 5, late: 0, status: 'ok' });
    await T.markDay(it, D, 100, D);
    L = await logs();
    g = globalStreak([it], D, L);
    expect(g).toMatchObject({ current: 4, keptToday: true });
    expect(weekRuns([it], D, L)).toHaveLength(7);
  });

  it('signale une série en retard', async () => {
    await T.createHabit({ ...T.blankHabit(addDays(D, -3)), title: 'Eau' });
    const [it] = await items();
    const h = seriesHealth(it, D, await logs());
    expect(h.status).toBe('late');
    expect(h.late).toBe(3);
    expect(globalStreak([it], D, await logs()).current).toBe(0);
  });
});

describe('Coffre', () => {
  it('crée, détecte les expirations et refuse les secrets', async () => {
    const f = new File([new Uint8Array([1, 2, 3])], 'cni.jpg', { type: 'image/jpeg' });
    const d = await V.createVaultDoc({ kind: 'identite', title: 'Carte d’identité', expires: addDays(D, 20) }, [f]);
    expect(d.coverId).toBeTruthy();
    expect(V.expiring([d], D)).toHaveLength(1);
    expect(V.expiring([{ ...d, expires: addDays(D, 400) }], D)).toHaveLength(0);
    await expect(V.createVaultDoc({ kind: 'carte', title: 'Banque', note: 'code pin: 1234' })).rejects.toThrow(/mot de passe|code/);
  });

  it('n’entre dans une sauvegarde que sur demande, et une restauration sans coffre le conserve', async () => {
    await V.createVaultDoc({ kind: 'passeport', title: 'Passeport' }, [new File([new Uint8Array([9])], 'p.pdf', { type: 'application/pdf' })]);
    const plain = await buildBackup();
    expect(plain.data.vault).toBeUndefined();
    const full = await buildBackup({ vault: true });
    expect(full.data.vault).toHaveLength(1);
    expect(full.data.vaultFiles).toHaveLength(1);
    await restoreBackup(JSON.parse(JSON.stringify(plain)));
    expect(await db.vault.count()).toBe(1);
    await db.vault.clear(); await db.vaultFiles.clear();
    await restoreBackup(JSON.parse(JSON.stringify(full)));
    expect(await db.vault.count()).toBe(1);
    expect((await db.vaultFiles.toArray())[0].blob).toBeInstanceOf(Blob);
  });
});

describe('Rapport et annotations', () => {
  it('construit le rapport, son JSON pour IA et son Markdown', async () => {
    const j = await J.createJournal('Quotidien', 'free');
    const e = await J.createEntry(j.id, D);
    const b = (await db.entries.get(e.id))!.blocks.find((x) => x.type === 'text');
    if (b) await J.updateBlock(e.id, b.id, { text: 'Une belle journée de travail.' });
    if (b) await J.addAnnotation(e.id, { blockId: b.id, quote: 'belle journée', text: 'à refaire', color: 'jaune' });
    const entries = await db.entries.toArray();
    const r = buildReport({ from: addDays(D, -6), to: D, today: D, tz: 'UTC', tasks: [], lists: [], notes: [], goals: [], measures: [], trackItems: [], logs: new Map(), rawLogs: [], journals: await db.journals.toArray(), entries, knowledge: [] });
    expect(r.period.days).toBe(7);
    expect(r.summary.journalPages).toBe(1);
    const js = reportJson(r, '3.7.0');
    expect(js.schema).toBe('byakugan-report/1');
    expect(reportMarkdown(r)).toContain('# Rapport B.I.KUGAN');
    if (b) { expect(r.journal[0].annotations[0].note).toBe('à refaire'); expect(reportMarkdown(r)).toContain('belle journée'); }
  });

  it('icône des biens déduite de la catégorie', () => {
    expect(assetIcon({ category: 'Véhicule' })).toBe('car');
    expect(assetIcon({ category: 'X', icon: 'chart' })).toBe('chart');
    expect(assetIcon({ category: 'X' })).toBe('coins');
  });
});

describe('Remise à zéro de l’appareil (3.7.5)', () => {
  it('refuse si la synchronisation est active, sinon efface tout sauf réglages et coffre', async () => {
    const { resetDevice } = await import('../src/data/backup');
    await T.createHabit({ ...T.blankHabit(D), title: 'Lecture' });
    await db.settings.put({ ...(await db.settings.get('main'))!, theme: 'midnight' } as never);
    const f = new File([new Uint8Array([1, 2, 3])], 'id.png', { type: 'image/png' });
    await V.createVaultDoc({ kind: 'identite', title: 'CNI' }, [f]);
    await db.syncMeta.put({ key: 'enabled', value: false });
    await expect(resetDevice({ syncEnabled: true })).rejects.toThrow(/synchronisation/);
    expect(await db.habits.count()).toBe(1);
    await resetDevice({ syncEnabled: false });
    expect(await db.habits.count()).toBe(0);
    expect(await db.syncMeta.count()).toBe(0);
    expect((await db.lists.toArray()).map((l) => l.id)).toEqual(['tasks']);
    expect(await db.vault.count()).toBe(1);
    await resetDevice({ syncEnabled: false, vault: true });
    expect(await db.vault.count()).toBe(0);
    expect(await db.vaultFiles.count()).toBe(0);
  });
});
