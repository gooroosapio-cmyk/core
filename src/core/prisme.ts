import { naturalId, type Repo } from '../db/repo';
import type { Data, LocalObject } from './types';
import { evaluate } from './pulse';
import { addDays } from '../domain/dates';
import { BUS04_KINDS, CATALOG, calibrationPoints, completionCohort, financeDerived, median, ratePoints, recoveryEpisodes, startDelays, weeklySamples, type Point, type VarDef } from '../domain/metrics';
import { accountsOf, authorityMap, knownMonths, monthView, txsOf } from './finance';
import type { SlotState } from '../domain/rhythm';
import { conceptEvidence, toLog } from './cortex';
import { LEVELS } from '../domain/revision';

export interface PrismeCtx {
  today: string;
  sessions: LocalObject[]; actions: LocalObject[]; reviewLogs: LocalObject[]; proofs: LocalObject[]; projects: LocalObject[];
  routines: LocalObject[]; occurrences: LocalObject[]; measures: LocalObject[]; variables: LocalObject[]; journals: LocalObject[];
  concepts?: LocalObject[]; relations?: LocalObject[];
  accounts?: LocalObject[]; transactions?: LocalObject[]; financeSetting?: LocalObject | null; hypotheses?: LocalObject[]; experiments?: LocalObject[];
}

export async function loadCtx(repo: Repo, today: string): Promise<PrismeCtx> {
  const t = ['session', 'action', 'review_log', 'proof', 'project', 'routine', 'occurrence', 'measure', 'variable', 'journal', 'knowledge', 'relation', 'account', 'transaction', 'hypothesis', 'experiment'] as const;
  const [sessions, actions, reviewLogs, proofs, projects, routines, occurrences, measures, variables, journals, concepts, relations, accounts, transactions, hypotheses, experiments] = await Promise.all(t.map((x) => repo.list(x)));
  const financeSetting = (await repo.get(naturalId(repo.ownerId, 'setting', 'finance'))) ?? null;
  return { today, sessions, actions, reviewLogs, proofs, projects, routines, occurrences, measures, variables, journals, concepts, relations, accounts, transactions, financeSetting, hypotheses, experiments };
}

const sessDate = (s: LocalObject) => String(s.data.effectiveDate ?? String(s.data.startedAt ?? '').slice(0, 10));
const closed = (s: LocalObject) => s.data.state !== 'running' && s.data.state !== 'paused';
function sumBy(items: { date: string; v: number }[]): Point[] {
  const m = new Map<string, number>();
  for (const i of items) m.set(i.date, (m.get(i.date) ?? 0) + i.v);
  return [...m.entries()].map(([date, value]) => ({ date, value }));
}

/** Variable de l'utilisateur (objet `variable`) : définition du catalogue ou variable personnelle. */
export function defOf(v: LocalObject): VarDef {
  const c = CATALOG.find((x) => x.code === v.data.code);
  if (c) return c;
  return {
    code: String(v.data.code ?? v.id), pillar: (v.data.pillar as VarDef['pillar']) ?? 'cognition', title: String(v.data.title ?? 'Variable'), unit: String(v.data.unit ?? ''),
    source: 'manual', agg: (v.data.agg as VarDef['agg']) ?? 'avg', freq: (v.data.freq as VarDef['freq']) ?? 'day', group: (v.data.group as VarDef['group']) ?? 'results',
    method: String(v.data.method ?? 'Saisie manuelle.'),
  };
}

/** Mesures manuelles : une par jour (la dernière saisie du jour fait foi pour les variables quotidiennes). */
function manualPoints(ctx: PrismeCtx, varId: string, daily: boolean): Point[] {
  const ms = ctx.measures.filter((m) => m.data.variableId === varId && typeof m.data.value === 'number' && !m.data.trashedAt)
    .sort((a, b) => String(a.data.date).localeCompare(String(b.data.date)) || a.createdAt.localeCompare(b.createdAt));
  if (!daily) return ms.map((m) => ({ date: String(m.data.date), value: m.data.value as number }));
  const by = new Map<string, number>();
  for (const m of ms) by.set(String(m.data.date), m.data.value as number);
  return [...by.entries()].map(([date, value]) => ({ date, value }));
}

