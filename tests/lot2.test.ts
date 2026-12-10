import { describe, expect, it } from 'vitest';
import { activationBlockers, goalProgress, reviewPatch } from '../src/domain/goal';
import { attemptScope, demonstratedLevel, milestoneDates, schedule, type ReviewLog } from '../src/domain/revision';

let n = 0;
const log = (date: string, result: ReviewLog['result'], offset: number | null, caughtUp: number[] = [], helpUsed = false): ReviewLog =>
  ({ id: `l${++n}`, conceptId: 'c', date, offset, caughtUp, consolidation: false, result, helpUsed, createdAt: `${date}T10:00:${String(n).padStart(2, '0')}Z` });

describe('HORIZON — progression (§7.2)', () => {
  it('T06 : 0 → 3, un résultat validé = 33,33 % ; les sessions ne comptent pas', () => {
    const p = goalProgress({ type: 'count', baseline: 0, target: 3, current: null, validatedResults: 1 });
    expect(p).toMatchObject({ kind: 'percent', value: 33.33 });
    expect(goalProgress({ type: 'growth', baseline: 0, target: 3, current: 1 })).toMatchObject({ kind: 'percent', value: 33.33 });
  });
  it('T07 : réduction 180 → 60, actuel 120 = 50 % ; sans mesure = non mesurable', () => {
    expect(goalProgress({ type: 'reduction', baseline: 180, target: 60, current: 120 })).toMatchObject({ kind: 'percent', value: 50 });
    expect(goalProgress({ type: 'reduction', baseline: 180, target: 60, current: null }).kind).toBe('unmeasurable');
  });
  it('T08 : départ égal à la cible → statut, pas de division par zéro', () => {
    const p = goalProgress({ type: 'growth', baseline: 5, target: 5, current: 5 });
    expect(p.kind).toBe('status');
  });
  it('T09 : qualitatif sans preuve → aucun pourcentage', () => {
    const p = goalProgress({ type: 'qualitative', baseline: null, target: null, current: null, criterionMet: false });
    expect(p).toMatchObject({ kind: 'status', ok: null });
  });
  it('barre bornée, recul et dépassement explicites ; seuil nul refusé', () => {
    const over = goalProgress({ type: 'growth', baseline: 0, target: 2, current: 3 });
    expect(over).toMatchObject({ kind: 'percent', value: 150, bar: 100, note: 'Cible dépassée' });
    expect(goalProgress({ type: 'growth', baseline: 2, target: 4, current: 1 })).toMatchObject({ bar: 0, note: 'Recul par rapport au départ' });
    expect(goalProgress({ type: 'min', baseline: null, target: 0, current: 10 }).kind).toBe('unmeasurable');
    expect(goalProgress({ type: 'max', baseline: null, target: 60, current: null }).kind).toBe('unmeasurable');
  });
  it('jalons : N validés / N requis', () => {
    expect(goalProgress({ type: 'milestones', baseline: null, target: null, current: null, milestones: { done: 2, total: 3 } })).toMatchObject({ value: 66.67 });
  });
  it('activation exige critère et première action ou préparation', () => {
    expect(activationBlockers({ title: 'X', targetType: 'growth', target: 3 }, false)).toHaveLength(1);
    expect(activationBlockers({ title: 'X', targetType: 'growth', target: 3 }, true)).toHaveLength(0);
    expect(activationBlockers({ title: 'X', targetType: 'qualitative', preparation: 'lire' }, false)).toEqual(['Critère de réussite']);
  });
  it('VIS-07 / T55 : la revue conserve cible, échéance et statut antérieurs', () => {
    const g = { status: 'active', dueDate: '2026-12-31', target: 3 };
    const p = reviewPatch(g, 'reduce', { newTarget: 2, newDue: '2027-01-31', reason: 'temps', today: '2027-01-02' });
    expect(p).toMatchObject({ target: 2, dueDate: '2027-01-31' });
    expect((p.revisions as unknown[])[0]).toMatchObject({ previousDue: '2026-12-31', previousTarget: 3, choice: 'reduce' });
    expect(reviewPatch({ status: 'active' }, 'suspend', { reason: '', today: '2027-01-02' }).status).toBe('suspended');
  });
});

