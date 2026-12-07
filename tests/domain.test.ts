import { describe, expect, it } from 'vitest';
import { toAction, type Action } from '../src/domain/action';
import { buildMission, rankCandidates, sessionOptions } from '../src/domain/priority';
import { effectiveSeconds, needsConfirmation, pause, resume, type Segment } from '../src/domain/session';
import { addDays, localDate } from '../src/domain/dates';
import { excerpt, matches } from '../src/domain/search';

let n = 0;
const act = (p: Partial<Action> & { title: string }): Action =>
  ({ ...toAction(`a${++n}`, {}, `2026-12-0${(n % 9) + 1}T00:00:00Z`), status: 'todo', ...p });
const TODAY = '2026-12-07';

describe('Priorisation FOCUS (PIL-01…04)', () => {
  it('T10 — une action bloquée est exclue de la recommandation', () => {
    const a = act({ title: 'A', impact: 'high' });
    const b = act({ title: 'B', status: 'blocked', impact: 'high' });
    const c = act({ title: 'C', impact: 'low' });
    const { ranked, excluded } = rankCandidates({ actions: [a, b, c], today: TODAY });
    expect(ranked.map((r) => r.action.title)).toEqual(['A', 'C']);
    expect(excluded.map((e) => e.action.title)).toEqual(['B']);
  });

  it('exclut les dépendances non satisfaites, terminées, annulées, brouillons et corbeille', () => {
    const pre = act({ title: 'Prérequis' });
    const dep = act({ title: 'Dépendante', dependsOn: [pre.id] });
    const done = act({ title: 'Faite', status: 'done' });
    const cancel = act({ title: 'Annulée', status: 'cancelled' });
    const draft = act({ title: 'Brouillon', status: 'draft' });
    const trashed = act({ title: 'Corbeille', trashed: true });
    const { ranked, excluded } = rankCandidates({ actions: [pre, dep, done, cancel, draft, trashed], today: TODAY });
    expect(ranked.map((r) => r.action.title)).toEqual(['Prérequis']);
    expect(excluded[0].reason).toContain('Prérequis');
    const after = rankCandidates({ actions: [{ ...pre, status: 'done' }, dep], today: TODAY });
    expect(after.ranked.map((r) => r.action.title)).toEqual(['Dépendante']);
  });

  it('les échéances réelles urgentes passent avant l’impact', () => {
    const big = act({ title: 'Impact fort', impact: 'high' });
    const urgent = act({ title: 'Déclaration', impact: 'low', dueDate: TODAY, dueIsHard: true });
    const soft = act({ title: 'Indicative', impact: 'low', dueDate: TODAY, dueIsHard: false });
    const { ranked } = rankCandidates({ actions: [big, soft, urgent], today: TODAY });
    expect(ranked.map((r) => r.action.title)).toEqual(['Déclaration', 'Impact fort', 'Indicative']);
    expect(ranked[0].reasons[0]).toContain('aujourd');
  });

  it('classement stable et déterministe', () => {
    const xs = [act({ title: 'x' }), act({ title: 'y' }), act({ title: 'z' })];
    const r1 = rankCandidates({ actions: xs, today: TODAY }).ranked.map((r) => r.action.id);
    const r2 = rankCandidates({ actions: [...xs].reverse(), today: TODAY }).ranked.map((r) => r.action.id);
    expect(r1).toEqual(r2);
  });

  it('PIL-03 — une principale + au plus deux secondaires ; un épinglage n’est pas déplacé', () => {
    const xs = ['1', '2', '3', '4'].map((t, i) => act({ title: t, impact: (['high', 'medium', 'low', 'low'] as const)[i] }));
    const { ranked } = rankCandidates({ actions: xs, today: TODAY });
    const auto = buildMission(ranked, null);
    expect(auto.primary?.action.title).toBe('1');
    expect(auto.secondaries).toHaveLength(2);
    const pinned = buildMission(ranked, { primaryId: xs[3].id, secondaryIds: [], pinned: true });
    expect(pinned.primary?.action.title).toBe('4');
    expect(pinned.pinned).toBe(true);
    expect(pinned.secondaries.map((s) => s.action.title)).not.toContain('4');
  });

  it('épinglage devenu invalide signalé, pas de mission inventée sur base vide', () => {
    expect(buildMission([], null).primary).toBeNull();
    const m = buildMission([], { primaryId: 'disparue', secondaryIds: [], pinned: true });
    expect(m.stalePin).toBe(true);
  });

  it('compromis affiché quand plusieurs échéances réelles sont urgentes', () => {
    const xs = [act({ title: 'A', dueDate: TODAY, dueIsHard: true }), act({ title: 'B', dueDate: addDays(TODAY, -1), dueIsHard: true })];
    const m = buildMission(rankCandidates({ actions: xs, today: TODAY }).ranked, null);
    expect(m.primary?.action.title).toBe('B'); // la plus en retard d'abord
    expect(m.tradeoff).toContain('2 échéances');
  });

  it('PIL-04 — durées proposées compatibles avec disponibilité et durée minimale', () => {
    const a = act({ title: 'Rédiger', estimateMin: 25, minDurationMin: 10 });
    expect(sessionOptions(a, 20)).toEqual([10, 20]);
    expect(sessionOptions(a, null)).toEqual([10, 20, 25]);
    const r = rankCandidates({ actions: [a], today: TODAY, availabilityMin: 5 });
    expect(r.ranked[0].fits).toBe(false);
  });
});

