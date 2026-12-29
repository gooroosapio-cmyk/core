import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { useTestDb, type BykDB } from '../src/data/db';
import { bindAccount, objectIdOf, resetCursor, stable, syncData, syncFiles, syncOnce, takeRemote, toData, type SyncOptions } from '../src/sync/engine';
import type { PushOp, PushResult, Remote, RemoteRow } from '../src/sync/types';
import * as P from '../src/data/projects';
import type { Task } from '../src/data/types';

(globalThis as Record<string, unknown>).__APP_VERSION__ = 'test';

/** Serveur factice : reprend les règles de public.byk_push / byk_pull (fusion champ par champ, rejeu idempotent). */
class FakeServer {
  rows = new Map<string, RemoteRow & { owner: string; updatedBy?: string }>();
  ops = new Map<string, PushResult>();
  files = new Map<string, Blob>();
  rev = 0;
  remote(uid: string): Remote {
    return {
      uid,
      pull: async (since, max) => [...this.rows.values()].filter((r) => r.owner === uid && r.rev > since).sort((a, b) => a.rev - b.rev).slice(0, max)
        .map(({ owner: _o, updatedBy: _u, ...r }) => structuredClone(r)),
      push: async (ops) => ops.map((op) => this.apply(uid, structuredClone(op))),
      upload: async (path, blob) => { this.files.set(path, blob); },
      download: async (path) => { const b = this.files.get(path); if (!b) throw new Error('absent'); return b; },
      remove: async (path) => { this.files.delete(path); },
    };
  }
  private apply(uid: string, op: PushOp): PushResult {
    const prev = this.ops.get(op.op_id);
    if (prev) return prev;
    let cur = this.rows.get(op.object_id);
    const own = () => [...this.rows.values()].find((r) => r.owner === uid && r.type === op.type && r.natural_key === op.natural_key);
    if (cur && cur.owner !== uid) {
      // Comme le serveur (RLS + « on conflict do nothing ») : l'objet d'un autre compte est invisible et intouchable.
      cur = own();
      if (!cur) return { op_id: op.op_id, object_id: op.object_id, status: 'rejected', rev: 0 };
    }
    if (!cur) cur = own();
    const res = (status: 'applied' | 'conflict', rev: number, kind?: string): PushResult => ({ op_id: op.op_id, object_id: cur?.id ?? op.object_id, status, rev, conflict_kind: kind });
    let out: PushResult;
    if (!cur) {
      const rev = ++this.rev;
      this.rows.set(op.object_id, { id: op.object_id, owner: uid, type: op.type, natural_key: op.natural_key, data: op.kind === 'delete' ? {} : op.patch ?? {}, rev, deleted: op.kind === 'delete', updatedBy: op.op_id });
      out = res('applied', rev);
    } else if (cur.deleted) {
      out = op.kind === 'delete' ? res('applied', cur.rev) : res('conflict', cur.rev, 'deleted_remotely');
    } else if (op.kind === 'delete') {
      if (op.base_rev != null && op.base_rev < cur.rev && cur.updatedBy !== op.op_id) out = res('conflict', cur.rev, 'modified_remotely');
      else { const rev = ++this.rev; Object.assign(cur, { deleted: true, data: {}, rev, updatedBy: op.op_id }); out = res('applied', rev); }
    } else {
      const patch = op.patch ?? {}, base = op.base ?? {};
      const applied: Record<string, unknown> = {}; let clash = false;
      for (const k of Object.keys(patch)) {
        const c = cur.data[k] ?? null;
        if ((op.base_rev != null && op.base_rev >= cur.rev) || stable(c) === stable(base[k] ?? null) || stable(c) === stable(patch[k] ?? null)) applied[k] = patch[k];
        else clash = true;
      }
      let rev = cur.rev;
      if (Object.keys(applied).length) { rev = ++this.rev; cur.data = { ...cur.data, ...applied }; cur.rev = rev; cur.updatedBy = op.op_id; }
      out = res(clash ? 'conflict' : 'applied', rev, clash ? 'field' : undefined);
    }
    this.ops.set(op.op_id, out);
    return out;
  }
}

