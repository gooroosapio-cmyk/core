/** Couleur stable d'un tag (bleu, vert ou violet — jamais rouge, réservé aux retards) : le même tag garde toujours la même couleur. */
export function tagTone(tag: string): 'a' | 'b' | 'c' {
  const k = tag.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^#/, '');
  let h = 0;
  for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
  return (['a', 'b', 'c'] as const)[h % 3];
}
