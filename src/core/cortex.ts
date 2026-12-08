import type { Repo } from '../db/repo';
import type { Data, LocalObject } from './types';
import { adaptiveRuleOf, attemptScope, demonstratedLevel, schedule, type RecallResult, type ReviewLog } from '../domain/revision';
import { naturalId } from '../db/repo';
import { normalize } from '../domain/search';

export const CONCEPT_STATUS_LABEL: Record<string, string> = {
  captured: 'Capturé', active: 'Révisions actives', archived: 'Archivé', merged: 'Fusionné',
};
/** Domaines : texte libre ; seules les valeurs déjà saisies sont proposées (aucune liste préremplie — cadrage). */
export function usedValues(objs: { data: Record<string, unknown> }[], key: string): string[] {
  return [...new Set(objs.map((o) => o.data[key]).filter((v): v is string => typeof v === 'string' && v.trim() !== '').map((v) => v.trim()))].sort((a, b) => a.localeCompare(b, 'fr'));
}

export const toLog = (o: LocalObject): ReviewLog => ({
  id: o.id, conceptId: String(o.data.conceptId), date: String(o.data.date), offset: (o.data.offset as number | null) ?? null,
  caughtUp: Array.isArray(o.data.caughtUp) ? (o.data.caughtUp as number[]) : [], consolidation: o.data.consolidation === true,
  result: o.data.result as RecallResult, helpUsed: o.data.helpUsed === true, createdAt: o.createdAt,
});

const KNOWLEDGE_TYPES = ['knowledge', 'skill'];

/**
 * Niveau démontré d'un concept (§9.3), calculé uniquement à partir des preuves : reformulation, rappels,
 * relations validées vers le savoir, applications et transmission non rejetées. Partagé par CORTEX et PRISME (KNO04).
 */
export function conceptEvidence(c: LocalObject, logs: ReviewLog[], relations: LocalObject[], proofs: LocalObject[]) {
  const myLogs = logs.filter((l) => l.conceptId === c.id);
  const rels = relations.filter((r) => r.data.status !== 'rejected' && !r.data.trashedAt && (r.data.fromId === c.id || r.data.toId === c.id)
    && KNOWLEDGE_TYPES.includes(String(r.data.fromId === c.id ? r.data.toType : r.data.fromType)));
  const mine = proofs.filter((p) => Array.isArray(p.data.targetIds) && (p.data.targetIds as string[]).includes(c.id) && p.data.status !== 'rejected');
  const applications = mine.filter((p) => p.data.kind === 'application');
  const demonstrated = demonstratedLevel({ reformulated: Boolean(c.data.j0) && Boolean(String(c.data.definition ?? '').trim()), j0: (c.data.j0 as string) ?? null, logs: myLogs, relations: rels.length, applications: applications.length, transmission: mine.some((p) => p.data.kind === 'transmission') });
  return { myLogs, applications, demonstrated };
}

/** Doublons probables (titre ou alias identiques après normalisation) — jamais de fusion automatique. */
export function probableDuplicates(title: string, concepts: LocalObject[], selfId?: string): LocalObject[] {
  const t = normalize(title).trim();
  if (!t) return [];
  return concepts.filter((c) => c.id !== selfId && c.data.status !== 'merged' && [c.data.title, ...((c.data.aliases as string[]) ?? [])]
    .some((x) => normalize(String(x ?? '')).trim() === t));
}

/** Prérequis d'activation des révisions (§9.2, S13) : définition, source ou « non vérifiée », une question avec correction. */
export function validationBlockers(c: Data, questions: LocalObject[]): string[] {
  const out: string[] = [];
  if (!String(c.definition ?? '').trim()) out.push('Une définition personnelle');
  if (!c.sourceId && c.sourceUnverified !== true) out.push('Une source, ou la mention « non vérifiée »');
  if (!questions.some((q) => !q.data.trashedAt && String(q.data.prompt ?? '').trim() && String(q.data.answer ?? '').trim())) out.push('Au moins une question avec sa correction');
  return out;
}

/** Validation : J0 = date locale de validation, distincte de la capture. */
export async function activateReviews(repo: Repo, c: LocalObject, today: string) {
  const prev = Array.isArray(c.data.j0History) ? [...(c.data.j0History as Data[])] : [];
  if (c.data.j0) prev.push({ j0: c.data.j0, until: today });
  await repo.updateWithHistory(c.id, { status: 'active', j0: today, j0History: prev, validatedAt: new Date().toISOString() }, `Révisions activées (J0 = ${today})`);
}

/** Règle de révision adaptative active (réglage `revision`), ou null (règle fixe J+1/3/7/14/30). */
export async function revisionRule(repo: Repo) {
  return adaptiveRuleOf((await repo.db.objects.get(naturalId(repo.ownerId, 'setting', 'revision')))?.data);
}

/**
 * Active, règle ou désactive l'ajustement adaptatif. Chaque changement crée une nouvelle version de la règle,
 * datée ; la version précédente est conservée dans l'historique. Les tentatives passées ne sont jamais réécrites.
 */
