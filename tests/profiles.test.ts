import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { BykDB, LEGACY_DB, openProfileDb, profileDbName } from '../src/data/db';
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

});

describe('salutation', () => {
  it('prénom saisi, sinon prénom du compte, sinon rien', () => {
    expect(greetName({ firstName: 'Local' }, { firstName: ' Patrick ', name: 'Séné Patrick' })).toBe('Patrick');
    expect(greetName({ firstName: ' Patrick ' }, { name: 'Autre Nom' })).toBe('Patrick');
    expect(greetName({}, { name: 'Jean Dupont' })).toBe('Jean');
    expect(greetName({}, null)).toBe('');
    expect(greeting(15, 'Jean')).toBe('Bon après-midi, Jean !');
    expect(greeting(12, 'Jean')).toBe('Bon après-midi, Jean !');
    expect(greeting(11, 'Jean')).toBe('Bonjour, Jean !');
    expect(greeting(3, '')).toBe('Bonjour !');
    expect(greeting(19, 'Jean')).toBe('Bonsoir, Jean !');
  });
});
