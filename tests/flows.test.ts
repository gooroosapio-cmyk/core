import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { BykDB } from '../src/db/db';
import { Repo } from '../src/db/repo';
import { closeSession, manualSession, pauseSession, startSession } from '../src/core/sessions';
import { convertThoughtToAction } from '../src/core/triage';

const U = '22222222-2222-2222-2222-222222222222';
const fresh = () => new Repo(new BykDB(`flow_${Math.random()}`), U);

describe('PLONGÉE et clôture (S05/S06)', () => {
  it('démarrer passe l’action en cours ; une seule session active', async () => {
    const r = fresh();
    const a = await r.create('action', { title: 'Écrire', status: 'todo' });
    const s = await startSession(r, { actionId: a, label: 'Écrire', plannedMin: 25 });
    expect((await r.get(a))?.data.status).toBe('in_progress');
    await expect(startSession(r, { actionId: null, label: 'x', plannedMin: 5 })).rejects.toThrow();
    expect((await r.get(s))?.data.state).toBe('running');
  });

  it('T: le minuteur ne valide jamais l’action ; seul « complet » la termine, avec preuve', async () => {
    const r = fresh();
    const a = await r.create('action', { title: 'Livrer', status: 'todo', proofRequired: true });
    const sid = await startSession(r, { actionId: a, label: 'Livrer', plannedMin: 5 });
    await pauseSession(r, (await r.get(sid))!);
    expect((await r.get(a))?.data.status).toBe('in_progress');
    await closeSession(r, (await r.get(sid))!, { outcome: 'complete', result: 'v1', durationSec: 300, proof: 'lien PR' });
    const act = (await r.get(a))!;
    expect(act.data.status).toBe('done');
    const proof = await r.get(String(act.data.proofId));
    expect(proof?.type).toBe('proof');
    expect(proof?.data.status).toBe('declared');
    expect((await r.get(sid))?.data).toMatchObject({ state: 'finished', effectiveSec: 300, outcome: 'complete' });
  });

  it('partiel : action ouverte avec prochaine étape ; abandon : action inchangée', async () => {
    const r = fresh();
    const a = await r.create('action', { title: 'A', status: 'todo' });
    let sid = await startSession(r, { actionId: a, label: 'A', plannedMin: 10 });
    await closeSession(r, (await r.get(sid))!, { outcome: 'partial', result: '', durationSec: 120, nextStep: 'relire' });
    expect((await r.get(a))?.data).toMatchObject({ status: 'in_progress', nextStep: 'relire' });
    sid = await startSession(r, { actionId: a, label: 'A', plannedMin: 10 });
    await closeSession(r, (await r.get(sid))!, { outcome: 'abandoned', result: '', durationSec: 10, keep: false });
    expect((await r.get(a))?.data.status).toBe('in_progress');
    expect((await r.get(sid))?.data.trashedAt).toBeTruthy();
  });

  it('session manuelle : datée, sans effet sur l’action', async () => {
    const r = fresh();
    const a = await r.create('action', { title: 'B', status: 'todo' });
    const sid = await manualSession(r, a, 'B', 30, '2026-12-06');
    expect((await r.get(sid))?.data).toMatchObject({ manual: true, effectiveSec: 1800, effectiveDate: '2026-12-06' });
    expect((await r.get(a))?.data.status).toBe('todo');
  });
});

describe('SAS : conversion pensée → action', () => {
  it('crée un brouillon relié, conserve l’original, est idempotente', async () => {
    const r = fresh();
    const t = await r.create('thought', { text: 'Appeler le notaire\nau sujet du bail', status: 'inbox' });
    const id = await convertThoughtToAction(r, (await r.get(t))!);
    const act = (await r.get(id))!;
    expect(act.data).toMatchObject({ title: 'Appeler le notaire', status: 'draft', sourceThoughtId: t });
    const th = (await r.get(t))!;
    expect(th.data).toMatchObject({ text: 'Appeler le notaire\nau sujet du bail', status: 'act', convertedTo: id });
    const rel = await r.list('relation');
    expect(rel).toHaveLength(1);
    expect(rel[0].data).toMatchObject({ kind: 'ASSOCIE_A', fromId: id, toId: t });
    expect(await convertThoughtToAction(r, th)).toBe(id);
    expect(await r.list('action')).toHaveLength(1);
  });
});

describe('Mission du jour (clé naturelle)', () => {
  it('upsertNatural crée puis met à jour le même objet', async () => {
    const r = fresh();
    const a = await r.upsertNatural('mission', 'day:2026-12-07', { date: '2026-12-07', availabilityMin: 25 });
    const b = await r.upsertNatural('mission', 'day:2026-12-07', { primaryId: 'x', pinned: true });
    expect(a).toBe(b);
    expect((await r.get(a))?.data).toMatchObject({ availabilityMin: 25, primaryId: 'x', pinned: true });
  });
});
