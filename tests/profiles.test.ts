import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { BykDB, LEGACY_DB, openProfileDb, profileDbName } from '../src/data/db';
import * as dbmod from '../src/data/db';
import { copyGuestData, guestDataCount } from '../src/data/profiles';
import { greetName, greeting } from '../src/domain/greeting';

const A = '11111111-aaaa-4aaa-8aaa-111111111111';
const B = '22222222-bbbb-4bbb-8bbb-222222222222';
const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k),
};
const task = (id: string, title: string) => ({ id, title, listId: 'tasks', status: 'todo', important: false, createdAt: '2026-01-01', updatedAt: '2026-01-01' });

beforeEach(async () => {
  store.clear();
  for (const n of await Dexie.getDatabaseNames()) await Dexie.delete(n);
});

describe('profils hermétiques : nom de base', () => {
  it('invité garde l’ancienne base si elle n’appartient à aucun compte', () => {
    expect(profileDbName(null, 'guest')).toBe(LEGACY_DB);
    expect(profileDbName(A, 'guest')).toBe(`${LEGACY_DB}-${A}`);
  });
  it('l’ancienne base reliée à un compte reste à ce compte ; l’invité et les autres comptes ont une base neuve', () => {
    expect(profileDbName(A, A)).toBe(LEGACY_DB);
    expect(profileDbName(null, A)).toBe(`${LEGACY_DB}-guest`);
    expect(profileDbName(B, A)).toBe(`${LEGACY_DB}-${B}`);
  });
  it('un identifiant invalide est traité comme invité', () => {
    expect(profileDbName('../x', 'guest')).toBe(LEGACY_DB);
  });
});

describe('profils hermétiques : ouverture', () => {
  it('les données de test d’un compte ne sont visibles ni par l’invité ni par un autre compte', async () => {
    const legacy = new BykDB(LEGACY_DB);
    await legacy.open();
    await legacy.syncMeta.put({ key: 'uid', value: A });
    await legacy.tasks.add(task('t1', 'Donnée de test') as never);
    legacy.close();

    let d = await openProfileDb(null);
    expect(d.name).toBe(`${LEGACY_DB}-guest`);
    expect(await d.tasks.count()).toBe(0);

    d = await openProfileDb(B);
    expect(d.name).toBe(`${LEGACY_DB}-${B}`);
    expect(await d.tasks.count()).toBe(0);

    d = await openProfileDb(A);
    expect(d.name).toBe(LEGACY_DB);
    expect(await d.tasks.count()).toBe(1);
    d.close();
  });

  it('copie explicite des données invité vers un compte, sans rien remplacer', async () => {
    let d = await openProfileDb(null);
    await d.tasks.bulkAdd([task('g1', 'Invité 1'), task('same', 'Version invité')] as never);
    d = await openProfileDb(A);
    await d.tasks.add(task('same', 'Version compte') as never);
    expect(await guestDataCount()).toBe(2);
    expect(await copyGuestData()).toBe(1);
    expect((await dbmod.db.tasks.get('same'))?.title).toBe('Version compte');
    expect(await dbmod.db.tasks.count()).toBe(2);
    d = await openProfileDb(null);
    expect(await d.tasks.count()).toBe(2); // l'invité garde sa copie
    expect(await guestDataCount()).toBe(0); // en invité : rien à proposer
    d.close();
  });
});

describe('salutation', () => {
  it('prénom saisi, sinon prénom du compte, sinon rien', () => {
    expect(greetName({ firstName: ' Patrick ' }, 'Autre Nom')).toBe('Patrick');
    expect(greetName({}, 'Jean Dupont')).toBe('Jean');
    expect(greetName({}, null)).toBe('');
    expect(greeting(15, 'Jean')).toBe('Bon après-midi, Jean !');
    expect(greeting(9, '')).toBe('Bonjour !');
  });
});