let n = 0;
const opts: SyncOptions = { includePersonal: false, prefer: 'local' };
const task = (id: string, title: string, extra: Partial<Task> = {}): Task => ({
  id, listId: 'tasks', title, status: 'todo', important: false, dueDate: null, reminder: null, repeat: null, seriesId: null,
  steps: [], tags: [], note: '', createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z', completedAt: null, deletedAt: null, order: 0, ...extra,
} as unknown as Task);

/** Deux appareils (deux bases locales) reliés au même compte. */
async function devices() {
  const server = new FakeServer();
  const names = [`syncA${n}`, `syncB${n++}`];
  const open = async (i: number) => { const d = useTestDb(names[i]); await d.open(); return d; };
  const a = await open(0); await bindAccount('u1');
  const b = await open(1); await bindAccount('u1');
  const on = async <T>(i: number, fn: (db: BykDB) => Promise<T>) => { const d = useTestDb(names[i]); await d.open(); return fn(d); };
  return { server, a, b, on, sync: (i: number, o: SyncOptions = opts) => on(i, () => syncOnce(server.remote('u1'), o)) };
}

describe('Synchronisation (lot C)', () => {
  it('identifiant serveur stable et au format UUID', async () => {
    const x = await objectIdOf('tasks', 'abc'), y = await objectIdOf('tasks', 'abc'), z = await objectIdOf('lists', 'abc');
    expect(x).toBe(y); expect(x).not.toBe(z);
    expect(x).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('3.11 : l’identifiant serveur dépend du compte (deux comptes ne visent jamais le même objet)', async () => {
    const a = await objectIdOf('tasks', 'abc', 'u1'), b = await objectIdOf('tasks', 'abc', 'u2');
    expect(a).not.toBe(b);
    expect(a).toBe(await objectIdOf('tasks', 'abc', 'u1'));
  });

  it('3.11 : un identifiant déjà pris par un autre compte est refusé sans bloquer la synchronisation', async () => {
    const server = new FakeServer();
    const id = '22222222-2222-4222-8222-222222222222';
    const legacy = await objectIdOf('tasks', id); // ancienne formule, sans compte
    server.rows.set(legacy, { id: legacy, owner: 'test', type: 'b3_tasks', natural_key: `tasks:${id}`, data: { title: 'Donnée de test' }, rev: 1, deleted: false });
    server.rev = 1;
    const d = useTestDb('rej-1'); await d.open(); await bindAccount('u1');
    await d.tasks.put(task(id, 'Ma tâche'));
    await d.tasks.put(task('33333333-3333-4333-8333-333333333333', 'Autre'));
    // un ancien appareil pousse avec l'ancienne formule : on simule une ombre périmée pointant vers l'objet d'un autre compte
    await d.syncShadow.put({ k: `tasks:${id}`, table: 'tasks', pk: id, objectId: legacy, rev: 1, data: { title: 'x' } });
    const r = await syncOnce(server.remote('u1'), opts);
    expect(r.rejected).toBeGreaterThanOrEqual(1);
    expect(server.rows.get(legacy)?.data.title).toBe('Donnée de test'); // rien n'est écrit chez l'autre compte
    expect([...server.rows.values()].some((x) => x.owner === 'u1' && x.data.title === 'Autre')).toBe(true); // le reste part
    await syncOnce(server.remote('u1'), opts); // renvoyée sous l'identifiant propre au compte
    expect([...server.rows.values()].some((x) => x.owner === 'u1' && x.data.title === 'Ma tâche')).toBe(true);
  });

  it('une tâche créée sur A apparaît sur B ; une modification sur B revient sur A', async () => {
    const d = await devices();
    await d.on(0, (db) => db.tasks.put(task('11111111-1111-4111-8111-111111111111', 'Lire')));
    await d.sync(0); await d.sync(1);
    expect((await d.on(1, (db) => db.tasks.get('11111111-1111-4111-8111-111111111111')))?.title).toBe('Lire');
    await d.on(1, (db) => db.tasks.update('11111111-1111-4111-8111-111111111111', { title: 'Lire 20 pages' }));
    await d.sync(1); await d.sync(0);
    expect((await d.on(0, (db) => db.tasks.get('11111111-1111-4111-8111-111111111111')))?.title).toBe('Lire 20 pages');
  });

  it('deux champs différents modifiés en parallèle : les deux sont gardés, sans conflit', async () => {
    const d = await devices(); const id = '22222222-2222-4222-8222-222222222222';
    await d.on(0, (db) => db.tasks.put(task(id, 'Budget'))); await d.sync(0); await d.sync(1);
    await d.on(0, (db) => db.tasks.update(id, { important: true }));
    await d.on(1, (db) => db.tasks.update(id, { title: 'Budget du mois' }));
    await d.sync(0); await d.sync(1); await d.sync(0);
    for (const i of [0, 1]) {
      const t = await d.on(i, (db) => db.tasks.get(id));
      expect(t?.title).toBe('Budget du mois'); expect(t?.important).toBe(true);
    }
    expect(await d.on(1, (db) => db.syncConflicts.count())).toBe(0);
  });

  it('même champ modifié des deux côtés : la version locale est gardée et le conflit est signalé, l’autre version reste récupérable', async () => {
    const d = await devices(); const id = '33333333-3333-4333-8333-333333333333';
    await d.on(0, (db) => db.tasks.put(task(id, 'Appeler'))); await d.sync(0); await d.sync(1);
    await d.on(0, (db) => db.tasks.update(id, { title: 'Appeler le fournisseur' })); await d.sync(0);
    await d.on(1, (db) => db.tasks.update(id, { title: 'Appeler la banque' }));
    await d.sync(1);
    const conflicts = await d.on(1, (db) => db.syncConflicts.toArray());
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].fields.title).toEqual({ local: 'Appeler la banque', remote: 'Appeler le fournisseur' });
    expect((await d.on(1, (db) => db.tasks.get(id)))?.title).toBe('Appeler la banque');
    await d.on(1, () => takeRemote(conflicts[0]));
    expect((await d.on(1, (db) => db.tasks.get(id)))?.title).toBe('Appeler le fournisseur');
  });

  it('suppression propagée ; élément supprimé ailleurs mais modifié ici : copie conservée', async () => {
    const d = await devices(); const x = '44444444-4444-4444-8444-444444444444', y = '55555555-5555-4555-8555-555555555555';
    await d.on(0, async (db) => { await db.tasks.put(task(x, 'A supprimer')); await db.tasks.put(task(y, 'Modifiée ici')); });
    await d.sync(0); await d.sync(1);
    await d.on(0, async (db) => { await db.tasks.delete(x); await db.tasks.delete(y); }); await d.sync(0);
    await d.on(1, (db) => db.tasks.update(y, { title: 'Modifiée ici, pas encore envoyée' }));
    await d.sync(1);
    expect(await d.on(1, (db) => db.tasks.get(x))).toBeUndefined();
    const kept = await d.on(1, (db) => db.tasks.filter((t) => t.title === 'Modifiée ici, pas encore envoyée').toArray());
    expect(kept).toHaveLength(1); expect(kept[0].id).not.toBe(y);
    expect((await d.on(1, (db) => db.syncConflicts.toArray()))[0].kind).toBe('deleted_remotely');
  });

  it('données du Profil jamais envoyées sans accord ; envoyées une fois incluses', async () => {
    const d = await devices();
    await d.on(0, (db) => db.metrics.put({ id: '66666666-6666-4666-8666-666666666666', key: 'weight', date: '2026-12-11', value: 78, unit: 'kg', note: '', at: '2026-12-11T08:00:00.000Z' }));
    await d.sync(0);
    expect([...d.server.rows.values()].some((r) => r.type === 'b3_metrics')).toBe(false);
    await d.sync(0, { ...opts, includePersonal: true });
    expect([...d.server.rows.values()].some((r) => r.type === 'b3_metrics')).toBe(true);
    await d.on(1, () => resetCursor());
    await d.sync(1, { ...opts, includePersonal: true });
    expect(await d.on(1, (db) => db.metrics.count())).toBe(1);
  });

  it('réglages : l’apparence voyage aussi, pas ce qui dépend du navigateur', async () => {
    const d = await devices();
    await d.on(0, (db) => db.settings.update('main', { theme: 'graphite', fullscreen: false, reviewLimit: 7, resourceCategories: ['Pro'] }));
    await d.sync(0); await d.sync(1);
    const s = await d.on(1, (db) => db.settings.get('main'));
    expect(s?.reviewLimit).toBe(7); expect(s?.resourceCategories).toEqual(['Pro']); expect(s?.theme).toBe('graphite'); expect(s?.fullscreen).toBeUndefined();
    expect(toData('settings', { deviceNotifications: true, rates: [] })).toEqual({ rates: [] });
  });

  it('3.19 domaines : réunis entre appareils, jamais effacés par une ancienne version', async () => {
    const d = await devices();
    const set = (i: number, atlasDomains: unknown) => d.on(i, (db) => db.settings.update('main', { atlasDomains } as never));
    const get = (i: number) => d.on(i, async (db) => (await db.settings.get('main'))?.atlasDomains);
    const onServer = () => ([...d.server.rows.values()].find((r) => r.type === 'b3_settings')!.data as { atlasDomains?: object }).atlasDomains;
    await set(0, { a: { label: 'Art' } });
    await d.sync(0); await d.sync(1);
    expect(await get(1)).toEqual({ a: { label: 'Art' } });
    // Deux ajouts hors ligne, un de chaque côté.
    await set(0, { a: { label: 'Art' }, b: { label: 'Foi' } }); await set(1, { a: { label: 'Art' }, c: { label: 'Code' } });
    await d.sync(0); await d.sync(1); await d.sync(1); await d.sync(0);
    const both = { a: { label: 'Art' }, b: { label: 'Foi' }, c: { label: 'Code' } };
    expect(await get(0)).toEqual(both); expect(await get(1)).toEqual(both);
    // Un domaine retiré le reste.
    await set(0, { a: { label: 'Art' }, c: { label: 'Code' } }); await d.sync(0); await d.sync(1);
    expect(Object.keys((await get(1))!)).toEqual(['a', 'c']);
    // Appareil mis à jour après avoir reçu les domaines avec l'ancienne version : il les reprend.
    await set(1, undefined); await d.sync(1);
    expect(Object.keys((await get(1))!)).toEqual(['a', 'c']); expect(onServer()).toBeTruthy();
    // Ancienne version encore ouverte : elle les efface du compte, l'appareil à jour les remet.
    await set(1, null); await d.sync(1);
    await d.sync(0); await d.sync(0);
    expect(Object.keys((await get(0))!)).toEqual(['a', 'c']); expect(Object.keys(onServer()!)).toEqual(['a', 'c']);
  });

  it('3.16 notifications : vu ici et « plus tard » là-bas sont réunis, sans conflit', async () => {
    const d = await devices();
    await d.on(0, (db) => db.settings.update('main', { notifState: { 'task:a': { seen: '1' }, 'task:b': { seen: '1' } } }));
    await d.sync(0); await d.sync(1);
    await d.on(0, (db) => db.settings.update('main', { notifState: { 'task:a': { seen: '2' }, 'task:b': { seen: '1' } } }));
    await d.on(1, (db) => db.settings.update('main', { notifState: { 'task:a': { seen: '1' }, 'task:c': { snoozedUntil: 'x' } } })); // b effacée, c ajoutée
    await d.sync(0); await d.sync(1); await d.sync(0);
    const want = { 'task:a': { seen: '2' }, 'task:c': { snoozedUntil: 'x' } };
    for (const i of [0, 1]) expect((await d.on(i, (db) => db.settings.get('main')))?.notifState).toEqual(want);
  });

  it('3.14 réglages : première mise en commun, la version du compte gagne et aucun conflit n’est signalé', async () => {
    const d = await devices();
    for (const i of [0, 1]) { // compte déjà relié avec l'ancienne version : ombre sans apparence
      await d.on(i, (db) => db.settings.update('main', { theme: i ? 'clair' : 'nuit' }));
    }
    await d.sync(0);
    const sid = [...d.server.rows.values()].find((r) => r.type === 'b3_settings')!;
    await d.on(1, (db) => db.syncShadow.put({ k: 'settings:main', table: 'settings', pk: 'main', objectId: sid.id, rev: 0, data: {} }));
    await d.sync(1);
    expect((await d.on(1, (db) => db.settings.get('main')))?.theme).toBe('nuit');
    expect(await d.on(1, (db) => db.syncConflicts.count())).toBe(0);
  });

  it('3.14 grandes questions : synchronisées, et relues après une mise à jour de l’application', async () => {
    const d = await devices(); const id = '12121212-1212-4212-8212-121212121212';
    await d.sync(1);
    await d.on(0, (db) => db.questions.put({ id, title: 'Pourquoi ?', knowledgeIds: [] } as never));
    await d.sync(0);
    // l'ancienne version de l'appareil 2 avait dépassé cette ligne sans la garder
    await d.on(1, (db) => db.syncMeta.bulkPut([{ key: 'lastRev', value: 999 }, { key: 'typesVersion', value: 0 }]));
    await d.sync(1);
    expect((await d.on(1, (db) => db.questions.get(id)))?.title).toBe('Pourquoi ?');
  });

  it('3.14 coffre : rien ne part sans accord ; avec accord, document et fichier arrivent ; supprimer efface le fichier du serveur', async () => {
    const d = await devices(); const f = '13131313-1313-4313-8313-131313131313', v = '14141414-1414-4414-8414-141414141414';
    await d.on(0, async (db) => {
      await db.vault.put({ id: v, title: 'Passeport', kind: 'passeport' } as never);
      await db.vaultFiles.put({ id: f, docId: v, name: 'p.png', type: 'image/png', size: 3, blob: new Blob(['abc']), createdAt: '' });
    });
    await d.sync(0);
    expect([...d.server.rows.values()].some((r) => r.type.startsWith('b3_vault'))).toBe(false);
    expect(d.server.files.has(`u1/${f}`)).toBe(false);
    const on = { ...opts, includeVault: true };
    await d.sync(0, on); await d.sync(1, on);
    expect((await d.on(1, (db) => db.vault.get(v)))?.title).toBe('Passeport');
    expect((await d.on(1, (db) => db.vaultFiles.get(f)))?.blob).toBeTruthy();
    await d.on(0, (db) => db.vaultFiles.delete(f)); await d.sync(0, on);
    expect(d.server.files.has(`u1/${f}`)).toBe(false);
  });

  it('3.15 lecture par lots : beaucoup de lignes, changements locaux gardés, suppressions appliquées', async () => {
    const d = await devices();
    const id = (n: number) => `16161616-1616-4616-8616-${String(n).padStart(12, '0')}`;
    await d.on(0, (db) => db.tasks.bulkPut(Array.from({ length: 1200 }, (_, n) => task(id(n), `T${n}`))));
    await d.sync(0); await d.sync(1);
    expect(await d.on(1, (db) => db.tasks.count())).toBe(await d.on(0, (db) => db.tasks.count()));
    await d.on(0, async (db) => { await db.tasks.update(id(1), { title: 'Serveur' }); await db.tasks.update(id(2), { title: 'Serveur' }); await db.tasks.delete(id(3)); await db.tasks.delete(id(4)); });
    await d.on(1, async (db) => { await db.tasks.update(id(2), { important: true }); await db.tasks.update(id(4), { title: 'Modifiée ici' }); });
    await d.sync(0); await d.sync(1);
    const got = await d.on(1, (db) => db.tasks.bulkGet([id(1), id(2), id(3), id(4)]));
    expect(got[0]?.title).toBe('Serveur');
    expect(got[1]).toMatchObject({ title: 'Serveur', important: true }); // les deux changements sont réunis
    expect(got[2]).toBeUndefined();
    expect(await d.on(1, (db) => db.tasks.filter((t) => t.title === 'Modifiée ici').count())).toBe(1); // jamais perdue
  });

  it('3.15 envoi ciblé : seuls les éléments signalés partent, création, modification et suppression', async () => {
    const d = await devices(); const a = '17171717-1717-4717-8717-171717171717', b = '18181818-1818-4818-8818-181818181818';
    await d.on(0, (db) => db.tasks.bulkPut([task(a, 'A'), task(b, 'B')])); await d.sync(0);
    await d.on(0, async (db) => { await db.tasks.update(a, { title: 'A2' }); await db.tasks.delete(b); });
    const r = await d.sync(0, { ...opts, only: new Map([['tasks', new Set([a])]]) });
    expect(r.pushed).toBe(1);
    const r2 = await d.sync(0, { ...opts, only: new Map([['tasks', new Set([b])]]) });
    expect(r2.pushed).toBe(1);
    expect((await d.sync(0)).pushed).toBe(0); // le contrôle complet ne trouve rien d'oublié
  });

  it('3.14 fichier non téléchargé (réseau coupé) : gardé en attente, jamais pris pour une suppression', async () => {
    const d = await devices(); const f = '15151515-1515-4515-8515-151515151515';
    await d.on(0, (db) => db.files.put({ id: f, noteId: '', taskId: '', name: 'a', type: 'x', size: 1, blob: new Blob(['a']), createdAt: '' } as never));
    await d.sync(0);
    const kept = d.server.files.get(`u1/${f}`)!; d.server.files.delete(`u1/${f}`);
    await d.sync(1); await d.sync(1);
    expect([...d.server.rows.values()].find((r) => r.type === 'b3_files')?.deleted).toBe(false);
    d.server.files.set(`u1/${f}`, kept); await d.sync(1);
    expect(await d.on(1, (db) => db.files.count())).toBe(1);
  });

  it('pièces jointes : fichier envoyé au stockage et récupéré sur l’autre appareil', async () => {
    const d = await devices(); const f = '77777777-7777-4777-8777-777777777777';
    await d.on(0, (db) => db.files.put({ id: f, noteId: null, taskId: null, name: 'photo.png', type: 'image/png', size: 3, blob: new Blob(['abc'], { type: 'image/png' }), createdAt: '2026-12-11T08:00:00.000Z' } as never));
    await d.sync(0);
    expect(d.server.files.has(`u1/${f}`)).toBe(true);
    expect(JSON.stringify([...d.server.rows.values()].find((r) => r.type === 'b3_files')?.data)).not.toContain('blob');
    await d.sync(1);
    const got = await d.on(1, (db) => db.files.get(f));
    expect(got?.name).toBe('photo.png'); expect(got?.blob).toBeTruthy();
  });

  it('3.18 projets : projet, personne et fichier d’un domaine arrivent sur l’autre appareil', async () => {
    const d = await devices();
    const p = await d.on(0, async () => {
      const x = await P.createProject({ title: 'Formation' });
      const w = await P.createPerson({ name: 'Awa' });
      await P.setRole(x.id, { personId: w.id, role: 'associée', expects: '', followUp: null });
      await P.addDomainFile(x.id, 'identity', new File(['logo'], 'logo.txt', { type: 'text/plain' }));
      return x;
    });
    await d.on(0, async () => { const r = d.server.remote('u1'); await syncOnce(r, opts); await syncFiles(r, opts); });
    await d.on(1, async () => { const r = d.server.remote('u1'); await syncOnce(r, opts); await syncFiles(r, opts); });
    const got = await d.on(1, async (db) => ({ p: await db.projects.get(p.id), who: await db.people.toArray(), list: await db.lists.get(p.listId!), files: await db.files.where('projectId').equals(p.id).toArray() }));
    expect(got.p).toMatchObject({ title: 'Formation', people: [{ role: 'associée' }] });
    expect(got.p!.domains).toHaveLength(6);
    expect(got.who[0].name).toBe('Awa');
    expect(got.list!.title).toBe('Formation');
    expect(got.files[0]).toMatchObject({ domainId: 'identity', name: 'logo.txt' });
    expect([...new Set([...d.server.rows.values()].map((r) => r.type))]).toEqual(expect.arrayContaining(['b3_projects', 'b3_people']));
  });

  it('autre compte sur le même appareil : on repart de zéro côté synchronisation, sans effacer les données', async () => {
    const d = await devices();
    await d.on(0, (db) => db.tasks.put(task('88888888-8888-4888-8888-888888888888', 'Locale'))); await d.sync(0);
    expect(await d.on(0, (db) => db.syncShadow.count())).toBeGreaterThan(0);
    expect(await d.on(0, () => bindAccount('u2'))).toBe('new');
    expect(await d.on(0, (db) => db.syncShadow.count())).toBe(0);
    expect(await d.on(0, (db) => db.tasks.count())).toBeGreaterThan(0);
  });

  it('rien à envoyer quand rien n’a changé (idempotent)', async () => {
    const d = await devices();
    await d.on(0, (db) => db.tasks.put(task('99999999-9999-4999-8999-999999999999', 'X')));
    const r1 = await d.sync(0); const r2 = await d.sync(0);
    expect(r1.pushed).toBeGreaterThan(0); expect(r2.pushed).toBe(0);
  });
});

