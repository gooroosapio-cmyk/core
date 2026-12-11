/**
 * Éditeur léger : un sous-ensemble de Markdown, analysé ici en arbre (jamais injecté comme HTML).
 * Titres (#, ##, ###), paragraphes, listes (-, 1.), cases (- [ ] / - [x]), citations (>), code (```),
 * gras, italique, code en ligne, liens http(s)/mailto, images et documents joints (file:<id>).
 */

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'b'; c: Inline[] }
  | { t: 'i'; c: Inline[] }
  | { t: 'code'; v: string }
  | { t: 'link'; href: string; c: Inline[] }
  | { t: 'file'; id: string; label: string }
  | { t: 'img'; id: string; alt: string };

export type Block =
  | { t: 'h'; level: 1 | 2 | 3; c: Inline[] }
  | { t: 'p'; c: Inline[] }
  | { t: 'ul'; items: Inline[][] }
  | { t: 'ol'; items: Inline[][] }
  | { t: 'todo'; items: { done: boolean; line: number; c: Inline[] }[] }
  | { t: 'quote'; c: Inline[] }
  | { t: 'code'; v: string };

const SAFE_URL = /^(https?:\/\/|mailto:)/i;

export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  let buf = '';
  const flush = () => { if (buf) { out.push({ t: 'text', v: buf }); buf = ''; } };
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    let m: RegExpMatchArray | null;
    if ((m = rest.match(/^`([^`]+)`/))) { flush(); out.push({ t: 'code', v: m[1] }); i += m[0].length; continue; }
    if ((m = rest.match(/^!\[([^\]]*)\]\(file:([\w-]+)\)/))) { flush(); out.push({ t: 'img', id: m[2], alt: m[1] }); i += m[0].length; continue; }
    if ((m = rest.match(/^\[([^\]]+)\]\(file:([\w-]+)\)/))) { flush(); out.push({ t: 'file', id: m[2], label: m[1] }); i += m[0].length; continue; }
    if ((m = rest.match(/^\[([^\]]+)\]\(([^)\s]+)\)/)) && SAFE_URL.test(m[2])) { flush(); out.push({ t: 'link', href: m[2], c: parseInline(m[1]) }); i += m[0].length; continue; }
    if ((m = rest.match(/^\*\*([^*]+)\*\*/))) { flush(); out.push({ t: 'b', c: parseInline(m[1]) }); i += m[0].length; continue; }
    if ((m = rest.match(/^\*([^*\s][^*]*)\*/)) || (m = rest.match(/^_([^_\s][^_]*)_/))) { flush(); out.push({ t: 'i', c: parseInline(m[1]) }); i += m[0].length; continue; }
    if ((m = rest.match(/^https?:\/\/[^\s<>()]+[^\s<>().,;:!?]/)) && (i === 0 || /\s/.test(s[i - 1]))) { flush(); out.push({ t: 'link', href: m[0], c: [{ t: 'text', v: m[0] }] }); i += m[0].length; continue; }
    buf += s[i++];
  }
  flush();
  return out;
}

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let para: string[] = [];
  const flushPara = () => { if (para.length) { blocks.push({ t: 'p', c: parseInline(para.join('\n')) }); para = []; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let m: RegExpMatchArray | null;
    if (/^```/.test(line)) {
      flushPara();
      const code: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++]);
      blocks.push({ t: 'code', v: code.join('\n') });
      continue;
    }
    if (!line.trim()) { flushPara(); continue; }
    if ((m = line.match(/^(#{1,3})\s+(.*)$/))) { flushPara(); blocks.push({ t: 'h', level: m[1].length as 1 | 2 | 3, c: parseInline(m[2]) }); continue; }
    if ((m = line.match(/^\s*[-*]\s+\[( |x|X)\]\s?(.*)$/))) {
      flushPara();
      const last = blocks[blocks.length - 1];
      const item = { done: m[1] !== ' ', line: i, c: parseInline(m[2]) };
      if (last?.t === 'todo') last.items.push(item); else blocks.push({ t: 'todo', items: [item] });
      continue;
    }
    if ((m = line.match(/^\s*[-*]\s+(.*)$/))) {
      flushPara();
      const last = blocks[blocks.length - 1];
      if (last?.t === 'ul') last.items.push(parseInline(m[1])); else blocks.push({ t: 'ul', items: [parseInline(m[1])] });
      continue;
    }
    if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
      flushPara();
      const last = blocks[blocks.length - 1];
      if (last?.t === 'ol') last.items.push(parseInline(m[1])); else blocks.push({ t: 'ol', items: [parseInline(m[1])] });
      continue;
    }
    if ((m = line.match(/^>\s?(.*)$/))) {
      flushPara();
      const last = blocks[blocks.length - 1];
      if (last?.t === 'quote') last.c.push({ t: 'text', v: '\n' }, ...parseInline(m[1])); else blocks.push({ t: 'quote', c: parseInline(m[1]) });
      continue;
    }
    para.push(line);
  }
  flushPara();
  return blocks;
}

/** Coche ou décoche la case de la ligne `line` (aperçu interactif). */
export function toggleTodo(src: string, line: number): string {
  const lines = src.split('\n');
  const l = lines[line];
  if (l === undefined) return src;
  lines[line] = l.replace(/^(\s*[-*]\s+\[)( |x|X)(\])/, (_m, a: string, c: string, b: string) => `${a}${c === ' ' ? 'x' : ' '}${b}`);
  return lines.join('\n');
}

/** Identifiants des fichiers référencés dans un texte. */
export const fileRefs = (src: string) => [...src.matchAll(/\]\(file:([\w-]+)\)/g)].map((m) => m[1]);

