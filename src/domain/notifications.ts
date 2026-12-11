import type { DayEntry, Goal, GoalMeasure, Knowledge, Settings, Task } from '../data/types';
import { daysLeft, isOngoing, resultProgress } from './goals';
import { isDue } from './review';
import { arbitrationDue, isOpen } from './views';

export type NotifKind = 'reminder' | 'due' | 'overdue' | 'arbitration' | 'review' | 'goal';
export interface Notif { id: string; kind: NotifKind; taskId?: string; goalId?: string; date?: string; title: string; detail: string; at: string }

/**
 * Notifications internes calculées (aucune donnée n'est envoyée hors de l'appareil).
 * L'identifiant intègre l'instant ou la journée concernés : une notification lue
 * ne revient pas, mais un nouveau rappel ou un nouveau jour en recrée une.
 */
export function computeNotifications(
  tasks: Task[], days: DayEntry[], closedDates: Set<string>, settings: Settings,
  now: Date, today: string, nowTime: string, knowledge: Knowledge[] = [], goals: Goal[] = [], measures: GoalMeasure[] = [],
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
  if (settings.notify.goals) {
    for (const g of goals) {
      if (!isOngoing(g)) continue;
      const left = daysLeft(g, today);
      if (left !== null && left <= 7) {
        out.push({ id: `g:${g.id}:${today}`, kind: 'goal', goalId: g.id, title: g.title,
          detail: left < 0 ? `Échéance de l'objectif dépassée de ${-left} jour${left < -1 ? 's' : ''}` : left === 0 ? "Échéance de l'objectif aujourd'hui" : `Échéance de l'objectif dans ${left} jour${left > 1 ? 's' : ''}`,
          at: `${today}T00:02` });
      }
      const p = resultProgress(g, measures.filter((m) => m.goalId === g.id));
      if (g.state === 'active' && p.kind === 'ok' && p.reached) {
        out.push({ id: `gt:${g.id}`, kind: 'goal', goalId: g.id, title: g.title, detail: 'Cible atteinte : valider l\'objectif ?', at: g.updatedAt });
      }
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
