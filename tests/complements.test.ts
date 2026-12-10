import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { BykDB } from '../src/db/db';
import { Repo, naturalId } from '../src/db/repo';
import type { Data } from '../src/core/types';
import { CYCLE_LENGTH, activationErrors, cycleDay, cycleEnd, defaultPhases, phaseErrors, position } from '../src/domain/cycle';
import { activateCycle, closeCycle, createCycle, cycleWindow, editCycle, goalSnapshots, reviewKey, saveCycleReview, setGoalCycle } from '../src/core/cycle';
import { loadCtx, periodFacts } from '../src/core/prisme';
import { reviewPatch } from '../src/domain/goal';
import { toEvents } from '../src/core/engram';
import { closeSession, startSession } from '../src/core/sessions';

const U = '33333333-cccc-4ccc-8ccc-333333333333';
const fresh = () => new Repo(new BykDB(`cp_${Math.random()}`), U);
const get = async (r: Repo, id: string) => (await r.get(id))!;

describe('Cycle de 90 jours — calendrier (§3.3, O40)', () => {
  it('phases proposées contiguës de J1 à J90 ; fin = départ + 89 jours', () => {
    const ph = defaultPhases();
    expect(ph.map((p) => [p.fromDay, p.toDay])).toEqual([[1, 7], [8, 30], [31, 60], [61, 90]]);
    expect(phaseErrors(ph)).toEqual([]);
    expect(cycleEnd('2027-01-04')).toBe('2027-04-03');
  });
  it('jour du cycle : null avant le départ, phase courante, terminé après J90', () => {
    const d = { start: '2027-01-04', length: CYCLE_LENGTH, phases: defaultPhases() } as never;
    expect(cycleDay('2027-01-04', '2027-01-03')).toBeNull();
    expect(position(d, '2027-01-03').state).toBe('not_started');
    expect(position(d, '2027-01-04')).toMatchObject({ state: 'running', day: 1, phaseIndex: 0, remaining: 89 });
    expect(position(d, '2027-01-11')).toMatchObject({ day: 8, phaseIndex: 1 });
    expect(position(d, '2027-04-03')).toMatchObject({ day: 90, phaseIndex: 3, remaining: 0 });
    expect(position(d, '2027-04-04').state).toBe('over');
  });
  it('découpage invalide refusé (trou, chevauchement, fin incorrecte, nom vide)', () => {
    expect(phaseErrors([{ name: 'A', fromDay: 1, toDay: 10 }, { name: 'B', fromDay: 12, toDay: 90 }]).join()).toContain('jour 11');
    expect(phaseErrors([{ name: 'A', fromDay: 1, toDay: 10 }, { name: 'B', fromDay: 5, toDay: 90 }]).length).toBeGreaterThan(0);
    expect(phaseErrors([{ name: 'A', fromDay: 1, toDay: 80 }]).join()).toContain('jour 90');
    expect(phaseErrors([{ name: ' ', fromDay: 1, toDay: 90 }]).join()).toContain('nom');
  });
  it("aucune date de départ imposée : activation impossible sans date choisie ni intention", () => {
    expect(activationErrors({ start: null, intention: null })).toEqual(expect.arrayContaining(['Choisis la date de départ.', "Écris l'intention du cycle."]));
    expect(activationErrors({ start: '2027-01-04', intention: 'Construire', phases: defaultPhases() as never })).toEqual([]);
  });
});

