import type { DayEntry, Goal, GoalMeasure, Knowledge, Resource, Settings, Task } from '../data/types';
import { fmtMoney, upcomingRenewals } from './resources';
import { daysLeft, isOngoing, resultProgress } from './goals';
import { isDue } from './review';
import { arbitrationDue, isOpen } from './views';

export type NotifKind = 'reminder' | 'due' | 'overdue' | 'arbitration' | 'review' | 'goal' | 'renewal';
export interface Notif { id: string; kind: NotifKind; taskId?: string; goalId?: string; resourceId?: string; date?: string; title: string; detail: string; at: string }

/**
 * Notifications internes calculées (aucune donnée n'est envoyée hors de l'appareil).
 * L'identifiant intègre l'instant ou la journée concernés : une notification lue
 * ne revient pas, mais un nouveau rappel ou un nouveau jour en recrée une.
 */
export function computeNotifications(
  tasks: Task[], days: DayEntry[], closedDates: Set<string>, settings: Settings,
  now: Date, today: string, nowTime: string, knowledge: Knowledge[] = [], goals: Goal[] = [], measures: GoalMeasure[] = [], resources: Resource[] = [],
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
    if (n) out.push({ id: `v:${today}`, kind: 'review', title: 'Révisions du jour', detail: `${n} connaissance${n > 1 ? 's' : ''} à réviser`, at: `${today}T00:01` });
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
  if (settings.notify.renewals) {
    // Renouvellements : à partir de la date de rappel choisie, sinon 7 jours avant ; une notification par échéance.
    for (const u of upcomingRenewals(resources, today, 400)) {
      const s = u.resource.sub!;
      const from = s.reminderDate && u.kind !== 'end' ? s.reminderDate : null;
      if (from ? today < from : u.days > 7) continue;
      const when = u.days < 0 ? `dépassé de ${-u.days} jour${u.days < -1 ? 's' : ''}, à confirmer` : u.days === 0 ? "aujourd'hui" : u.days === 1 ? 'demain' : `dans ${u.days} jours`;
      const what = u.kind === 'trial-end' ? "Fin d'essai" : u.kind === 'end' ? "Fin de l'abonnement" : s.autoRenew ? 'Renouvellement automatique' : 'Renouvellement manuel';
      const price = s.price !== null && u.kind !== 'end' ? ` · ${fmtMoney(s.price, s.currency)}` : '';
      out.push({ id: `rn:${u.resource.id}:${u.date}`, kind: 'renewal', resourceId: u.resource.id, title: u.resource.name, detail: `${what} ${when}${price}`, at: `${from && from < u.date ? from : u.date}T00:03` });
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
