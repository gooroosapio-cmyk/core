import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTestDb, type BykDB } from '../src/data/db';
import * as K from '../src/data/atlas';
import * as Q from '../src/data/questions';
import { buildBackup, restoreBackup } from '../src/data/backup';
import { goalHorizon } from '../src/domain/goals';
import { themeChoice } from '../src/domain/theme';
import { SYNC_TABLES } from '../src/sync/engine';

let db: BykDB;
let n = 0;
beforeEach(async () => { db = useTestDb(`v314-${n++}`); await db.open(); });

const card = (title: string, domain: 'human' | 'world' | 'value') =>
  K.createKnowledge({ title, domain } as Parameters<typeof K.createKnowledge>[0], '2026-12-29', true);

describe('3.14 : horizon des objectifs', () => {
  it("se calcule d'après l'échéance, et le choix manuel l'emporte", () => {
    const today = '2026-12-29';
    expect(goalHorizon({ deadline: null }, today)).toBeNull();
    expect(goalHorizon({ deadline: '2026-12-01' }, today)).toBe('short');
    expect(goalHorizon({ deadline: '2027-03-15' }, today)).toBe('short');
    expect(goalHorizon({ deadline: '2027-09-01' }, today)).toBe('medium');
    expect(goalHorizon({ deadline: '2028-06-01' }, today)).toBe('long');
    expect(goalHorizon({ deadline: '2027-01-15', horizon: 'long' }, today)).toBe('long');
  });
});

describe('3.14 : grandes questions', () => {
  it('regroupe des fiches de domaines différents, dans un ordre réglable', async () => {
    const a = await card('Neuroplasticité', 'human');
    const b = await card("Système d'activation réticulaire", 'human');
    const c = await card('Révolution industrielle', 'world');
    const q = await Q.createQuestion('  Comment fonctionne le cerveau ?  ');
    expect(q.title).toBe('Comment fonctionne le cerveau ?');
    await Q.addToQuestion(q.id, a.id);
    await Q.addToQuestion(q.id, b.id);
    await Q.addToQuestion(q.id, c.id);
    await Q.addToQuestion(q.id, a.id); // pas de doublon
    expect((await db.questions.get(q.id))!.knowledgeIds).toEqual([a.id, b.id, c.id]);
    await Q.moveInQuestion(q.id, c.id, -1);
    expect((await db.questions.get(q.id))!.knowledgeIds).toEqual([a.id, c.id, b.id]);
    await Q.removeFromQuestion(q.id, a.id);
    expect((await db.questions.get(q.id))!.knowledgeIds).toEqual([c.id, b.id]);
  });

  it('supprimer une fiche la retire des questions ; supprimer une question garde les fiches', async () => {
    const a = await card('A', 'human');
    const q = await Q.createQuestion('Q');
    await Q.addToQuestion(q.id, a.id);
    await K.deleteKnowledge(a.id);
    expect((await db.questions.get(q.id))!.knowledgeIds).toEqual([]);
    const b = await card('B', 'world');
    await Q.addToQuestion(q.id, b.id);
    await Q.deleteQuestion(q.id);
    expect(await db.knowledge.get(b.id)).toBeTruthy();
  });

  it('passe par la sauvegarde et reste hors synchronisation', async () => {
    const q = await Q.createQuestion('Q');
    const backup = await buildBackup();
    expect(backup.data.questions.map((x) => x.id)).toEqual([q.id]);
    await db.questions.clear();
    await restoreBackup(backup);
    expect((await db.questions.get(q.id))?.title).toBe('Q');
    expect((SYNC_TABLES as readonly string[]).includes('questions')).toBe(false);
  });
});

describe('3.14 : thème Lavande claire', () => {
  it('est le style clair des nouvelles installations', () => {
    expect(themeChoice({ theme: 'clair' })).toEqual({ mode: 'light', light: 'clair', dark: 'graphite' });
  });
});
