import type { LocalObject } from './types';
import type { PrismeCtx } from './prisme';
import { defOf, seriesOf } from './prisme';
import { toEvents, KINDS } from './engram';
import { STATE_LABEL, type SlotState } from '../domain/rhythm';
import { PILLARS } from '../domain/pillars';

/**
 * Exports lisibles (§15.4) : tableaux CSV (indicateurs, événements, occurrences) et Markdown des connaissances.
 * Ils sont tous partiels et l'indiquent ; seul l'export JSON complet sert à restaurer.
 */
type Cell = string | number | null | undefined;
/** CSV au format attendu par un tableur francophone : séparateur « ; », UTF-8 avec BOM, fins de ligne CRLF. */
export function toCsv(header: string[], rows: Cell[][]): string {
  const cell = (v: Cell) => {
    if (v == null) return '';
    const s = typeof v === 'number' ? String(v).replace('.', ',') : v;
    return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';
}
const pillarLabel = (p: unknown) => PILLARS.find((x) => x.id === p)?.label ?? (p ? String(p) : '');
const live = (o: LocalObject) => !o.deleted && !o.data.trashedAt;

/** Séries des indicateurs (calculés ou saisis). Un jour sans donnée n'a pas de ligne : rien n'est mis à 0. */
export function indicatorsCsv(ctx: PrismeCtx): string {
  const rows: Cell[][] = [];
  for (const v of ctx.variables.filter(live)) {
    const d = defOf(v);
    for (const p of seriesOf(ctx, v, '1970-01-01', ctx.today).points) {
      if (p.value == null) continue;
      rows.push([p.date, d.code, d.title, pillarLabel(d.pillar), p.value, p.n ?? null, d.unit, d.source === 'manual' ? 'saisie' : 'calculé', v.data.active === true ? 'suivi' : 'non suivi']);
    }
  }
  rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[1]).localeCompare(String(b[1])));
  return toCsv(['date', 'code', 'indicateur', 'pilier', 'valeur', 'denominateur', 'unite', 'source', 'etat'], rows);
}

export function eventsCsv(objs: LocalObject[], today: string): string {
  const rows = toEvents(objs.filter((o) => !o.deleted), today).reverse().map((e): Cell[] => [e.date, e.at, KINDS[e.kind] ?? e.kind, e.label, pillarLabel(e.pillar), e.id]);
  return toCsv(['date', 'horodatage', 'type', 'libelle', 'pilier', 'identifiant'], rows);
}

export function occurrencesCsv(objs: LocalObject[]): string {
  const routines = new Map(objs.filter((o) => o.type === 'routine').map((o) => [o.id, o]));
  const rows = objs.filter((o) => o.type === 'occurrence' && live(o))
    .map((o): Cell[] => [String(o.data.date ?? ''), String(routines.get(String(o.data.routineId))?.data.title ?? 'Routine'), o.data.event ? 'séance de quota' : STATE_LABEL[o.data.status as SlotState] ?? String(o.data.status ?? ''), (o.data.quantity as number) ?? null, (o.data.note as string) ?? null, String(o.data.routineId ?? '')])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return toCsv(['date', 'routine', 'etat', 'quantite', 'note', 'routine_id'], rows);
}

/** Connaissances lisibles : concepts par domaine, avec sources, questions et alias. */
export function knowledgeMarkdown(objs: LocalObject[], now = new Date()): string {
  const concepts = objs.filter((o) => o.type === 'knowledge' && live(o) && o.data.status !== 'merged');
  const sources = new Map(objs.filter((o) => o.type === 'source' && live(o)).map((o) => [o.id, o]));
  const questions = objs.filter((o) => o.type === 'question' && live(o));
  const skills = objs.filter((o) => o.type === 'skill' && live(o));
  const field = (label: string, v: unknown) => (typeof v === 'string' && v.trim() ? `- **${label}** : ${v.trim().replace(/\n+/g, ' ')}\n` : '');
  const domains = [...new Set(concepts.map((c) => String(c.data.domain ?? '').trim() || 'Sans domaine'))].sort((a, b) => a.localeCompare(b, 'fr'));
  let md = `# BYAKUGAN — Connaissances\n\nExport partiel (connaissances uniquement) du ${now.toISOString().slice(0, 10)} · ${concepts.length} concept(s), ${skills.length} compétence(s). Pour restaurer, utiliser l'export JSON complet.\n`;
  for (const d of domains) {
    md += `\n## ${d}\n`;
    for (const c of concepts.filter((x) => (String(x.data.domain ?? '').trim() || 'Sans domaine') === d).sort((a, b) => String(a.data.title).localeCompare(String(b.data.title), 'fr'))) {
      const st = { captured: 'capturé', active: 'en révision', archived: 'archivé' }[String(c.data.status)] ?? String(c.data.status ?? '');
      md += `\n### ${String(c.data.title ?? 'Sans titre')}\n\n_État : ${st}${c.data.j0 ? ` · J0 ${String(c.data.j0)}` : ''}_\n\n`;
      md += field('Définition', c.data.definition) + field('Explication', c.data.explanation) + field('Exemple', c.data.example) + field('Contre-exemple', c.data.counterExample) + field('Limites', c.data.limits) + field('Application', c.data.application);
      const al = Array.isArray(c.data.aliases) ? (c.data.aliases as string[]).filter(Boolean) : [];
      if (al.length) md += `- **Alias** : ${al.join(', ')}\n`;
      const srcIds = [c.data.sourceId, ...(Array.isArray(c.data.extraSourceIds) ? (c.data.extraSourceIds as string[]) : [])].filter(Boolean) as string[];
      const srcs = srcIds.map((id) => sources.get(id)).filter(Boolean) as LocalObject[];
      md += srcs.length ? `- **Sources** : ${srcs.map((s) => `${String(s.data.title)}${s.data.author ? ` (${String(s.data.author)})` : ''}${s.data.url ? ` <${String(s.data.url)}>` : ''}`).join(' ; ')}\n` : c.data.sourceUnverified ? '- **Source** : non vérifiée\n' : '';
      const qs = questions.filter((q) => q.data.conceptId === c.id);
      if (qs.length) md += `- **Questions de rappel** :\n${qs.map((q) => `  - ${String(q.data.prompt)}${q.data.answer ? ` → ${String(q.data.answer).replace(/\n+/g, ' ')}` : ''}`).join('\n')}\n`;
    }
  }
  if (skills.length) {
    md += `\n## Compétences\n\n`;
    for (const s of skills) md += `- **${String(s.data.title)}**${s.data.expectedResult ? ` — ${String(s.data.expectedResult)}` : ''}${s.data.criteria ? ` (critères : ${String(s.data.criteria)})` : ''}\n`;
  }
  return md;
}
