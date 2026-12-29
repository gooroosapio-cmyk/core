import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTestDb, type BykDB } from '../src/data/db';
import { getSettings } from '../src/data/actions';
import * as K from '../src/data/atlas';
import * as D from '../src/data/domains';
import { categoriesFor, makeDomains, matchSub } from '../src/domain/atlas';
import { domainTree } from '../src/domain/kmap';

let db: BykDB, n = 0;
beforeEach(async () => { db = useTestDb(`dom${n++}`); await db.open(); });
const doms = async () => makeDomains((await getSettings()).atlasDomains);
const card = (title: string, domain: string, category = '') => K.createKnowledge({ title, domain, category }, '2027-01-01', false);

describe('3.19 : domaines et sous-domaines des Savoirs', () => {
  it('sans rien créer, les trois domaines sont inchangés', async () => {
    const d = await doms();
    expect(d.list.map((x) => [x.key, x.label, x.css, x.custom])).toEqual([['human', 'Humain', 'human', false], ['world', 'Monde', 'world', false], ['value', 'Finances', 'value', false]]);
    expect([d.label(''), d.css(''), d.label('inconnu'), d.css('inconnu')]).toEqual(['À classer', 'none', 'À classer', 'none']);
  });

  it('créer : ajouté à la suite, couleur libre, doublons refusés à la casse et aux accents près', async () => {
    const id = await D.addDomain('  Création  visuelle ');
    await D.addDomain('Foi');
    expect((await doms()).list.map((x) => x.label)).toEqual(['Humain', 'Monde', 'Finances', 'Création visuelle', 'Foi']);
    expect((await doms()).get(id)!.tone).toBe('lavande');
    for (const x of ['creation visuelle', 'HUMAIN', 'à classer', '  ']) await expect(D.addDomain(x)).rejects.toThrow();
    expect(domainTree([], await doms()).children.map((c) => c.label)).toEqual(['Création visuelle', 'Foi']);
  });

  it('renommer et colorer un domaine d’origine ; le retirer est refusé', async () => {
    await D.updateDomain('human', { label: 'Être humain', tone: 'sauge' });
    expect((await doms()).get('human')).toMatchObject({ label: 'Être humain', css: 't-sauge', custom: false });
    await expect(D.updateDomain('human', { label: 'monde', tone: 'sauge' })).rejects.toThrow('existe déjà');
    await expect(D.removeDomain('human')).rejects.toThrow();
  });

  it('retirer un domaine : ses fiches passent dans « À classer », aucune n’est supprimée', async () => {
    const id = await D.addDomain('Foi');
    const a = await card('A', id, 'Prière'), b = await card('B', 'human', 'Santé');
    await db.knowledge.update(a.id, { archived: true });
    expect(await D.removeDomain(id)).toBe(1);
    expect(await db.knowledge.get(a.id)).toMatchObject({ domain: '', category: 'Prière', archived: true });
    expect((await db.knowledge.get(b.id))!.domain).toBe('human');
  });

  it('sous-domaines : ajouter, renommer partout dans ce domaine seulement, retirer', async () => {
    const a = await card('A', 'human', 'Santé'), b = await card('B', 'value', 'Santé');
    await D.addSub('human', 'Neurosciences');
    await expect(D.addSub('human', 'neurosciences')).rejects.toThrow('existe déjà');
    await D.renameSub('human', 'Santé', 'Corps');
    expect((await db.knowledge.get(a.id))!.category).toBe('Corps');
    expect((await db.knowledge.get(b.id))!.category).toBe('Santé');
    await expect(D.renameSub('human', 'Corps', 'psychologie')).rejects.toThrow();
    const all = await db.knowledge.toArray();
    expect(categoriesFor('human', all, await doms())).toEqual(['Corps', 'Neurosciences', 'Psychologie', 'Sciences']);
    await D.removeSub('human', 'Corps');
    expect(await db.knowledge.get(a.id)).toMatchObject({ domain: 'human', category: '' });
    expect(matchSub(' neurosciences', ['Neurosciences'])).toBe('Neurosciences');
  });
});
