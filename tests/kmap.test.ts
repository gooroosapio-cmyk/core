import { describe, expect, it } from 'vitest';
import type { BigQuestion, Knowledge } from '../src/data/types';
import { makeDomains } from '../src/domain/atlas';
import { branches, countCards, domainTree, layoutMap, questionTree } from '../src/domain/kmap';

const doms = makeDomains(undefined);
const k = (id: string, domain: string, category = '', x: Partial<Knowledge> = {}) => ({ id, title: id, domain, category, archived: false, ...x }) as Knowledge;
const items = [k('b', 'human', 'Psychologie'), k('a', 'human', 'Psychologie'), k('seule', 'human'), k('c', 'value', 'Marchés'), k('x', '', ''), k('vieille', 'world', 'Histoire', { archived: true })];
const q = (id: string, ids: string[], x: Partial<BigQuestion> = {}) => ({ id, title: id, knowledgeIds: ids, archived: false, order: 1, ...x }) as BigQuestion;

describe('3.18 : carte des savoirs', () => {
  it('domaine → catégorie → fiche ; sans catégorie, la fiche tient au domaine ; archives et branches vides absentes', () => {
    const t = domainTree(items, doms);
    expect(t.children.map((c) => c.label)).toEqual(['Humain', 'Finances', 'À classer']);
    expect(t.children[0].children.map((c) => c.label)).toEqual(['Psychologie', 'seule']);
    expect(t.children[0].children[0].children.map((c) => c.label)).toEqual(['a', 'b']);
    expect(countCards(t)).toBe(5);
  });

  it('par question : ordre choisi, fiche partagée, reste à part, identifiants uniques', () => {
    const t = questionTree(items, [q('Q1', ['b', 'a', 'disparue']), q('Q2', ['a']), q('Q3', ['c'], { archived: true })]);
    expect(t.children.map((c) => [c.label, countCards(c)])).toEqual([['Q1', 2], ['Q2', 1], ['Sans grande question', 3]]);
    expect(t.children[0].children.map((c) => c.label)).toEqual(['b', 'a']);
    const ids = layoutMap(t, new Set()).all.map((p) => p.node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('placement : une ligne par extrémité, parent centré, aucune superposition', () => {
    const t = domainTree(items, doms), m = layoutMap(t, new Set());
    expect(m.rows).toBe(5);
    const ends = m.all.filter((p) => !p.children.length).map((p) => p.y);
    expect(new Set(ends).size).toBe(ends.length);
    const h = m.all.find((p) => p.node.label === 'Humain')!;
    expect(h.y).toBe((h.children[0].y + h.children[1].y) / 2);
    const shut = layoutMap(t, new Set(branches(t)));
    expect(shut.rows).toBe(3);
    expect(shut.all.filter((p) => p.node.kind === 'card')).toEqual([]);
  });

  it('aucune fiche : la racine seule', () => { expect(layoutMap(domainTree([], doms), new Set()).rows).toBe(1); });
});
