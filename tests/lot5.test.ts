import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { BykDB } from '../src/db/db';
import { Repo, naturalId } from '../src/db/repo';
import { buildFullExport } from '../src/core/exporter';
import { applyImport, planImport } from '../src/core/importer';
import { eventsCsv, indicatorsCsv, knowledgeMarkdown, occurrencesCsv, toCsv } from '../src/core/exports';
import { activateVariable, addMeasure, loadCtx } from '../src/core/prisme';
import { recordOccurrence, evaluate } from '../src/core/pulse';

(globalThis as Record<string, unknown>).__APP_VERSION__ = 'test';
const A = '11111111-aaaa-4aaa-8aaa-111111111111';
const B = '22222222-bbbb-4bbb-8bbb-222222222222';
const repoFor = (owner: string) => new Repo(new BykDB(`l5_${Math.random()}`), owner);

async function seed(r: Repo) {
  const routine = await r.create('routine', { title: 'Lecture', status: 'active', start: '2026-12-01', versions: [{ from: '2026-12-01', cadence: { kind: 'daily' } }], levels: { binary: true }, pauses: [], essential: true });
  const v = evaluate([(await r.get(routine))!], [], '2026-12-03', '2026-12-03')[0];
  await recordOccurrence(r, (await r.get(routine))!, v.slots.find((s) => s.slot.date === '2026-12-02')!.slot, { status: 'done' });
  const c = await r.create('knowledge', { title: 'Intérêts composés', definition: 'Intérêts sur intérêts', domain: 'Finance', status: 'active', aliases: ['capitalisation'] });
  await r.create('question', { conceptId: c, prompt: 'Formule ?', answer: 'C(1+r)^n', status: 'active' });
  const t = await r.create('thought', { text: 'Idée ; avec "guillemets"', status: 'inbox' });
  await r.create('relation', { kind: 'ASSOCIE_A', fromId: t, fromType: 'thought', toId: c, toType: 'knowledge', status: 'validated' });
  const vid = await activateVariable(r, 'COG03');
  await addMeasure(r, (await r.get(vid))!, { date: '2026-12-02', value: 4, today: '2026-12-03' });
  return { routine, c, t };
}
const exportText = async (r: Repo) => JSON.stringify(await buildFullExport(r.db, r.ownerId), null, 2);
const live = async (r: Repo) => (await r.db.objects.toArray()).filter((o) => !o.deleted);
const counts = async (r: Repo) => { const m: Record<string, number> = {}; for (const o of await live(r)) m[o.type] = (m[o.type] ?? 0) + 1; return m; };

