/**
 * Tableau de pensée (O33, §9.x P1, T54) — opérations pures.
 * Une carte est une RÉFÉRENCE à un objet (pensée, concept…) : la déplacer ne duplique rien, la retirer ne supprime
 * ni l'objet ni ses relations. Coordonnées logiques dans un plan 1000 × 700.
 */
export const BOARD_W = 1000, BOARD_H = 700, CARD_W = 180, CARD_H = 72;
export interface Card { id: string; objectId: string; x: number; y: number; groupId: string | null }
export interface Group { id: string; label: string }
export interface Board { title: string; cards: Card[]; groups: Group[] }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v)));
export const clampPos = (x: number, y: number) => ({ x: clamp(x, 0, BOARD_W - CARD_W), y: clamp(y, 0, BOARD_H - CARD_H) });

/** Ajoute une carte (un objet n'apparaît qu'une fois par tableau) à la première place libre en grille. */
export function addCard(b: Board, objectId: string, id: string): Board {
  if (b.cards.some((c) => c.objectId === objectId)) return b;
  const cols = Math.floor(BOARD_W / (CARD_W + 20));
  const taken = new Set(b.cards.map((c) => `${Math.round(c.x / (CARD_W + 20))}:${Math.round(c.y / (CARD_H + 20))}`));
  let i = 0;
  while (taken.has(`${i % cols}:${Math.floor(i / cols)}`)) i++;
  const p = clampPos((i % cols) * (CARD_W + 20) + 10, Math.floor(i / cols) * (CARD_H + 20) + 10);
  return { ...b, cards: [...b.cards, { id, objectId, ...p, groupId: null }] };
}
export const moveCard = (b: Board, cardId: string, x: number, y: number): Board => ({ ...b, cards: b.cards.map((c) => (c.id === cardId ? { ...c, ...clampPos(x, y) } : c)) });
/** T54 : retire la carte seulement. */
export const removeCard = (b: Board, cardId: string): Board => ({ ...b, cards: b.cards.filter((c) => c.id !== cardId) });
export const setGroup = (b: Board, cardId: string, groupId: string | null): Board => ({ ...b, cards: b.cards.map((c) => (c.id === cardId ? { ...c, groupId: groupId && b.groups.some((g) => g.id === groupId) ? groupId : null } : c)) });
export function addGroup(b: Board, label: string, id: string): Board {
  if (!label.trim()) throw new Error('Nom du groupe requis.');
  return { ...b, groups: [...b.groups, { id, label: label.trim() }] };
}
/** Supprimer un groupe ne retire aucune carte : elles redeviennent non groupées. */
export const removeGroup = (b: Board, groupId: string): Board => ({ ...b, groups: b.groups.filter((g) => g.id !== groupId), cards: b.cards.map((c) => (c.groupId === groupId ? { ...c, groupId: null } : c)) });

/** Réorganisation rapide (hors ligne) : une colonne par groupe, non groupées à la fin. */
export function arrangeByGroup(b: Board): Board {
  const cols = [...b.groups.map((g) => g.id), null];
  const width = Math.max(CARD_W + 10, Math.floor(BOARD_W / cols.length));
  const cards = b.cards.map((c) => ({ ...c }));
  cols.forEach((gid, ci) => {
    cards.filter((c) => c.groupId === gid).forEach((c, ri) => Object.assign(c, clampPos(ci * width + 5, 30 + ri * (CARD_H + 10))));
  });
  return { ...b, cards };
}

export const boardOf = (data: Record<string, unknown>): Board => ({
  title: String(data.title ?? 'Tableau'),
  cards: Array.isArray(data.cards) ? (data.cards as Card[]) : [],
  groups: Array.isArray(data.groups) ? (data.groups as Group[]) : [],
});