describe('Cycle — flux', () => {
  it('brouillon sans date, activation, un seul cycle principal recommandé', async () => {
    const r = fresh();
    const a = await createCycle(r, { title: 'Cycle 1' });
    expect((await get(r, a)).data).toMatchObject({ status: 'draft', start: null, end: null });
    await expect(activateCycle(r, await get(r, a), { today: '2027-01-01' })).rejects.toThrow('date de départ');
    await editCycle(r, await get(r, a), { start: '2027-01-04', intention: 'Construire les bases' });
    expect((await get(r, a)).data.end).toBe('2027-04-03');
    await activateCycle(r, await get(r, a), { today: '2027-01-04' });
    expect((await get(r, a)).data).toMatchObject({ status: 'active', main: true, activatedAt: '2027-01-04' });
    const b = await createCycle(r, { title: 'Cycle parallèle', intention: 'x', start: '2027-02-01' });
    await expect(activateCycle(r, await get(r, b), { today: '2027-02-01' })).rejects.toThrow('Un autre cycle est actif');
    await activateCycle(r, await get(r, b), { today: '2027-02-01', keepOtherActive: true });
    expect((await get(r, b)).data).toMatchObject({ status: 'active', main: false });
  });

  it('T55 : bilan de cycle avec objectif suspendu — cible et historique conservés, pas d\'échec fictif', async () => {
    const r = fresh();
    const c = await createCycle(r, { title: 'Cycle', intention: 'x', start: '2026-12-07' });
    await activateCycle(r, await get(r, c), { today: '2026-12-07' });
    const g1 = await r.create('goal', { title: '3 prototypes', status: 'active', targetType: 'count', baseline: 0, target: 3, dueDate: '2027-03-06' });
    const g2 = await r.create('goal', { title: 'Lire 12 livres', status: 'active', targetType: 'growth', baseline: 0, target: 12, dueDate: '2027-03-06' });
    await setGoalCycle(r, await get(r, g1), c);
    await setGoalCycle(r, await get(r, g2), c);
    await r.create('proof', { description: 'Prototype A testé', status: 'declared', targetIds: [g1], kind: 'result', date: '2026-12-20' });
    await r.updateWithHistory(g2, reviewPatch((await get(r, g2)).data, 'suspend', { reason: 'Priorité au business', today: '2027-01-10' }), 'Revue : suspendre');
    const goals = await r.list('goal');
    const support = { measures: await r.list('measure'), proofs: await r.list('proof'), milestones: await r.list('milestone') };
    const snaps = goalSnapshots(c, goals, support);
    expect(snaps.find((s) => s.id === g1)).toMatchObject({ statusLabel: 'Actif', target: 3 });
    expect(snaps.find((s) => s.id === g1)!.progress).toContain('33,33');
    const s2 = snaps.find((s) => s.id === g2)!;
    expect(s2).toMatchObject({ status: 'suspended', statusLabel: 'Suspendu', target: 12 });
    expect(s2.statusLabel).not.toMatch(/échec|échoué/i);
    const g2d = (await get(r, g2)).data;
    expect(g2d.target).toBe(12);
    expect((g2d.revisions as { previousTarget: number }[])[0].previousTarget).toBe(12);

    // Bilan : décisions consignées, aucun objectif modifié
    const before = JSON.stringify((await get(r, g1)).data);
    const win = cycleWindow((await get(r, c)).data, '2027-03-10')!;
    expect(win).toEqual({ from: '2026-12-07', to: '2027-03-06' });
    const facts = periodFacts(await loadCtx(r, '2027-03-10'), win.from, win.to);
    await saveCycleReview(r, await get(r, c), { progress: 'Un prototype', resources: '', relevance: '', obstacles: '', next: '', goalDecisions: { [g1]: 'continue', [g2]: 'suspend' }, validate: true, facts: facts as never, goals: snaps, today: '2027-03-10' });
    expect(JSON.stringify((await get(r, g1)).data)).toBe(before);
    const rev = await get(r, naturalId(U, 'journal', reviewKey(c)));
    expect(rev.data).toMatchObject({ kind: 'cycle', cycleId: c, goalDecisions: { [g1]: 'continue', [g2]: 'suspend' } });
    expect((rev.data.goalsSnapshot as { status: string }[]).map((x) => x.status).sort()).toEqual(['active', 'suspended']);

    await closeCycle(r, await get(r, c), 'closed', '2027-03-10', '');
    expect((await get(r, c)).data).toMatchObject({ status: 'closed', closedAt: '2027-03-10' });
    expect((await get(r, g2)).data.status).toBe('suspended');
    // E74 dans ENGRAM : démarrage et clôture
    const ev = toEvents([...(await r.list('cycle')), rev], '2027-03-10').filter((e) => e.kind === 'cycle');
    expect(ev.map((e) => e.label)).toEqual(['Cycle clôturé : Cycle', 'Cycle démarré : Cycle']);
  });

  it('T34 : mesure corrigée après bilan validé — calculs actualisés, version validée conservée', async () => {
    const r = fresh();
    const c = await createCycle(r, { title: 'C', intention: 'x', start: '2026-12-01' });
    await activateCycle(r, await get(r, c), { today: '2026-12-01' });
    const s = await r.create('session', { state: 'done', effectiveSec: 1800, effectiveDate: '2026-12-02', startedAt: '2026-12-02T08:00:00Z' });
    const save = async (today: string) => {
      const win = cycleWindow((await get(r, c)).data, today)!;
      const facts = periodFacts(await loadCtx(r, today), win.from, win.to);
      await saveCycleReview(r, await get(r, c), { progress: '', resources: '', relevance: '', obstacles: '', next: '', goalDecisions: {}, validate: true, facts: facts as never, goals: [], today });
      return facts;
    };
    expect((await save('2026-12-05')).minutes).toBe(30);
    await r.update(s, { effectiveSec: 3600 }); // correction
    const now = periodFacts(await loadCtx(r, '2026-12-06'), '2026-12-01', '2026-12-06');
    expect(now.minutes).toBe(60);
    const key = naturalId(U, 'journal', reviewKey(c));
    expect(((await get(r, key)).data.factsSnapshot as { minutes: number }).minutes).toBe(30);
    await save('2026-12-06');
    const d = (await get(r, key)).data;
    expect((d.factsSnapshot as { minutes: number }).minutes).toBe(60);
    expect((d.versions as { factsSnapshot: { minutes: number } }[])[0].factsSnapshot.minutes).toBe(30);
  });
});

