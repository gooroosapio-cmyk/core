import type { DayEntry, Knowledge, Settings, Task } from '../data/types';
import { isDue } from './review';
import { arbitrationDue, isOpen } from './views';

export type NotifKind = 'reminder' | 'due' | 'overdue' | 'arbitration' | 'review';
export interface Notif { id: string; kind: NotifKind; taskId?: string; date?: string; title: string; detail: string; at: string }

/**
 * Notifications internes calculées (aucune donnée n'est envoyée hors de l'appareil).
 * L'identifiant intègre l'instant ou la journée concernés : une notification lue
 * ne revient pas, mais un nouveau rappel ou un nouveau jour en recrée une.
 */
export function computeNotifications(
  tasks: Task[], days: DayEntry[], closedDates: Set<string>, settings: Settings,
  now: Date, today: string, nowTime: string, knowledge: Knowledge[] = [],
): Notif[] {
  const out: Notif[] = [];
  const nowIso = now.toISOString();
  for (const t of tasks) {
    if (!isOpen(t)) continue;
    if (settings.notify.reminders && t.reminderAt && t.reminderAt <= nowIso) {
      out.push({ id: `r:${t.id}:${t.reminderAt}`, kind: 'reminder', taskId: t.id, title: t.title, detail: 'Rappel', at: t.reminderAt });
    }
    if (settings.notify.due && t.dueDate && t.dueDate <= today) {
      const late = t.dueDate < today;
      out.push({ id: `${late ? 'o' : 'd'}:${t.id}:${today}`, kind: late ? 'overdue' : 'due', taskId: t.id, title: t.title, detail: late ? 'Échéance dépassée' : "Échéance aujourd'hui", at: `${today}T00:00` });
    }
  }
  if (settings.notify.arbitration) {
    const a = arbitrationDue(tasks, days, closedDates, today, nowTime, settings.arbitrationTime);
    if (a) out.push({ id: `a:${a.date}`, kind: 'arbitration', date: a.date, title: 'Arbitrage du soir', detail: `${a.count} tâche${a.count > 1 ? 's' : ''} à décider`, at: `${a.date}T${settings.arbitrationTime}` });
  }
  if (settings.notify.reviews) {
    const n = knowledge.filter((k) => !k.archived && isDue(k.review, today)).length;
    if (n) out.push({ id: `v:${today}`, kind: 'review', title: 'Révisions ATLAS', detail: `${n} connaissance${n > 1 ? 's' : ''} à réviser`, at: `${today}T00:01` });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
