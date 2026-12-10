import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { BykDB } from '../src/db/db';
import { naturalId, Repo } from '../src/db/repo';

const U = '11111111-1111-1111-1111-111111111111';
const fresh = () => new Repo(new BykDB(`unit_${Math.random()}`), U);

describe('Dépôt local', () => {
  it('écrit l’objet et l’opération dans la même transaction', async () => {
    const r = fresh();
    const id = await r.create('thought', { text: 'a' });
    expect((await r.get(id))?.data.text).toBe('a');
    const ops = await r.db.outbox.toArray();
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ objectId: id, kind: 'upsert', baseRev: null, patch: { text: 'a' } });
  });

  it('une modification n’envoie que les champs changés, avec leur valeur de base', async () => {
    const r = fresh();
    const id = await r.create('thought', { text: 'a', tags: [] });
    await r.update(id, { text: 'b', tags: [] });
    const ops = await r.db.outbox.toArray();
    expect(ops).toHaveLength(2);
    expect(ops[1].patch).toEqual({ text: 'b' });
    expect(ops[1].base).toEqual({ text: 'a' });
  });

  it('une modification sans changement ne crée aucune opération', async () => {
    const r = fresh();
    const id = await r.create('thought', { text: 'a' });
    await r.update(id, { text: 'a' });
    expect(await r.db.outbox.count()).toBe(1);
  });

  it('corbeille réversible, puis purge définitive', async () => {
    const r = fresh();
    const id = await r.create('thought', { text: 'a' });
    await r.trash(id);
    expect(await r.list('thought')).toHaveLength(0);
    expect(await r.list('thought', { includeTrashed: true })).toHaveLength(1);
    await r.restore(id);
    expect(await r.list('thought')).toHaveLength(1);
    await r.purge(id);
    expect(await r.get(id)).toBeUndefined();
    const last = (await r.db.outbox.toArray()).at(-1);
    expect(last?.kind).toBe('delete');
  });

  it('identifiant déterministe pour un objet métier unique', () => {
    expect(naturalId(U, 'occurrence', 'R1:2026-12-07')).toBe(naturalId(U, 'occurrence', 'R1:2026-12-07'));
    expect(naturalId(U, 'occurrence', 'R1:2026-12-07')).not.toBe(naturalId(U, 'occurrence', 'R1:2026-12-08'));
  });

  it('les bases de deux comptes sont séparées', async () => {
    const a = new Repo(new BykDB('byakugan_userA_unit'), 'A');
    const b = new Repo(new BykDB('byakugan_userB_unit'), 'B');
    await a.create('thought', { text: 'secret A' });
    expect(await b.list('thought')).toHaveLength(0);
  });
});
