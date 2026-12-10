import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { BykDB } from '../src/db/db';
import { Repo } from '../src/db/repo';
import { aggregate, exerciseProgress, financeDerived, fmtNum, previousWindow, ratePoints, recoveryEpisodes, RECOMMENDED } from '../src/domain/metrics';
import { activateVariable, addMeasure, loadCtx, seriesOf } from '../src/core/prisme';
import { applyProposal, assess, buildPackage, parseResponse, recordImport } from '../src/core/nexus';
import { R10_PROPOSALS, confirmProposal, reviseEntry } from '../src/core/codex';
import { inQuiet, parseTime, plan, type Obj } from '../src/domain/notify';

const U = '77777777-7777-7777-7777-777777777777';
const fresh = () => new Repo(new BykDB(`l4_${Math.random()}`), U);

describe('PRISME — agrégation sans invention', () => {
  it('jours sans donnée : absents, couverture explicite, jamais 0', () => {
    const a = aggregate([{ date: '2026-12-01', value: 30 }, { date: '2026-12-03', value: 60 }], 'sum', '2026-12-01', '2026-12-10', true);
    expect(a).toMatchObject({ value: 90, n: 2, coverage: 20 });
    const empty = aggregate([], 'avg', '2026-12-01', '2026-12-10', true);
    expect(empty.value).toBeNull();
    expect(fmtNum(empty.value)).toBe('À renseigner');
  });
  it('taux = numérateur / dénominateur réel ; dû et repos exclus', () => {
    const pts = ratePoints([
      { date: '2026-12-01', state: 'done', countsMinimal: false },
      { date: '2026-12-01', state: 'missed', countsMinimal: false },
      { date: '2026-12-02', state: 'unknown', countsMinimal: false },
      { date: '2026-12-02', state: 'rest', countsMinimal: false },
      { date: '2026-12-03', state: 'due', countsMinimal: false },
    ], '2026-12-03');
    expect(aggregate(pts, 'rate', '2026-12-01', '2026-12-03', true)).toMatchObject({ value: 33.3, n: 3 });
  });
  it('période précédente de même durée', () => {
    expect(previousWindow('2026-12-08', '2026-12-14')).toEqual(['2026-12-01', '2026-12-07']);
  });
  it('épisodes de décrochage : durée jusqu’à la reprise, épisode en cours séparé', () => {
    const d = (date: string, s: 'done' | 'missed' | 'unknown') => ({ date, states: [s] });
    const r = recoveryEpisodes([d('2026-12-01', 'done'), d('2026-12-02', 'missed'), d('2026-12-03', 'unknown'), d('2026-12-04', 'done'), d('2026-12-05', 'missed'), d('2026-12-06', 'missed')]);
    expect(r).toEqual({ done: [2], ongoing: 2 });
  });
  it('finance : un total manquant donne null, jamais 0', () => {
    expect(financeDerived({ income: 500000, expenses: 350000 })).toEqual({ savings: 150000, netWorth: null, savingsRate: 30 });
    // T33 : actifs 100 000, passifs 30 000 FCFA → patrimoine 70 000 (instantané, jamais une somme d'instantanés)
    expect(financeDerived({ assets: 100000, liabilities: 30000 }).netWorth).toBe(70000);
    expect(financeDerived({ income: 500000 }).savings).toBeNull();
  });
  it('body : progression par exercice, insensible à la casse', () => {
    const p = exerciseProgress([
      { date: '2026-12-03', sets: [{ exercise: 'Pompes', reps: 15, load: null }, { exercise: 'pompes', reps: 12, load: null }] },
      { date: '2026-12-01', sets: [{ exercise: 'Squat', reps: 10, load: 40, loadEstimated: true }] },
    ], 'POMPES');
    expect(p).toEqual([{ date: '2026-12-03', sets: 2, maxLoad: null, totalReps: 27, estimated: false }]);
  });
  it('aucune variable active par défaut ; activation idempotente ; mesures validées', async () => {
    const r = fresh();
    expect((await loadCtx(r, '2026-12-08')).variables).toHaveLength(0);
    expect(RECOMMENDED.length).toBeGreaterThan(0);
    const id = await activateVariable(r, 'COG03');
    expect(await activateVariable(r, 'COG03')).toBe(id);
    const v = (await r.get(id))!;
    await expect(addMeasure(r, v, { date: '2026-12-09', value: 3, today: '2026-12-08' })).rejects.toThrow('futur');
    await expect(addMeasure(r, v, { date: '2026-12-08', value: 9, today: '2026-12-08' })).rejects.toThrow('entre 1 et 5');
    await addMeasure(r, v, { date: '2026-12-07', value: 2, today: '2026-12-08' });
    await addMeasure(r, v, { date: '2026-12-07', value: 4, today: '2026-12-08' });
    const ctx = await loadCtx(r, '2026-12-08');
    expect(seriesOf(ctx, v, '2026-12-01', '2026-12-08').points).toEqual([{ date: '2026-12-07', value: 4 }]);
  });
});

describe('CODEX — R10 proposé, jamais enregistré sans confirmation', () => {
  it('confirmation idempotente, reformulation versionnée', async () => {
    const r = fresh();
    expect(await r.list('principle')).toHaveLength(0);
    const id = await confirmProposal(r, 0, '', '2026-12-08');
    await confirmProposal(r, 0, 'Maîtriser mes réactions', '2026-12-08');
    const all = await r.list('principle');
    expect(all).toHaveLength(1);
    expect(all[0].data.text).toBe('Maîtriser mes réactions');
    expect(R10_PROPOSALS).toHaveLength(7);
    await reviseEntry(r, (await r.get(id))!, 'Rester maître de mes réactions', '2026-12-09');
    const o = (await r.get(id))!;
    expect(o.data.text).toBe('Rester maître de mes réactions');
    expect((o.data.versions as { text: string }[])[0].text).toBe('Maîtriser mes réactions');
  });
});