describe('Sessions (PIL-05, T12)', () => {
  const t = (m: number) => new Date(Date.UTC(2026, 11, 7, 9, m)).toISOString();
  it('pause / reprise : seule la durée effective compte', () => {
    let s: Segment[] = [{ start: t(0), end: null }];
    s = pause(s, new Date(t(10)));
    s = resume(s, new Date(t(30)));
    expect(effectiveSeconds(s, new Date(t(35)))).toBe(15 * 60);
  });
  it('reprise après fermeture : durée reconstituée depuis le départ', () => {
    const s: Segment[] = [{ start: t(0), end: null }];
    expect(effectiveSeconds(s, new Date(t(20)))).toBe(20 * 60);
  });
  it('confirmation demandée si la session tourne anormalement longtemps', () => {
    const s: Segment[] = [{ start: t(0), end: null }];
    expect(needsConfirmation(s, 25, new Date(t(30)))).toBe(false);
    expect(needsConfirmation(s, 25, new Date(Date.parse(t(0)) + 3 * 3600_000))).toBe(true);
    expect(needsConfirmation(pause(s, new Date(t(5))), 25, new Date(Date.parse(t(0)) + 3 * 3600_000))).toBe(false);
  });
});

describe('Dates et recherche', () => {
  it('date locale Africa/Abidjan', () => {
    expect(localDate(new Date('2026-12-07T23:30:00Z'))).toBe('2026-12-07');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('recherche insensible aux accents, tous les termes', () => {
    expect(matches('Déclaration fiscale à préparer', 'declaration preparer')).toBe(true);
    expect(matches('Déclaration fiscale', 'declaration banque')).toBe(false);
    expect(excerpt('x'.repeat(100) + ' automatisation financière', 'automatisation')).toContain('automatisation');
  });
});

import { allowedPrerequisites } from '../src/domain/action';
describe('Dépendances', () => {
  it('interdit les cycles', () => {
    const a = act({ title: 'A' }); const b = act({ title: 'B', dependsOn: [a.id] }); const c = act({ title: 'C', dependsOn: [b.id] });
    expect(allowedPrerequisites(a.id, [a, b, c]).map((x) => x.title)).toEqual([]);
    expect(allowedPrerequisites(c.id, [a, b, c]).map((x) => x.title)).toEqual(['A', 'B']);
  });
});
