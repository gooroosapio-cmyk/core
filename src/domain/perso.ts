import type { Metric, MetricKey } from '../data/types';
import { addDays } from './dates';

export interface MetricDef { key: MetricKey; label: string; unit: string; money?: boolean; period: string; min: number; max: number; step: number; icon: string }

/** Données de base saisies (horodatées). Les montants portent leur devise. */
export const METRICS: MetricDef[] = [
  { key: 'weight', label: 'Poids', unit: 'kg', period: '', min: 20, max: 400, step: 0.1, icon: '⚖️' },
  { key: 'height', label: 'Taille', unit: 'cm', period: '', min: 50, max: 260, step: 0.5, icon: '📏' },
  { key: 'sleep', label: 'Sommeil', unit: 'h', period: 'par nuit', min: 0, max: 24, step: 0.25, icon: '🌙' },
  { key: 'expenses', label: 'Dépenses', unit: '', money: true, period: 'par mois', min: 0, max: 1e12, step: 1, icon: '💸' },
  { key: 'income', label: 'Revenus', unit: '', money: true, period: 'par mois', min: 0, max: 1e12, step: 1, icon: '💼' },
  { key: 'activity', label: 'Activité physique', unit: 'min', period: 'par semaine', min: 0, max: 5000, step: 5, icon: '🏃' },
];
export const METRIC: Record<MetricKey, MetricDef> = Object.fromEntries(METRICS.map((m) => [m.key, m])) as Record<MetricKey, MetricDef>;

/** Les 6 KPI suivis : poids, IMC (poids + taille), sommeil moyen, dépenses mensuelles, taux d'épargne (revenus − dépenses), activité. */
export type KpiKey = 'weight' | 'bmi' | 'sleep' | 'expenses' | 'savings' | 'activity';
export const KPI_LABEL: Record<KpiKey, string> = {
  weight: 'Poids', bmi: 'IMC', sleep: 'Sommeil moyen', expenses: 'Dépenses mensuelles', savings: 'Taux d’épargne', activity: 'Activité physique',
};

export function validateMetric(key: MetricKey, value: number): string | null {
  const d = METRIC[key];
  if (!Number.isFinite(value)) return 'Saisis un nombre.';
  if (value < d.min || value > d.max) return `${d.label} : valeur attendue entre ${d.min} et ${d.max}${d.unit ? ' ' + d.unit : ''}.`;
  return null;
}

export const seriesOf = (ms: Metric[], key: MetricKey) => ms.filter((m) => m.key === key).sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));
export const latestOf = (ms: Metric[], key: MetricKey): Metric | null => { const s = seriesOf(ms, key); return s[s.length - 1] ?? null; };

export const bmi = (kg: number, cm: number) => (cm > 0 ? kg / ((cm / 100) ** 2) : NaN);
/** Repère de l'OMS pour l'adulte (indication, pas un avis médical). */
export function bmiBand(v: number): string {
  if (!Number.isFinite(v)) return '';
  if (v < 18.5) return 'Insuffisance pondérale (repère OMS)';
  if (v < 25) return 'Corpulence normale (repère OMS)';
  if (v < 30) return 'Surpoids (repère OMS)';
  return 'Obésité (repère OMS)';
}

export interface Point { date: string; value: number; note?: string }

/** IMC à chaque pesée, avec la taille connue à cette date (ou la première taille saisie). */
export function bmiSeries(ms: Metric[]): Point[] {
  const hs = seriesOf(ms, 'height');
  if (!hs.length) return [];
  return seriesOf(ms, 'weight').map((w) => {
    const h = [...hs].reverse().find((x) => x.date <= w.date) ?? hs[0];
    return { date: w.date, value: Math.round(bmi(w.value, h.value) * 10) / 10 };
  });
}

/** Dernière valeur de chaque mois (AAAA-MM) pour une donnée mensuelle, par devise. */
export function monthly(ms: Metric[], key: MetricKey): Map<string, Metric> {
  const out = new Map<string, Metric>();
  for (const m of seriesOf(ms, key)) out.set(m.date.slice(0, 7), m);
  return out;
}

