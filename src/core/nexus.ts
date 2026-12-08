import { v4 as uuidv4 } from 'uuid';
import { naturalId, type Repo } from '../db/repo';
import type { Data, LocalObject, ObjectType } from './types';
import { RELATION_KINDS } from './links';
import { defOf, seriesOf, type PrismeCtx } from './prisme';
import { evaluate } from './pulse';
import { DEFAULT_TZ, fmtDay } from '../domain/dates';
import { aggregate } from '../domain/metrics';

/** NEXUS (CORE LINK, §14) — pont manuel : aucune connexion IA intégrée, aucune mutation à l'import. */
export const FORMAT = 'byakugan-core-link';
export const FORMAT_VERSION = 1;

export const CONTEXT_KINDS = [
  { id: 'daily', label: 'Briefing quotidien', days: 1 },
  { id: 'weekly', label: 'Bilan hebdomadaire', days: 7 },
  { id: 'goal', label: 'Analyse d’un objectif', days: 30 },
  { id: 'notes', label: 'Synthèse de notes', days: 30 },
  { id: 'learning', label: 'Apprentissage', days: 30 },
  { id: 'exercises', label: 'Exercices pour des concepts choisis', days: 30 },
  { id: 'custom', label: 'Période personnalisée', days: 30 },
] as const;

export const CATEGORIES = [
  { id: 'goals', label: 'Objectifs et projets', default: true },
  { id: 'actions', label: 'Actions et sessions', default: true },
  { id: 'routines', label: 'Routines et régularité', default: true },
  { id: 'knowledge', label: 'Concepts et révisions', default: true },
  { id: 'ideas', label: 'Pensées et décisions', default: true },
  { id: 'journal', label: 'Bilans', default: true },
  { id: 'metrics', label: 'Indicateurs (hors Finance et Body)', default: true },
  { id: 'profile', label: 'Profil CODEX (R01–R10)', default: false },
  { id: 'finance', label: 'Finance détaillée', default: false },
  { id: 'body', label: 'Body détaillé', default: false },
] as const;
export type Category = (typeof CATEGORIES)[number]['id'];

export interface ExportInput { kind: string; from: string; to: string; question: string; include: Category[]; goalId?: string | null; blocked?: Category[]; conceptIds?: string[] }

/** Catégories dont l'accès CORE est désactivé (réglage `setting:core`, T50) : exclues de tout nouveau paquet. */
export const blockedOf = (setting: LocalObject | null | undefined): Category[] =>
  Array.isArray(setting?.data.blocked) ? (setting!.data.blocked as string[]).filter((c): c is Category => CATEGORIES.some((x) => x.id === c)) : [];

/** Contextes déjà exportés qui contenaient une catégorie : ils restent chez le destinataire (avertissement T50). */
export const exportsWith = (exchanges: LocalObject[], cat: Category) =>
  exchanges.filter((e) => e.data.direction === 'out' && Array.isArray(e.data.included) && (e.data.included as string[]).includes(cat));
export interface Extra { goals: LocalObject[]; projects: LocalObject[]; concepts: LocalObject[]; thoughts: LocalObject[]; decisions: LocalObject[]; principles: LocalObject[]; entries: LocalObject[]; questions?: LocalObject[] }

const ref = (o: LocalObject, fields: string[]) => ({ id: o.id, type: o.type, version: o.updatedAt, ...Object.fromEntries(fields.filter((f) => o.data[f] != null && o.data[f] !== '').map((f) => [f, o.data[f]])) });
const inR = (d: unknown, from: string, to: string) => typeof d === 'string' && d.slice(0, 10) >= from && d.slice(0, 10) <= to;