describe('PIL-06 — preuve avec fichier à la clôture', () => {
  it('fichier seul suffit pour une preuve exigée ; joint à l\'action, gardé sur l\'appareil en attente d\'envoi', async () => {
    const r = fresh();
    const a = await r.create('action', { title: 'Livrer la maquette', status: 'todo', proofRequired: true });
    const sid = await startSession(r, { actionId: a, label: 'Livrer', plannedMin: 25 });
    const file = new Blob(['maquette v1'], { type: 'image/png' });
    await closeSession(r, await get(r, sid), { outcome: 'complete', result: '', durationSec: 1500, proofFile: file, proofFileName: 'maquette.png' });
    const act = await get(r, a);
    expect(act.data.status).toBe('done');
    const proof = await get(r, String(act.data.proofId));
    expect(proof.data).toMatchObject({ status: 'declared', description: 'Fichier : maquette.png', hasFile: true });
    const att = await get(r, String(proof.data.attachmentId));
    expect(att.data).toMatchObject({ targetId: a, targetType: 'action', name: 'maquette.png', size: file.size, uploaded: false, proofId: proof.id });
    expect((await r.db.blobs.get(att.id))?.state).toBe('pending');
  });
  it('fichier de plus de 10 Mo refusé avant toute écriture', async () => {
    const r = fresh();
    const a = await r.create('action', { title: 'X', status: 'todo' });
    const sid = await startSession(r, { actionId: a, label: 'X', plannedMin: 5 });
    const big = new Blob([new Uint8Array(10 * 1024 * 1024 + 1)]);
    await expect(closeSession(r, await get(r, sid), { outcome: 'complete', result: '', durationSec: 60, proofFile: big, proofFileName: 'gros.bin' })).rejects.toThrow('10 Mo');
    expect((await get(r, a)).data.status).not.toBe('done');
    expect((await get(r, sid)).data.state).toBe('running');
  });
});

