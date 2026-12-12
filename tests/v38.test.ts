import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTestDb, type BykDB } from '../src/data/db';
import * as A from '../src/data/actions';
import { search } from '../src/domain/views';
import { authMessage } from '../src/sync/client';

let db: BykDB;
let n = 0;
beforeEach(async () => { db = useTestDb(`v38-${n++}`); await db.open(); });
const data = async () => ({ tasks: await db.tasks.toArray(), notes: await db.notes.toArray(), lists: await db.lists.toArray() });

describe('3.8 : recherche sans doublon', () => {
  it('titre seul trouvé : pas d’extrait qui répète le titre', async () => {
    await A.createTask('Appeler le plombier');
    const [h] = search('plombier', await data(), false);
    expect(h.title).toBe('Appeler le plombier');
    expect(h.excerpt).toBe('');
  });
  it('mot trouvé dans la description : extrait de la description et emplacement', async () => {
    const t = await A.createTask('Courses');
    await A.updateTask(t.id, { description: 'Penser au lait d’amande et aux œufs' });
    const [h] = search('amande', await data(), false);
    expect(h.excerpt).toContain('amande');
    expect(h.excerpt).not.toContain('Courses');
    expect(h.origin).toContain('trouvé dans description');
  });
});

describe('3.8 : messages de connexion', () => {
  it('traduit les erreurs de lien et de Google', () => {
    expect(authMessage(new Error('Email link is invalid or has expired'))).toMatch(/expiré/);
    expect(authMessage(new Error('access_denied'))).toMatch(/Google/);
    expect(authMessage(new Error('Unable to exchange external code'))).toMatch(/Google|Supabase/);
    expect(authMessage(new Error('Email not confirmed'))).toMatch(/Confirme d’abord/);
  });
});
