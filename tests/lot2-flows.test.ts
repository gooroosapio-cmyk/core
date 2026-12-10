import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { BykDB } from '../src/db/db';
import { Repo } from '../src/db/repo';
import { addLink, linksOf } from '../src/core/links';
import { activateReviews, convertThoughtToConcept, mergeConcepts, probableDuplicates, recordAttempt, toLog, validationBlockers } from '../src/core/cortex';
import { convertThoughtToProject, validateMilestone } from '../src/core/horizon';
import { schedule } from '../src/domain/revision';

const U = '55555555-5555-5555-5555-555555555555';
const fresh = () => new Repo(new BykDB(`l2_${Math.random()}`), U);
const get = async (r: Repo, id: string) => (await r.get(id))!;

describe('Relations (CON-01…05, T04)', () => {
  it('lien créé d’un côté, visible des deux, sans doublon ni auto-lien', async () => {
    const r = fresh();
    const c = await r.create('knowledge', { title: 'Biais de confirmation' });
    const g = await r.create('goal', { title: 'Mieux décider' });
    await addLink(r, await get(r, c), await get(r, g), 'CONTRIBUE_A');
    const fromC = await linksOf(r, c);
    const fromG = await linksOf(r, g);
    expect(fromC[0]).toMatchObject({ outgoing: true });
    expect(fromG[0]).toMatchObject({ outgoing: false });
    expect(fromG[0].other?.id).toBe(c);
    expect(await r.list('relation')).toHaveLength(1);
    await expect(addLink(r, await get(r, c), await get(r, g), 'CONTRIBUE_A')).rejects.toThrow('existe déjà');
    await expect(addLink(r, await get(r, c), await get(r, c), 'ASSOCIE_A')).rejects.toThrow();
  });
  it('retirer un lien ne supprime pas les objets', async () => {
    const r = fresh();
    const a = await r.create('knowledge', { title: 'A' });
    const b = await r.create('source', { title: 'B' });
    const rel = await addLink(r, await get(r, a), await get(r, b), 'A_POUR_SOURCE');
    await r.trash(rel);
    expect(await linksOf(r, a)).toHaveLength(0);
    expect(await r.get(b)).toBeTruthy();
  });
});

