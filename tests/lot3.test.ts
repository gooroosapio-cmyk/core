import { describe, expect, it } from 'vitest';
import { canAddVersion, dropoutDays, levelFor, rates, slotState, slotsInRange, streak, type RoutineRule, type SlotState } from '../src/domain/rhythm';

const base = (over: Partial<RoutineRule> = {}): RoutineRule => ({
  id: 'r', start: '2026-12-07', end: null, versions: [{ from: '2026-12-07', cadence: { kind: 'daily' } }],
  levels: { binary: true, unit: null, min: null, std: null, adv: null }, countsMinimal: false, pauses: [], status: 'active', essential: true, ...over,
});

describe('PULSE — récurrences (§8.2)', () => {
  it('T13 : quotidienne du 7 au 9 déc. → 3 occurrences uniques, identiques à chaque calcul', () => {
    const r = base();
    const a = slotsInRange(r, '2026-12-07', '2026-12-09');
    const b = slotsInRange(r, '2026-12-07', '2026-12-09');
    expect(a.map((s) => s.key)).toEqual(['v0|D:2026-12-07#1', 'v0|D:2026-12-08#1', 'v0|D:2026-12-09#1']);
    expect(b).toEqual(a);
    expect(new Set(a.map((s) => s.key)).size).toBe(3);
  });
  it('T14 : sport 5 jours (mercredi repos) → repos hors dénominateur, série intacte', () => {
    const r = base({ versions: [{ from: '2026-12-07', cadence: { kind: 'weekdays', days: [1, 2, 4, 5, 6] } }] });
    const slots = slotsInRange(r, '2026-12-07', '2026-12-13');
    expect(slots.map((s) => s.date)).toEqual(['2026-12-07', '2026-12-08', '2026-12-10', '2026-12-11', '2026-12-12']);
    const st = streak(['done', 'done', 'rest', 'done'], false);
    expect(st.current).toBe(3);
    expect(rates(['done', 'done', 'rest', 'done'], false)).toMatchObject({ real: 100, denominator: 3 });
  });
  it('T15 : deux créneaux par jour, un seul événement → un seul créneau validé', () => {
    const r = base({ versions: [{ from: '2026-12-07', cadence: { kind: 'multi', perDay: 2 } }] });
    const [s1, s2] = slotsInRange(r, '2026-12-07', '2026-12-07');
    expect(s1.key).not.toBe(s2.key);
    expect(slotState(r, s1, 'done', '2026-12-08')).toBe('done');
    expect(slotState(r, s2, null, '2026-12-08')).toBe('unknown');
  });
  it('T16 : quota 3/semaine atteint par 3 événements distincts, sans pénalité journalière', () => {
    const r = base({ versions: [{ from: '2026-12-07', cadence: { kind: 'quota', perWeek: 3, distinctDays: true } }] });
    const slots = slotsInRange(r, '2026-12-07', '2026-12-20');
    expect(slots.map((s) => s.key)).toEqual(['v0|W:2026-12-07', 'v0|W:2026-12-14']);
    const evs = ['2026-12-07', '2026-12-09', '2026-12-11'].map((d) => ({ date: d, slotKey: d }));
    expect(slotState(r, slots[0], null, '2026-12-12', evs)).toBe('standard');
    expect(slotState(r, slots[0], null, '2026-12-08', evs.slice(0, 1))).toBe('due');
    const sameDay = ['2026-12-07', '2026-12-07', '2026-12-07'].map((d, i) => ({ date: d, slotKey: `${d}#${i}` }));
    expect(slotState(r, slots[0], null, '2026-12-15', sameDay)).toBe('unknown');
  });
  it('T17 : le 31 en février → dernier jour ou saut, déterministe', () => {
    const last = base({ start: '2027-02-01', versions: [{ from: '2027-02-01', cadence: { kind: 'monthly', day: 31, overflow: 'last' } }] });
    const skip = base({ start: '2027-02-01', versions: [{ from: '2027-02-01', cadence: { kind: 'monthly', day: 31, overflow: 'skip' } }] });
    expect(slotsInRange(last, '2027-02-01', '2027-03-31').map((s) => s.date)).toEqual(['2027-02-28', '2027-03-31']);
    expect(slotsInRange(skip, '2027-02-01', '2027-03-31').map((s) => s.date)).toEqual(['2027-03-31']);
  });
  it('T18 : nouvelle cadence future → occurrences passées inchangées, nouvelles conformes', () => {
    const r = base();
    expect(canAddVersion(r, '2026-12-10', '2026-12-10')).not.toBeNull();
    expect(canAddVersion(r, '2026-12-11', '2026-12-10')).toBeNull();
    const before = slotsInRange(r, '2026-12-07', '2026-12-10');
    const r2 = base({ versions: [...r.versions, { from: '2026-12-11', cadence: { kind: 'weekdays', days: [1] } }] });
    expect(slotsInRange(r2, '2026-12-07', '2026-12-10')).toEqual(before);
    expect(slotsInRange(r2, '2026-12-11', '2026-12-21').map((s) => s.key)).toEqual(['v1|D:2026-12-14#1', 'v1|D:2026-12-21#1']);
  });
  it('RC09 : tous les N jours depuis une ancre, pas depuis l’ouverture', () => {
    const r = base({ versions: [{ from: '2026-12-07', cadence: { kind: 'every', n: 3, unit: 'day', anchor: '2026-12-01' } }] });
    expect(slotsInRange(r, '2026-12-07', '2026-12-14').map((s) => s.date)).toEqual(['2026-12-07', '2026-12-10', '2026-12-13']);
  });
});

