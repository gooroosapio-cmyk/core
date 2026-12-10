import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { BykDB } from '../src/db/db';
import { Repo } from '../src/db/repo';
import { buildIndex, displayTerm, pairKey, semanticSearch, stem, suggestConnections, tokens } from '../src/domain/semantic';
import { acceptSuggestion, dismissSuggestion, loadCorpus, resetDismissed, suggestionsFor, topSuggestions } from '../src/core/semantic';

const U = '99999999-aaaa-4aaa-8aaa-999999999999';
const fresh = () => new Repo(new BykDB(`p2_${Math.random()}`), U);

describe('Recherche par proximité (P2, moteur local)', () => {
  it('accents, casse, mots vides et formes d’un même mot', () => {
    expect(tokens("L'Organisation de la semaine et les organiser")).toEqual(['organis', 'semain', 'organis']);
    expect(stem('organisation')).toBe(stem('organiser'));
    expect(stem('motivation')).toBe(stem('motivations'));
    expect(stem('planification')).toBe(stem('planifier'));
    expect(tokens('le de et 2026')).toEqual([]);
  });
  const docs = [
    { id: 'a', type: 'knowledge', title: 'Organisation du temps', text: 'Planifier la semaine et organiser ses priorités' },
    { id: 'b', type: 'thought', title: 'Mieux organiser mes journées', text: 'Planification et priorités du matin' },
    { id: 'c', type: 'knowledge', title: 'Intérêts composés', text: 'Les intérêts produisent des intérêts', aliases: ['capitalisation'] },
    { id: 'd', type: 'source', title: 'Livre de cuisine', text: 'Recettes du dimanche' },
  ];
  it('classe par proximité, mots rares pondérés, termes inconnus ignorés, filtre de type', () => {
    const ix = buildIndex(docs);
    const r = semanticSearch(ix, 'organisation des priorités');
    expect(r.map((h) => h.id)).toEqual(['a', 'b']);
    expect(r[0].shared).toContain(stem('priorites'));
    expect(semanticSearch(ix, 'capitalisation').map((h) => h.id)).toEqual(['c']);
    expect(semanticSearch(ix, 'zzzz inconnu')).toEqual([]);
    expect(semanticSearch(ix, 'organiser', { types: ['thought'] }).map((h) => h.id)).toEqual(['b']);
    expect(displayTerm(stem('priorites'), 'mes priorités du jour')).toBe('priorites');
  });
  it('suggestions : exclut soi-même, les exclus, et exige un recouvrement suffisant', () => {
    const ix = buildIndex(docs);
    expect(suggestConnections(ix, 'a', new Set()).map((h) => h.id)).toEqual(['b']);
    expect(suggestConnections(ix, 'a', new Set(['b']))).toEqual([]);
    expect(suggestConnections(ix, 'd', new Set())).toEqual([]);
    expect(pairKey('x', 'a')).toBe(pairKey('a', 'x'));
  });
});

describe('Connexions suggérées : validation humaine (§9.6 P2)', () => {
  it('aucun lien créé sans validation ; relier crée UNE relation tracée ; écarter masque la paire ; réversible', async () => {
    const r = fresh();
    const a = await r.create('knowledge', { title: 'Organisation du temps', definition: 'Planifier la semaine et organiser ses priorités', status: 'active' });
    const b = await r.create('thought', { text: 'Mieux organiser mes journées : planification et priorités du matin', status: 'inbox' });
    const c = await r.create('knowledge', { title: 'Planifier ses priorités', definition: 'Organiser la semaine', status: 'active' });
    await r.create('knowledge', { title: 'Ancienne', definition: 'organiser priorités planifier semaine', status: 'merged' });
    for (const t of ['Recettes de cuisine du dimanche', 'Intérêts composés et capitalisation', 'Musculation : pompes et tractions', 'Lecture du soir et roman policier']) await r.create('knowledge', { title: t, status: 'active' });
    let corpus = await loadCorpus(r);
    expect(corpus.relations).toHaveLength(0);
    const hits = suggestionsFor(corpus, a);
    expect(hits.map((h) => h.id).sort()).toEqual([b, c].sort());
    expect(topSuggestions(corpus).length).toBeGreaterThan(0);
    const relId = await acceptSuggestion(r, corpus.objs.get(a)!, corpus.objs.get(b)!, 'ASSOCIE_A', ['organiser']);
    expect((await r.get(relId))!.data).toMatchObject({ kind: 'ASSOCIE_A', origin: 'suggestion', status: 'validated' });
    await dismissSuggestion(r, c, a);
    corpus = await loadCorpus(r);
    expect(suggestionsFor(corpus, a)).toEqual([]);
    await resetDismissed(r);
    corpus = await loadCorpus(r);
    expect(suggestionsFor(corpus, a).map((h) => h.id)).toEqual([c]);
    await expect(acceptSuggestion(r, corpus.objs.get(a)!, corpus.objs.get(b)!, 'ASSOCIE_A', [])).rejects.toThrow(/existe déjà/);
  });
});
