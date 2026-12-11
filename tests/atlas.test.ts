import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTestDb, type BykDB } from '../src/data/db';
import * as A from '../src/data/actions';
import * as K from '../src/data/atlas';
import { buildBackup, parseBackup, restoreBackup, bytesToB64, b64ToBytes } from '../src/data/backup';
import { applyRating, newPlan, OFFSETS, restartPlan, reviewQueue, stepDate, togglePlan, dueState } from '../src/domain/review';
import { applyFormat, fileRefs, parseMarkdown, plainText, toggleTodo } from '../src/domain/markdown';
import { EMPTY_FILTER, filterKnowledge } from '../src/domain/atlas';
import { search } from '../src/domain/views';
import { addDays } from '../src/domain/dates';

(globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ = 'test';
let db: BykDB;
let n = 0;
beforeEach(async () => { db = useTestDb(`atlas${n++}`); await db.open(); });

describe('Test E — calendrier de révision', () => {
  it('intervalles relatifs à J0 : appris le 1er janvier → 2, 4, 8, 15 et 31 janvier', () => {
    expect(OFFSETS.map((_, i) => stepDate('2027-01-01', i))).toEqual(['2027-01-02', '2027-01-04', '2027-01-08', '2027-01-15', '2027-01-31']);
  });

  it('maîtrisé à chaque échéance : avance étape par étape, cycle terminé après J+30', () => {
    let p = newPlan('2027-01-01', true);
    expect(p.next).toBe('2027-01-02');
    const seen: (string | null)[] = [];
    for (let i = 0; i < 5; i++) { const r = applyRating(p, 'mastered', p.next!); p = r.plan; seen.push(p.next); }
    expect(seen).toEqual(['2027-01-04', '2027-01-08', '2027-01-15', '2027-01-31', null]);
    expect(p.doneAt).toBe('2027-01-31');
    expect(dueState(p, '2027-02-10')).toBe('done');
  });

  it('partiel : nouvelle tentative le lendemain, puis le cycle reprend au même point', () => {
    let p = newPlan('2027-01-01', true);
    p = applyRating(p, 'mastered', '2027-01-02').plan;               // J+1 validé → J+3 le 4
    const partial = applyRating(p, 'partial', '2027-01-04');
    expect(partial.plan).toMatchObject({ step: 1, retry: true, next: '2027-01-05' });
    expect(partial.mastery).toBe('partial');
    const again = applyRating(partial.plan, 'mastered', '2027-01-05');
    expect(again.plan).toMatchObject({ step: 2, retry: false, next: '2027-01-08' }); // J+7 = 8 janvier, inchangé
  });

  it('oublié : tentative le lendemain ; redémarrage confirmé = nouveau J0, cycle suivant', () => {
    const p = applyRating(newPlan('2027-01-01', true), 'forgotten', '2027-01-02');
    expect(p.plan.next).toBe('2027-01-03');
    expect(p.mastery).toBe('forgotten');
    const r = restartPlan(p.plan, '2027-01-02');
    expect(r).toMatchObject({ j0: '2027-01-02', step: 0, next: '2027-01-03', cycle: 2, retry: false });
  });

  it('retard important : reprise réaliste, une seule révision, pas de rattrapage en rafale', () => {
    const p = newPlan('2027-01-01', true);
    const late = applyRating(p, 'mastered', '2027-01-20');            // J+1 fait avec 18 jours de retard
    expect(late.plan.step).toBe(1);
    expect(late.plan.next).toBe('2027-01-22');                         // écart normal J+1→J+3 (2 jours), pas le 4 janvier déjà passé
    const then = applyRating(late.plan, 'mastered', '2027-01-22');
    expect(then.plan.next).toBe('2027-01-26');                         // J+7 idéal (8 janv.) dépassé → +4 jours
  });

  it('désactiver puis réactiver conserve la progression ; file limitée', async () => {
    const p = applyRating(newPlan('2027-01-01', true), 'mastered', '2027-01-02').plan;
    const off = togglePlan(p, false, '2027-01-03');
    expect(dueState(off, '2027-01-10')).toBe('off');
    expect(togglePlan(off, true, '2027-01-10')).toMatchObject({ enabled: true, step: 1, next: '2027-01-04' });
    const items = await Promise.all(Array.from({ length: 5 }, (_, i) => K.createKnowledge({ title: `K${i}`, learnedOn: '2027-01-01' }, '2027-01-01', true)));
    const { queue, rest } = reviewQueue(items, '2027-01-10', 3);
    expect(queue).toHaveLength(3);
    expect(rest).toBe(2);
  });

  it('rateKnowledge : historique ajouté, prochaine date et maîtrise mises à jour', async () => {
    const k = await K.createKnowledge({ title: 'Intérêts composés', learnedOn: '2027-01-01' }, '2027-01-01', true);
    await K.rateKnowledge(k.id, 'mastered', '2027-01-02', 'capital × (1+r)^n');
    await K.rateKnowledge(k.id, 'partial', '2027-01-04');
    const logs = await db.reviews.where('knowledgeId').equals(k.id).sortBy('at');
    expect(logs.map((l) => [l.rating, l.step, l.next])).toEqual([['mastered', 0, '2027-01-04'], ['partial', 1, '2027-01-05']]);
    expect(logs[0].attempt).toBe('capital × (1+r)^n');
    const saved = (await db.knowledge.get(k.id))!;
    expect(saved.mastery).toBe('partial');
    await K.setNextReview(k.id, '2027-01-07');
    expect((await db.knowledge.get(k.id))!.review.next).toBe('2027-01-07');
    await K.restartCycle(k.id, '2027-01-07');
    expect((await db.knowledge.get(k.id))!.review).toMatchObject({ cycle: 2, j0: '2027-01-07', next: '2027-01-08' });
    expect(await db.reviews.where('knowledgeId').equals(k.id).count()).toBe(2); // historique conservé
  });

  it('action de révision unique dans Ma journée (pas de doublon)', async () => {
    const D = '2027-01-10';
    await K.addReviewToMyDay(D, 3);
    await K.addReviewToMyDay(D, 4);
    const t = (await db.tasks.get(K.reviewTaskId(D)))!;
    expect(t.title).toBe('Réviser 4 connaissances ATLAS');
    expect(await db.days.where('date').equals(D).count()).toBe(1);
  });
});

describe('Test D — capitalisation', () => {
  it('note + pièces jointes → connaissance ; tâche terminée puis supprimée : la fiche reste dans ATLAS et la recherche', async () => {
    const D = '2027-01-10';
    const t = await A.createTask('Lire « Psychologie de l’argent »');
    const n1 = await A.createNote(t.id);
    await A.updateNote(n1.id, { title: 'Idée clé', body: "La patience bat l'intelligence en investissement." });
    const n2 = await A.createNote(t.id);
    const f = await K.addAttachment(n2.id, t.id, new Blob(['pdf'], { type: 'application/pdf' }) as Blob & { name: string });
    expect(f.size).toBe(3);

    const k = await K.createKnowledge({ title: 'Patience et investissement', explanation: "La patience bat l'intelligence en investissement.", domain: 'value', category: 'Investissement', originTaskId: t.id, originNoteId: n1.id }, D, true);
    expect((await db.notes.get(n1.id))!.body).toContain('patience');            // note d'origine conservée
    expect(k.taskIds).toEqual([t.id]);                                           // relation enregistrée
    expect(k.review.next).toBe(addDays(D, 1));

    await A.completeTask(t.id, D);
    await A.trashTask(t.id);
    await A.purgeTask(t.id, false);
    expect(await db.files.count()).toBe(0);                                      // pièces jointes supprimées avec les notes
    const still = (await db.knowledge.get(k.id))!;
    expect(still.originTaskId).toBe(t.id);                                       // traçabilité conservée
    const hits = search('patience', { tasks: await db.tasks.toArray(), notes: await db.notes.toArray(), lists: await db.lists.toArray(), knowledge: await db.knowledge.toArray() }, false);
    expect(hits.some((h) => h.kind === 'knowledge' && h.id === k.id)).toBe(true);
  });

  it('une connaissance liée à plusieurs tâches ; une tâche liée à plusieurs connaissances', async () => {
    const a = await A.createTask('A'); const b = await A.createTask('B');
    const k1 = await K.createKnowledge({ title: 'K1' }, '2027-01-01', false);
    const k2 = await K.createKnowledge({ title: 'K2' }, '2027-01-01', false);
    await Promise.all([K.linkTask(k1.id, a.id), K.linkTask(k1.id, b.id), K.linkTask(k2.id, a.id)]);
    expect((await db.knowledge.where('taskIds').equals(a.id).toArray()).map((k) => k.title).sort()).toEqual(['K1', 'K2']);
    expect((await db.knowledge.get(k1.id))!.taskIds.sort()).toEqual([a.id, b.id].sort());
    await K.unlinkTask(k1.id, b.id);
    expect((await db.knowledge.get(k1.id))!.taskIds).toEqual([a.id]);
  });

  it('navigation ATLAS : domaine, catégorie, tag, maîtrise, échéance, tâche', async () => {
    const t = await A.createTask('Source');
    await K.createKnowledge({ title: 'Biais de confirmation', domain: 'human', category: 'Psychologie', tags: ['biais'] }, '2027-01-01', true);
    await K.createKnowledge({ title: 'Inflation', domain: 'value', category: 'Économie', originTaskId: t.id }, '2027-01-05', false);
    const all = await db.knowledge.toArray();
    const f = (p: object) => filterKnowledge(all, { ...EMPTY_FILTER, ...p }, 'title', '2027-01-03').map((k) => k.title);
    expect(f({ domain: 'human' })).toEqual(['Biais de confirmation']);
    expect(f({ category: 'Économie' })).toEqual(['Inflation']);
    expect(f({ tag: 'biais' })).toEqual(['Biais de confirmation']);
    expect(f({ due: 'overdue' })).toEqual(['Biais de confirmation']);
    expect(f({ taskId: t.id })).toEqual(['Inflation']);
    expect(f({ q: 'inflation' })).toEqual(['Inflation']);
  });

  it('sauvegarde : connaissances, révisions et pièces jointes (binaire intact)', async () => {
    const t = await A.createTask('T');
    const note = await A.createNote(t.id);
    const bytes = new Uint8Array([0, 1, 2, 250, 255, 128, 64]);
    await K.addAttachment(note.id, t.id, new Blob([bytes], { type: 'image/png' }) as Blob & { name: string });
    const k = await K.createKnowledge({ title: 'K' }, '2027-01-01', true);
    await K.rateKnowledge(k.id, 'mastered', '2027-01-02');
    const backup = parseBackup(JSON.stringify(await buildBackup()));
    await db.knowledge.clear(); await db.reviews.clear(); await db.files.clear();
    await restoreBackup(backup);
    expect(await db.knowledge.count()).toBe(1);
    expect(await db.reviews.count()).toBe(1);
    const f = (await db.files.toArray())[0];
    expect(new Uint8Array(await f.blob.arrayBuffer())).toEqual(bytes);
    expect(f.type).toBe('image/png');
  });

  it('base64 aller-retour', () => {
    for (const len of [0, 1, 2, 3, 4, 5, 100]) {
      const u = Uint8Array.from({ length: len }, (_, i) => (i * 37) % 256);
      expect(b64ToBytes(bytesToB64(u))).toEqual(u);
    }
    expect(bytesToB64(new TextEncoder().encode('Man'))).toBe('TWFu');
  });
});

describe('Éditeur léger', () => {
  it('analyse titres, listes, cases, citations, code, liens sûrs et fichiers', () => {
    const md = '# Titre\nTexte **gras** et *italique* `x`\n\n- a\n- b\n1. un\n- [ ] faire\n- [x] fait\n> cité\n```\ncode\n```\n[site](https://ex.fr) [mal](javascript:alert(1)) ![img](file:abc) [doc](file:def)';
    const b = parseMarkdown(md);
    expect(b.map((x) => x.t)).toEqual(['h', 'p', 'ul', 'ol', 'todo', 'quote', 'code', 'p']);
    const last = b[7] as { c: { t: string }[] };
    const kinds = last.c.map((x) => x.t);
    expect(kinds).toContain('link');
    expect(kinds).toContain('img');
    expect(kinds).toContain('file');
    expect(JSON.stringify(last)).not.toContain('"href":"javascript');
    expect(fileRefs(md)).toEqual(['abc', 'def']);
  });

  it('cases cochables et barre d’outils', () => {
    const src = 'x\n- [ ] faire';
    expect(toggleTodo(src, 1)).toBe('x\n- [x] faire');
    expect(toggleTodo(toggleTodo(src, 1), 1)).toBe(src);
    expect(applyFormat('ligne', 0, 0, 'h2').text).toBe('## ligne');
    expect(applyFormat('## ligne', 0, 0, 'h2').text).toBe('ligne');
    expect(applyFormat('a\nb', 0, 3, 'ol').text).toBe('1. a\n2. b');
    expect(applyFormat('- a', 0, 0, 'todo').text).toBe('- [ ] a');
    expect(applyFormat('mot', 0, 3, 'bold').text).toBe('**mot**');
    expect(plainText('## T\n- [ ] a ![i](file:x)')).toBe('T\na [image i]');
  });
});
