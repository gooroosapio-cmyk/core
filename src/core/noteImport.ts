import type { Repo } from '../db/repo';
import type { LocalObject } from './types';
import { probableDuplicates } from './cortex';

/**
 * Import de notes (§9.6 P1) : un fichier Markdown ou texte devient une source « note personnelle » et des concepts
 * CAPTURÉS. Le texte importé va dans « Extrait importé », jamais dans la définition (qui reste ta reformulation).
 * Les liens [[Titre]] deviennent des relations « Associé à » proposées, à cocher. Aperçu obligatoire, aucune fusion.
 */
export interface NoteDraft { key: string; title: string; body: string; links: string[]; duplicateOf: string | null; selected: boolean }
export interface LinkDraft { from: string; to: string; toExisting: string | null; selected: boolean }
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export function parseNotes(text: string, fileName: string): { title: string; body: string; links: string[] }[] {
  const clean = text.replace(/\r\n?/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, '');
  const parts: { title: string; lines: string[] }[] = [];
  let cur: { title: string; lines: string[] } | null = null;
  for (const line of clean.split('\n')) {
    const h = /^#{1,3}\s+(.+?)\s*#*\s*$/.exec(line);
    if (h) { cur = { title: h[1].trim(), lines: [] }; parts.push(cur); continue; }
    if (!cur) { cur = { title: fileName.replace(/\.(md|markdown|txt)$/i, '').trim() || 'Note importée', lines: [] }; parts.push(cur); }
    cur.lines.push(line);
  }
  return parts.map((p) => {
    const body = p.lines.join('\n').trim();
    const links = [...new Set([...body.matchAll(/\[\[(.+?)\]\](?!\])/g)].map((m) => m[1].split(/[|#]/)[0].trim()).filter(Boolean))];
    return { title: p.title.slice(0, 200), body, links };
  }).filter((p) => p.title || p.body);
}

export function planNotes(parsed: { title: string; body: string; links: string[] }[], concepts: LocalObject[]): { notes: NoteDraft[]; links: LinkDraft[] } {
  const seen = new Set<string>();
  const notes: NoteDraft[] = [];
  parsed.forEach((p, i) => {
    if (seen.has(norm(p.title))) return; // même titre deux fois dans le fichier : une seule fiche
    seen.add(norm(p.title));
    const dup = probableDuplicates(p.title, concepts)[0];
    notes.push({ key: `n${i}`, title: p.title, body: p.body, links: p.links, duplicateOf: dup?.id ?? null, selected: !dup });
  });
  const links: LinkDraft[] = [];
  for (const n of notes) for (const l of n.links) {
    const inFile = notes.find((x) => norm(x.title) === norm(l) && x.key !== n.key);
    // Une note du fichier qui double un concept existant renvoie vers ce concept (aucune fiche en double).
    const existing = inFile?.duplicateOf ?? (inFile ? null : probableDuplicates(l, concepts)[0]?.id ?? null);
    if (inFile || existing) links.push({ from: n.key, to: existing ? '' : inFile!.key, toExisting: existing, selected: true });
  }
  return { notes, links };
}

export async function applyNotes(repo: Repo, fileName: string, plan: { notes: NoteDraft[]; links: LinkDraft[] }) {
  const chosen = plan.notes.filter((n) => n.selected);
  if (chosen.length === 0) throw new Error('Aucune note sélectionnée.');
  const sourceId = await repo.create('source', { title: fileName, kind: 'note', note: `Import de ${chosen.length} note(s)`, readingStatus: 'done', history: [] });
  const ids = new Map<string, string>();
  for (const n of chosen) {
    ids.set(n.key, await repo.create('knowledge', { title: n.title, definition: null, importedText: n.body || null, sourceId, tags: [], aliases: [], status: 'captured', origin: 'import', declaredLevel: null, history: [] }));
  }
  let rels = 0;
  for (const l of plan.links.filter((x) => x.selected)) {
    const from = ids.get(l.from); const to = l.toExisting ?? ids.get(l.to);
    if (!from || !to || from === to) continue;
    await repo.create('relation', { kind: 'ASSOCIE_A', fromId: from, fromType: 'knowledge', toId: to, toType: 'knowledge', justification: 'Lien [[…]] de la note importée', origin: 'import', status: 'validated' });
    rels++;
  }
  return { sourceId, concepts: ids.size, relations: rels };
}