/** Mois réels résolus selon la source qui fait foi (totaux saisis ou transactions ; jamais les deux additionnés). */
export function financeViews(ctx: PrismeCtx) {
  const accounts = accountsOf(ctx.accounts);
  const txs = txsOf(ctx.transactions, accounts);
  const totals = financeMonths(ctx).filter((j) => j.data.status !== 'forecast');
  const auth = authorityMap(ctx.financeSetting);
  return knownMonths(totals, txs).map((m) => monthView(m, totals.find((j) => j.data.month === m), accounts, txs, auth[m]));
}

export const financeMonths = (ctx: PrismeCtx) => ctx.journals.filter((j) => j.data.kind === 'finance_month' && !j.data.trashedAt).sort((a, b) => String(a.data.month).localeCompare(String(b.data.month)));

/** Séries datées d'une variable sur [from, to]. Les jours sans donnée restent absents (aucune interpolation). */
export function seriesOf(ctx: PrismeCtx, v: LocalObject, from: string, to: string): { points: Point[]; note?: string } {
  const d = defOf(v);
  const pillarOf = (s: LocalObject) => ctx.actions.find((a) => a.id === s.data.actionId)?.data.pillar;
  const inRange = (p: Point) => p.date >= from && p.date <= to;
  switch (d.code) {
    case 'COG01': return { points: sumBy(ctx.sessions.filter(closed).map((s) => ({ date: sessDate(s), v: Math.round(Number(s.data.effectiveSec ?? 0) / 60) }))).filter(inRange) };
    case 'KNO05': return { points: sumBy(ctx.sessions.filter((s) => closed(s) && pillarOf(s) === 'knowledge').map((s) => ({ date: sessDate(s), v: Math.round(Number(s.data.effectiveSec ?? 0) / 60) }))).filter(inRange) };
    case 'BUS05': return { points: sumBy(ctx.sessions.filter((s) => closed(s) && pillarOf(s) === 'business').map((s) => ({ date: sessDate(s), v: Math.round(Number(s.data.effectiveSec ?? 0) / 60) }))).filter(inRange) };
    case 'KNO01': {
      const by = new Map<string, { num: number; den: number }>();
      for (const l of ctx.reviewLogs) {
        if (l.data.result === 'unrated') continue;
        const e = by.get(String(l.data.date)) ?? { num: 0, den: 0 };
        e.den += 1; if (l.data.result === 'correct' && l.data.helpUsed !== true) e.num += 1;
        by.set(String(l.data.date), e);
      }
      return { points: [...by.entries()].map(([date, e]) => ({ date, value: e.num, n: e.den })).filter(inRange) };
    }
    case 'KNO02': {
      const seen = new Set<string>();
      const pts: { date: string; v: number }[] = [];
      for (const p of [...ctx.proofs].sort((a, b) => String(a.data.date).localeCompare(String(b.data.date)))) {
        if (p.data.kind !== 'application' || p.data.status === 'rejected' || String(p.data.date) < from || String(p.data.date) > to) continue;
        for (const t of (p.data.targetIds as string[] | undefined) ?? []) if (!seen.has(t)) { seen.add(t); pts.push({ date: String(p.data.date), v: 1 }); }
      }
      return { points: sumBy(pts) };
    }
    case 'KNO03': return { points: sumBy(ctx.reviewLogs.map((l) => ({ date: String(l.data.date), v: 1 }))).filter(inRange) };
    case 'BUS01': {
      const ids = new Set<string>();
      const pts = ctx.proofs.filter((p) => [undefined, null, 'result', 'milestone', 'achievement'].includes(p.data.kind as string) && p.data.status !== 'rejected')
        .filter((p) => !ids.has(p.id) && ids.add(p.id)).map((p) => ({ date: String(p.data.date ?? p.createdAt.slice(0, 10)), v: 1 }));
      return { points: sumBy(pts).filter(inRange) };
    }
    case 'KNO04': {
      const dist = conceptLevels(ctx);
      if (dist.total === 0) return { points: [], note: 'Aucun concept dans CORTEX.' };
      const hist = weeklySamples(from, to).filter((x) => x < ctx.today).map((x) => { const l = levelsAt(ctx, x); return { date: x, value: l.total ? l.atLeastN2 : null }; }).filter((p) => p.value != null);
      return { points: [...hist, { date: ctx.today, value: dist.atLeastN2 }].filter(inRange), note: `Distribution actuelle (${dist.total} concept(s)) : ${dist.counts.map((n, i) => `${LEVELS[i]} ${n}`).join(' · ')}. Historique reconstitué chaque semaine à partir des preuves et rappels datés (définition actuelle supposée).` };
    }
    case 'DIS04': {
      const views = evaluate(ctx.routines.filter((r) => r.data.status === 'active'), ctx.occurrences, ctx.today, ctx.today);
      if (views.length === 0) return { points: [], note: 'Aucune routine active.' };
      const best = Math.max(...views.map((v) => v.streak.current));
      const detail = views.map((v) => `${String(v.o.data.title ?? 'Routine')} : ${v.streak.current} en cours, record ${v.streak.best}${v.streak.unconfirmed ? ' (non confirmée : jour inconnu)' : ''}`).join(' · ');
      const routines = ctx.routines.filter((r) => r.data.status === 'active');
      const hist = weeklySamples(from, to).filter((x) => x < ctx.today).map((x) => {
        const vs = evaluate(routines.filter((r) => String(r.data.startDate ?? r.createdAt.slice(0, 10)) <= x), ctx.occurrences, x, x);
        return { date: x, value: vs.length ? Math.max(...vs.map((y) => y.streak.current)) : null };
      }).filter((p) => p.value != null);
      return { points: [...hist, { date: ctx.today, value: best }].filter(inRange), note: `${detail}. Historique reconstitué chaque semaine (routines actives aujourd’hui, saisies actuelles).` };
    }
    case 'DIS05': return { points: [{ date: ctx.today, value: ctx.projects.filter((p) => p.data.status === 'active' && !p.data.trashedAt).length }], note: 'Valeur à date (pas d’historique reconstitué).' };
    case 'DIS01': case 'BOD01': {
      const views = evaluate(ctx.routines.filter((r) => d.code === 'DIS01' || r.data.pillar === 'body'), ctx.occurrences, ctx.today, to);
      const slots = views.flatMap((v) => v.slots.filter((s) => !s.slot.week).map((s) => ({ date: s.slot.date, state: s.state, countsMinimal: v.rule.countsMinimal })));
      return { points: ratePoints(slots, ctx.today).filter(inRange), note: d.code === 'BOD01' && !ctx.routines.some((r) => r.data.pillar === 'body') ? 'Aucune routine de pilier Body.' : undefined };
    }
    case 'DIS02': {
      const views = evaluate(ctx.routines, ctx.occurrences, ctx.today, ctx.today).filter((v) => v.rule.essential);
      const byDay = new Map<string, SlotState[]>();
      for (const v of views) for (const s of v.slots) if (!s.slot.week) byDay.set(s.slot.date, [...(byDay.get(s.slot.date) ?? []), s.state]);
      const ep = recoveryEpisodes([...byDay.entries()].map(([date, states]) => ({ date, states })));
      const m = median(ep.done);
      return { points: m == null ? [] : [{ date: ctx.today, value: m, n: ep.done.length }], note: `${ep.done.length} épisode(s) terminé(s)${ep.ongoing ? ` · épisode en cours : ${ep.ongoing} jour(s)` : ''}.` };
    }
    case 'FIN01': case 'FIN02': case 'FIN03': case 'FIN05': {
      const views = financeViews(ctx);
      const pick = (m: ReturnType<typeof financeViews>[number]) => d.code === 'FIN01' ? m.savings : d.code === 'FIN02' ? m.netWorth : d.code === 'FIN05' ? m.savingsRate : m.income;
      const conflicts = views.filter((m) => m.conflict).map((m) => m.month);
      return {
        points: views.map((m) => ({ date: `${m.month}-01`, value: pick(m) })).filter(inRange),
        note: [d.code === 'FIN03' ? 'Série affichée : revenus ; les dépenses sont dans le volet Finance.' : '', conflicts.length ? `Totaux saisis et transactions pour ${conflicts.join(', ')} : totaux retenus tant que la source n’est pas choisie (volet Finance).` : ''].filter(Boolean).join(' ') || undefined,
      };
    }
    case 'FIN04': {
      const views = financeViews(ctx).filter((m) => m.flows && m.flows.count > 0);
      return { points: views.map((m) => ({ date: `${m.month}-01`, value: m.flows!.expenses })).filter(inRange), note: views.length ? undefined : 'Aucune transaction enregistrée (volet Finance).' };
    }
    case 'COG04': {
      const r = startDelays(ctx.actions.filter((a) => !a.data.trashedAt).map((a) => ({ id: a.id, plannedDate: a.data.plannedDate as string, plannedTime: a.data.plannedTime as string, status: String(a.data.status) })),
        ctx.sessions.map((s) => ({ actionId: s.data.actionId as string, startedAt: s.data.startedAt as string })));
      return { points: r.points.filter(inRange), note: `${r.notStarted} action(s) planifiée(s) avec heure, non démarrée(s), exclue(s) de la médiane.` };
    }
    case 'COG05': {
      const pts = calibrationPoints(ctx.reviewLogs.map((l) => ({ date: String(l.data.date), result: String(l.data.result), confidence: l.data.confidence as number | null })));
      const inside = pts.filter(inRange);
      return { points: inside, note: `${inside.reduce((a, p) => a + (p.n ?? 0), 0)} rappel(s) avec confiance déclarée dans la période.` };
    }
    case 'BUS03': {
      const r = completionCohort(ctx.actions.filter((a) => !a.data.trashedAt).map((a) => ({ dueDate: a.data.dueDate as string, plannedDate: a.data.plannedDate as string, status: String(a.data.status) })), ctx.today);
      return { points: r.points.filter(inRange), note: `Hors cohorte : ${r.cancelled} annulée(s), ${r.undated} sans date.` };
    }
    case 'BUS04': {
      const ms = ctx.measures.filter((m) => m.data.variableId === v.id && !m.data.trashedAt && typeof m.data.value === 'number' && String(m.data.date) >= from && String(m.data.date) <= to);
      const by = Object.fromEntries(Object.keys(BUS04_KINDS).map((k) => [k, 0])) as Record<string, number>;
      for (const m of ms) if (m.data.kind && String(m.data.kind) in by) by[String(m.data.kind)] += m.data.value as number;
      return { points: sumBy(ms.map((m) => ({ date: String(m.data.date), v: m.data.value as number }))), note: `Par type : ${Object.entries(BUS04_KINDS).map(([k, l]) => `${l} ${by[k]}`).join(' · ')}.` };
    }
    case 'BOD05': {
      const pts = manualPoints(ctx, v.id, true).filter(inRange);
      const dist = [1, 2, 3, 4, 5].map((k) => pts.filter((p) => p.value === k).length);
      return { points: pts, note: pts.length ? `Distribution : ${dist.map((n, i) => `${i + 1} → ${n}`).join(' · ')} (non clinique).` : undefined };
    }
    case 'BOD02': return { points: [], note: 'Comparaison par exercice dans le volet Body.' };
    default: return { points: manualPoints(ctx, v.id, d.freq === 'day').filter(inRange) };
  }
}

