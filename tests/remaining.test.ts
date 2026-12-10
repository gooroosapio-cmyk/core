import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { BykDB } from '../src/db/db';
import { Repo } from '../src/db/repo';
import type { Data } from '../src/core/types';
import { conceptLevels, loadCtx, reviewFacts, sameFacts, savePeriodReview, seriesOf } from '../src/core/prisme';
import { CATALOG } from '../src/domain/metrics';
import { addToCollection, collectionsContaining, createCollection, editCollection, itemsOf, moveItem, removeFromCollection, tree, wouldCycle } from '../src/core/collections';
import { neighborhood, radialLayout, type Edge } from '../src/domain/graph';
import { buildArchive, crc32, isZip, readArchive, restoreFiles, unzipStore, zipStore } from '../src/core/archive';
import { addAttachment } from '../src/core/attachments';
import { applyImport, planImport } from '../src/core/importer';
import { adaptiveRuleOf, schedule, type ReviewLog } from '../src/domain/revision';
import { recordAttempt, revisionRule, setRevisionRule, toLog } from '../src/core/cortex';

const U = '44444444-dddd-4ddd-8ddd-444444444444';
const V = '55555555-eeee-4eee-8eee-555555555555';
const fresh = (owner = U) => new Repo(new BykDB(`rm_${Math.random()}`), owner);
const get = async (r: Repo, id: string) => (await r.get(id))!;

describe('Variables P0 du catalogue restantes (§11.2)', () => {
  it('KNO04 et DIS04 font partie du catalogue, non actives par défaut', () => {
    expect(CATALOG.map((c) => c.code)).toEqual(expect.arrayContaining(['KNO04', 'DIS04']));
  });
  it('KNO04 : distribution des niveaux démontrés, calculée sur les preuves (jamais le niveau déclaré)', async () => {
    const r = fresh();
    await r.create('knowledge', { title: 'Capturé seulement', status: 'captured', declaredLevel: 5 });
    const k = await r.create('knowledge', { title: 'Retenu', definition: 'Ma reformulation', status: 'active', j0: '2026-12-01' });
    await r.create('review_log', { conceptId: k, date: '2026-12-02', offset: 1, caughtUp: [], consolidation: false, result: 'correct', helpUsed: false });
    await r.create('knowledge', { title: 'Fusionné', status: 'merged' });
    const ctx = await loadCtx(r, '2026-12-08');
    const d = conceptLevels(ctx);
    expect(d.total).toBe(2);
    expect(d.counts).toEqual([1, 0, 1, 0, 0, 0]);
    const v = await get(r, await r.create('variable', { code: 'KNO04', title: 'x' }));
    const s = seriesOf(ctx, v, '2026-11-09', '2026-12-08');
    expect(s.points).toEqual([{ date: '2026-12-08', value: 1 }]);
    expect(s.note).toContain('N0 Capturé 1');
  });
  it('KNO04 sans concept : vide, jamais 0', async () => {
    const r = fresh();
    const v = await get(r, await r.create('variable', { code: 'KNO04', title: 'x' }));
    expect(seriesOf(await loadCtx(r, '2026-12-08'), v, '2026-12-01', '2026-12-08').points).toEqual([]);
  });
  it('DIS04 : série en cours et record par routine (§8.4)', async () => {
    const r = fresh();
    const rid = await r.create('routine', { title: 'Lire', status: 'active', start: '2026-12-01', versions: [{ from: '2026-12-01', cadence: { kind: 'daily' } }], levels: { binary: true }, pauses: [] });
    for (const [d, st] of [['2026-12-01', 'done'], ['2026-12-02', 'done'], ['2026-12-03', 'missed'], ['2026-12-04', 'done'], ['2026-12-05', 'done'], ['2026-12-06', 'done'], ['2026-12-07', 'done']] as const)
      await r.create('occurrence', { routineId: rid, slotKey: `v0|D:${d}#1`, date: d, slot: 1, status: st });
    const ctx = await loadCtx(r, '2026-12-08');
    const v = await get(r, await r.create('variable', { code: 'DIS04', title: 'x' }));
    const s = seriesOf(ctx, v, '2026-12-01', '2026-12-08');
    expect(s.points).toEqual([{ date: '2026-12-08', value: 4 }]);
    expect(s.note).toContain('Lire : 4 en cours, record 4');
    expect(s.note).not.toContain('non confirmée');
  });
});

