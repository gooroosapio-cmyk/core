// Copie générée de src/domain/rhythm.ts par scripts/sync-edge.sh — ne pas modifier ici.
import { addDays, daysBetween } from './dates.ts';

/** Catalogue de récurrences (§8.2). RC11/RC12 relèvent d'autres moteurs (CORTEX). */
export type Cadence =
  | { kind: 'daily' }
  | { kind: 'weekdays'; days: number[] }               // 1 = lundi … 7 = dimanche
  | { kind: 'multi'; perDay: number }
  | { kind: 'quota'; perWeek: number; distinctDays: boolean }
  | { kind: 'weekly'; day: number }
  | { kind: 'monthly'; day: number; overflow: 'last' | 'skip' }
  | { kind: 'yearly'; month: number; day: number; overflow: 'last' | 'skip' }
  | { kind: 'every'; n: number; unit: 'day' | 'week'; anchor: string }
  | { kind: 'once'; date: string }
  | { kind: 'conditional' };

export const CADENCE_LABEL: Record<Cadence['kind'], string> = {
  daily: 'Chaque jour', weekdays: 'Certains jours de la semaine', multi: 'Plusieurs fois par jour', quota: 'Quota par semaine',
  weekly: 'Une fois par semaine', monthly: 'Chaque mois', yearly: 'Chaque année', every: 'Tous les N jours / semaines',
  once: 'Une seule fois', conditional: 'Conditionnelle (déclenchement manuel)',
};
export const WEEKDAYS = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];

export interface Version { from: string; cadence: Cadence }
export interface Levels { binary: boolean; unit: string | null; min: number | null; std: number | null; adv: number | null }

export interface RoutineRule {
  id: string;
  start: string;
  end: string | null;                 // inclusive
  versions: Version[];                // triées par `from`
  levels: Levels;
  countsMinimal: boolean;             // la version minimale compte dans la série
  pauses: { from: string; to: string | null }[];
  status: string;                     // draft | active | paused | ended | archived
  essential: boolean;
}

export type OccStatus = 'standard' | 'advanced' | 'minimal' | 'done' | 'partial' | 'rest' | 'protected' | 'missed' | 'cancelled';
export type SlotState = OccStatus | 'upcoming' | 'due' | 'unknown' | 'paused';

export const STATE_LABEL: Record<SlotState, string> = {
  standard: 'Standard', advanced: 'Avancé', minimal: 'Minimum', done: 'Fait', partial: 'Partiel', rest: 'Repos', protected: 'Protégé',
  missed: 'Manqué', cancelled: 'Annulé', upcoming: 'À venir', due: 'Dû', unknown: 'Inconnu', paused: 'En pause',
};
export const STATE_SYMBOL: Record<SlotState, string> = {
  standard: '●', advanced: '★', minimal: '◐', done: '●', partial: '◔', rest: '–', protected: '◇', missed: '✕', cancelled: '⊘', upcoming: '·', due: '○', unknown: '?', paused: '‖',
};

export interface Slot {
  key: string;        // clé métier stable : version + période + créneau
  date: string;       // jour (ou lundi de la semaine pour un quota)
  end: string;        // dernier jour de la fenêtre
  slot: number;
  week: boolean;
}

/** Lundi de la semaine (semaines lundi–dimanche). */
export function weekStart(d: string): string { return addDays(d, -(isoDay(d) - 1)); }
export function isoDay(d: string): number { const n = new Date(`${d}T00:00:00Z`).getUTCDay(); return n === 0 ? 7 : n; }
const lastDayOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function versionAt(r: RoutineRule, d: string): { v: Version; idx: number } | null {
  let found: { v: Version; idx: number } | null = null;
  r.versions.forEach((v, idx) => { if (v.from <= d) found = { v, idx }; });
  return found;
}

/** Le jour `d` porte-t-il une occurrence selon la cadence (hors quota) ? Retourne le nombre de créneaux. */
export function slotsOnDay(c: Cadence, d: string): number {
  const [y, m, day] = d.split('-').map(Number);
  switch (c.kind) {
    case 'daily': return 1;
    case 'weekdays': return c.days.includes(isoDay(d)) ? 1 : 0;
    case 'multi': return Math.max(1, c.perDay);
    case 'weekly': return isoDay(d) === c.day ? 1 : 0;
    case 'monthly': {
      const last = lastDayOfMonth(y, m);
      if (c.day <= last) return day === c.day ? 1 : 0;
      return c.overflow === 'last' && day === last ? 1 : 0;
    }
    case 'yearly': {
      if (m !== c.month) return 0;
      const last = lastDayOfMonth(y, m);
      if (c.day <= last) return day === c.day ? 1 : 0;
      return c.overflow === 'last' && day === last ? 1 : 0;
    }
    case 'every': {
      const step = c.n * (c.unit === 'week' ? 7 : 1);
      const k = daysBetween(c.anchor, d);
      return step > 0 && k >= 0 && k % step === 0 ? 1 : 0;
    }
    case 'once': return d === c.date ? 1 : 0;
    case 'quota': case 'conditional': return 0;
  }
}

