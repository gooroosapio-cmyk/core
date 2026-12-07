import { naturalId, type Repo } from '../db/repo';
import type { Data, LocalObject } from './types';
import { addDays } from '../domain/dates';
import {
  dropoutDays, rates, slotState, slotsInRange, streak, isRestDay, inPause,
  type Levels, type OccStatus, type QuotaEvent, type RoutineRule, type Slot, type SlotState, type Version,
} from '../domain/rhythm';

export function toRule(o: LocalObject): RoutineRule {
  const d = o.data;
  const versions = (Array.isArray(d.versions) ? (d.versions as unknown as Version[]) : []).slice().sort((a, b) => (a.from < b.from ? -1 : 1));
  const l = (d.levels ?? {}) as Partial<Levels>;
  return {
    id: o.id, start: String(d.start ?? versions[0]?.from ?? o.createdAt.slice(0, 10)), end: (d.end as string) ?? null, versions,
    levels: { binary: l.binary !== false, unit: l.unit ?? null, min: l.min ?? null, std: l.std ?? null, adv: l.adv ?? null },
    countsMinimal: d.countsMinimal === true, pauses: Array.isArray(d.pauses) ? (d.pauses as { from: string; to: string | null }[]) : [],
    status: String(d.status ?? 'draft'), essential: d.essential !== false,
  };
}

export const occKey = (routineId: string, slotKey: string) => `occ:${routineId}:${slotKey}`;

/**
 * Enregistre (ou corrige) une occurrence : objet unique par clé métier → une seule validation active,
 * même validée sur deux appareils (T42). Une correction exige un motif et reste dans l'historique (T22).
 */
export async function recordOccurrence(repo: Repo, routine: LocalObject, slot: Slot, input: { status: OccStatus; quantity?: number | null; note?: string | null; motive?: string | null }) {
  const key = occKey(routine.id, slot.key);
  const id = naturalId(repo.ownerId, 'occurrence', key);
  const existing = await repo.get(id);
  const patch: Data = { routineId: routine.id, slotKey: slot.key, date: slot.date, slot: slot.slot, week: slot.week, status: input.status, quantity: input.quantity ?? null, note: input.note ?? null, recordedAt: new Date().toISOString() };
  if (existing && !existing.deleted && existing.data.status) {
    if (!input.motive?.trim()) throw new Error('Indique le motif de la correction.');
    await repo.updateWithHistory(id, patch, `Correction : ${String(existing.data.status)} → ${input.status} (${input.motive.trim()})`);
    return id;
  }
  return repo.upsertNatural('occurrence', key, { ...patch, history: [] });
}

/** Événement de quota hebdomadaire (RC05) : un objet par séance, la semaine est évaluée à partir de ces événements. */
export async function logQuotaEvent(repo: Repo, routine: LocalObject, week: Slot, date: string, existing: QuotaEvent[], distinctDays: boolean) {
  if (date < week.date || date > week.end) throw new Error('La date doit appartenir à la semaine.');
  const sameDay = existing.filter((e) => e.date === date).length;
  if (distinctDays && sameDay > 0) throw new Error('Une séance est déjà enregistrée ce jour (jours distincts exigés).');
  const n = sameDay + 1;
  return repo.upsertNatural('occurrence', occKey(routine.id, `${week.key}:E:${date}#${n}`), { routineId: routine.id, slotKey: `${week.key}:E:${date}#${n}`, date, event: true, weekKey: week.key, status: 'done', trashedAt: null, recordedAt: new Date().toISOString() });
}

export interface RoutineView {
  o: LocalObject;
  rule: RoutineRule;
  slots: { slot: Slot; state: SlotState; rec: LocalObject | null }[];
  events: (QuotaEvent & { id: string })[];
  streak: ReturnType<typeof streak>;
  rates: ReturnType<typeof rates>;
}

/** Évalue toutes les routines (hors brouillons et archives) jusqu'à `until` (inclus). */
export function evaluate(routines: LocalObject[], occurrences: LocalObject[], today: string, until: string): RoutineView[] {
  return routines.filter((o) => !['draft', 'archived'].includes(String(o.data.status))).map((o) => {
    const rule = toRule(o);
    const mine = occurrences.filter((x) => x.data.routineId === o.id);
    const events = mine.filter((x) => x.data.event === true && x.data.status !== 'cancelled' && !x.data.trashedAt).map((x) => ({ id: x.id, date: String(x.data.date), slotKey: String(x.data.slotKey) }));
    const bySlot = new Map(mine.filter((x) => !x.data.event).map((x) => [String(x.data.slotKey), x]));
    const slots = slotsInRange(rule, rule.start, until).map((slot) => {
      const rec = bySlot.get(slot.key) ?? null;
      return { slot, rec, state: slotState(rule, slot, (rec?.data.status as OccStatus) ?? null, today, events) };
    });
    const past = slots.filter((s) => s.slot.date <= today).map((s) => s.state);
    return { o, rule, slots, events, streak: streak(past, rule.countsMinimal), rates: rates(past, rule.countsMinimal) };
  });
}

/** Jours de décrochage sur les engagements essentiels quotidiens (hors quotas). */
export function dropout(views: RoutineView[], today: string): number {
  const ess = views.filter((v) => v.rule.essential && v.o.data.status === 'active');
  const days: { date: string; states: SlotState[] }[] = [];
  for (let i = 1; i <= 30; i++) {
    const d = addDays(today, -i);
    const states = ess.flatMap((v) => v.slots.filter((s) => !s.slot.week && s.slot.date === d).map((s) => s.state));
    days.push({ date: d, states });
  }
  return dropoutDays(days);
}

export { isRestDay, inPause };