describe('Bilans hebdomadaire et mensuel : faits figés (§11.3, T34)', () => {
  it('brouillon : rien de figé ; validation : faits figés ; correction ultérieure : recalcul distinct, version validée conservée', async () => {
    const r = fresh();
    await r.create('action', { title: 'Écrire le plan', status: 'done', completedAt: '2026-11-30T10:00:00Z' });
    const facts1 = reviewFacts(await loadCtx(r, '2026-12-08'), 'weekly', '2026-11-30', '2026-12-06');
    expect(facts1.actionsDone).toEqual(['Écrire le plan']);
    const key = 'weekly:2026-11-30';
    const id = await savePeriodReview(r, key, { kind: 'weekly', from: '2026-11-30', to: '2026-12-06', fields: { facts: ' ', obstacles: 'Fatigue' }, decisions: ['A', '', 'B', 'C'], validate: false, facts: facts1, today: '2026-12-08' });
    let rec = await get(r, id);
    expect(rec.data.factsSnapshot).toBeUndefined();
    expect(rec.data).toMatchObject({ facts: null, obstacles: 'Fatigue', decisions: ['A', 'B', 'C'] });
    await savePeriodReview(r, key, { kind: 'weekly', from: '2026-11-30', to: '2026-12-06', fields: { obstacles: 'Fatigue' }, decisions: [], validate: true, facts: facts1, today: '2026-12-08' });
    rec = await get(r, id);
    expect(rec.data.factsSnapshot).toMatchObject({ actionsDone: ['Écrire le plan'] });
    // Correction : une seconde action terminée dans la semaine
    await r.create('action', { title: 'Relire', status: 'done', completedAt: '2026-12-02T10:00:00Z' });
    const facts2 = reviewFacts(await loadCtx(r, '2026-12-09'), 'weekly', '2026-11-30', '2026-12-06');
    expect(sameFacts(rec.data.factsSnapshot, facts2)).toBe(false);
    expect((await get(r, id)).data.factsSnapshot).toMatchObject({ actionsDone: ['Écrire le plan'] });
    await savePeriodReview(r, key, { kind: 'weekly', from: '2026-11-30', to: '2026-12-06', fields: {}, decisions: [], validate: true, facts: facts2, today: '2026-12-09' });
    rec = await get(r, id);
    expect((rec.data.factsSnapshot as Data).actionsDone).toHaveLength(2);
    expect(rec.data.versions as Data[]).toHaveLength(1);
    expect(((rec.data.versions as Data[])[0].factsSnapshot as Data).actionsDone).toEqual(['Écrire le plan']);
  });
  it('mensuel : volet finance du mois ; total absent → null (à renseigner), prévision ignorée', async () => {
    const r = fresh();
    await r.create('journal', { kind: 'finance_month', month: '2026-12', status: 'forecast', income: 999 });
    expect(reviewFacts(await loadCtx(r, '2026-12-08'), 'monthly', '2026-12-01', '2026-12-08').finance).toBeNull();
    await r.create('journal', { kind: 'finance_month', month: '2026-12', status: 'actual', income: 500000 });
    const f = reviewFacts(await loadCtx(r, '2026-12-08'), 'monthly', '2026-12-01', '2026-12-08').finance!;
    expect(f).toMatchObject({ income: 500000, expenses: null, savings: null });
    expect(reviewFacts(await loadCtx(r, '2026-12-08'), 'weekly', '2026-12-01', '2026-12-07').finance).toBeUndefined();
  });
});

