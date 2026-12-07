/** SCAN — recherche locale insensible aux accents et à la casse ; tous les termes doivent être présents. */
export const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function matches(haystack: string, query: string): boolean {
  const h = normalize(haystack);
  return normalize(query).split(/\s+/).filter(Boolean).every((t) => h.includes(t));
}

export function excerpt(text: string, query: string, len = 140): string {
  const t = normalize(query).split(/\s+/).filter(Boolean)[0];
  if (!t) return text.slice(0, len);
  const i = normalize(text).indexOf(t);
  if (i < 0) return text.slice(0, len);
  const start = Math.max(0, i - 40);
  return (start > 0 ? '…' : '') + text.slice(start, start + len) + (start + len < text.length ? '…' : '');
}