describe('Synchronisation : suppression contre modification', () => {
  it('supprimé ici, modifié ailleurs avant l’envoi : l’élément est remis en place et signalé', async () => {
    const d = await devices(); const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    await d.on(0, (db) => db.tasks.put(task(id, 'Partagée'))); await d.sync(0); await d.sync(1);
    await d.on(1, (db) => db.tasks.update(id, { title: 'Modifiée sur B' })); await d.sync(1);
    await d.on(0, (db) => db.tasks.delete(id)); await d.sync(0);
    expect((await d.on(0, (db) => db.tasks.get(id)))?.title).toBe('Modifiée sur B');
    expect((await d.on(0, (db) => db.syncConflicts.toArray()))[0].kind).toBe('restored');
  });
});

describe('3.17.1 : un fichier ne retarde jamais les données', () => {
  const file = (id: string) => ({ id, noteId: '', taskId: '', name: 'a', type: 'x', size: 1, blob: new Blob(['a']), createdAt: '' }) as never;
  it('envoi de fichier bloqué : la tâche part quand même', async () => {
    const d = await devices(), t = crypto.randomUUID(), f = crypto.randomUUID();
    await d.on(0, async (db) => { await db.files.put(file(f)); await db.tasks.put(task(t, 'Appeler')); });
    const stuck = { ...d.server.remote('u1'), upload: () => new Promise<void>(() => undefined) };
    await d.on(0, () => syncData(stuck, opts));
    const types = [...d.server.rows.values()].map((r) => r.type);
    expect(types).toContain('b3_tasks');
    expect(types).not.toContain('b3_files');
  });
  it('fichier reçu mais pas encore téléchargé : jamais supprimé du compte, puis récupéré', async () => {
    const d = await devices(), f = crypto.randomUUID();
    await d.on(0, (db) => db.files.put(file(f))); await d.sync(0);
    const r = await d.on(1, () => syncData(d.server.remote('u1'), opts));
    expect(r.pendingFiles).toBe(1);
    const off = { ...d.server.remote('u1'), download: async () => { throw new Error('réseau'); } };
    expect((await d.on(1, () => syncFiles(off, opts))).pendingFiles).toBe(1);
    expect([...d.server.rows.values()].find((x) => x.type === 'b3_files')?.deleted).toBe(false);
    expect((await d.on(1, () => syncFiles(d.server.remote('u1'), opts))).pendingFiles).toBe(0);
    expect(await d.on(1, (db) => db.files.count())).toBe(1);
  });
});