describe('Restauration (T45, T46, SYN-10)', () => {
  it('base vide du même compte : mêmes objets, mêmes identifiants, empreinte vérifiée, indicateurs identiques', async () => {
    const src = repoFor(A); await seed(src);
    const text = await exportText(src);
    const dst = repoFor(A);
    const plan = await planImport(dst, text, 'merge');
    expect(plan.errors).toEqual([]);
    expect(plan.checksum).toBe('ok');
    expect(plan.counts.create).toBe((await live(src)).length);
    await applyImport(dst, plan);
    expect(await counts(dst)).toEqual(await counts(src));
    const ids = (await live(src)).map((o) => o.id).sort();
    expect((await live(dst)).map((o) => o.id).sort()).toEqual(ids);
    expect(indicatorsCsv(await loadCtx(dst, '2026-12-03'))).toBe(indicatorsCsv(await loadCtx(src, '2026-12-03')));
    const occ = (await dst.list('occurrence'))[0];
    expect(occ.naturalKey).toBe((await src.list('occurrence'))[0].naturalKey);
    expect(await dst.db.outbox.count()).toBeGreaterThan(0); // part à la synchro
  });
  it('second import du même fichier : aucun doublon', async () => {
    const src = repoFor(A); await seed(src);
    const text = await exportText(src);
    const dst = repoFor(A);
    await applyImport(dst, await planImport(dst, text, 'merge'));
    const before = (await live(dst)).length;
    const again = await planImport(dst, text, 'merge');
    expect(again.counts.create).toBe(0);
    expect(again.counts.identical).toBe(before);
    await applyImport(dst, again);
    expect((await live(dst)).length).toBe(before);
  });
  it('base existante : fusion garde la version actuelle, restauration remet la sauvegarde, rien n’est supprimé', async () => {
    const r = repoFor(A); const { t } = await seed(r);
    const text = await exportText(r);
    await r.update(t, { text: 'modifié après la sauvegarde' });
    const extra = await r.create('thought', { text: 'créée après', status: 'inbox' });
    const merge = await planImport(r, text, 'merge');
    expect(merge.counts.conflict).toBe(1);
    await applyImport(r, merge);
    expect((await r.get(t))!.data.text).toBe('modifié après la sauvegarde');
    const restore = await planImport(r, text, 'restore');
    expect(restore.counts.update).toBe(1);
    await applyImport(r, restore);
    expect((await r.get(t))!.data.text).toBe('Idée ; avec "guillemets"');
    expect(await r.get(extra)).toBeTruthy();
  });
  it('objet purgé depuis : jamais ressuscité ; relation vers objet absent isolée', async () => {
    const r = repoFor(A); const { c } = await seed(r);
    const text = await exportText(r);
    await r.purge(c);
    const plan = await planImport(r, text, 'restore');
    expect(plan.items.find((i) => i.id === c)!.action).toBe('skip');
    expect(plan.items.find((i) => i.type === 'relation')!.action).toBe('skip');
  });
  it('autre compte : identifiants convertis de façon déterministe, références et clés métier réécrites', async () => {
    const src = repoFor(A); const { routine } = await seed(src);
    const text = await exportText(src);
    const dst = repoFor(B);
    const plan = await planImport(dst, text, 'merge');
    expect(plan.sameOwner).toBe(false);
    await applyImport(dst, plan);
    const r2 = (await dst.list('routine'))[0];
    expect(r2.id).not.toBe(routine);
    const occ = (await dst.list('occurrence'))[0];
    expect(occ.data.routineId).toBe(r2.id);
    expect(occ.naturalKey).toContain(r2.id);
    expect(occ.id).toBe(naturalId(B, 'occurrence', occ.naturalKey!));
    const rel = (await dst.list('relation'))[0];
    expect(await dst.get(String(rel.data.toId))).toBeTruthy();
    expect((await planImport(dst, text, 'merge')).counts.create).toBe(0);
  });
  it('fichier invalide ou altéré : refus ou signalement, lignes isolées', async () => {
    const r = repoFor(A);
    expect((await planImport(r, 'pas du json', 'merge')).errors[0]).toContain('JSON');
    expect((await planImport(r, JSON.stringify({ format: 'autre' }), 'merge')).errors[0]).toContain('Format');
    const src = repoFor(A); await seed(src);
    const j = JSON.parse(await exportText(src));
    j.objects.push({ id: 'x', type: 'thought', data: {} }, { id: '33333333-3333-4333-8333-333333333333', type: 'licorne', data: {} });
    const plan = await planImport(r, JSON.stringify(j), 'merge');
    expect(plan.checksum).toBe('mismatch');
    expect(plan.lineErrors).toHaveLength(2);
    expect(plan.lineErrors[1]).toContain('licorne');
  });
});

describe('Exports lisibles', () => {
  it('CSV : point-virgule, BOM, guillemets échappés, virgule décimale, pas de ligne pour un jour sans donnée', async () => {
    expect(toCsv(['a', 'b'], [['x;y', 1.5], [null, 'il a dit "oui"']])).toBe('﻿a;b\r\n"x;y";1,5\r\n;"il a dit ""oui"""\r\n');
    const r = repoFor(A); await seed(r);
    const ind = indicatorsCsv(await loadCtx(r, '2026-12-03')).split('\r\n').filter(Boolean);
    expect(ind).toHaveLength(2);
    expect(ind[1]).toContain('2026-12-02;COG03');
    const objs = await r.db.objects.toArray();
    expect(occurrencesCsv(objs)).toContain('2026-12-02;Lecture;Fait');
    expect(eventsCsv(objs, '2026-12-03')).toContain('Mesure');
  });
  it('Markdown des connaissances : concept, alias, question ; étiqueté partiel', async () => {
    const r = repoFor(A); await seed(r);
    const md = knowledgeMarkdown(await r.db.objects.toArray());
    expect(md).toContain('Export partiel');
    expect(md).toContain('## Finance');
    expect(md).toContain('### Intérêts composés');
    expect(md).toContain('capitalisation');
    expect(md).toContain('Formule ? → C(1+r)^n');
  });
});