describe('CORTEX — validation, J0, rappels', () => {
  it('pas de révision avant validation ; J0 = date de validation, distinct de la capture', async () => {
    const r = fresh();
    const id = await r.create('knowledge', { title: 'Effet de récence', status: 'captured' });
    const c = await get(r, id);
    expect(validationBlockers(c.data, [])).toHaveLength(3);
    await r.update(id, { definition: 'Poids excessif des derniers éléments', sourceUnverified: true });
    const q = await r.create('question', { conceptId: id, prompt: 'Qu’est-ce ?', answer: 'Surpondération du récent' });
    expect(validationBlockers((await get(r, id)).data, [await get(r, q)])).toHaveLength(0);
    await activateReviews(r, await get(r, id), '2026-12-07');
    expect((await get(r, id)).data).toMatchObject({ status: 'active', j0: '2026-12-07' });
  });
  it('T28 via le dépôt : une tentative après absence, anciens jalons rattrapés, une seule entrée', async () => {
    const r = fresh();
    const id = await r.create('knowledge', { title: 'X', status: 'active', j0: '2026-12-07' });
    await recordAttempt(r, await get(r, id), [], '2026-12-22', { questionId: null, answer: 'a', result: 'correct', helpUsed: false, durationSec: 30 });
    const logs = (await r.list('review_log')).map(toLog);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ offset: 14, caughtUp: [1, 3, 7] });
    const s = schedule('2026-12-07', logs, '2026-12-22')!;
    expect(s.due).toBe(false);
  });
  it('T26 via le dépôt : échec → consolidation le lendemain, sert la tentative suivante', async () => {
    const r = fresh();
    const id = await r.create('knowledge', { title: 'Y', status: 'active', j0: '2026-12-07' });
    await recordAttempt(r, await get(r, id), [], '2026-12-08', { questionId: null, answer: '', result: 'correct', helpUsed: false, durationSec: null });
    let logs = (await r.list('review_log')).map(toLog);
    await recordAttempt(r, await get(r, id), logs, '2026-12-10', { questionId: null, answer: '', result: 'incorrect', helpUsed: false, durationSec: null });
    logs = (await r.list('review_log')).map(toLog);
    const s = schedule('2026-12-07', logs, '2026-12-11')!;
    expect(s.consolidationDue).toBe('2026-12-11');
    await recordAttempt(r, await get(r, id), logs, '2026-12-11', { questionId: null, answer: '', result: 'hesitant', helpUsed: true, durationSec: null });
    logs = (await r.list('review_log')).map(toLog);
    expect(logs.find((l) => l.date === '2026-12-11')).toMatchObject({ offset: null, consolidation: true, helpUsed: true });
    expect(schedule('2026-12-07', logs, '2026-12-11')!.due).toBe(false);
    expect(schedule('2026-12-07', logs, '2026-12-14')!.current?.offset).toBe(7);
  });
  it('T05 : fusion de synonymes — alias, sources, questions et liens conservés, plus de révision sur l’absorbé', async () => {
    const r = fresh();
    const s1 = await r.create('source', { title: 'Kahneman' });
    const s2 = await r.create('source', { title: 'Article' });
    const a = await r.create('knowledge', { title: 'Biais de confirmation', sourceId: s1, status: 'active', j0: '2026-12-07', aliases: [] });
    const b = await r.create('knowledge', { title: 'Confirmation bias', sourceId: s2, status: 'active', j0: '2026-12-05', aliases: ['biais de vérification'] });
    const qb = await r.create('question', { conceptId: b, prompt: 'Q', answer: 'A' });
    const g = await r.create('goal', { title: 'Décider' });
    await addLink(r, await get(r, b), await get(r, g), 'CONTRIBUE_A');
    expect(probableDuplicates('confirmation BIAS', [await get(r, a), await get(r, b)]).map((x) => x.id)).toEqual([b]);
    await mergeConcepts(r, await get(r, a), await get(r, b));
    const A = await get(r, a); const B = await get(r, b);
    expect(A.data.aliases).toEqual(expect.arrayContaining(['Confirmation bias', 'biais de vérification']));
    expect(A.data.extraSourceIds).toEqual([s2]);
    expect((await get(r, qb)).data.conceptId).toBe(a);
    expect((await linksOf(r, g))[0].other?.id).toBe(a);
    expect(B.data).toMatchObject({ status: 'merged', mergedInto: a });
    expect(Array.isArray(B.data.history)).toBe(true);
  });
  it('conversion pensée → concept capturé (sans échéance)', async () => {
    const r = fresh();
    const t = await r.create('thought', { text: 'Loi de Goodhart\nquand une mesure devient cible', status: 'inbox' });
    const id = await convertThoughtToConcept(r, await get(r, t));
    expect((await get(r, id)).data).toMatchObject({ title: 'Loi de Goodhart', status: 'captured' });
    expect((await get(r, id)).data.j0).toBeUndefined();
    expect((await get(r, t)).data).toMatchObject({ convertedTo: id, convertedType: 'knowledge', text: 'Loi de Goodhart\nquand une mesure devient cible' });
  });
});

describe('HORIZON', () => {
  it('T03 / VIS-04 : pensée → projet brouillon, original et relation conservés', async () => {
    const r = fresh();
    const t = await r.create('thought', { text: 'Automatiser le reporting', status: 'inbox' });
    const p = await convertThoughtToProject(r, await get(r, t));
    expect((await get(r, p)).data).toMatchObject({ status: 'draft', sourceThoughtId: t });
    expect((await linksOf(r, p))[0].other?.id).toBe(t);
    expect((await get(r, t)).data.text).toBe('Automatiser le reporting');
  });
  it('VIS-06 : un jalon se valide sur preuve ou validation explicite, jamais implicitement', async () => {
    const r = fresh();
    const m = await r.create('milestone', { title: 'Prototype 1', status: 'todo', proofRequired: true });
    await expect(validateMilestone(r, await get(r, m), { proof: '', explicit: true, date: '2026-12-07' })).rejects.toThrow('exige une preuve');
    await validateMilestone(r, await get(r, m), { proof: 'Démo enregistrée', explicit: false, date: '2026-12-07' });
    const M = await get(r, m);
    expect(M.data).toMatchObject({ status: 'done', validation: 'proof' });
    expect((await get(r, String(M.data.proofId))).data.status).toBe('declared');
    const m2 = await r.create('milestone', { title: 'Étape', status: 'todo' });
    await expect(validateMilestone(r, await get(r, m2), { proof: '', explicit: false, date: '2026-12-07' })).rejects.toThrow();
  });
});