describe('CORTEX — moteur de révisions AT-REV', () => {
  const J0 = '2026-12-07';
  it('T25 : J0 = 7 déc. 2026 → 8, 10, 14, 21 déc., 6 janv. 2027', () => {
    expect(milestoneDates(J0).map((m) => m.date)).toEqual(['2026-12-08', '2026-12-10', '2026-12-14', '2026-12-21', '2027-01-06']);
  });
  it('fiche non validée : aucune échéance', () => {
    expect(schedule(null, [], '2026-12-08')).toBeNull();
  });
  it('T26 : échec à J+3 → consolidation le lendemain, jalon J+7 préservé', () => {
    const logs = [log('2026-12-08', 'correct', 1), log('2026-12-10', 'incorrect', 3)];
    const s = schedule(J0, logs, '2026-12-11')!;
    expect(s.consolidationDue).toBe('2026-12-11');
    expect(s.due).toBe(true);
    expect(s.milestones.find((m) => m.offset === 7)).toMatchObject({ date: '2026-12-14', state: 'upcoming' });
    expect(s.milestones.find((m) => m.offset === 3)?.state).toBe('failed_open');
    const after = schedule(J0, [...logs, log('2026-12-11', 'correct', null)], '2026-12-11')!;
    expect(after.consolidationDue).toBeNull();
    expect(after.due).toBe(false);
  });
  it('T28 : absence jusqu’au 22 → une séance traite J+14, anciens rattrapés, une seule tentative', () => {
    const s = schedule(J0, [], '2026-12-22')!;
    expect(s.current?.offset).toBe(14);
    expect(s.toCatchUp).toEqual([1, 3, 7]);
    expect(s.current?.lateDays).toBe(1);
    const scope = attemptScope(s, '2026-12-22');
    const after = schedule(J0, [log('2026-12-22', 'correct', scope.offset, scope.caughtUp)], '2026-12-22')!;
    expect(after.milestones.filter((m) => m.state === 'done').map((m) => m.offset)).toEqual([14]);
    expect(after.milestones.filter((m) => m.state === 'caught_up').map((m) => m.offset)).toEqual([1, 3, 7]);
    expect(after.due).toBe(false);
  });
  it('« non évalué » n’est pas une réussite', () => {
    const s = schedule(J0, [log('2026-12-08', 'unrated', 1)], '2026-12-08')!;
    expect(s.current?.offset).toBe(1);
  });
  it('T29 : fiche archivée → rien de dû, historique intact', () => {
    const s = schedule(J0, [log('2026-12-08', 'correct', 1)], '2026-12-30', false)!;
    expect(s.due).toBe(false);
    expect(s.milestones[0].state).toBe('done');
  });
  it('maintenance J+60 et J+90 après réussite de J+30', () => {
    const s = schedule(J0, [log('2027-01-06', 'correct', 30)], '2027-01-06')!;
    expect(s.milestones.map((m) => m.offset)).toContain(60);
    expect(s.milestones.find((m) => m.offset === 60)?.date).toBe('2027-02-05');
  });
  it('niveau démontré fondé sur des preuves', () => {
    const base = { reformulated: true, j0: J0, logs: [] as ReviewLog[], relations: 0, applications: 0, transmission: false };
    expect(demonstratedLevel({ ...base, reformulated: false })).toBe(0);
    expect(demonstratedLevel(base)).toBe(1);
    expect(demonstratedLevel({ ...base, logs: [log('2026-12-08', 'correct', 1, [], true)] })).toBe(1);
    expect(demonstratedLevel({ ...base, logs: [log('2026-12-08', 'correct', 1)], relations: 1, applications: 1 })).toBe(4);
    expect(demonstratedLevel({ ...base, logs: [log('2026-12-08', 'correct', 1)], relations: 1, applications: 0 })).toBe(3);
  });
});