export function buildPackage(input: ExportInput, ctx: PrismeCtx, x: Extra, now = new Date()): { pkg: Pkg & Record<string, unknown>; markdown: string } {
  const blocked = new Set(input.blocked ?? []);
  const inc = new Set(input.include.filter((c) => !blocked.has(c)));
  const { from, to } = input;
  const data: Record<string, unknown> = {};
  const missing: string[] = [];
  if (inc.has('goals')) {
    const goals = x.goals.filter((g) => ['active', 'suspended', 'draft'].includes(String(g.data.status)) && (!input.goalId || g.id === input.goalId));
    data.goals = goals.map((g) => ({ ...ref(g, ['title', 'status', 'why', 'targetType', 'baseline', 'target', 'unit', 'dueDate', 'criterion']), measures: ctx.measures.filter((m) => m.data.goalId === g.id).map((m) => ({ date: m.data.date, value: m.data.value })) }));
    data.projects = x.projects.filter((p) => p.data.status === 'active' && (!input.goalId || p.data.goalId === input.goalId)).map((p) => ref(p, ['title', 'status', 'goalId', 'dueDate', 'outcome']));
    if (goals.length === 0) missing.push('Aucun objectif actif.');
  }
  if (inc.has('actions')) {
    data.actions = ctx.actions.filter((a) => !a.data.trashedAt && (inR(a.data.completedAt, from, to) || ['todo', 'in_progress', 'blocked'].includes(String(a.data.status)))).map((a) => ref(a, ['title', 'status', 'dueDate', 'priority', 'impact', 'completedAt', 'goalId', 'projectId', 'pillar']));
    const ss = ctx.sessions.filter((s) => inR(s.data.effectiveDate ?? s.data.startedAt, from, to) && s.data.state !== 'running');
    data.sessions = { count: ss.length, effectiveMinutes: Math.round(ss.reduce((n, s) => n + Number(s.data.effectiveSec ?? 0), 0) / 60), outcomes: ss.reduce<Record<string, number>>((m, s) => { const k = String(s.data.outcome ?? 'inconnu'); m[k] = (m[k] ?? 0) + 1; return m; }, {}) };
  }
  if (inc.has('routines')) {
    const views = evaluate(ctx.routines.filter((r) => inc.has('body') || r.data.pillar !== 'body'), ctx.occurrences, ctx.today, to);
    data.routines = views.map((v) => {
      const st = v.slots.filter((s) => s.slot.date >= from && s.slot.date <= to && s.slot.date <= ctx.today).map((s) => s.state);
      return { ...ref(v.o, ['title', 'status', 'essential', 'pillar']), streak: v.streak, periodStates: st.reduce<Record<string, number>>((m, s) => { m[s] = (m[s] ?? 0) + 1; return m; }, {}) };
    });
  }
  if (inc.has('knowledge')) {
    data.concepts = x.concepts.filter((c) => ['active', 'captured'].includes(String(c.data.status))).map((c) => ref(c, ['title', 'status', 'domain', 'j0']));
    const logs = ctx.reviewLogs.filter((l) => inR(l.data.date, from, to));
    data.recall = { attempts: logs.length, results: logs.reduce<Record<string, number>>((m, l) => { const k = String(l.data.result); m[k] = (m[k] ?? 0) + 1; return m; }, {}) };
  }
  if (input.kind === 'exercises') {
    // Génération assistée d'exercices (§9.6 P1) : seulement les concepts choisis, avec leur contenu et les questions existantes (à ne pas répéter).
    const chosen = x.concepts.filter((c) => (input.conceptIds ?? []).includes(c.id) && c.data.status !== 'merged' && !c.data.trashedAt);
    data.exerciseTargets = chosen.map((c) => ({ ...ref(c, ['title', 'definition', 'explanation', 'example', 'counterExample', 'limits', 'application', 'domain']),
      existingQuestions: (x.questions ?? []).filter((q) => q.data.conceptId === c.id && !q.data.trashedAt && q.data.status !== 'archived').map((q) => String(q.data.prompt)) }));
    if (chosen.length === 0) missing.push('Aucun concept choisi pour les exercices.');
    for (const c of chosen) if (!String(c.data.definition ?? '').trim()) missing.push(`« ${String(c.data.title)} » n’a pas encore de définition personnelle : exercices à fonder sur la source, à vérifier.`);
  }
  if (inc.has('ideas')) {
    data.thoughts = x.thoughts.filter((t) => ['explore', 'act'].includes(String(t.data.status)) || inR(t.createdAt, from, to)).map((t) => ref(t, ['text', 'title', 'status', 'captureType', 'tags']));
    data.decisions = x.decisions.filter((d) => d.data.status === 'to_decide' || inR(d.data.decidedAt, from, to) || (typeof d.data.reviewDate === 'string' && d.data.reviewDate <= to && d.data.status === 'decided'))
      .map((d) => ref(d, ['title', 'status', 'problem', 'choice', 'justification', 'expected', 'reviewDate', 'decidedAt']));
  }
  if (inc.has('journal')) data.bilans = ctx.journals.filter((j) => ['daily', 'weekly', 'monthly', 'recovery'].includes(String(j.data.kind)) && inR(j.data.date ?? j.data.from, from, to)).map((j) => ref(j, ['kind', 'date', 'from', 'to', 'result', 'gaps', 'difficulty', 'learning', 'nextAction', 'facts', 'obstacles', 'adjust', 'decisions', 'obstacle', 'nextStep']));
  if (inc.has('metrics')) {
    data.indicators = ctx.variables.filter((v) => v.data.active === true && !v.data.trashedAt && (inc.has('finance') || defOf(v).pillar !== 'finance') && (inc.has('body') || defOf(v).pillar !== 'body')).map((v) => {
      const d = defOf(v);
      const a = aggregate(seriesOf(ctx, v, from, to).points, d.agg, from, to, d.freq === 'day');
      if (a.value == null) missing.push(`${d.code} ${d.title} : aucune donnée sur la période.`);
      return { code: d.code, title: d.title, unit: d.unit, method: d.method, value: a.value, n: a.n, coverage: a.coverage };
    });
  }
  if (inc.has('finance')) data.finance = ctx.journals.filter((j) => j.data.kind === 'finance_month').map((j) => ref(j, ['month', 'status', 'income', 'expenses', 'assets', 'liabilities', 'scope', 'currency']));
  if (inc.has('finance')) { data.accounts = (ctx.accounts ?? []).filter((a) => !a.data.trashedAt).map((a) => ref(a, ['label', 'kind', 'currency', 'openingBalance', 'openingDate', 'status'])); data.transactions = (ctx.transactions ?? []).filter((t) => !t.data.trashedAt && inR(t.data.date, from, to)).map((t) => ref(t, ['date', 'kind', 'amount', 'currency', 'accountId', 'toAccountId', 'category'])); }
  if (inc.has('body')) data.workouts = ctx.journals.filter((j) => j.data.kind === 'workout' && inR(j.data.date, from, to)).map((j) => ref(j, ['date', 'type', 'durationMin', 'sets']));
  if (inc.has('profile')) {
    data.principles = x.principles.map((p) => ref(p, ['text', 'status', 'source', 'date']));
    data.profile = x.entries.map((e) => ref(e, ['ref', 'text', 'source', 'date']));
  }
  const pkg = {
    format: FORMAT, formatVersion: FORMAT_VERSION, packageId: uuidv4(), generatedAt: now.toISOString(), timezone: DEFAULT_TZ,
    request: { kind: input.kind, period: { from, to }, question: input.question.trim() || null },
    consent: { included: [...inc], excluded: CATEGORIES.map((c) => c.id).filter((c) => !inc.has(c)) },
    pillars: ['COG', 'KNO', 'DIS', 'BUS', 'FIN', 'BOD'],
    data, missing,
    responseContract: RESPONSE_CONTRACT,
  };
  return { pkg, markdown: toMarkdown(pkg, input) };
}