import { addAttachment, fileOf, flushUploads, removeAttachment, stateOf } from '../src/core/attachments';
describe('Pièces jointes', () => {
  const fakeStorage = () => {
    const files = new Map<string, Blob>();
    let failing = false;
    const api = {
      upload: async (p: string, b: Blob) => (failing ? { error: new Error('réseau') } : (files.set(p, b), { error: null })),
      download: async (p: string) => (files.has(p) ? { data: files.get(p)!, error: null } : { data: null, error: new Error('absent') }),
      remove: async (ps: string[]) => (failing ? { error: new Error('réseau') } : (ps.forEach((p) => files.delete(p)), { error: null })),
    };
    return { files, setFailing: (v: boolean) => { failing = v; }, client: { storage: { from: () => api } } as never };
  };
  it('hors ligne d’abord, envoi différé, téléchargement vérifié sur un autre appareil, suppression définitive', async () => {
    const r = repoFor(A);
    const t = await r.create('thought', { text: 'avec pièce', status: 'inbox' });
    const s = fakeStorage();
    await expect(addAttachment(r, (await r.get(t))!, new Blob([new Uint8Array(11 * 1024 * 1024)]), 'gros.bin')).rejects.toThrow('10 Mo');
    const id = await addAttachment(r, (await r.get(t))!, new Blob(['bonjour'], { type: 'text/plain' }), 'note.txt');
    const att = (await r.get(id))!;
    expect(att.data).toMatchObject({ targetId: t, name: 'note.txt', size: 7, uploaded: false, path: `${A}/${id}` });
    expect(await stateOf(r.db, att)).toBe('local-pending');
    s.setFailing(true);
    expect(await flushUploads(r, s.client)).toBe(0);
    expect(await stateOf(r.db, (await r.get(id))!)).toBe('local-pending');
    s.setFailing(false);
    expect(await flushUploads(r, s.client)).toBe(1);
    expect((await r.get(id))!.data.uploaded).toBe(true);
    expect(await stateOf(r.db, (await r.get(id))!)).toBe('local');

    // Autre appareil : métadonnées présentes, fichier non téléchargé tant qu'on ne le demande pas
    const other = repoFor(A);
    await other.create('attachment', (await r.get(id))!.data, { id });
    const o2 = (await other.get(id))!;
    expect(await stateOf(other.db, o2)).toBe('remote');
    expect(await (await fileOf(other, s.client, o2)).text()).toBe('bonjour');
    expect(await stateOf(other.db, o2)).toBe('local');

    // Fichier altéré côté serveur : refusé
    const third = repoFor(A);
    await third.create('attachment', (await r.get(id))!.data, { id });
    s.files.set(`${A}/${id}`, new Blob(['pirate']));
    await expect(fileOf(third, s.client, (await third.get(id))!)).rejects.toThrow('altéré');

    // Suppression : échoue proprement hors ligne, puis efface fichier distant, copie locale et métadonnées
    s.setFailing(true);
    await expect(removeAttachment(r, s.client, (await r.get(id))!)).rejects.toThrow('Rien n’a été supprimé');
    expect((await r.get(id))!.deleted).toBe(false);
    s.setFailing(false);
    await removeAttachment(r, s.client, (await r.get(id))!);
    expect(await r.get(id)).toBeUndefined();
    expect((await r.db.objects.get(id))!.deleted).toBe(true);
    expect(await r.db.blobs.get(id)).toBeUndefined();
    expect(s.files.has(`${A}/${id}`)).toBe(false);
  });
  it('export complet : état des pièces jointes, fichiers non inclus', async () => {
    const r = repoFor(A);
    const t = await r.create('thought', { text: 'x', status: 'inbox' });
    await addAttachment(r, (await r.get(t))!, new Blob(['a']), 'a.txt');
    const e = await buildFullExport(r.db, A);
    expect(e.attachments).toMatchObject({ count: 1, uploaded: 0, onlyOnThisDevice: 1 });
  });
});