/**
 * Occurrences d'une routine sur [from, to], calculées de façon identique quelle que soit la fréquence d'ouverture
 * (T13) : rien n'est généré en base, l'identité est la clé métier.
 */
export function slotsInRange(r: RoutineRule, from: string, to: string): Slot[] {
  const out: Slot[] = [];
  const a = from > r.start ? from : r.start;
  const b = r.end && r.end < to ? r.end : to;
  if (a > b) return out;
  const seenWeeks = new Set<string>();
  for (let d = a; d <= b; d = addDays(d, 1)) {
    const vv = versionAt(r, d);
    if (!vv) continue;
    const c = vv.v.cadence;
    if (c.kind === 'quota') {
      const w = weekStart(d);
      if (seenWeeks.has(w)) continue;
      seenWeeks.add(w);
      const wv = versionAt(r, w) ?? vv;
      out.push({ key: `v${wv.idx}|W:${w}`, date: w, end: addDays(w, 6), slot: 1, week: true });
      continue;
    }
    const n = slotsOnDay(c, d);
    for (let s = 1; s <= n; s++) out.push({ key: `v${vv.idx}|D:${d}#${s}`, date: d, end: d, slot: s, week: false });
  }
  return out;
}

/** Jours sans engagement selon la cadence (repos planifié), pour l'affichage. */
export function isRestDay(r: RoutineRule, d: string): boolean {
  if (d < r.start || (r.end && d > r.end)) return false;
  const vv = versionAt(r, d);
  if (!vv) return false;
  const c = vv.v.cadence;
  if (c.kind === 'quota' || c.kind === 'conditional') return false;
  return slotsOnDay(c, d) === 0;
}

export const inPause = (r: RoutineRule, d: string) => r.pauses.some((p) => p.from <= d && (p.to == null || d <= p.to));

/** Niveau atteint pour une quantité (§8.1) ; binaire = fait/non fait. */
export function levelFor(l: Levels, qty: number | null): OccStatus | null {
  if (l.binary) return qty != null && qty > 0 ? 'done' : null;
  if (qty == null) return null;
  if (l.adv != null && qty >= l.adv) return 'advanced';
  if (l.std != null && qty >= l.std) return 'standard';
  if (l.min != null && qty >= l.min) return 'minimal';
  return qty > 0 ? 'partial' : null;
}

export interface QuotaEvent { date: string; slotKey: string }

/** État d'une occurrence : enregistrement explicite, sinon dérivé (à venir, dû, inconnu — jamais zéro ni réussite). */
export function slotState(r: RoutineRule, s: Slot, recorded: OccStatus | null, today: string, quotaEvents: QuotaEvent[] = []): SlotState {
  if (inPause(r, s.date) || (s.week && inPause(r, s.end))) return 'paused';
  if (s.week) {
    const vv = versionAt(r, s.date);
    const c = vv?.v.cadence;
    if (recorded && ['protected', 'missed', 'cancelled'].includes(recorded)) return recorded;
    if (c?.kind === 'quota') {
      const evs = quotaEvents.filter((e) => e.date >= s.date && e.date <= s.end);
      const count = c.distinctDays ? new Set(evs.map((e) => e.date)).size : evs.length;
      if (count >= c.perWeek) return 'standard';
    }
    if (s.date > today) return 'upcoming';
    if (s.end >= today) return 'due';
    return 'unknown';
  }
  if (recorded && recorded !== 'partial') return recorded;
  if (s.date > today) return 'upcoming';
  if (s.date === today) return 'due';
  return 'unknown';
}

export const isSuccessState = (s: SlotState, countsMinimal: boolean) => s === 'standard' || s === 'advanced' || s === 'done' || (countsMinimal && s === 'minimal');

export interface Streak { current: number; best: number; unconfirmed: boolean; protections: number }

/**
 * Série dérivée de l'historique (§8.4, T14/T20/T21) : repos et pauses sautés, protection = continuité sans incrément,
 * inconnu = série non confirmée, manqué = rupture ; dû/à venir ne cassent rien.
 */
