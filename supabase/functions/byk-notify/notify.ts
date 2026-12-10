// Copie générée de src/domain/notify.ts par scripts/sync-edge.sh — ne pas modifier ici.
import { addDays, localDate } from './dates.ts';
import { adaptiveRuleOf, schedule, type RecallResult, type ReviewLog } from './revision.ts';
import { dropoutDays, ruleFromData, slotState, slotsInRange, type OccStatus, type SlotState } from './rhythm.ts';

/**
 * Planificateur des relances (§8.6) — pur, partagé entre l'application (aperçu) et la fonction serveur.
 * Aucun contenu personnel dans le message : la notification invite à ouvrir l'application.
 */
export interface NotifyPrefs {
  routines: boolean; reviews: boolean; decisions: boolean; endOfDay: boolean; recovery: boolean;
  morningTime: string; endOfDayTime: string; quietFrom: string; quietTo: string; dailyCap: number;
}
export const DEFAULT_PREFS: NotifyPrefs = { routines: true, reviews: false, decisions: false, endOfDay: false, recovery: false, morningTime: '09:00', endOfDayTime: '20:00', quietFrom: '22:00', quietTo: '07:00', dailyCap: 2 };
export interface Obj { id: string; type: string; data: Record<string, unknown>; createdAt: string }
export interface Planned { key: string; category: string; title: string; body: string; url: string; ordinary: boolean }

const WINDOW_MIN = 30;
export const parseTime = (s: unknown): number | null => {
  const m = typeof s === 'string' ? s.trim().match(/^(\d{1,2})\s*(?:h|:)\s*(\d{2})?$/i) : null;
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2] ?? 0);
  return h < 24 && mi < 60 ? h * 60 + mi : null;
};
const minutesOf = (now: Date, tz: string) => {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  return Number(p.find((x) => x.type === 'hour')!.value) * 60 + Number(p.find((x) => x.type === 'minute')!.value);
};
export function inQuiet(min: number, from: number | null, to: number | null): boolean {
  if (from == null || to == null || from === to) return false;
  return from < to ? min >= from && min < to : min >= from || min < to;
}
const inWindow = (min: number, at: number | null) => at != null && min >= at && min < at + WINDOW_MIN;

export function prefsFrom(objs: Obj[]): NotifyPrefs {
  const p = objs.find((o) => o.type === 'notification_pref' && !o.data.trashedAt)?.data ?? {};
  return { ...DEFAULT_PREFS, ...Object.fromEntries(Object.entries(p).filter(([k]) => k in DEFAULT_PREFS)) } as NotifyPrefs;
}

export function plan(objs: Obj[], now: Date, sent: Set<string>, ordinarySentToday: number, tz = 'Africa/Abidjan'): Planned[] {
  const prefs = prefsFrom(objs);
  const today = localDate(now, tz);
  const min = minutesOf(now, tz);
  if (inQuiet(min, parseTime(prefs.quietFrom), parseTime(prefs.quietTo))) return [];
  const live = objs.filter((o) => !o.data.trashedAt);
  const occ = live.filter((o) => o.type === 'occurrence' && !o.data.event);
  const routines = live.filter((o) => o.type === 'routine' && o.data.status === 'active');
  const todayStates = routines.map((r) => {
    const rule = ruleFromData(r.id, r.data, r.createdAt);
    const slots = slotsInRange(rule, today, today).filter((s) => !s.week);
    const states = slots.map((s) => slotState(rule, s, (occ.find((o) => o.data.routineId === r.id && o.data.slotKey === s.key)?.data.status as OccStatus) ?? null, today));
    return { r, rule, states };
  });
  const out: Planned[] = [];
  const add = (p: Planned) => { if (!sent.has(p.key)) out.push(p); };

  if (prefs.routines) for (const { r, states } of todayStates) {
    if (states.some((s) => s === 'due') && inWindow(min, parseTime(r.data.reminder))) add({ key: `rly01:${r.id}:${today}`, category: 'routines', title: 'Routine prévue', body: 'Une routine est à faire maintenant. Ouvre PULSE pour la valider.', url: '/pulse', ordinary: false });
  }
  const morning = inWindow(min, parseTime(prefs.morningTime));
  if (prefs.reviews && morning) {
    const logs = live.filter((o) => o.type === 'review_log').map((o): ReviewLog => ({ id: o.id, conceptId: String(o.data.conceptId), date: String(o.data.date), offset: (o.data.offset as number | null) ?? null, caughtUp: Array.isArray(o.data.caughtUp) ? (o.data.caughtUp as number[]) : [], consolidation: o.data.consolidation === true, result: o.data.result as RecallResult, helpUsed: o.data.helpUsed === true, createdAt: o.createdAt }));
    const rule = adaptiveRuleOf(live.find((o) => o.type === 'setting' && typeof o.data.adaptive === 'boolean' && typeof o.data.since === 'string')?.data);
    const due = live.filter((o) => o.type === 'knowledge' && o.data.status === 'active').filter((c) => schedule((c.data.j0 as string) ?? null, logs.filter((l) => l.conceptId === c.id), today, true, rule)?.due).length;
    if (due > 0) add({ key: `rly03:${today}`, category: 'reviews', title: 'Révisions dues', body: `${due} révision(s) à faire aujourd'hui dans CORTEX.`, url: '/cortex/rappel', ordinary: true });
  }
  if (prefs.decisions && morning) {
    const n = live.filter((o) => o.type === 'decision' && o.data.status === 'decided' && typeof o.data.reviewDate === 'string' && (o.data.reviewDate as string) <= today).length;
    if (n > 0) add({ key: `rly09:${today}`, category: 'decisions', title: 'Décision à réexaminer', body: `${n} décision(s) arrivent à leur date de réexamen.`, url: '/forge?onglet=decisions', ordinary: true });
  }
  if (prefs.recovery && morning) {
    const days: { date: string; states: SlotState[] }[] = [];
    for (let i = 1; i <= 30; i++) {
      const d = addDays(today, -i);
      const states = todayStates.filter((t) => t.rule.essential).flatMap(({ r, rule }) => slotsInRange(rule, d, d).filter((s) => !s.week).map((s) => slotState(rule, s, (occ.find((o) => o.data.routineId === r.id && o.data.slotKey === s.key)?.data.status as OccStatus) ?? null, today)));
      if (states.length) days.push({ date: d, states });
    }
    if (dropoutDays(days) >= 2) add({ key: `rly05:${today}`, category: 'recovery', title: 'Petit point', body: 'Quelques jours sans engagement renseigné. Un bilan court t’attend, sans pression.', url: '/pulse', ordinary: true });
  }
  if (prefs.endOfDay && inWindow(min, parseTime(prefs.endOfDayTime)) && todayStates.some((t) => t.states.includes('due')))
    add({ key: `rly04:${today}`, category: 'endOfDay', title: 'Fin de journée', body: 'Des engagements du jour restent à renseigner.', url: '/pulse', ordinary: true });

  let room = Math.max(0, prefs.dailyCap - ordinarySentToday);
  return out.filter((p) => !p.ordinary || room-- > 0);
}
