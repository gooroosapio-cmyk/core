import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { BykDB } from '../src/db/db';
import { Repo } from '../src/db/repo';
import { evaluate, logQuotaEvent, recordOccurrence, dropout } from '../src/core/pulse';
import { convertThoughtToDecision, decisionsDue, recordDecision, reviewDecision, reviseDecision, updateDecision } from '../src/core/forge';
import { linksOf } from '../src/core/links';
import { usedValues } from '../src/core/cortex';

const U = '66666666-6666-6666-6666-666666666666';
const fresh = () => new Repo(new BykDB(`l3_${Math.random()}`), U);
const get = async (r: Repo, id: string) => (await r.get(id))!;
const daily = (start: string, extra: Record<string, unknown> = {}) => ({ title: 'Lecture', status: 'active', start, versions: [{ from: start, cadence: { kind: 'daily' } }], levels: { binary: true }, pauses: [], essential: true, ...extra });

describe('PULSE — occurrences (T22, T42)', () => {
  it('une seule occurrence par créneau, même validée deux fois ; correction avec motif et historique', async () => {
    const r = fresh();
    const id = await r.create('routine', daily('2026-12-01'));
    const o = await get(r, id);
    const v = evaluate([o], [], '2026-12-03', '2026-12-03')[0];
    const slot = v.slots.find((s) => s.slot.date === '2026-12-03')!.slot;
    await recordOccurrence(r, o, slot, { status: 'done' });
    await expect(recordOccurrence(r, o, slot, { status: 'missed' })).rejects.toThrow('motif');
    await recordOccurrence(r, o, slot, { status: 'missed', motive: 'erreur de saisie' });
    const occ = await r.list('occurrence');
    expect(occ).toHaveLength(1);
    expect(occ[0].data.status).toBe('missed');
    expect((occ[0].data.history as { note: string }[]).at(-1)!.note).toContain('erreur de saisie');
  });
  it('jours sans donnée : inconnus, jamais réussis ; décrochage compté', async () => {
    const r = fresh();
    const id = await r.create('routine', daily('2026-12-01'));
    const v = evaluate([await get(r, id)], [], '2026-12-05', '2026-12-05');
    expect(v[0].slots.filter((s) => s.slot.date < '2026-12-05').every((s) => s.state === 'unknown')).toBe(true);
    expect(v[0].streak.current).toBe(0);
    expect(dropout(v, '2026-12-05')).toBe(4);
  });
  it('quota hebdomadaire : séances séparées, jours distincts, retrait puis rajout', async () => {
    const r = fresh();
    const id = await r.create('routine', { ...daily('2026-11-30'), versions: [{ from: '2026-11-30', cadence: { kind: 'quota', perWeek: 2, distinctDays: true } }] });
    const o = await get(r, id);
    const view = () => r.list('occurrence').then((occ) => evaluate([o], occ, '2026-12-03', '2026-12-06')[0]);
    let v = await view();
    const week = v.slots[0].slot;
    expect(week.week).toBe(true);
    await logQuotaEvent(r, o, week, '2026-12-01', v.events, true);
    v = await view();
    await expect(logQuotaEvent(r, o, week, '2026-12-01', v.events, true)).rejects.toThrow('jours distincts');
    const e2 = await logQuotaEvent(r, o, week, '2026-12-02', v.events, true);
    v = await view();
    expect(v.slots[0].state).toBe('standard');
    await r.trash(e2);
    v = await view();
    expect(v.slots[0].state).not.toBe('standard');
    await logQuotaEvent(r, o, week, '2026-12-02', v.events, true);
    v = await view();
    expect(v.slots[0].state).toBe('standard');
  });
});

describe('FORGE — décisions (S22)', () => {
  it('consigner fige le raisonnement ; réexamen séparé ; révision liée', async () => {
    const r = fresh();
    const t = await r.create('thought', { text: 'Changer de banque ?', status: 'explore' });
    const id = await convertThoughtToDecision(r, await get(r, t));
    expect((await get(r, t)).data.convertedType).toBe('decision');
    await expect(recordDecision(r, await get(r, id), '2026-12-07')).rejects.toThrow('choix');
    await updateDecision(r, await get(r, id), { choice: 'Rester', justification: 'Frais identiques', reviewDate: '2026-12-10' });
    await recordDecision(r, await get(r, id), '2026-12-07');
    const d = await get(r, id);
    expect(d.data.status).toBe('decided');
    expect((d.data.frozen as Record<string, unknown>).justification).toBe('Frais identiques');
    await expect(updateDecision(r, d, { justification: 'autre' })).rejects.toThrow('figé');
    expect(decisionsDue([d], '2026-12-09')).toHaveLength(0);
    expect(decisionsDue([d], '2026-12-10')).toHaveLength(1);
    await reviewDecision(r, d, { date: '2026-12-10', actual: 'Frais augmentés', outcome: 'invalidated' });
    const after = await get(r, id);
    expect(after.data.justification).toBe('Frais identiques');
    expect(await r.list('review')).toHaveLength(1);
    expect(decisionsDue([after], '2026-12-11')).toHaveLength(0);
    const nid = await reviseDecision(r, after);
    expect((await linksOf(r, nid)).some((l) => l.relation.data.kind === 'REEXAMINE' && l.other?.id === id)).toBe(true);
    expect((await get(r, id)).data.status).toBe('decided');
    await updateDecision(r, await get(r, nid), { choice: 'Partir', justification: 'Frais' });
    await recordDecision(r, await get(r, nid), '2026-12-11');
    expect((await get(r, id)).data).toMatchObject({ status: 'superseded', supersededBy: nid, justification: 'Frais identiques' });
  });
});

describe('Cadrage — aucun domaine prérempli', () => {
  it('les suggestions proviennent uniquement des valeurs saisies', () => {
    expect(usedValues([], 'domain')).toEqual([]);
    expect(usedValues([{ data: { domain: ' Finance ' } }, { data: { domain: 'Finance' } }, { data: { domain: null } }], 'domain')).toEqual(['Finance']);
  });
});