export const ALLOWED_OPS = ['create_thought', 'create_concept', 'create_action', 'create_goal', 'propose_relation', 'propose_question', 'propose_routine', 'add_note', 'create_review_draft', 'request_clarification', 'propose_adjustment'] as const;
export type Op = (typeof ALLOWED_OPS)[number];
export const OP_LABEL: Record<Op, string> = {
  create_thought: 'Créer une pensée', create_concept: 'Créer un concept (capturé)', create_action: 'Créer une action (brouillon)', create_goal: 'Créer un objectif (brouillon)',
  propose_relation: 'Ajouter une relation', propose_question: 'Ajouter une question de rappel', propose_routine: 'Créer une routine (brouillon)', add_note: 'Ajouter une note d’analyse',
  create_review_draft: 'Créer un bilan provisoire (note)', request_clarification: 'Demande de clarification (aucune modification)', propose_adjustment: 'Proposition d’ajustement (note, aucune modification)',
};
const REFUSED = /delete|purge|remove|trash|finance|transaction|payment|update_fact|overwrite/i;

const RESPONSE_CONTRACT = {
  format: FORMAT, formatVersion: FORMAT_VERSION,
  shape: '{ format, formatVersion, packageId, responseId, date, synthesis: { facts: [{text, refs}], hypotheses: [], limits: [], recommendation }, report?: { period, coverage, notableFacts (≤3), results, regularity, knowledge, time, hypotheses, decisions (≤3) }, proposals: [{ id, op, targetId?, baseVersion?, values: {}, justification, refs: [], priority }] }',
  ops: ALLOWED_OPS,
  rules: 'Aucune opération destructive ni financière. Toute proposition reste à examiner par l’utilisateur. Citer les données (refs = identifiants), distinguer faits et hypothèses, signaler les incertitudes. baseVersion = version de l’objet ciblé reçue dans ce paquet.',
};