/** Texte brut (aperçus, recherche). */
export const plainText = (src: string) => src
  .replace(/!\[([^\]]*)\]\(file:[\w-]+\)/g, '[image $1]')
  .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  .replace(/^#{1,3}\s+|^\s*[-*]\s+(\[[ xX]\]\s*)?|^>\s?|```/gm, '')
  .replace(/\*\*|`/g, '');

// ---------- Barre d'outils de l'éditeur ----------

export type FormatKind = 'h2' | 'h3' | 'bold' | 'italic' | 'ul' | 'ol' | 'todo' | 'quote' | 'code' | 'link';
export interface Edit { text: string; start: number; end: number }

const LINE_PREFIX: Partial<Record<FormatKind, string>> = { h2: '## ', h3: '### ', ul: '- ', ol: '1. ', todo: '- [ ] ', quote: '> ' };

/** Applique un format à la sélection : préfixe de ligne (bascule), encadrement, bloc de code ou lien. */
export function applyFormat(text: string, start: number, end: number, kind: FormatKind): Edit {
  const prefix = LINE_PREFIX[kind];
  if (prefix) {
    const ls = text.lastIndexOf('\n', start - 1) + 1;
    const le = text.indexOf('\n', end); const lineEnd = le < 0 ? text.length : le;
    const lines = text.slice(ls, lineEnd).split('\n');
    const strip = /^(#{1,3}\s+|\s*[-*]\s+\[[ xX]\]\s+|\s*[-*]\s+|\s*\d+[.)]\s+|>\s?)/;
    const all = lines.every((l) => l.startsWith(prefix));
    const next = lines.map((l, i) => (all ? l.slice(prefix.length) : (kind === 'ol' ? `${i + 1}. ` : prefix) + l.replace(strip, ''))).join('\n');
    // curseur en fin de zone formatée : la frappe suivante ne remplace rien
    return { text: text.slice(0, ls) + next + text.slice(lineEnd), start: ls + next.length, end: ls + next.length };
  }
  const sel = text.slice(start, end);
  if (kind === 'bold' || kind === 'italic') {
    const w = kind === 'bold' ? '**' : '*';
    const inner = sel || (kind === 'bold' ? 'texte en gras' : 'texte en italique');
    return { text: text.slice(0, start) + w + inner + w + text.slice(end), start: start + w.length, end: start + w.length + inner.length };
  }
  if (kind === 'code') {
    const before = start > 0 && text[start - 1] !== '\n' ? '\n' : '';
    const block = `${before}\`\`\`\n${sel || 'code'}\n\`\`\`\n`;
    return { text: text.slice(0, start) + block + text.slice(end), start: start + before.length + 4, end: start + before.length + 4 + (sel || 'code').length };
  }
  // lien
  const label = sel || 'texte du lien';
  const ins = `[${label}](https://)`;
  const urlAt = start + label.length + 3;
  return { text: text.slice(0, start) + ins + text.slice(end), start: urlAt, end: urlAt + 8 };
}

/** Insère un texte (image, document) à la position du curseur, sur sa propre ligne. */
export function insertAt(text: string, pos: number, snippet: string): Edit {
  const before = pos > 0 && text[pos - 1] !== '\n' ? '\n' : '';
  const ins = `${before}${snippet}\n`;
  return { text: text.slice(0, pos) + ins + text.slice(pos), start: pos + ins.length, end: pos + ins.length };
}
