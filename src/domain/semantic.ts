/**
 * Recherche sémantique locale légère et suggestions de connexions (§9.6 P2, §5.3) — calculs purs, hors ligne.
 * Racinisation légère du français, mots vides retirés, alias et tags rattachés au document, pondération TF-IDF,
 * similarité cosinus. Approximation lexicale : rapproche des formes d’un même mot (« organiser », « organisation »),
 * pas le sens pur. Aucune relation n'est créée ici : une suggestion se valide à la main.
 */
import { normalize } from './search';

const STOP = new Set(('a au aux avec ce ces cet cette dans de des du elle elles en est et eux il ils je la le les leur leurs lui ma mais me meme mes moi mon ne nos notre nous on ou par pas pour qu que qui sa se ses son sur ta te tes toi ton tu un une vos votre vous y ' +
  'etre avoir fait faire plus moins tres bien aussi comme donc alors car si sans sous entre vers chez tout tous toute toutes autre autres meme quand comment pourquoi quoi dont ou cela ceci ca ici la deja encore ainsi puis apres avant ' +
  'est sont ete etait sera ont avait peut doit faut c d l j m n s t qu jusqu lorsqu puisqu quelqu').split(' '));

/** Suffixes retirés du plus long au plus court ; la racine garde au moins 4 lettres. */
const SUFFIXES = ['ications', 'ication', 'iations', 'iation', 'issements', 'issement', 'ations', 'ation', 'ements', 'ement', 'ments', 'ment', 'euses', 'euse', 'ences', 'ence', 'ances', 'ance', 'ites', 'ite', 'ables', 'able', 'ibles', 'ible',
  'istes', 'iste', 'ismes', 'isme', 'eurs', 'eur', 'trices', 'trice', 'ives', 'ive', 'ifs', 'if', 'aux', 'ales', 'ale', 'iques', 'ique', 'ages', 'age', 'ees', 'ee', 'ier', 'iez', 'es', 'er', 'ir', 'ez', 'ant', 'ent', 'e', 's', 'x'];
export function stem(w: string): string {
  for (const s of SUFFIXES) if (w.length - s.length >= 4 && w.endsWith(s)) return w.slice(0, -s.length);
  return w;
}

export function tokens(text: string): string[] {
  return normalize(text).replace(/[’']/g, ' ').split(/[^a-z0-9]+/).filter((t) => t.length >= 3 && !STOP.has(t) && !/^\d+$/.test(t)).map(stem);
}

export interface SemDoc { id: string; type: string; title: string; text: string; aliases?: string[] }
export interface SemIndex { docs: Map<string, { doc: SemDoc; vec: Map<string, number>; norm: number }>; idf: Map<string, number>; n: number }

/** Le titre et les alias comptent double : ils décrivent l'objet. */
const termCounts = (d: SemDoc) => {
  const tf = new Map<string, number>();
  const add = (t: string, w: number) => tf.set(t, (tf.get(t) ?? 0) + w);
  for (const t of tokens(d.text)) add(t, 1);
  for (const t of tokens([d.title, ...(d.aliases ?? [])].join(' '))) add(t, 2);
  return tf;
};

export function buildIndex(docs: SemDoc[]): SemIndex {
  const counts = docs.map((d) => ({ d, tf: termCounts(d) }));
  const df = new Map<string, number>();
  for (const { tf } of counts) for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const n = docs.length;
  const idf = new Map([...df].map(([t, k]) => [t, Math.log((n + 1) / (k + 0.5))]));
  const out = new Map<string, { doc: SemDoc; vec: Map<string, number>; norm: number }>();
  for (const { d, tf } of counts) {
    const vec = new Map<string, number>();
    for (const [t, c] of tf) vec.set(t, (1 + Math.log(c)) * (idf.get(t) ?? 0));
    out.set(d.id, { doc: d, vec, norm: Math.sqrt([...vec.values()].reduce((a, v) => a + v * v, 0)) });
  }
  return { docs: out, idf, n };
}

function cosine(a: Map<string, number>, an: number, b: Map<string, number>, bn: number) {
  if (!an || !bn) return { score: 0, shared: [] as string[] };
  let dot = 0;
  const shared: { t: string; w: number }[] = [];
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  for (const [t, v] of small) { const w = big.get(t); if (w) { dot += v * w; shared.push({ t, w: v * w }); } }
  return { score: dot / (an * bn), shared: shared.sort((x, y) => y.w - x.w).map((x) => x.t) };
}

/** Mot lisible pour une racine : la première forme rencontrée dans le texte des deux documents. */
export function displayTerm(stemmed: string, ...texts: string[]): string {
  for (const txt of texts) for (const w of normalize(txt).replace(/[’']/g, ' ').split(/[^a-z0-9]+/)) if (w.length >= 3 && stem(w) === stemmed) return w;
  return stemmed;
}

export interface Hit { id: string; score: number; shared: string[] }

/** Recherche par proximité : la requête est traitée comme un document ; termes inconnus du corpus ignorés. */
export function semanticSearch(ix: SemIndex, query: string, opts: { limit?: number; min?: number; types?: string[] } = {}): Hit[] {
  const tf = new Map<string, number>();
  for (const t of tokens(query)) tf.set(t, (tf.get(t) ?? 0) + 1);
  const vec = new Map<string, number>();
  for (const [t, c] of tf) { const w = ix.idf.get(t); if (w) vec.set(t, (1 + Math.log(c)) * w); }
  const norm = Math.sqrt([...vec.values()].reduce((a, v) => a + v * v, 0));
  if (!norm) return [];
  return [...ix.docs.values()].filter((d) => !opts.types?.length || opts.types.includes(d.doc.type))
    .map((d) => ({ id: d.doc.id, ...cosine(vec, norm, d.vec, d.norm) }))
    .filter((h) => h.score >= (opts.min ?? 0.05)).sort((a, b) => b.score - a.score).slice(0, opts.limit ?? 20)
    .map((h) => ({ ...h, score: Math.round(h.score * 100) / 100 }));
}

/**
 * Connexions suggérées pour un objet : documents proches, hors objet lui-même, objets déjà reliés et paires écartées.
 * Une suggestion exige au moins deux termes communs (ou un seul terme rare présent dans le titre) pour limiter le bruit.
 */
export function suggestConnections(ix: SemIndex, id: string, exclude: Set<string>, opts: { limit?: number; min?: number } = {}): Hit[] {
  const me = ix.docs.get(id);
  if (!me) return [];
  return [...ix.docs.values()].filter((d) => d.doc.id !== id && !exclude.has(d.doc.id))
    .map((d) => ({ id: d.doc.id, ...cosine(me.vec, me.norm, d.vec, d.norm) }))
    .filter((h) => h.score >= (opts.min ?? 0.12) && (h.shared.length >= 2 || (ix.idf.get(h.shared[0]) ?? 0) >= Math.log((ix.n + 1) / 2.5)))
    .sort((a, b) => b.score - a.score).slice(0, opts.limit ?? 5)
    .map((h) => ({ ...h, score: Math.round(h.score * 100) / 100 }));
}

/** Clé d'une paire écartée, indépendante du sens. */
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