/** KNO04 : distribution des niveaux démontrés des concepts non fusionnés et non supprimés. */
export function conceptLevels(ctx: PrismeCtx) {
  const logs = ctx.reviewLogs.map(toLog);
  const concepts = (ctx.concepts ?? []).filter((c) => c.data.status !== 'merged' && !c.data.trashedAt);
  const counts = LEVELS.map(() => 0);
  for (const c of concepts) counts[conceptEvidence(c, logs, ctx.relations ?? [], ctx.proofs).demonstrated] += 1;
  return { total: concepts.length, counts, atLeastN2: counts.slice(2).reduce((a, b) => a + b, 0) };
}

/** KNO04 à une date passée : concepts créés, rappels, relations et preuves datés jusqu'à cette date. */
export function levelsAt(ctx: PrismeCtx, date: string) {
  const logs = ctx.reviewLogs.map(toLog).filter((l) => l.date <= date);
  const concepts = (ctx.concepts ?? []).filter((c) => c.data.status !== 'merged' && !c.data.trashedAt && c.createdAt.slice(0, 10) <= date);
  const rels = (ctx.relations ?? []).filter((r) => r.createdAt.slice(0, 10) <= date);
  const proofs = ctx.proofs.filter((p) => String(p.data.date ?? p.createdAt.slice(0, 10)) <= date);
  const counts = LEVELS.map(() => 0);
  for (const c of concepts) {
    const j0 = (c.data.j0 as string) ?? null;
    const ev = conceptEvidence({ ...c, data: { ...c.data, j0: j0 && j0 <= date ? j0 : null } }, logs, rels, proofs);
    counts[ev.demonstrated] += 1;
  }
  return { total: concepts.length, counts, atLeastN2: counts.slice(2).reduce((a, b) => a + b, 0) };
}