export async function setRevisionRule(repo: Repo, input: { adaptive: boolean; longer?: number; shorter?: number; today: string }) {
  const id = naturalId(repo.ownerId, 'setting', 'revision');
  const cur = await repo.db.objects.get(id);
  const version = (typeof cur?.data.version === 'number' ? (cur.data.version as number) : 0) + 1;
  const versions = Array.isArray(cur?.data.versions) ? [...(cur!.data.versions as Data[])] : [];
  if (cur) versions.push({ version: cur.data.version ?? null, adaptive: cur.data.adaptive ?? false, longer: cur.data.longer ?? null, shorter: cur.data.shorter ?? null, since: cur.data.since ?? null, until: input.today });
  const longer = input.longer ?? 1.5, shorter = input.shorter ?? 0.6;
  if (input.adaptive && (!(longer >= 1 && longer <= 3) || !(shorter >= 0.2 && shorter <= 1))) throw new Error('Facteurs attendus : allongement entre 1 et 3, raccourcissement entre 0,2 et 1.');
  return repo.upsertNatural('setting', 'revision', { adaptive: input.adaptive, longer, shorter, since: input.today, version, versions });
}

/** Enregistre une tentative de rappel : couvre le jalon échu le plus récent, rattrape les anciens, sert la consolidation. */
export async function recordAttempt(repo: Repo, c: LocalObject, logs: ReviewLog[], today: string, input: {
  questionId: string | null; answer: string; result: RecallResult; helpUsed: boolean; durationSec: number | null; confidence?: number | null;
}) {
  const s = schedule(String(c.data.j0), logs, today, true, await revisionRule(repo));
  if (!s) throw new Error('Révisions non activées pour ce concept.');
  const scope = attemptScope(s, today);
  return repo.create('review_log', {
    conceptId: c.id, questionId: input.questionId, date: today, offset: scope.offset, caughtUp: scope.offset != null ? scope.caughtUp : [],
    consolidation: scope.consolidation, result: input.result, helpUsed: input.helpUsed, answer: input.answer || null,
    durationSec: input.durationSec, lateDays: s.current?.lateDays ?? 0,
    confidence: typeof input.confidence === 'number' && input.confidence >= 0 && input.confidence <= 100 ? input.confidence : null,
  });
}

/**
 * T05 — fusion de deux concepts synonymes : la cible reçoit l'alias, les sources, les questions et les liens ;
 * le concept absorbé est marqué « fusionné » (plus aucune révision future) et garde son historique.
 */
export async function mergeConcepts(repo: Repo, target: LocalObject, absorbed: LocalObject) {
  if (target.id === absorbed.id) throw new Error('Choisis deux concepts différents.');
  const aliases = new Set<string>([...((target.data.aliases as string[]) ?? []), String(absorbed.data.title), ...((absorbed.data.aliases as string[]) ?? [])]);
  aliases.delete(String(target.data.title));
  const extraSources = new Set<string>([...((target.data.extraSourceIds as string[]) ?? [])]);
  if (absorbed.data.sourceId && absorbed.data.sourceId !== target.data.sourceId) extraSources.add(String(absorbed.data.sourceId));
  for (const q of (await repo.list('question')).filter((q) => q.data.conceptId === absorbed.id)) await repo.update(q.id, { conceptId: target.id, movedFrom: absorbed.id });
  for (const r of (await repo.list('relation')).filter((r) => r.data.fromId === absorbed.id || r.data.toId === absorbed.id)) {
    const patch: Data = r.data.fromId === absorbed.id ? { fromId: target.id } : { toId: target.id };
    if ((patch.fromId ?? r.data.fromId) === (patch.toId ?? r.data.toId)) { await repo.trash(r.id); continue; }
    await repo.update(r.id, { ...patch, movedFrom: absorbed.id });
  }
  await repo.updateWithHistory(target.id, { aliases: [...aliases], extraSourceIds: [...extraSources], mergedFrom: [...((target.data.mergedFrom as string[]) ?? []), absorbed.id] }, `Fusion avec « ${String(absorbed.data.title)} »`);
  await repo.updateWithHistory(absorbed.id, { status: 'merged', mergedInto: target.id }, `Fusionné dans « ${String(target.data.title)} »`);
}

/** Conversion pensée → concept capturé (original conservé). */
export async function convertThoughtToConcept(repo: Repo, thought: LocalObject): Promise<string> {
  const src = String(thought.data.clarified || thought.data.text || '').trim();
  const first = src.split('\n')[0];
  const id = await repo.create('knowledge', {
    title: first.length > 120 ? `${first.slice(0, 117)}…` : first || 'Concept sans titre', original: src, status: 'captured',
    origin: 'conversion', sourceThoughtId: thought.id, pillar: (thought.data.pillar as string) ?? null, aliases: [], history: [],
  });
  await repo.create('relation', { kind: 'ASSOCIE_A', fromId: id, fromType: 'knowledge', toId: thought.id, toType: 'thought', origin: 'conversion', status: 'validated' });
  await repo.updateWithHistory(thought.id, { status: 'explore', convertedTo: id, convertedType: 'knowledge' }, 'Convertie en concept');
  return id;
}