describe('Tri par lot, glisser-déposer FORGE, favoris', () => {
  it('tri par lot : classe seulement les pensées non classées, texte original intact, corbeille réversible', async () => {
    const { classifyMany, trashMany } = await import('../src/core/triage');
    const r = fresh();
    const ids = await Promise.all(['a', 'b', 'c'].map((t) => r.create('thought', { text: `Pensée ${t}`, status: 'inbox' })));
    expect(await classifyMany(r, ids.slice(0, 2), 'explore', 'À explorer')).toBe(2);
    expect(await classifyMany(r, ids.slice(0, 2), 'explore', 'À explorer')).toBe(0);
    const a = await get(r, ids[0]);
    expect(a.data).toMatchObject({ status: 'explore', text: 'Pensée a' });
    expect((a.data.history as { note: string }[]).at(-1)!.note).toBe('Classée (lot) : À explorer');
    expect(await trashMany(r, [ids[2]])).toBe(1);
    expect((await get(r, ids[2])).data.trashedAt).toBeTruthy();
    await r.restore(ids[2]);
    expect((await get(r, ids[2])).data.trashedAt).toBeNull();
  });
  it('déplacement : insertion avant une carte, changement de colonne, seules les cartes modifiées sont écrites', async () => {
    const { movePlan, applyMove } = await import('../src/core/forge');
    const r = fresh();
    const mk = (t: string, status: string, order: number) => r.create('thought', { text: t, status, order });
    const [x, y, z] = [await mk('x', 'explore', 10), await mk('y', 'explore', 20), await mk('z', 'explore', 30)];
    const w = await mk('w', 'act', 10);
    const col = async (s: string) => (await r.list('thought')).filter((t) => t.data.status === s).sort((a, b) => Number(a.data.order) - Number(b.data.order));
    // z avant x dans la même colonne
    let plan = movePlan(await col('explore'), await get(r, z), 'explore', x);
    expect(plan.map((p) => p.id).sort()).toEqual([x, y, z].sort());
    await applyMove(r, plan, z, 'À explorer');
    expect((await col('explore')).map((t) => t.id)).toEqual([z, x, y]);
    // w passe dans « À explorer », en fin de colonne ; état historisé
    plan = movePlan(await col('explore'), await get(r, w), 'explore', null);
    expect(plan).toEqual([{ id: w, patch: { order: 40, status: 'explore' } }]);
    await applyMove(r, plan, w, 'À explorer');
    expect((await get(r, w)).data.status).toBe('explore');
    expect(((await get(r, w)).data.history as { note: string }[]).at(-1)!.note).toBe('Déplacée : À explorer');
    expect((await col('explore')).map((t) => t.id)).toEqual([z, x, y, w]);
  });
});

describe('Séances Body comptées dans les routines', () => {
  const routine = (r: Repo, cadence: Data, levels: Data = { binary: true }) => r.create('routine', { title: 'Sport', pillar: 'body', status: 'active', start: '2026-12-01', versions: [{ from: '2026-12-01', cadence }], levels, pauses: [] });
  it('routine quotidienne oui/non : la séance valide le créneau du jour ; un créneau déjà renseigné n\'est pas écrasé', async () => {
    const { countWorkoutForRoutine, evaluate } = await import('../src/core/pulse');
    const r = fresh();
    const rid = await routine(r, { kind: 'daily' });
    const w = await r.create('journal', { kind: 'workout', date: '2026-12-08', type: 'Course', durationMin: 30, routineId: rid, sets: [] });
    const res = await countWorkoutForRoutine(r, await get(r, rid), '2026-12-08', 30, w);
    expect(res.ok).toBe(true);
    const occ = (await r.list('occurrence'))[0];
    expect(occ.data).toMatchObject({ status: 'done', date: '2026-12-08', workoutId: w, note: 'Séance Body' });
    const v = evaluate([await get(r, rid)], await r.list('occurrence'), '2026-12-08', '2026-12-08')[0];
    expect(v.slots.find((s) => s.slot.date === '2026-12-08')!.state).toBe('done');
    const again = await countWorkoutForRoutine(r, await get(r, rid), '2026-12-08', 30, w);
    expect(again.ok).toBe(false);
    expect(await r.list('occurrence')).toHaveLength(1);
  });
  it('quota hebdomadaire : séance de la semaine ; niveaux en minutes déduits de la durée ; autre unité → rien d\'inventé', async () => {
    const { countWorkoutForRoutine } = await import('../src/core/pulse');
    const r = fresh();
    const q = await routine(r, { kind: 'quota', perWeek: 3, distinctDays: true });
    expect((await countWorkoutForRoutine(r, await get(r, q), '2026-12-08', 40, 'w1')).ok).toBe(true);
    expect((await r.list('occurrence')).filter((o) => o.data.event === true)).toHaveLength(1);
    expect((await countWorkoutForRoutine(r, await get(r, q), '2026-12-08', 40, 'w2')).ok).toBe(false); // jours distincts
    const lv = await routine(r, { kind: 'daily' }, { binary: false, unit: 'min', min: 10, std: 30, adv: 60 });
    expect((await countWorkoutForRoutine(r, await get(r, lv), '2026-12-08', 35, 'w3')).ok).toBe(true);
    expect((await r.list('occurrence')).find((o) => o.data.routineId === lv)!.data).toMatchObject({ status: 'standard', quantity: 35 });
    const reps = await routine(r, { kind: 'daily' }, { binary: false, unit: 'pompes', min: 10, std: 30, adv: 60 });
    const res = await countWorkoutForRoutine(r, await get(r, reps), '2026-12-08', 35, 'w4');
    expect(res.ok).toBe(false);
    expect((await r.list('occurrence')).some((o) => o.data.routineId === reps)).toBe(false);
  });
});

