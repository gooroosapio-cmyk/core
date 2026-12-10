import { addDays, daysBetween } from './dates';
import { isSuccessState, type SlotState } from './rhythm';

/**
 * PRISME — catalogue des variables (§11.2, P0) et calculs purs.
 * Le catalogue décrit des méthodes ; il ne crée aucune donnée. Aucune variable n'est active par défaut :
 * l'utilisateur choisit ses indicateurs (cadrage du 7 décembre 2026).
 */
export type Pillar = 'cognition' | 'knowledge' | 'discipline' | 'business' | 'finance' | 'body';
export type Agg = 'sum' | 'avg' | 'last' | 'rate' | 'count' | 'median';
export type Source = 'computed' | 'manual' | 'finance' | 'workout';
export interface VarDef { code: string; pillar: Pillar; title: string; unit: string; source: Source; agg: Agg; freq: 'day' | 'month' | 'point'; method: string; scale?: [number, number]; group: 'results' | 'regularity' | 'capacity' }

export const CATALOG: VarDef[] = [
  { code: 'COG01', pillar: 'cognition', title: 'Focus effectif', unit: 'min', source: 'computed', agg: 'sum', freq: 'day', group: 'capacity', method: 'Somme des durées effectives (hors pauses) des sessions PLONGÉE terminées, par date effective.' },
  { code: 'COG02', pillar: 'cognition', title: 'Performance à un exercice comparable', unit: '%', source: 'manual', agg: 'avg', freq: 'point', group: 'capacity', method: 'Correct / total saisi ; ne comparer que des séries du même exercice (méthode à préciser à chaque mesure).' },
  { code: 'COG04', pillar: 'cognition', title: 'Délai de démarrage', unit: 'min', source: 'computed', agg: 'median', freq: 'point', group: 'capacity', method: 'Par action ayant une date et une heure de démarrage prévues : début de la première session PLONGÉE − heure prévue (négatif = en avance). Médiane ; actions non planifiées exclues, actions planifiées non démarrées comptées à part.' },
  { code: 'COG05', pillar: 'cognition', title: 'Calibrage de confiance', unit: 'points', source: 'computed', agg: 'avg', freq: 'day', group: 'capacity', method: 'Rappels où une confiance a été donnée avant la correction : confiance moyenne − taux de réussite (correct ou hésitant), en points. Positif = surconfiance, négatif = sous-confiance ; « non évalué » exclu ; N affiché.' },
  { code: 'COG03', pillar: 'cognition', title: 'Énergie déclarée', unit: '1–5', source: 'manual', agg: 'avg', freq: 'day', scale: [1, 5], group: 'capacity', method: 'Check-in facultatif, moyenne sur les jours renseignés ; indicateur non clinique.' },
  { code: 'KNO01', pillar: 'knowledge', title: 'Rétention sans aide', unit: '%', source: 'computed', agg: 'rate', freq: 'day', group: 'results', method: 'Rappels corrects sans aide / rappels évalués (« non évalué » exclu) ; N affiché.' },
  { code: 'KNO02', pillar: 'knowledge', title: 'Concepts appliqués', unit: 'concepts', source: 'computed', agg: 'count', freq: 'day', group: 'results', method: 'Concepts distincts reliés à une preuve d’application non rejetée, datée dans la période.' },
  { code: 'KNO03', pillar: 'knowledge', title: 'Révisions effectuées', unit: 'rappels', source: 'computed', agg: 'sum', freq: 'day', group: 'regularity', method: 'Tentatives de rappel enregistrées (à temps et en retard), par date.' },
  { code: 'KNO04', pillar: 'knowledge', title: 'Concepts par niveau démontré', unit: 'concepts', source: 'computed', agg: 'last', freq: 'point', group: 'results', method: 'Distribution des niveaux démontrés N0–N5 (calculés à partir des preuves, jamais du niveau déclaré) ; valeur = concepts au niveau N2 ou plus, à la date du jour.' },
  { code: 'KNO05', pillar: 'knowledge', title: 'Temps d’apprentissage', unit: 'min', source: 'computed', agg: 'sum', freq: 'day', group: 'capacity', method: 'Sessions dont l’action a pour pilier Knowledge ; séparé du temps de production.' },
  { code: 'DIS01', pillar: 'discipline', title: 'Taux d’engagements', unit: '%', source: 'computed', agg: 'rate', freq: 'day', group: 'regularity', method: 'Occurrences réussies / occurrences échues des routines actives (règle PULSE) ; repos et pauses exclus, inconnus au dénominateur et signalés.' },
  { code: 'DIS02', pillar: 'discipline', title: 'Délai de reprise', unit: 'jours', source: 'computed', agg: 'median', freq: 'point', group: 'regularity', method: 'Médiane des épisodes terminés : jours entre le premier jour non accompli (≥ 2 jours consécutifs) et le premier engagement essentiel réussi ; épisode en cours affiché à part.' },
  { code: 'DIS03', pillar: 'discipline', title: 'Scrolling', unit: 'min', source: 'manual', agg: 'sum', freq: 'day', group: 'regularity', method: 'Saisie quotidienne (une mesure par jour ; la dernière saisie du jour fait foi).' },
  { code: 'DIS04', pillar: 'discipline', title: 'Série active et record', unit: 'occurrences', source: 'computed', agg: 'last', freq: 'point', group: 'regularity', method: 'Série §8.4 par routine active : repos et pauses sautés, protection = continuité sans incrément, inconnu = série non confirmée, manqué = rupture. Valeur = plus longue série en cours ; détail et records par routine.' },
  { code: 'DIS05', pillar: 'discipline', title: 'Projets prioritaires actifs', unit: 'projets', source: 'computed', agg: 'last', freq: 'point', group: 'regularity', method: 'Nombre de projets au statut actif à la date du jour.' },
  { code: 'BUS01', pillar: 'business', title: 'Livrables validés', unit: 'livrables', source: 'computed', agg: 'count', freq: 'day', group: 'results', method: 'Preuves de résultat, de jalon ou de réalisation non rejetées, identifiants distincts.' },
  { code: 'BUS02', pillar: 'business', title: 'Revenus professionnels encaissés', unit: 'FCFA', source: 'manual', agg: 'sum', freq: 'month', group: 'results', method: 'Somme encaissée saisie (distincte du facturé) ; même flux non additionné aux revenus FIN03.' },
  { code: 'BUS03', pillar: 'business', title: 'Taux de finalisation', unit: '%', source: 'computed', agg: 'rate', freq: 'day', group: 'results', method: 'Cohorte = actions dont l’échéance (sinon la date planifiée) tombe dans la période et est passée : terminées / cohorte hors annulées. Annulées et non datées comptées à part.' },
  { code: 'BUS04', pillar: 'business', title: 'Prospects, échanges, offres', unit: 'événements', source: 'manual', agg: 'sum', freq: 'day', group: 'regularity', method: 'Événements distincts saisis (un par saisie, avec son type) ; compte par type et par semaine ; pas de CRM.' },
  { code: 'BUS05', pillar: 'business', title: 'Temps de production', unit: 'min', source: 'computed', agg: 'sum', freq: 'day', group: 'capacity', method: 'Sessions dont l’action a pour pilier Business.' },
  { code: 'FIN01', pillar: 'finance', title: 'Épargne nette', unit: 'FCFA', source: 'finance', agg: 'sum', freq: 'month', group: 'results', method: 'Revenus − dépenses du mois (totaux saisis, hors transferts internes) ; vide si un total manque.' },
  { code: 'FIN02', pillar: 'finance', title: 'Patrimoine net', unit: 'FCFA', source: 'finance', agg: 'last', freq: 'month', group: 'results', method: 'Actifs − passifs au même instantané ; vide si l’un des deux manque.' },
  { code: 'FIN03', pillar: 'finance', title: 'Revenus et dépenses', unit: 'FCFA', source: 'finance', agg: 'sum', freq: 'month', group: 'results', method: 'Totaux mensuels saisis (réel ; les prévisions sont affichées à part).' },
  { code: 'FIN04', pillar: 'finance', title: 'Dépenses par catégorie', unit: 'FCFA', source: 'finance', agg: 'sum', freq: 'month', group: 'results', method: 'Transactions du mois (comptes FCFA) : somme par catégorie, remboursements identifiés déduits de leur catégorie, transferts internes exclus. Série = dépenses nettes catégorisées ; détail dans le volet Finance.' },
  { code: 'FIN05', pillar: 'finance', title: 'Taux d’épargne', unit: '%', source: 'finance', agg: 'avg', freq: 'month', group: 'results', method: 'Épargne nette / revenus du mois, selon la source qui fait foi (totaux saisis ou transactions) ; non applicable si les revenus sont nuls ou inconnus.' },
  { code: 'BOD01', pillar: 'body', title: 'Régularité sportive', unit: '%', source: 'computed', agg: 'rate', freq: 'day', group: 'regularity', method: 'Occurrences réussies / échues des routines de pilier Body ; jours de repos exclus.' },
  { code: 'BOD02', pillar: 'body', title: 'Performance physique', unit: 'selon exercice', source: 'workout', agg: 'last', freq: 'point', group: 'capacity', method: 'Comparaison d’un même exercice (même unité) entre séances ; voir le volet Body.' },
  { code: 'BOD03', pillar: 'body', title: 'Poids', unit: 'kg', source: 'manual', agg: 'last', freq: 'point', group: 'results', method: 'Dernière valeur datée ; aucun objectif de poids imposé.' },
  { code: 'BOD04', pillar: 'body', title: 'Sommeil', unit: 'h', source: 'manual', agg: 'avg', freq: 'day', group: 'capacity', method: 'Durée déclarée, attribuée au jour du réveil ; moyenne des jours renseignés.' },
  { code: 'BOD05', pillar: 'body', title: 'Récupération déclarée', unit: '1–5', source: 'manual', agg: 'avg', freq: 'day', scale: [1, 5], group: 'capacity', method: 'Check-in facultatif (1 = pas récupéré, 5 = pleinement récupéré) ; distribution ordinale affichée ; indicateur non clinique.' },
];
export const BUS04_KINDS = { prospect: 'Prospect', exchange: 'Échange', offer: 'Offre' } as const;
export const RECOMMENDED = ['COG01', 'COG02', 'KNO01', 'KNO02', 'DIS01', 'DIS02', 'BUS01', 'BUS02', 'FIN01', 'FIN02', 'BOD01', 'BOD02'];
export const PILLAR_CODES: Record<Pillar, string> = { cognition: 'COG', knowledge: 'KNO', discipline: 'DIS', business: 'BUS', finance: 'FIN', body: 'BOD' };
export const GROUP_LABEL = { results: 'Résultats', regularity: 'Régularité', capacity: 'Capacités' } as const;