export async function activateVariable(repo: Repo, code: string) {
  const def = CATALOG.find((c) => c.code === code);
  if (!def) throw new Error('Variable inconnue.');
  return repo.upsertNatural('variable', `catalog:${code}`, { code, title: def.title, pillar: def.pillar, unit: def.unit, active: true, activatedAt: new Date().toISOString(), trashedAt: null });
}

export async function addMeasure(repo: Repo, v: LocalObject, input: { date: string; value: number; method?: string | null; note?: string | null; today: string; kind?: string | null }) {
  if (input.date > input.today) throw new Error('Une mesure ne peut pas être datée dans le futur.');
  const d = defOf(v);
  if (d.scale && (input.value < d.scale[0] || input.value > d.scale[1])) throw new Error(`Valeur attendue entre ${d.scale[0]} et ${d.scale[1]}.`);
  if (d.unit === '%' && (input.value < 0 || input.value > 100)) throw new Error('Un pourcentage est compris entre 0 et 100.');
  if (d.code === 'BUS04' && !(input.kind && input.kind in BUS04_KINDS)) throw new Error('Type d’événement requis (prospect, échange ou offre).');
  return repo.create('measure', { variableId: v.id, code: d.code, value: input.value, unit: d.unit, date: input.date, method: input.method?.trim() || 'manual', note: input.note?.trim() || null, source: 'manual', kind: d.code === 'BUS04' ? input.kind! : null });
}