describe('Recette T50, T51', () => {
  it('T50 : catégorie CORE désactivée → exclue des nouveaux paquets même cochée ; anciens exports signalés', async () => {
    const { blockedOf, buildPackage, exportsWith } = await import('../src/core/nexus');
    const r = fresh();
    await r.create('journal', { kind: 'finance_month', month: '2026-11', status: 'real', income: 500000, expenses: 300000 });
    const old = await r.create('core_exchange', { direction: 'out', packageId: 'p1', included: ['actions', 'finance'], generatedAt: '2026-12-01T10:00:00Z' });
    await r.create('core_exchange', { direction: 'out', packageId: 'p2', included: ['actions'], generatedAt: '2026-12-02T10:00:00Z' });
    await r.upsertNatural('setting', 'core', { blocked: ['finance', 'inconnue'] });
    const setting = await get(r, naturalId(U, 'setting', 'core'));
    const blocked = blockedOf(setting);
    expect(blocked).toEqual(['finance']);
    const ctx = await loadCtx(r, '2026-12-08');
    const x = { goals: [], projects: [], concepts: [], thoughts: [], decisions: [], principles: [], entries: [] };
    const { pkg, markdown } = buildPackage({ kind: 'monthly', from: '2026-11-01', to: '2026-12-08', question: '', include: ['actions', 'finance'], blocked }, ctx, x);
    expect(pkg.data).not.toHaveProperty('finance');
    expect(pkg.consent.included).toEqual(['actions']);
    expect(pkg.consent.excluded).toContain('finance');
    expect(markdown).not.toMatch(/500\s?000|300\s?000/);
    expect(exportsWith(await r.list('core_exchange'), 'finance').map((e) => e.id)).toEqual([old]);
  });
  it('T51 : un autre fuseau pour « aujourd\'hui » ne change ni l\'identité ni la date des occurrences enregistrées', async () => {
    const { evaluate, recordOccurrence, occKey } = await import('../src/core/pulse');
    const { localDate } = await import('../src/domain/dates');
    const r = fresh();
    const rid = await r.create('routine', { title: 'Lecture', status: 'active', start: '2026-12-01', versions: [{ from: '2026-12-01', cadence: { kind: 'daily' } }], levels: { binary: true }, pauses: [] });
    const v = evaluate([await get(r, rid)], [], '2026-12-08', '2026-12-08')[0];
    const slot = v.slots.find((s) => s.slot.date === '2026-12-08')!.slot;
    const oid = await recordOccurrence(r, await get(r, rid), slot, { status: 'done' });
    const before = await get(r, oid);
    // 8 déc. 2026, 23 h 30 à Abidjan = 9 déc. à Tokyo
    const instant = new Date('2026-12-08T23:30:00Z');
    expect(localDate(instant, 'Africa/Abidjan')).toBe('2026-12-08');
    const tokyoToday = localDate(instant, 'Asia/Tokyo');
    expect(tokyoToday).toBe('2026-12-09');
    const after = evaluate([await get(r, rid)], await r.list('occurrence'), tokyoToday, tokyoToday)[0];
    const s8 = after.slots.find((s) => s.slot.date === '2026-12-08')!;
    expect(s8.state).toBe('done');
    expect(s8.rec!.id).toBe(oid);
    expect(oid).toBe(naturalId(U, 'occurrence', occKey(rid, slot.key)));
    expect((await get(r, oid)).data.date).toBe(before.data.date);
    expect(after.slots.filter((s) => s.slot.date === '2026-12-08')).toHaveLength(1);
  });
});