describe('PULSE — niveaux, séries, taux', () => {
  it('T19 : minimum 5, standard 20 → niveau minimal explicite ; série selon réglage ; taux standard distinct', () => {
    const l = { binary: false, unit: 'min', min: 5, std: 20, adv: 40 };
    expect(levelFor(l, 6)).toBe('minimal');
    expect(levelFor(l, 25)).toBe('standard');
    expect(levelFor(l, 45)).toBe('advanced');
    expect(levelFor(l, 2)).toBe('partial');
    const st: SlotState[] = ['standard', 'minimal', 'standard'];
    expect(streak(st, true).current).toBe(3);
    expect(streak(st, false).current).toBe(2);
    expect(rates(st, true)).toMatchObject({ real: 100, standard: 66.7 });
  });
  it('T20 : deux réussites, repos, protection, réussite → 3, protection visible', () => {
    const s = streak(['done', 'done', 'rest', 'protected', 'done'], false);
    expect(s).toMatchObject({ current: 3, protections: 1, unconfirmed: false });
  });
  it('T21 : inconnu puis confirmé manqué → aucun faux succès, série rompue, taux recalculé', () => {
    const before = streak(['done', 'done', 'unknown'], false);
    expect(before).toMatchObject({ current: 2, unconfirmed: true });
    expect(rates(['done', 'done', 'unknown'], false)).toMatchObject({ real: 66.7, knownOnly: 100, unknownShare: 33.3 });
    const after = streak(['done', 'done', 'missed'], false);
    expect(after).toMatchObject({ current: 0, best: 2, unconfirmed: false });
  });
  it('T22 : corriger manquée en réalisée → série et record recalculés', () => {
    expect(streak(['done', 'missed', 'done', 'done'], false)).toMatchObject({ current: 2, best: 2 });
    expect(streak(['done', 'done', 'done', 'done'], false)).toMatchObject({ current: 4, best: 4 });
  });
  it('dénominateur nul → non applicable', () => {
    expect(rates(['rest', 'upcoming', 'due'], false).real).toBeNull();
  });
  it('T23 : routine en pause → ni due ni inconnue', () => {
    const r = base({ pauses: [{ from: '2026-12-08', to: null }] });
    const s = slotsInRange(r, '2026-12-08', '2026-12-08')[0];
    expect(slotState(r, s, null, '2026-12-10')).toBe('paused');
  });
  it('T35 : sept jours inconnus/manqués → décrochage de 7 jours, rien d’effacé', () => {
    const days = Array.from({ length: 8 }, (_, i) => ({ date: `2026-12-${String(10 + i).padStart(2, '0')}`, states: (i === 0 ? ['done'] : i % 2 ? ['unknown'] : ['missed']) as SlotState[] }));
    expect(dropoutDays(days)).toBe(7);
    expect(dropoutDays([{ date: '2026-12-10', states: ['rest'] }, { date: '2026-12-11', states: ['unknown'] }])).toBe(1);
  });
});