export const monthOf = (d: string) => d.slice(0, 7);
export const prevMonth = (m: string) => { const [y, mo] = m.split('-').map(Number); const p = new Date(Date.UTC(y, mo - 2, 1)); return p.toISOString().slice(0, 7); };
export const addMonthDays = addDays;

/** Faits calculés d'une période (bilans hebdomadaire, mensuel et de cycle). */
export function periodFacts(ctx: PrismeCtx, from: string, to: string) {
  const inR = (d: unknown) => typeof d === 'string' && d.slice(0, 10) >= from && d.slice(0, 10) <= to;
  const sessions = ctx.sessions.filter((s) => s.data.state !== 'running' && s.data.state !== 'paused' && inR(s.data.effectiveDate ?? s.data.startedAt));
  const views = evaluate(ctx.routines, ctx.occurrences, ctx.today, to);
  const st = views.flatMap((v) => v.slots.filter((s) => !s.slot.week && s.slot.date >= from && s.slot.date <= to && s.slot.date <= ctx.today).map((s) => ({ date: s.slot.date, state: s.state, countsMinimal: v.rule.countsMinimal })));
  const ok = st.filter((s) => ['standard', 'advanced', 'done'].includes(s.state) || (s.countsMinimal && s.state === 'minimal')).length;
  const due = st.filter((s) => !['rest', 'paused', 'cancelled', 'upcoming', 'due'].includes(s.state)).length;
  const unknown = st.filter((s) => s.state === 'unknown').length;
  return {
    minutes: Math.round(sessions.reduce((n, s) => n + Number(s.data.effectiveSec ?? 0), 0) / 60), sessions: sessions.length,
    actionsDone: ctx.actions.filter((a) => inR(a.data.completedAt)).map((a) => String(a.data.title)),
    routines: due === 0 ? null : { ok, due, unknown },
    reviews: ctx.reviewLogs.filter((l) => inR(l.data.date)).length,
    proofs: ctx.proofs.filter((p) => inR(p.data.date) && p.data.status !== 'rejected').length,
  };
}