interface Pkg { packageId: string; generatedAt: string; timezone: string; request: { question: string | null }; consent: { included: string[]; excluded: string[] }; missing: string[] }
function toMarkdown(pkg: Pkg, input: ExportInput): string {
  const kind = CONTEXT_KINDS.find((k) => k.id === input.kind)?.label ?? input.kind;
  const lines = [
    `# BYAKUGAN → CORE · ${kind}`,
    `Période : ${fmtDay(input.from)} – ${fmtDay(input.to)} (fuseau ${pkg.timezone}) · généré le ${pkg.generatedAt} · paquet ${pkg.packageId}`,
    '', `## Question`, pkg.request.question ?? '(aucune question précise : propose une lecture de la période)',
    '', `## Périmètre partagé`, `Inclus : ${pkg.consent.included.join(', ') || 'rien'} · exclus : ${pkg.consent.excluded.join(', ') || 'rien'}`,
  ];
  if (pkg.missing.length) lines.push('', '## Données manquantes', ...pkg.missing.map((m) => `- ${m}`));
  if (input.kind === 'exercises') lines.push('', '## Exercices demandés',
    '- Pour chaque concept de `data.exerciseTargets`, propose 2 à 4 exercices variés (rappel libre, application à une situation, exemple/contre-exemple, explication à un tiers), sans répéter `existingQuestions`.',
    '- Chaque exercice est une proposition `propose_question` avec `values: { conceptId, prompt, answer }` ; la correction s’appuie uniquement sur le contenu fourni, sinon signale l’incertitude dans `justification`.',
    '- Les exercices restent des propositions : l’utilisateur les valide un par un avant qu’ils n’entrent dans ses révisions.');
  lines.push('', '## Consignes de réponse',
    '- Réponds par un JSON au format ci-dessous (bloc ```json). Les propositions seront examinées une par une ; rien n’est appliqué automatiquement.',
    '- Distingue faits (avec identifiants en refs) et hypothèses ; indique les limites ; trois décisions proposées au maximum.',
    '- Opérations autorisées : ' + ALLOWED_OPS.join(', ') + '. Aucune suppression, aucune modification financière.',
    '', '```json', JSON.stringify({ format: FORMAT, formatVersion: FORMAT_VERSION, packageId: pkg.packageId, responseId: '<identifiant unique>', date: '<AAAA-MM-JJ>', synthesis: { facts: [{ text: '…', refs: ['<id>'] }], hypotheses: ['…'], limits: ['…'], recommendation: '…' }, proposals: [{ id: 'p1', op: 'create_action', values: { title: '…' }, justification: '…', refs: [], priority: 'normale' }] }, null, 2), '```',
    '', '## Données (JSON)', '```json', JSON.stringify({ ...pkg, responseContract: undefined }, null, 2), '```');
  return lines.join('\n');
}

// ——— Import ———
export interface Proposal { id: string; op: string; targetId?: string; baseVersion?: string; values: Data; justification?: string; refs?: string[]; priority?: string }
export interface ParsedResponse { packageId: string | null; responseId: string; date: string | null; synthesis: Data | null; report: Data | null; proposals: Proposal[]; errors: string[] }

