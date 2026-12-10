/**
 * Scénarios bout en bout : deux « appareils » (deux bases IndexedDB distinctes)
 * synchronisés via les vraies fonctions SQL sur un PostgreSQL local.
 */
import 'fake-indexeddb/auto';
import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { BykDB } from '../src/db/db';
import { Repo } from '../src/db/repo';
import { SyncEngine } from '../src/sync/engine';
import { PgTransport } from './pgTransport';
import { buildFullExport } from '../src/core/exporter';
import { applyImport, planImport } from '../src/core/importer';
(globalThis as Record<string, unknown>).__APP_VERSION__ = 'test';

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const pool = new pg.Pool({ max: 4 });
let n = 0;

function device(userId = A, name = `dev${++n}`) {
  const db = new BykDB(`test_${name}_${Date.now()}`);
  const t = new PgTransport(pool, userId);
  const repo = new Repo(db, userId);
  const engine = new SyncEngine(db, t);
  let online = true;
  engine.isOnline = () => online;
  return { db, t, repo, engine, name: db.name, setOnline(v: boolean) { online = v; t.offline = !v; } };
}

beforeEach(async () => {
  await pool.query('truncate public.objects, public.sync_ops, public.sync_conflicts');
});
afterAll(async () => { await pool.end(); });