describe('Collections transversales (O04, §5.2)', () => {
  it('un objet dans plusieurs collections ; retirer ne supprime pas l\'objet ; ordre manuel', async () => {
    const r = fresh();
    const k = await r.create('knowledge', { title: 'Intérêts composés' });
    const s = await r.create('source', { title: 'Livre' });
    const a = await createCollection(r, { title: 'Finance' });
    const b = await createCollection(r, { title: 'À relire' });
    await addToCollection(r, await get(r, a), k);
    await addToCollection(r, await get(r, a), s);
    await addToCollection(r, await get(r, b), k);
    await expect(addToCollection(r, await get(r, a), k)).rejects.toThrow('Déjà');
    expect(collectionsContaining(await r.list('collection'), k).map((c) => c.data.title).sort()).toEqual(['Finance', 'À relire']);
    await moveItem(r, await get(r, a), s, -1);
    expect(itemsOf(await get(r, a))).toEqual([s, k]);
    await removeFromCollection(r, await get(r, a), k);
    expect(itemsOf(await get(r, a))).toEqual([s]);
    expect((await get(r, k)).data.trashedAt ?? null).toBeNull();
    expect(itemsOf(await get(r, b))).toEqual([k]);
  });
  it('arborescence : 0 ou 1 parent, aucune boucle possible, parent supprimé → racine', async () => {
    const r = fresh();
    const root = await createCollection(r, { title: 'Savoir' });
    const child = await createCollection(r, { title: 'Économie', parentId: root });
    const leaf = await createCollection(r, { title: 'Monnaie', parentId: child });
    const all = await r.list('collection');
    expect(tree(all).map((n) => [n.c.data.title, n.depth])).toEqual([['Savoir', 0], ['Économie', 1], ['Monnaie', 2]]);
    expect(wouldCycle(all, root, leaf)).toBe(true);
    await expect(editCollection(r, await get(r, root), { title: 'Savoir', parentId: leaf })).rejects.toThrow('boucle');
    await r.trash(child);
    expect(tree(await r.list('collection')).map((n) => [n.c.data.title, n.depth])).toEqual([['Monnaie', 0], ['Savoir', 0]]);
    await expect(createCollection(r, { title: '  ' })).rejects.toThrow('nom');
  });
});