export interface Point { date: string; value: number | null; n?: number }
export interface Aggregate { value: number | null; n: number; coverage: number | null; detail?: string }

export function daysIn(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
/** Période précédente de même durée (comparaison sur fenêtres comparables). */
export function previousWindow(from: string, to: string): [string, string] {
  const len = daysBetween(from, to) + 1;
  return [addDays(from, -len), addDays(from, -1)];
}

/** Agrège des points datés. Aucune interpolation : un jour sans donnée reste absent. */
export function aggregate(points: Point[], agg: Agg, from: string, to: string, daily: boolean): Aggregate {
  const inside = points.filter((p) => p.date >= from && p.date <= to && p.value != null);
  const days = daysBetween(from, to) + 1;
  const coverage = daily ? Math.round((new Set(inside.map((p) => p.date)).size / days) * 100) : null;
  if (inside.length === 0) return { value: null, n: 0, coverage };
  const vals = inside.map((p) => p.value as number);
  let value: number;
  switch (agg) {
    case 'sum': case 'count': value = vals.reduce((a, b) => a + b, 0); break;
    case 'avg': value = vals.reduce((a, b) => a + b, 0) / vals.length; break;
    case 'last': value = [...inside].sort((a, b) => a.date.localeCompare(b.date)).at(-1)!.value as number; break;
    case 'median': value = median(vals)!; break;
    case 'rate': {
      // points.value = numérateur, n = dénominateur
      const num = inside.reduce((a, p) => a + (p.value as number), 0);
      const den = inside.reduce((a, p) => a + (p.n ?? 0), 0);
      return { value: den === 0 ? null : Math.round((num / den) * 1000) / 10, n: den, coverage };
    }
  }
  return { value: Math.round(value * 10) / 10, n: inside.length, coverage };
}

export function median(v: number[]): number | null {
  if (v.length === 0) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Points quotidiens d'un taux d'engagements à partir des états de créneaux (DIS01, BOD01). */
export function ratePoints(slots: { date: string; state: SlotState; countsMinimal: boolean }[], today: string): Point[] {
  const by = new Map<string, { num: number; den: number }>();
  for (const s of slots) {
    if (s.date > today || ['rest', 'paused', 'cancelled', 'upcoming', 'due'].includes(s.state)) continue;
    const e = by.get(s.date) ?? { num: 0, den: 0 };
    e.den += 1;
    if (isSuccessState(s.state, s.countsMinimal)) e.num += 1;
    by.set(s.date, e);
  }
  return [...by.entries()].map(([date, e]) => ({ date, value: e.num, n: e.den }));
}

/** Épisodes de décrochage (DIS02) à partir des journées d'engagements essentiels. */
export function recoveryEpisodes(days: { date: string; states: SlotState[] }[], countsMinimal = false): { done: number[]; ongoing: number | null } {
  const sorted = [...days].filter((d) => d.states.some((s) => !['rest', 'paused', 'cancelled', 'upcoming', 'due'].includes(s))).sort((a, b) => a.date.localeCompare(b.date));
  const done: number[] = [];
  let start: string | null = null;
  let run = 0;
  for (const d of sorted) {
    const ok = d.states.some((s) => isSuccessState(s, countsMinimal) || s === 'protected');
    if (!ok) { if (run === 0) start = d.date; run += 1; continue; }
    if (run >= 2 && start) done.push(daysBetween(start, d.date));
    run = 0; start = null;
  }
  return { done, ongoing: run >= 2 ? run : null };
}

/** Finance P0 (§11.4) : dérivés d'une période ; un total manquant donne « à renseigner », jamais 0. */
export function financeDerived(m: { income?: number | null; expenses?: number | null; assets?: number | null; liabilities?: number | null }) {
  const n = (x: number | null | undefined) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  const i = n(m.income), e = n(m.expenses), a = n(m.assets), l = n(m.liabilities);
  const savings = i != null && e != null ? i - e : null;
  return { savings, netWorth: a != null && l != null ? a - l : null, savingsRate: savings != null && i != null && i > 0 ? Math.round((savings / i) * 1000) / 10 : null };
}

/** Body P0 : meilleure performance d'un même exercice par séance (même unité uniquement). */
export interface SetEntry { exercise: string; reps: number | null; load: number | null; loadEstimated?: boolean; durationMin?: number | null; unit?: string | null }
export function exerciseProgress(workouts: { date: string; sets: SetEntry[] }[], exercise: string) {
  const key = exercise.trim().toLowerCase();
  return workouts.map((w) => {
    const sets = w.sets.filter((s) => s.exercise.trim().toLowerCase() === key);
    if (!sets.length) return null;
    const maxLoad = sets.reduce<number | null>((m, s) => (s.load != null && (m == null || s.load > m) ? s.load : m), null);
    const totalReps = sets.reduce<number | null>((m, s) => (s.reps != null ? (m ?? 0) + s.reps : m), null);
    return { date: w.date, sets: sets.length, maxLoad, totalReps, estimated: sets.some((s) => s.loadEstimated) };
  }).filter((x): x is NonNullable<typeof x> => x !== null).sort((a, b) => a.date.localeCompare(b.date));
}

export const fmtNum = (v: number | null, unit = '') => (v == null ? 'À renseigner' : `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(v)}${unit ? ` ${unit}` : ''}`);

/** COG04 — délais de démarrage (min) des actions planifiées avec une heure ; date = date prévue. */
export function startDelays(actions: { id: string; plannedDate?: string | null; plannedTime?: string | null; status?: string }[], sessions: { actionId?: string | null; startedAt?: string | null }[]): { points: Point[]; notStarted: number } {
  const points: Point[] = [];
  let notStarted = 0;
  for (const a of actions) {
    if (!a.plannedDate || !a.plannedTime || a.status === 'cancelled') continue;
    const starts = sessions.filter((s) => s.actionId === a.id && s.startedAt).map((s) => new Date(String(s.startedAt)).getTime()).sort((x, y) => x - y);
    if (starts.length === 0) { notStarted += 1; continue; }
    const planned = new Date(`${a.plannedDate}T${a.plannedTime}:00`).getTime();
    points.push({ date: a.plannedDate, value: Math.round((starts[0] - planned) / 60000) });
  }
  return { points, notStarted };
}

/** COG05 — écart confiance / réussite par jour : value = somme des écarts, n = nombre de rappels (moyenne = value / n). */
export function calibrationPoints(logs: { date: string; result: string; confidence?: number | null }[]): Point[] {
  const by = new Map<string, { conf: number; ok: number; n: number }>();
  for (const l of logs) {
    if (typeof l.confidence !== 'number' || l.result === 'unrated') continue;
    const e = by.get(l.date) ?? { conf: 0, ok: 0, n: 0 };
    e.conf += l.confidence; e.n += 1; if (l.result === 'correct' || l.result === 'hesitant') e.ok += 1;
    by.set(l.date, e);
  }
  return [...by.entries()].map(([date, e]) => ({ date, value: Math.round((e.conf / e.n - (e.ok / e.n) * 100) * 10) / 10, n: e.n }));
}

/** BUS03 — cohortes de finalisation par date de référence (échéance, sinon date planifiée) passée. */
export function completionCohort(actions: { dueDate?: string | null; plannedDate?: string | null; status?: string }[], today: string) {
  const by = new Map<string, { num: number; den: number }>();
  let cancelled = 0, undated = 0;
  for (const a of actions) {
    const ref = a.dueDate || a.plannedDate;
    if (!ref) { undated += 1; continue; }
    if (ref > today) continue;
    if (a.status === 'cancelled') { cancelled += 1; continue; }
    const e = by.get(ref) ?? { num: 0, den: 0 };
    e.den += 1; if (a.status === 'done') e.num += 1;
    by.set(ref, e);
  }
  return { points: [...by.entries()].map(([date, e]) => ({ date, value: e.num, n: e.den })) as Point[], cancelled, undated };
}

/** Dates d'échantillonnage hebdomadaire pour reconstituer une valeur à date (KNO04, DIS04) : de `to` vers `from`. */
export function weeklySamples(from: string, to: string, max = 60): string[] {
  const out: string[] = [];
  for (let d = to; d >= from && out.length < max; d = addDays(d, -7)) out.unshift(d);
  return out;
}