/**
 * Taux d'épargne par mois = (revenus − dépenses) / revenus. Calculé seulement si les deux montants du mois
 * sont dans la même devise (jamais d'addition entre devises) et si les revenus sont positifs.
 */
export function savingsSeries(ms: Metric[]): { points: Point[]; skipped: string[] } {
  const inc = monthly(ms, 'income'), exp = monthly(ms, 'expenses');
  const points: Point[] = [], skipped: string[] = [];
  for (const [month, i] of [...inc].sort(([a], [b]) => a.localeCompare(b))) {
    const e = exp.get(month);
    if (!e) continue;
    if (e.unit !== i.unit) { skipped.push(month); continue; }
    if (i.value <= 0) continue;
    points.push({ date: `${month}-01`, value: Math.round(((i.value - e.value) / i.value) * 1000) / 10 });
  }
  return { points, skipped };
}

/** Moyenne des valeurs saisies sur les `days` derniers jours (sommeil moyen sur 7 jours). */
export function recentAverage(ms: Metric[], key: MetricKey, today: string, days = 7): { value: number; n: number } | null {
  const from = addDays(today, -(days - 1));
  const vs = seriesOf(ms, key).filter((m) => m.date >= from && m.date <= today).map((m) => m.value);
  if (!vs.length) return null;
  return { value: Math.round((vs.reduce((a, b) => a + b, 0) / vs.length) * 100) / 100, n: vs.length };
}

export interface KpiValue { key: KpiKey; value: number | null; unit: string; sub: string; delta: number | null; points: Point[] }

const last2 = (p: Point[]) => (p.length >= 2 ? Math.round((p[p.length - 1].value - p[p.length - 2].value) * 100) / 100 : null);
const pts = (ms: Metric[], key: MetricKey): Point[] => seriesOf(ms, key).map((m) => ({ date: m.date, value: m.value, note: m.note }));

/** Calcule les 6 KPI à partir des données horodatées (utilisables ailleurs : IMC, taux d'épargne, moyennes). */
export function kpis(ms: Metric[], today: string): KpiValue[] {
  const w = pts(ms, 'weight'), b = bmiSeries(ms), s = pts(ms, 'sleep'), e = pts(ms, 'expenses'), a = pts(ms, 'activity');
  const sv = savingsSeries(ms);
  const avg = recentAverage(ms, 'sleep', today);
  const lastExp = latestOf(ms, 'expenses');
  const lastH = latestOf(ms, 'height');
  return [
    { key: 'weight', value: w.at(-1)?.value ?? null, unit: 'kg', sub: w.length ? `${w.length} pesée${w.length > 1 ? 's' : ''}` : 'Aucune pesée', delta: last2(w), points: w },
    { key: 'bmi', value: b.at(-1)?.value ?? null, unit: '', sub: b.length ? bmiBand(b.at(-1)!.value) : lastH ? 'Saisis un poids' : 'Saisis ta taille et ton poids', delta: last2(b), points: b },
    { key: 'sleep', value: avg?.value ?? s.at(-1)?.value ?? null, unit: 'h', sub: avg ? `moyenne de ${avg.n} nuit${avg.n > 1 ? 's' : ''} sur 7 jours` : s.length ? 'dernière nuit saisie' : 'Aucune nuit saisie', delta: last2(s), points: s },
    { key: 'expenses', value: lastExp?.value ?? null, unit: lastExp?.unit ?? '', sub: lastExp ? `mois de ${new Date(lastExp.date + 'T12:00:00Z').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })}` : 'Aucun mois saisi', delta: last2(e), points: e },
    { key: 'savings', value: sv.points.at(-1)?.value ?? null, unit: '%', sub: sv.points.length ? 'revenus − dépenses, même mois' : sv.skipped.length ? 'devises différentes : non calculé' : 'Saisis revenus et dépenses du même mois', delta: last2(sv.points), points: sv.points },
    { key: 'activity', value: a.at(-1)?.value ?? null, unit: 'min', sub: a.length ? 'par semaine' : 'Aucune semaine saisie', delta: last2(a), points: a },
  ];
}