describe('Graphe visuel (§5.2)', () => {
  const E: Edge[] = [
    { id: 'e1', from: 'A', to: 'B', kind: 'EXPLIQUE' }, { id: 'e2', from: 'C', to: 'A', kind: 'SOUTIENT' },
    { id: 'e3', from: 'B', to: 'D', kind: 'EXPLIQUE' }, { id: 'e4', from: 'X', to: 'Y', kind: 'EXPLIQUE' },
  ];
  it('voisinage direct, extension à 2 niveaux, liens inverses inclus, rien hors composante', () => {
    const g1 = neighborhood(E, 'A', 1);
    expect(g1.nodes.map((n) => n.id).sort()).toEqual(['A', 'B', 'C']);
    expect(g1.edges.map((e) => e.id).sort()).toEqual(['e1', 'e2']);
    const g2 = neighborhood(E, 'A', 2);
    expect(g2.nodes.find((n) => n.id === 'D')).toMatchObject({ depth: 2, parent: 'B' });
    expect(g2.nodes.some((n) => n.id === 'X')).toBe(false);
  });
  it('filtres par relation et par type d\'objet', () => {
    expect(neighborhood(E, 'A', 2, { edgeOk: (e) => e.kind === 'SOUTIENT' }).nodes.map((n) => n.id).sort()).toEqual(['A', 'C']);
    expect(neighborhood(E, 'A', 1, { nodeOk: (id) => id !== 'B' }).nodes.map((n) => n.id).sort()).toEqual(['A', 'C']);
  });
  it('disposition : centre au milieu, nœuds distincts dans le cadre', () => {
    const pos = radialLayout(neighborhood(E, 'A', 2).nodes, 360);
    expect(pos.get('A')).toEqual({ x: 180, y: 180 });
    const pts = [...pos.values()];
    expect(new Set(pts.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`)).size).toBe(pts.length);
    for (const p of pts) { expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(360); expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThanOrEqual(360); }
  });
});

describe('Sauvegarde avec fichiers (archive ZIP)', () => {
  it('ZIP stocké : aller-retour exact, CRC vérifié, altération détectée', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const z = zipStore([{ name: 'export.json', data: new TextEncoder().encode('{"a":1}') }, { name: 'fichiers/é.bin', data: new Uint8Array([1, 2, 3]) }]);
    expect(isZip(z)).toBe(true);
    const m = unzipStore(z);
    expect(new TextDecoder().decode(m.get('export.json'))).toBe('{"a":1}');
    expect([...m.get('fichiers/é.bin')!]).toEqual([1, 2, 3]);
    const bad = z.slice(); bad[bad.indexOf(1, 40)] = 9;
    expect(() => unzipStore(bad)).toThrow('altéré');
    expect(() => unzipStore(new Uint8Array([1, 2, 3]))).toThrow('ZIP');
  });
  it('archive → nouvel appareil d\'un autre compte : objets importés, fichier remis (empreinte vérifiée), en attente d\'envoi', async () => {
    const src = fresh(U);
    const a = await src.create('action', { title: 'Maquette' });
    const attId = await addAttachment(src, await get(src, a), new Blob(['contenu de la maquette'], { type: 'image/png' }), 'maquette.png');
    const arc = await buildArchive(src.db, U);
    expect(arc.included).toBe(1);
    const { text, files } = readArchive(arc.zip);
    expect(JSON.parse(text).attachments.included).toBe(1);
    expect(files.has(attId)).toBe(true);

    const dst = fresh(V);
    const plan = await planImport(dst, text, 'merge');
    expect(plan.errors).toEqual([]);
    await applyImport(dst, plan);
    const res = await restoreFiles(dst, plan, files);
    expect(res).toMatchObject({ restored: 1, altered: [], missing: 0 });
    const newId = plan.items.find((i) => i.srcId === attId)!.id;
    const blob = await dst.db.blobs.get(newId);
    expect(blob?.state).toBe('pending');
    expect(await blob!.blob.text()).toBe('contenu de la maquette');
    // second passage : rien à refaire
    expect((await restoreFiles(dst, plan, files)).already).toBe(1);
  });
  it('fichier altéré dans l\'archive : refusé, pas enregistré', async () => {
    const src = fresh(U);
    const a = await src.create('action', { title: 'Plan' });
    const attId = await addAttachment(src, await get(src, a), new Blob(['original']), 'plan.txt');
    const { text, files } = readArchive((await buildArchive(src.db, U)).zip);
    files.set(attId, new TextEncoder().encode('modifié'));
    const dst = fresh(U);
    const plan = await planImport(dst, text, 'merge');
    await applyImport(dst, plan);
    const res = await restoreFiles(dst, plan, files);
    expect(res.altered).toEqual(['plan.txt']);
    expect(await dst.db.blobs.get(attId)).toBeUndefined();
  });
});

describe('Règle de révision adaptative (AT-REV 5, P1)', () => {
  const log = (date: string, offset: number | null, result: ReviewLog['result'], helpUsed = false): ReviewLog => ({ id: date + offset, conceptId: 'c', date, offset, caughtUp: [], consolidation: false, result, helpUsed, createdAt: `${date}T10:00:00Z` });
  const rule = { since: '2026-12-01', longer: 1.5, shorter: 0.6, version: 1 };
  it('désactivée par défaut : exemple du cahier des charges inchangé', () => {
    expect(adaptiveRuleOf(undefined)).toBeNull();
    expect(adaptiveRuleOf({ adaptive: false, since: '2026-12-01' })).toBeNull();
    const s = schedule('2026-12-07', [log('2026-12-08', 1, 'correct'), log('2026-12-10', 3, 'incorrect')], '2026-12-10')!;
    expect(s.milestones.map((m) => m.date)).toEqual(['2026-12-08', '2026-12-10', '2026-12-14', '2026-12-21', '2027-01-06']);
    expect(s.consolidationDue).toBe('2026-12-11');
  });
  it('deux rappels sans aide réussis : le prochain jalon s\'éloigne, sans dépasser le suivant ; validés intacts', () => {
    const logs = [log('2026-12-08', 1, 'correct'), log('2026-12-10', 3, 'correct')];
    const s = schedule('2026-12-07', logs, '2026-12-10', true, rule)!;
    const j7 = s.milestones.find((m) => m.offset === 7)!;
    expect(j7.date).toBe('2026-12-16'); // 10 déc + round(4 × 1,5) = 16 déc (avant J+14 le 21)
    expect(j7.adjusted).toMatchObject({ nominal: '2026-12-14' });
    expect(s.milestones.filter((m) => m.offset !== 7).map((m) => m.date)).toEqual(['2026-12-08', '2026-12-10', '2026-12-21', '2027-01-06']);
    expect(s.milestones.filter((m) => m.state === 'done').map((m) => m.offset)).toEqual([1, 3]);
  });
  it('rappel hésitant : le prochain jalon se rapproche ; tentatives antérieures à la règle ignorées', () => {
    const s = schedule('2026-12-07', [log('2026-12-08', 1, 'correct'), log('2026-12-10', 3, 'hesitant')], '2026-12-10', true, rule)!;
    expect(s.milestones.find((m) => m.offset === 7)!.date).toBe('2026-12-12'); // 10 + round(4 × 0,6)
    const before = schedule('2026-12-07', [log('2026-12-08', 1, 'correct'), log('2026-12-10', 3, 'hesitant')], '2026-12-10', true, { ...rule, since: '2026-12-11' })!;
    expect(before.milestones.find((m) => m.offset === 7)!.date).toBe('2026-12-14');
  });
  it('règle versionnée ; une tentative suit le jalon ajusté devenu dû', async () => {
    const r = fresh();
    expect(await revisionRule(r)).toBeNull();
    await setRevisionRule(r, { adaptive: true, longer: 1.5, shorter: 0.6, today: '2026-12-01' });
    await setRevisionRule(r, { adaptive: true, longer: 2, shorter: 0.5, today: '2026-12-05' });
    const rule2 = await revisionRule(r);
    expect(rule2).toMatchObject({ version: 2, longer: 2, since: '2026-12-05' });
    await expect(setRevisionRule(r, { adaptive: true, longer: 9, today: '2026-12-06' })).rejects.toThrow('Facteurs');
    const c = await r.create('knowledge', { title: 'X', definition: 'd', status: 'active', j0: '2026-12-07' });
    await r.create('review_log', { conceptId: c, date: '2026-12-08', offset: 1, caughtUp: [], consolidation: false, result: 'correct', helpUsed: false });
    await r.create('review_log', { conceptId: c, date: '2026-12-10', offset: 3, caughtUp: [], consolidation: false, result: 'partial', helpUsed: false });
    const logs = (await r.list('review_log')).map(toLog);
    // J+7 : 10 déc + round(4 × 0,5) = 12 déc → dû le 12 (au lieu du 14)
    expect(schedule('2026-12-07', logs, '2026-12-12', true, rule2)!.current?.offset).toBe(7);
    expect(schedule('2026-12-07', logs, '2026-12-12', true, null)!.current).toBeNull(); // règle fixe : J+7 au 14
    await recordAttempt(r, await get(r, c), logs, '2026-12-12', { questionId: null, answer: '', result: 'correct', helpUsed: false, durationSec: null });
    const after = (await r.list('review_log')).map(toLog);
    expect(after.find((l) => l.date === '2026-12-12')).toMatchObject({ offset: 7, consolidation: true });
    const setting = (await r.list('setting'))[0];
    expect((setting.data.versions as Data[]).map((v) => v.version)).toEqual([1]);
  });
});
