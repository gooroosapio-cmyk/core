/**
 * Laboratoire de corrélations (§12.1, T52) — calculs purs.
 * Exploratoire : aucun coefficient sous 30 paires (convention prudente, non preuve statistique) ni à variance nulle ;
 * les manquants ne sont jamais remplacés par zéro ; aucune causalité n'est déclarée.
 */
import { addDays, daysBetween } from './dates';

export const MIN_PAIRS = 30;
export interface DayPoint { date: string; value: number | null }
export interface Pair { date: string; x: number; y: number }

/** Apparie X(j) et Y(j + lag) : un décalage positif teste « X précède Y ». Un jour sans valeur ne donne pas de paire. */
export function pairUp(xs: DayPoint[], ys: DayPoint[], lag: number, from: string, to: string): Pair[] {
  const yBy = new Map(ys.filter((p) => p.value != null).map((p) => [p.date, p.value as number]));
  const out: Pair[] = [];
  for (const p of xs) {
    if (p.value == null || p.date < from || p.date > to) continue;
    const y = yBy.get(addDays(p.date, lag));
    if (y != null) out.push({ date: p.date, x: p.value, y });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const variance = (v: number[]) => { const m = mean(v); return v.reduce((a, b) => a + (b - m) ** 2, 0); };

export function pearson(x: number[], y: number[]): number | null {
  if (x.length < 2 || x.length !== y.length) return null;
  const vx = variance(x), vy = variance(y);
  if (vx === 0 || vy === 0) return null;
  const mx = mean(x), my = mean(y);
  let c = 0;
  for (let i = 0; i < x.length; i++) c += (x[i] - mx) * (y[i] - my);
  return c / Math.sqrt(vx * vy);
}

/** Rangs moyens (ex æquo partagés). */
export function ranks(v: number[]): number[] {
  const idx = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(v.length);
  for (let i = 0; i < idx.length;) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
    i = j + 1;
  }
  return r;
}
export const spearman = (x: number[], y: number[]) => pearson(ranks(x), ranks(y));

/** Valeurs extrêmes : hors [Q1 − 3·IQR, Q3 + 3·IQR] (signalées, jamais retirées). */
export function extremes(v: number[]): number {
  if (v.length < 4) return 0;
  const s = [...v].sort((a, b) => a - b);
  const q = (p: number) => s[Math.floor(p * (s.length - 1))];
  const iqr = q(0.75) - q(0.25);
  return v.filter((x) => x < q(0.25) - 3 * iqr || x > q(0.75) + 3 * iqr).length;
}

/** Autocorrélation d'ordre 1 sur des jours consécutifs. */
export function lag1(points: { date: string; v: number }[]): number | null {
  const by = new Map(points.map((p) => [p.date, p.v]));
  const a: number[] = [], b: number[] = [];
  for (const p of points) { const n = by.get(addDays(p.date, 1)); if (n != null) { a.push(p.v); b.push(n); } }
  return a.length >= 10 ? pearson(a, b) : null;
}

export type Method = 'pearson' | 'spearman';
export interface CorrResult {
  n: number; days: number; missingShare: number; method: Method; lag: number;
  coefficient: number | null; reason: string | null;
  warnings: string[]; trend: string | null; slope: number | null;
}

/** Analyse d'une paire de variables sur [from, to] avec décalage. */
export function analyse(xs: DayPoint[], ys: DayPoint[], opts: { from: string; to: string; lag: number; method: Method; comparisons?: number }): CorrResult & { pairs: Pair[] } {
  const pairs = pairUp(xs, ys, opts.lag, opts.from, opts.to);
  const days = daysBetween(opts.from, opts.to) + 1;
  const x = pairs.map((p) => p.x), y = pairs.map((p) => p.y);
  const warnings: string[] = [];
  let coefficient: number | null = null;
  let reason: string | null = null;
  if (pairs.length < MIN_PAIRS) reason = `${pairs.length} paire(s) : moins de ${MIN_PAIRS}, aucun coefficient publié (données et tendance descriptive seulement).`;
  else if (variance(x) === 0 || variance(y) === 0) reason = 'Variance nulle : l’une des variables ne varie pas, aucun coefficient.';
  else coefficient = Math.round((opts.method === 'pearson' ? pearson(x, y)! : spearman(x, y)!) * 100) / 100;
  // Tendance descriptive (pente des moindres carrés), toujours affichable dès 2 paires non constantes.
  let slope: number | null = null;
  if (pairs.length >= 2 && variance(x) > 0) {
    const mx = mean(x), my = mean(y);
    slope = Math.round((x.reduce((a, xi, i) => a + (xi - mx) * (y[i] - my), 0) / variance(x)) * 100) / 100;
  }
  const trend = slope == null ? null : slope > 0 ? 'Y tend à être plus élevé quand X est plus élevé (descriptif).' : slope < 0 ? 'Y tend à être plus bas quand X est plus élevé (descriptif).' : 'Aucune tendance descriptive.';
  if (pairs.length >= 10) {
    const t = pairs.map((p) => daysBetween(opts.from, p.date));
    const tx = pearson(t, x), ty = pearson(t, y);
    if ((tx != null && Math.abs(tx) >= 0.5) || (ty != null && Math.abs(ty) >= 0.5)) warnings.push('Tendance temporelle marquée : les deux séries peuvent évoluer ensemble avec le temps sans lien direct.');
    const ax = lag1(pairs.map((p) => ({ date: p.date, v: p.x }))), ay = lag1(pairs.map((p) => ({ date: p.date, v: p.y })));
    if ((ax != null && Math.abs(ax) >= 0.5) || (ay != null && Math.abs(ay) >= 0.5)) warnings.push('Autocorrélation : les jours consécutifs se ressemblent, les paires ne sont pas indépendantes.');
  }
  const ex = extremes(x) + extremes(y);
  if (ex) warnings.push(`${ex} valeur(s) extrême(s) présente(s) (non retirées).`);
  if ((opts.comparisons ?? 1) > 1) warnings.push(`Comparaisons multiples (${opts.comparisons}) : certaines associations apparaîtront par hasard.`);
  warnings.push('Biais de sélection possible (jours renseignés ≠ jours ordinaires) et variables confondantes non mesurées. Corrélation ≠ causalité.');
  return { pairs, n: pairs.length, days, missingShare: Math.round(((days - pairs.length) / days) * 100), method: opts.method, lag: opts.lag, coefficient, reason, warnings, trend, slope };
}

/** Lecture prudente d'un coefficient (aucune causalité, aucune prédiction). */
export function strength(r: number | null): string {
  if (r == null) return 'non calculé';
  const a = Math.abs(r);
  const s = a < 0.1 ? 'négligeable' : a < 0.3 ? 'faible' : a < 0.5 ? 'modérée' : 'forte';
  return `association ${s}${a >= 0.1 ? (r > 0 ? ' positive' : ' négative') : ''}`;
}