export function streak(states: SlotState[], countsMinimal: boolean): Streak {
  let run = 0; let best = 0; let unconfirmed = false; let protections = 0;
  for (const s of states) {
    if (isSuccessState(s, countsMinimal)) run++;
    else if (s === 'protected') protections++;
    else if (s === 'minimal') { /* minimum non compté : continuité sans incrément */ }
    else if (s === 'missed') { if (!unconfirmed) best = Math.max(best, run); run = 0; unconfirmed = false; }
    else if (s === 'unknown') { if (!unconfirmed) best = Math.max(best, run); unconfirmed = true; }
  }
  if (!unconfirmed) best = Math.max(best, run);
  return { current: run, best, unconfirmed, protections };
}

export interface Rates { real: number | null; standard: number | null; knownOnly: number | null; unknownShare: number | null; protections: number; denominator: number }

/** Taux de réalisation réelle (§8.4) : dénominateur = échues éligibles, y compris manquées, protégées et inconnues. */
export function rates(states: SlotState[], countsMinimal: boolean): Rates {
  const closed = states.filter((s) => !['rest', 'paused', 'cancelled', 'upcoming', 'due'].includes(s));
  const d = closed.length;
  const std = closed.filter((s) => s === 'standard' || s === 'advanced' || s === 'done').length;
  const real = closed.filter((s) => isSuccessState(s, countsMinimal)).length;
  const unknown = closed.filter((s) => s === 'unknown').length;
  const pct = (n: number, den: number) => (den === 0 ? null : Math.round((n / den) * 1000) / 10);
  return { real: pct(real, d), standard: pct(std, d), knownOnly: pct(real, d - unknown), unknownShare: pct(unknown, d), protections: closed.filter((s) => s === 'protected').length, denominator: d };
}

/**
 * Décrochage (§8.5, T35) : jours éligibles consécutifs, jusqu'à hier, où aucun engagement essentiel
 * n'est accompli ni protégé (manqué ou inconnu). Rien n'est effacé.
 */
export function dropoutDays(days: { date: string; states: SlotState[] }[]): number {
  let n = 0;
  for (const day of [...days].sort((a, b) => (a.date < b.date ? 1 : -1))) {
    const eligible = day.states.filter((s) => !['rest', 'paused', 'cancelled', 'upcoming', 'due'].includes(s));
    if (eligible.length === 0) continue;
    const kept = eligible.some((s) => isSuccessState(s, true) || s === 'protected');
    if (kept) break;
    n++;
  }
  return n;
}

/** Validation d'une nouvelle version de cadence : effective dans le futur uniquement (T18). */
export function canAddVersion(r: RoutineRule, from: string, today: string): string | null {
  if (from <= today) return 'La nouvelle règle doit commencer demain ou plus tard : les occurrences passées et du jour restent inchangées.';
  if (r.versions.some((v) => v.from >= from)) return 'Une règle commence déjà à cette date ou après.';
  return null;
}

/** Une routine sans règle d'accomplissement ne peut pas devenir active (§8.1). */
export function activationBlockers(title: string, l: Levels, v: Version | null): string[] {
  const out: string[] = [];
  if (!title.trim()) out.push('Titre');
  if (!v) out.push('Cadence');
  if (!l.binary && l.std == null) out.push('Règle d’accomplissement (oui/non, ou seuil standard)');
  if (!l.binary && l.min != null && l.std != null && l.min > l.std) out.push('Le minimum doit être inférieur au standard');
  if (!l.binary && l.adv != null && l.std != null && l.adv < l.std) out.push('L’avancé doit être supérieur au standard');
  return out;
}

/** Règle de routine à partir des données stockées (partagé avec la fonction serveur des rappels). */
export function ruleFromData(id: string, d: Record<string, unknown>, createdAt: string): RoutineRule {
  const versions = (Array.isArray(d.versions) ? (d.versions as Version[]) : []).slice().sort((a, b) => (a.from < b.from ? -1 : 1));
  const l = (d.levels ?? {}) as Partial<Levels>;
  return {
    id, start: String(d.start ?? versions[0]?.from ?? createdAt.slice(0, 10)), end: (d.end as string) ?? null, versions,
    levels: { binary: l.binary !== false, unit: l.unit ?? null, min: l.min ?? null, std: l.std ?? null, adv: l.adv ?? null },
    countsMinimal: d.countsMinimal === true, pauses: Array.isArray(d.pauses) ? (d.pauses as { from: string; to: string | null }[]) : [],
    status: String(d.status ?? 'draft'), essential: d.essential !== false,
  };
}
