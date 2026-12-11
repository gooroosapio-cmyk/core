/** Dates « journée » (AAAA-MM-JJ) calculées dans le fuseau configuré, jamais dans celui du navigateur par défaut. */

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function partsFmt(tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    fmtCache.set(tz, f);
  }
  return f;
}

function zoned(d: Date, tz: string) {
  const p: Record<string, string> = {};
  for (const x of partsFmt(tz).formatToParts(d)) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Journée locale d'un instant dans le fuseau donné. */
export function dayOf(instant: Date | string, tz: string): string {
  const z = zoned(typeof instant === 'string' ? new Date(instant) : instant, tz);
  return `${z.y}-${pad(z.m)}-${pad(z.d)}`;
}

export const today = (tz: string, now: Date = new Date()) => dayOf(now, tz);

/** Heure locale HH:MM d'un instant. */
export function timeOf(instant: Date | string, tz: string): string {
  const z = zoned(typeof instant === 'string' ? new Date(instant) : instant, tz);
  return `${pad(z.h)}:${pad(z.mi)}`;
}

/** Convertit une date + heure locales (fuseau tz) en instant ISO UTC. */
export function zonedToUtc(day: string, time: string, tz: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  // Décalage du fuseau à cet instant (deux passes pour les changements d'heure).
  let ts = guess;
  for (let i = 0; i < 2; i++) {
    const z = zoned(new Date(ts), tz);
    const asUtc = Date.UTC(z.y, z.m - 1, z.d, z.h, z.mi, z.s);
    ts = guess - (asUtc - ts);
  }
  return new Date(ts).toISOString();
}

/** Arithmétique sur des journées calendaires (indépendante du fuseau). */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

/** 0 = dimanche … 6 = samedi. */
export function weekday(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function daysBetween(a: string, b: string): number {
  const pa = a.split('-').map(Number), pb = b.split('-').map(Number);
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}

/** Lundi suivant (« la semaine prochaine », comme Microsoft To Do). */
export function nextMonday(day: string): string {
  const wd = weekday(day);
  return addDays(day, ((8 - wd) % 7) || 7);
}

const LONG = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const SHORT = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

const asUtcDate = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };

export const longDay = (day: string) => { const s = LONG.format(asUtcDate(day)); return s.charAt(0).toUpperCase() + s.slice(1); };

/** Libellé relatif d'une journée : Aujourd'hui, Demain, Hier ou date courte. */
export function relDay(day: string, ref: string): string {
  const n = daysBetween(ref, day);
  if (n === 0) return "Aujourd'hui";
  if (n === 1) return 'Demain';
  if (n === -1) return 'Hier';
  return SHORT.format(asUtcDate(day));
}

export function fmtInstant(iso: string, tz: string, ref: string): string {
  return `${relDay(dayOf(iso, tz), ref)} à ${timeOf(iso, tz).replace(':', ' h ')}`;
}

export type Period = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later';
export function periodOf(due: string, ref: string): Period {
  const n = daysBetween(ref, due);
  if (n < 0) return 'overdue';
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n <= 7) return 'week';
  return 'later';
}
export const PERIOD_LABEL: Record<Period, string> = {
  overdue: 'En retard', today: "Aujourd'hui", tomorrow: 'Demain', week: 'Sept prochains jours', later: 'Ultérieurement',
};
