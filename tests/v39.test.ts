import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTestDb, type BykDB } from '../src/data/db';
import * as A from '../src/data/actions';
import { resetDevice } from '../src/data/backup';
import { DEFAULT_SETTINGS } from '../src/data/types';
import { effectiveTheme, themeChoice } from '../src/domain/theme';

let db: BykDB;
let n = 0;
beforeEach(async () => { db = useTestDb(`v39-${n++}`); await db.open(); });

describe('3.9 : mode clair, sombre ou système', () => {
  it('reprend les anciens réglages', () => {
    expect(themeChoice({ theme: 'auto' })).toEqual({ mode: 'system', light: 'ivory', dark: 'graphite' });
    expect(themeChoice({ theme: 'midnight' })).toMatchObject({ mode: 'dark', dark: 'midnight' });
    expect(themeChoice({ theme: 'beige' })).toMatchObject({ mode: 'light', light: 'beige' });
  });
  it('« Système » suit l’appareil avec les styles choisis', () => {
    const s = { theme: 'auto' as const, colorMode: 'system' as const, lightTheme: 'white' as const, darkTheme: 'forest' as const };
    expect(effectiveTheme(s, false)).toBe('white');
    expect(effectiveTheme(s, true)).toBe('forest');
    expect(effectiveTheme({ ...s, colorMode: 'dark' }, false)).toBe('forest');
  });
});

describe('3.9 : déconnexion hermétique', () => {
  it('retire toutes les données (coffre compris), garde l’apparence, remet les réglages du compte à zéro', async () => {
    await A.createTask('Secret du compte A');
    await A.updateSettings({ theme: 'graphite', colorMode: 'dark', accent: 'bleu', rates: [{ currency: 'USD', rate: 600, date: '2026-12-01' }], navFold: ['memory'] });
    await db.vault.put({ id: 'v1' } as never);
    await db.syncMeta.put({ key: 'uid', value: 'compte-a' });
    await resetDevice({ vault: true, syncEnabled: false, settings: true });
    expect(await db.tasks.count()).toBe(0);
    expect(await db.vault.count()).toBe(0);
    expect(await db.syncMeta.get('uid')).toBeUndefined();
    const s = await db.settings.get('main');
    expect(s).toMatchObject({ theme: 'graphite', colorMode: 'dark', accent: 'bleu', navFold: ['memory'] });
    expect(s!.rates).toEqual(DEFAULT_SETTINGS.rates);
    expect((await db.lists.toArray()).map((l) => l.id)).toEqual(['tasks']);
  });
});
