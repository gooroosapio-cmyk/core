import type { Repo } from '../db/repo';
import type { Data, LocalObject } from './types';
import { defOf, seriesOf, type PrismeCtx } from './prisme';
import { addDays } from '../domain/dates';
import { aggregate, type Point } from '../domain/metrics';
import type { DayPoint, Method } from '../domain/correlation';

/** Laboratoire (§12.1, §12.2) : séries quotidiennes, hypothèses et expériences personnelles. */
export const activeVariables = (ctx: PrismeCtx) => ctx.variables.filter((v) => v.data.active === true && !v.data.trashedAt);
/** Variables comparables jour par jour (fréquence quotidienne). */
export const dailyVariables = (ctx: PrismeCtx) => activeVariables(ctx).filter((v) => defOf(v).freq === 'day');

/** Valeur quotidienne d'un point : un taux devient un pourcentage du jour ; aucune valeur inventée. */
export const dayValue = (p: Point, agg: string): number | null => (p.value == null ? null : agg === 'rate' ? (p.n ? Math.round((p.value / p.n) * 1000) / 10 : null) : p.value);

export function dailySeries(ctx: PrismeCtx, v: LocalObject, from: string, to: string, margin = 0): DayPoint[] {
  const d = defOf(v);
  return seriesOf(ctx, v, addDays(from, -margin), addDays(to, margin)).points.map((p) => ({ date: p.date, value: dayValue(p, d.agg) }));
}

export interface HypothesisInput { xVar: string; yVar: string; lag: number; method: Method; from: string; to: string; statement: string; n: number; coefficient: number | null }
/** Enregistre une hypothèse issue d'une observation : un énoncé à tester, jamais une conclusion. */
export async function saveHypothesis(repo: Repo, h: HypothesisInput): Promise<string> {
  if (!h.statement.trim()) throw new Error('Formule l’hypothèse à tester.');
  return repo.create('hypothesis', { ...h, statement: h.statement.trim(), status: 'open', origin: 'correlation' } as unknown as Data);
}
export const rejectHypothesis = (repo: Repo, id: string, reason: string) => repo.updateWithHistory(id, { status: 'rejected', rejectedReason: reason.trim() || null }, 'Hypothèse rejetée');

// ——— Expériences personnelles (O34, §12.2, E58) ———
export const EXP_STATUS = { draft: 'Brouillon', baseline: 'Référence en cours', running: 'Intervention en cours', stopped: 'Arrêtée', concluded: 'Conclue' } as const;
export type ExpStatus = keyof typeof EXP_STATUS;
export interface ExperimentInput {
  question: string; hypothesis: string; baselineFrom: string; baselineTo: string; intervention: string; from: string; to: string;
  mainVar: string; direction: 'up' | 'down' | 'none'; secondaryVars: string[]; conditions: string; stopRule: string; hypothesisId?: string | null;
}

export function experimentErrors(e: Partial<ExperimentInput>): string[] {
  const out: string[] = [];
  if (!e.question?.trim()) out.push('Question requise.');
  if (!e.hypothesis?.trim()) out.push('Hypothèse requise.');
  if (!e.intervention?.trim()) out.push('Intervention requise.');
  if (!e.mainVar) out.push('Critère principal (variable) requis.');
  if (!e.stopRule?.trim()) out.push('Règle d’arrêt requise.');
  if (!e.baselineFrom || !e.baselineTo || e.baselineFrom > e.baselineTo) out.push('Période de référence invalide.');
  if (!e.from || !e.to || e.from > e.to) out.push('Période d’intervention invalide.');
  if (e.baselineTo && e.from && e.from <= e.baselineTo) out.push('L’intervention commence après la référence.');
  return out;
}