/** Extrait et valide une réponse CORE. Un texte non JSON renvoie `null` (il pourra être conservé comme note). */
export function parseResponse(text: string): ParsedResponse | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = (fenced ? fenced[1] : text).trim();
  let j: Record<string, unknown>;
  try { j = JSON.parse(raw); } catch { return null; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  const errors: string[] = [];
  if (j.format !== FORMAT) errors.push(`Format inattendu (${String(j.format ?? 'absent')}).`);
  if (typeof j.formatVersion === 'number' && j.formatVersion > FORMAT_VERSION) errors.push(`Version de format ${String(j.formatVersion)} plus récente que celle prise en charge (${FORMAT_VERSION}).`);
  const responseId = typeof j.responseId === 'string' && j.responseId.trim() ? j.responseId.trim() : null;
  if (!responseId) errors.push('Identifiant de réponse absent : l’import ne pourrait pas être dédoublonné.');
  const props = Array.isArray(j.proposals) ? j.proposals : [];
  const seen = new Set<string>();
  const proposals: Proposal[] = [];
  props.forEach((p, i) => {
    if (!p || typeof p !== 'object') { errors.push(`Proposition ${i + 1} illisible.`); return; }
    const q = p as Record<string, unknown>;
    const id = typeof q.id === 'string' && q.id ? q.id : `#${i + 1}`;
    if (seen.has(id)) { errors.push(`Proposition ${id} en double (ignorée).`); return; }
    seen.add(id);
    proposals.push({ id, op: String(q.op ?? ''), targetId: typeof q.targetId === 'string' ? q.targetId : undefined, baseVersion: typeof q.baseVersion === 'string' ? q.baseVersion : undefined,
      values: (q.values && typeof q.values === 'object' ? q.values : {}) as Data, justification: typeof q.justification === 'string' ? q.justification : undefined,
      refs: Array.isArray(q.refs) ? q.refs.map(String) : [], priority: typeof q.priority === 'string' ? q.priority : undefined });
  });
  return { packageId: typeof j.packageId === 'string' ? j.packageId : null, responseId: responseId ?? 'sans-identifiant', date: typeof j.date === 'string' ? j.date : null,
    synthesis: (j.synthesis && typeof j.synthesis === 'object' ? j.synthesis : null) as Data | null, report: (j.report && typeof j.report === 'object' ? j.report : null) as Data | null, proposals, errors };
}

export type Verdict = { state: 'ready' | 'applied' | 'refused' | 'unknown' | 'stale' | 'invalid'; reason?: string };
const propKey = (rid: string, pid: string) => `core:${rid}:${pid}`;
const TYPE_OF: Partial<Record<Op, ObjectType>> = { create_thought: 'thought', create_concept: 'knowledge', create_action: 'action', create_goal: 'goal', propose_relation: 'relation', propose_question: 'question', propose_routine: 'routine', add_note: 'thought', create_review_draft: 'thought', propose_adjustment: 'thought' };

/** Examen d'une proposition (S34) : rien n'est appliqué ici. */
export async function assess(repo: Repo, r: ParsedResponse, p: Proposal): Promise<Verdict> {
  if (REFUSED.test(p.op)) return { state: 'refused', reason: 'Opération destructive ou financière refusée par le protocole.' };
  if (!(ALLOWED_OPS as readonly string[]).includes(p.op)) return { state: 'unknown', reason: `Opération inconnue « ${p.op} » : isolée, non appliquée.` };
  const t = TYPE_OF[p.op as Op];
  if (t && (await repo.get(naturalId(repo.ownerId, t, propKey(r.responseId, p.id))))) return { state: 'applied', reason: 'Déjà appliquée lors d’un import précédent.' };
  const v = p.values;
  const str = (k: string) => typeof v[k] === 'string' && (v[k] as string).trim() !== '';
  switch (p.op as Op) {
    case 'create_thought': case 'add_note': case 'create_review_draft': case 'propose_adjustment': case 'request_clarification':
      return str('text') || str('title') || p.justification ? { state: 'ready' } : { state: 'invalid', reason: 'Texte absent.' };
    case 'create_concept': case 'create_action': case 'create_goal': case 'propose_routine':
      return str('title') ? { state: 'ready' } : { state: 'invalid', reason: 'Titre absent.' };
    case 'propose_question': {
      const c = typeof v.conceptId === 'string' ? await repo.get(v.conceptId) : null;
      if (!c || c.deleted || c.type !== 'knowledge') return { state: 'invalid', reason: 'Concept cible introuvable.' };
      if (p.baseVersion && p.baseVersion !== c.updatedAt) return { state: 'stale', reason: 'Le concept a changé depuis l’export : demander un réexamen à CORE.' };
      return str('prompt') ? { state: 'ready' } : { state: 'invalid', reason: 'Question absente.' };
    }
    case 'propose_relation': {
      const a = typeof v.fromId === 'string' ? await repo.get(v.fromId) : null;
      const b = typeof v.toId === 'string' ? await repo.get(v.toId) : null;
      if (!a || !b || a.deleted || b.deleted) return { state: 'invalid', reason: 'Objet relié introuvable.' };
      if (!RELATION_KINDS.some((k) => k.id === v.kind)) return { state: 'invalid', reason: `Type de relation inconnu (${String(v.kind)}).` };
      if (p.baseVersion && p.baseVersion !== a.updatedAt) return { state: 'stale', reason: 'L’objet source a changé depuis l’export.' };
      return { state: 'ready' };
    }
  }
}