export type PeriodFacts = ReturnType<typeof periodFacts> & { finance?: ReturnType<typeof financeDerived> & { income: number | null; expenses: number | null } | null };

/** Bilan mensuel : volet finance du mois (réel seulement) ; un total absent reste « à renseigner », jamais 0. */
export function monthFinance(ctx: PrismeCtx, month: string): PeriodFacts['finance'] {
  const rec = financeMonths(ctx).find((j) => j.data.month === month && j.data.status !== 'forecast');
  if (!rec) return null;
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  return { ...financeDerived(rec.data as never), income: num(rec.data.income), expenses: num(rec.data.expenses) };
}

/** Faits d'un bilan hebdomadaire ou mensuel (le mensuel ajoute le volet finance). */
export function reviewFacts(ctx: PrismeCtx, kind: 'weekly' | 'monthly', from: string, to: string): PeriodFacts {
  const f: PeriodFacts = periodFacts(ctx, from, to);
  if (kind === 'monthly') f.finance = monthFinance(ctx, from.slice(0, 7));
  return f;
}

/** Comparaison de deux jeux de faits (les listes et objets sont comparés par contenu). */
export const sameFacts = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Bilan hebdomadaire ou mensuel (§11.3). À la validation, les faits calculés sont figés dans `factsSnapshot` ;
 * une revalidation conserve la version précédente dans `versions` (même règle que le bilan de cycle, T34).
 * Un brouillon ne fige rien.
 */
export async function savePeriodReview(repo: Repo, key: string, input: { kind: 'weekly' | 'monthly'; from: string; to: string; fields: Record<string, string>; decisions: string[]; validate: boolean; facts: PeriodFacts; today: string }) {
  const patch: Data = {
    kind: input.kind, from: input.from, to: input.to,
    ...Object.fromEntries(Object.entries(input.fields).map(([k, v]) => [k, v.trim() || null])),
    decisions: input.decisions.map((x) => x.trim()).filter(Boolean).slice(0, 3),
  };
  if (input.validate) {
    const existing = await repo.db.objects.get(naturalId(repo.ownerId, 'journal', key));
    const versions = Array.isArray(existing?.data.versions) ? [...(existing!.data.versions as Data[])] : [];
    if (existing?.data.validatedAt) versions.push({ validatedAt: existing.data.validatedAt, date: existing.data.date ?? null, factsSnapshot: existing.data.factsSnapshot ?? null, decisions: existing.data.decisions ?? [] });
    Object.assign(patch, { validatedAt: new Date().toISOString(), date: input.today, factsSnapshot: JSON.parse(JSON.stringify(input.facts)) as Data, versions });
  }
  return repo.upsertNatural('journal', key, patch);
}