describe('NEXUS — export consenti, import contrôlé', () => {
  it('export : catégories exclues absentes, consentement tracé', async () => {
    const r = fresh();
    await r.create('journal', { kind: 'finance_month', month: '2026-11', status: 'real', income: 1 });
    const ctx = await loadCtx(r, '2026-12-08');
    const x = { goals: [], projects: [], concepts: [], thoughts: [], decisions: [], principles: [], entries: [] };
    const { pkg, markdown } = buildPackage({ kind: 'weekly', from: '2026-12-01', to: '2026-12-07', question: '', include: ['actions', 'metrics'] }, ctx, x);
    expect(pkg.data).not.toHaveProperty('finance');
    expect(pkg.consent.excluded).toContain('finance');
    expect(markdown).toContain('responseId');
  });
  it('réponse : non JSON → null ; doublons, refus, inconnu, périmé, idempotence', async () => {
    const r = fresh();
    expect(parseResponse('Voici mon analyse en texte libre.')).toBeNull();
    const c = await r.create('knowledge', { title: 'Intérêts composés', status: 'active' });
    const resp = parseResponse('```json\n' + JSON.stringify({
      format: 'byakugan-core-link', formatVersion: 1, responseId: 'R1', proposals: [
        { id: 'p1', op: 'create_action', values: { title: 'Relire le chapitre 3' } },
        { id: 'p1', op: 'create_thought', values: { text: 'doublon' } },
        { id: 'p2', op: 'delete_goal', values: {} },
        { id: 'p3', op: 'teleport', values: {} },
        { id: 'p4', op: 'propose_question', baseVersion: '2000-01-01T00:00:00.000Z', values: { conceptId: c, prompt: 'Formule ?' } },
      ],
    }) + '\n```')!;
    expect(resp.errors.some((e) => e.includes('double'))).toBe(true);
    const [p1, p2, p3, p4] = resp.proposals;
    expect((await assess(r, resp, p1)).state).toBe('ready');
    expect((await assess(r, resp, p2)).state).toBe('refused');
    expect((await assess(r, resp, p3)).state).toBe('unknown');
    expect((await assess(r, resp, p4)).state).toBe('stale');
    const id = await applyProposal(r, resp, p1, p1.values);
    const a = (await r.get(id!))!;
    expect(a.data).toMatchObject({ status: 'draft', origin: 'core', coreResponseId: 'R1' });
    expect((await assess(r, resp, p1)).state).toBe('applied');
    await recordImport(r, resp, { p1: 'accepted' });
    await recordImport(r, resp, { p1: 'accepted' });
    expect(await r.list('core_exchange')).toHaveLength(1);
  });
});

describe('Rappels — planificateur serveur', () => {
  const routine = (reminder: string): Obj => ({ id: 'r1', type: 'routine', createdAt: '2026-12-01T00:00:00Z', data: { status: 'active', start: '2026-12-01', versions: [{ from: '2026-12-01', cadence: { kind: 'daily' } }], levels: { binary: true }, pauses: [], reminder } });
  const at = (hm: string) => new Date(`2026-12-08T${hm}:00Z`);
  it('heures acceptées sous plusieurs formes ; silence qui passe minuit', () => {
    expect(parseTime('7 h 30')).toBe(450);
    expect(parseTime('07:30')).toBe(450);
    expect(parseTime('25:00')).toBeNull();
    expect(inQuiet(23 * 60, 22 * 60, 7 * 60)).toBe(true);
    expect(inQuiet(6 * 60, 22 * 60, 7 * 60)).toBe(true);
    expect(inQuiet(12 * 60, 22 * 60, 7 * 60)).toBe(false);
  });
  it('rappel de routine dans la fenêtre de 30 min, une seule fois, pas si déjà validée', () => {
    expect(plan([routine('07:30')], at('07:20'), new Set(), 0)).toHaveLength(0);
    const p = plan([routine('07:30')], at('07:40'), new Set(), 0);
    expect(p).toHaveLength(1);
    expect(p[0].body).not.toContain('Lecture');
    expect(plan([routine('07:30')], at('07:45'), new Set([p[0].key]), 0)).toHaveLength(0);
    expect(plan([routine('08:15')], at('08:50'), new Set(), 0)).toHaveLength(0);
    const occ: Obj = { id: 'o1', type: 'occurrence', createdAt: '', data: { routineId: 'r1', slotKey: 'v0|D:2026-12-08#1', status: 'done' } };
    expect(plan([routine('07:30'), occ], at('07:40'), new Set(), 0)).toHaveLength(0);
  });
  it('T23 : routine en pause ou terminée → aucune relance', () => {
    const paused = routine('07:30'); paused.data.pauses = [{ from: '2026-12-05', to: null }];
    expect(plan([paused], at('07:40'), new Set(), 0)).toHaveLength(0);
    const ended = routine('07:30'); ended.data.status = 'ended';
    expect(plan([ended], at('07:40'), new Set(), 0)).toHaveLength(0);
  });
  it('rien pendant le silence ; plafond des rappels ordinaires', () => {
    expect(plan([routine('23:00')], at('23:10'), new Set(), 0)).toHaveLength(0);
    const pref: Obj = { id: 'np', type: 'notification_pref', createdAt: '', data: { endOfDay: true, endOfDayTime: '20:00', dailyCap: 1 } };
    expect(plan([routine(''), pref], at('20:05'), new Set(), 0)).toHaveLength(1);
    expect(plan([routine(''), pref], at('20:05'), new Set(), 1)).toHaveLength(0);
  });
});