export async function saveExperiment(repo: Repo, e: ExperimentInput, id?: string): Promise<string> {
  const errs = experimentErrors(e);
  if (errs.length) throw new Error(errs.join(' '));
  const data = { ...e, question: e.question.trim(), hypothesis: e.hypothesis.trim(), intervention: e.intervention.trim(), conditions: e.conditions.trim() || null, stopRule: e.stopRule.trim() } as unknown as Data;
  if (id) { await repo.updateWithHistory(id, data, 'Protocole modifié'); return id; }
  const created = await repo.create('experiment', { ...data, status: 'draft', observations: [], conclusion: null, decision: null });
  if (e.hypothesisId) await repo.updateWithHistory(e.hypothesisId, { status: 'tested', experimentId: created }, 'Expérience créée');
  return created;
}

/** Statut affiché selon les dates (sauf arrêt ou conclusion explicites). */
export function phaseOf(exp: Data, today: string): ExpStatus {
  const s = exp.status as ExpStatus;
  if (s === 'stopped' || s === 'concluded') return s;
  if (today < String(exp.baselineFrom)) return 'draft';
  if (today <= String(exp.baselineTo)) return 'baseline';
  return 'running';
}

export async function addObservation(repo: Repo, exp: LocalObject, o: { date: string; text: string; atypical: boolean }, today: string) {
  if (o.date > today) throw new Error('Une observation ne peut pas être datée dans le futur.');
  if (!o.text.trim()) throw new Error('Note vide.');
  const list = Array.isArray(exp.data.observations) ? [...(exp.data.observations as Data[])] : [];
  list.push({ date: o.date, text: o.text.trim(), atypical: o.atypical });
  return repo.update(exp.id, { observations: list });
}

/** Comparaison référence / intervention sur le critère principal : valeurs, couverture et N ; jamais une preuve causale. */
export function compareExperiment(ctx: PrismeCtx, exp: Data, varId: string) {
  const v = ctx.variables.find((x) => x.id === varId);
  if (!v) return null;
  const d = defOf(v);
  const daily = d.freq === 'day';
  const atypical = new Set(((exp.observations as Data[]) ?? []).filter((o) => o.atypical === true).map((o) => String(o.date)));
  const pts = (from: string, to: string) => seriesOf(ctx, v, from, to).points.filter((p) => !atypical.has(p.date));
  const to = String(exp.to) < ctx.today ? String(exp.to) : ctx.today;
  const base = aggregate(pts(String(exp.baselineFrom), String(exp.baselineTo)), d.agg, String(exp.baselineFrom), String(exp.baselineTo), daily);
  const inter = String(exp.from) > ctx.today ? null : aggregate(pts(String(exp.from), to), d.agg, String(exp.from), to, daily);
  const delta = base.value != null && inter?.value != null ? Math.round((inter.value - base.value) * 10) / 10 : null;
  return { def: d, base, inter, delta, atypical: atypical.size };
}

export const DECISIONS = { adopt: 'Adopter (proposition de règle à valider)', adjust: 'Ajuster et retester', abandon: 'Abandonner', inconclusive: 'Non concluant' } as const;
/** Conclusion : la décision « adopter » crée une action brouillon à valider, jamais une règle appliquée d'office. */
export async function concludeExperiment(repo: Repo, exp: LocalObject, input: { conclusion: string; decision: keyof typeof DECISIONS; stopped?: boolean }) {
  if (!input.conclusion.trim()) throw new Error('Conclusion requise (ce qui a été observé, limites comprises).');
  let proposalId: string | null = null;
  if (input.decision === 'adopt') {
    proposalId = await repo.create('action', { title: `Proposition à valider : ${String(exp.data.intervention).slice(0, 100)}`, status: 'draft', origin: 'experiment', experimentId: exp.id, history: [] });
  }
  await repo.updateWithHistory(exp.id, { status: input.stopped ? 'stopped' : 'concluded', conclusion: input.conclusion.trim(), decision: input.decision, proposalId, concludedAt: new Date().toISOString() }, input.stopped ? 'Arrêtée (règle d’arrêt)' : 'Conclue');
  return proposalId;
}