/** Applique une proposition acceptée (éventuellement modifiée). Création en brouillon, provenance enregistrée, idempotente. */
export async function applyProposal(repo: Repo, r: ParsedResponse, p: Proposal, values: Data): Promise<string | null> {
  const nk = propKey(r.responseId, p.id);
  const prov = { origin: 'core', coreResponseId: r.responseId, coreProposalId: p.id, coreJustification: p.justification ?? null, coreRefs: (p.refs ?? []) as Data[keyof Data] };
  const s = (k: string) => (typeof values[k] === 'string' ? (values[k] as string).trim() : null);
  switch (p.op as Op) {
    case 'create_thought': return repo.create('thought', { text: s('text') ?? s('title') ?? '', status: 'inbox', ...prov }, { naturalKey: nk });
    case 'add_note': case 'create_review_draft': case 'propose_adjustment': {
      const prefix = p.op === 'create_review_draft' ? 'Bilan provisoire CORE' : p.op === 'propose_adjustment' ? 'Ajustement proposé par CORE' : 'Note d’analyse CORE';
      return repo.create('thought', { text: `${prefix} : ${s('text') ?? s('title') ?? p.justification ?? ''}`, status: 'explore', captureType: 'reflection', targetId: p.targetId ?? null, ...prov }, { naturalKey: nk });
    }
    case 'create_concept': return repo.create('knowledge', { title: s('title')!, definition: s('definition'), status: 'captured', aliases: [], history: [], ...prov }, { naturalKey: nk });
    case 'create_action': return repo.create('action', { title: s('title')!, nextStep: s('nextStep'), status: 'draft', history: [], ...prov }, { naturalKey: nk });
    case 'create_goal': return repo.create('goal', { title: s('title')!, why: s('why'), status: 'draft', revisions: [], history: [], ...prov }, { naturalKey: nk });
    case 'propose_routine': return repo.create('routine', { title: s('title')!, expectedResult: s('expectedResult'), status: 'draft', pauses: [], versions: [], history: [], coreSuggestedCadence: s('cadence'), ...prov }, { naturalKey: nk });
    case 'propose_question': return repo.create('question', { conceptId: values.conceptId as string, prompt: s('prompt')!, answer: s('answer'), kind: 'free', version: 1, status: 'active', ...prov }, { naturalKey: nk });
    case 'propose_relation': {
      const a = (await repo.get(values.fromId as string))!, b = (await repo.get(values.toId as string))!;
      return repo.create('relation', { kind: values.kind as string, fromId: a.id, fromType: a.type, toId: b.id, toType: b.type, justification: p.justification ?? null, status: 'validated', ...prov }, { naturalKey: nk });
    }
    case 'request_clarification': return null;
  }
  return null;
}

export async function recordImport(repo: Repo, r: ParsedResponse, decisions: Record<string, string>) {
  return repo.upsertNatural('core_exchange', `in:${r.responseId}`, {
    direction: 'in', packageId: r.packageId, responseId: r.responseId, date: r.date, receivedAt: new Date().toISOString(),
    synthesis: r.synthesis, report: r.report, proposalCount: r.proposals.length, decisions,
  });
}