describe('Scénarios de synchronisation', () => {
  it('Pensée créée hors ligne, app fermée, réseau retrouvé → visible sur le 2e appareil', async () => {
    const fold = device();
    fold.setOnline(false);
    const id = await fold.repo.create('thought', { text: 'Idée capturée dans le bus' });
    await fold.engine.sync();
    expect(fold.engine.getStatus().phase).toBe('offline');
    expect(fold.engine.getStatus().pending).toBe(1);

    // Fermeture complète de l'application puis réouverture
    fold.db.close();
    const reopened = new BykDB(fold.name);
    const engine2 = new SyncEngine(reopened, fold.t);
    expect(await reopened.outbox.count()).toBe(1);
    expect((await reopened.objects.get(id))?.data.text).toBe('Idée capturée dans le bus');

    // Retour du réseau
    fold.t.offline = false;
    await engine2.sync();
    expect(engine2.getStatus().phase).toBe('idle');
    expect(engine2.getStatus().pending).toBe(0);
    expect(engine2.getStatus().lastSuccessAt).not.toBeNull();

    const pc = device();
    await pc.engine.sync();
    const onPc = await pc.repo.get(id);
    expect(onPc?.data.text).toBe('Idée capturée dans le bus');
  });

  it('Accusé perdu puis nouvelle tentative → aucune duplication', async () => {
    const d = device();
    await d.repo.create('knowledge', { title: 'Intérêts composés' });
    d.t.failNextAfterCommit = true;
    await d.engine.sync();
    expect(d.engine.getStatus().phase).not.toBe('idle');
    expect(await d.db.outbox.count()).toBe(1);
    await d.engine.sync();
    expect(await d.db.outbox.count()).toBe(0);
    const { rows } = await pool.query("select count(*)::int as c from public.objects where type='knowledge'");
    expect(rows[0].c).toBe(1);
    const ops = await pool.query('select count(*)::int as c from public.sync_ops');
    expect(ops.rows[0].c).toBe(1);
  });

  it('Modifications compatibles sur deux appareils → fusion', async () => {
    const a = device(); const b = device();
    const id = await a.repo.create('thought', { text: 'base' });
    await a.engine.sync(); await b.engine.sync();
    await a.repo.update(id, { title: 'Titre Fold' });
    await b.repo.update(id, { tags: ['finance'] });
    await a.engine.sync(); await b.engine.sync(); await a.engine.sync();
    for (const d of [a, b]) {
      const o = await d.repo.get(id);
      expect(o?.data.title).toBe('Titre Fold');
      expect(o?.data.tags).toEqual(['finance']);
    }
    expect(b.engine.getStatus().conflicts).toBe(0);
  });

  it('Même champ modifié sur deux appareils → conflit visible, puis résolution', async () => {
    const a = device(); const b = device();
    const id = await a.repo.create('thought', { text: 'v0' });
    await a.engine.sync(); await b.engine.sync();
    await a.repo.update(id, { text: 'version Fold' });
    await b.repo.update(id, { text: 'version PC' });
    await a.engine.sync();
    await b.engine.sync();
    expect(b.engine.getStatus().conflicts).toBe(1);
    const [c] = await b.db.conflicts.toArray();
    const f = (c.fields as Record<string, { local: string; remote: string }>).text;
    expect(f.local).toBe('version PC');
    expect(f.remote).toBe('version Fold');
    // Serveur non écrasé
    const srv = await pool.query('select data from public.objects where id=$1', [id]);
    expect(srv.rows[0].data.text).toBe('version Fold');
    // L'utilisateur garde sa version PC
    await b.engine.resolveConflict(c.opId, (oid) => b.repo.resolveFields(oid, { text: 'version PC' }, { text: 'version Fold' }));
    await b.engine.sync(); await a.engine.sync();
    expect((await a.repo.get(id))?.data.text).toBe('version PC');
    expect((await b.repo.get(id))?.data.text).toBe('version PC');
    expect(b.engine.getStatus().conflicts).toBe(0);
  });

  it('Suppression synchronisée et pas de réapparition', async () => {
    const a = device(); const b = device();
    const id = await a.repo.create('action', { title: 'Appeler la banque' });
    await a.engine.sync(); await b.engine.sync();
    await a.repo.purge(id);
    await a.engine.sync(); await b.engine.sync();
    expect(await b.repo.get(id)).toBeUndefined();
    const srv = await pool.query('select deleted, data from public.objects where id=$1', [id]);
    expect(srv.rows[0].deleted).toBe(true);
    expect(srv.rows[0].data).toEqual({});
  });

  it('Occurrence validée sur deux appareils hors ligne → une seule occurrence', async () => {
    const a = device(); const b = device();
    a.setOnline(false); b.setOnline(false);
    const ida = await a.repo.create('occurrence', { routineId: 'R1', date: '2026-12-07', state: 'standard' }, { naturalKey: 'R1:2026-12-07' });
    const idb = await b.repo.create('occurrence', { routineId: 'R1', date: '2026-12-07', state: 'standard' }, { naturalKey: 'R1:2026-12-07' });
    expect(ida).toBe(idb); // identifiant déterministe
    a.setOnline(true); b.setOnline(true);
    await a.engine.sync(); await b.engine.sync();
    const { rows } = await pool.query("select count(*)::int as c from public.objects where type='occurrence'");
    expect(rows[0].c).toBe(1);
  });

  it('Isolation : un second compte ne récupère rien du premier', async () => {
    const a = device(A); const intruder = device(B);
    await a.repo.create('thought', { text: 'privé' });
    await a.engine.sync();
    await intruder.engine.sync();
    expect(await intruder.db.objects.count()).toBe(0);
  });

  it('Expiration de session : opérations conservées', async () => {
    const d = device();
    await d.repo.create('thought', { text: 'à garder' });
    const orig = d.t.push.bind(d.t);
    d.t.push = async () => { const { TransportError } = await import('../src/sync/transport'); throw new TransportError('JWT expired', 'auth'); };
    await d.engine.sync();
    expect(d.engine.getStatus().phase).toBe('auth');
    expect(d.engine.getStatus().pending).toBe(1);
    d.t.push = orig;
    await d.engine.sync();
    expect(d.engine.getStatus().pending).toBe(0);
  });

  it('Restauration sur un nouvel appareil du même compte, puis synchro → aucun doublon, aucun écrasement silencieux (T45, SYN-10, UX-14)', async () => {
    const fold = device();
    const t = await fold.repo.create('thought', { text: 'À garder' });
    await fold.repo.create('routine', { title: 'Lecture', status: 'active' });
    await fold.engine.sync();
    const text = JSON.stringify(await buildFullExport(fold.db, A));
    await fold.repo.update(t, { text: 'Modifiée après la sauvegarde' });
    await fold.engine.sync();

    const fresh = device();
    fresh.setOnline(false);
    await applyImport(fresh.repo, await planImport(fresh.repo, text, 'merge'));
    fresh.setOnline(true);
    await fresh.engine.sync();
    const { rows } = await pool.query('select count(*)::int as n from public.objects where owner_id = $1', [A]);
    expect(rows[0].n).toBe(2);
    // L'objet modifié depuis la sauvegarde donne un conflit explicite, l'autre s'aligne sans conflit
    const conflicts = await fresh.db.conflicts.toArray();
    expect(conflicts.map((c) => c.objectId)).toEqual([t]);
    // La version la plus récente du serveur n'est pas écrasée par l'ancienne sauvegarde
    await fold.engine.sync();
    expect((await fold.repo.get(t))?.data.text).toBe('Modifiée après la sauvegarde');
  });
});
