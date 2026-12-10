import type { LocalObject } from './types';
import { hrefOf, titleOf } from './links';
import { STATE_LABEL, type SlotState } from '../domain/rhythm';

export interface Ev { at: string; date: string; kind: string; label: string; href: string | null; pillar: string | null; id: string }
export const KINDS: Record<string, string> = { session: 'Session', action: 'Action terminée', decision: 'Décision', thought: 'Pensée', measure: 'Mesure', occurrence: 'Occurrence', proof: 'Preuve', review_log: 'Rappel', journal: 'Bilan / séance / finance', milestone: 'Jalon', cycle: 'Cycle' };

/** Événements datés passés, dérivés des objets (aucune copie) ; aucune occurrence future. */
export function toEvents(objs: LocalObject[], today: string): Ev[] {
  const by = new Map(objs.map((o) => [o.id, o]));
  const out: Ev[] = [];
  const push = (o: LocalObject, at: string, kind: string, label: string, href?: string | null) => { const date = at.slice(0, 10); if (date <= today) out.push({ at, date, kind, label, href: href === undefined ? hrefOf(o) : href, pillar: (o.data.pillar as string) ?? null, id: o.id }); };
  for (const o of objs) {
    if (o.data.trashedAt) continue;
    const d = o.data;
    switch (o.type) {
      case 'session': if (d.state !== 'running' && d.state !== 'paused') push(o, String(d.effectiveDate ?? d.startedAt ?? o.createdAt), 'session', `${Math.round(Number(d.effectiveSec ?? 0) / 60)} min · ${String(d.label ?? (by.get(String(d.actionId)) ? titleOf(by.get(String(d.actionId))!) : 'session'))}${d.outcome ? ` · ${String(d.outcome)}` : ''}`, d.actionId ? `/actions?id=${String(d.actionId)}` : null); break;
      case 'action': if (d.completedAt) push(o, String(d.completedAt), 'action', titleOf(o)); break;
      case 'decision': if (d.decidedAt) push(o, String(d.decidedAt), 'decision', `Consignée : ${titleOf(o)}`); break;
      case 'thought': push(o, o.createdAt, 'thought', titleOf(o)); break;
      case 'proof': push(o, String(d.date ?? o.createdAt), 'proof', `${String(d.description ?? 'Preuve')}${d.status === 'rejected' ? ' (rejetée)' : ' (déclarée)'}`); break;
      case 'review_log': { const c = by.get(String(d.conceptId)); push(o, String(d.date), 'review_log', `${c ? titleOf(c) : 'Concept'} · ${String(d.result)}`, c ? hrefOf(c) : null); break; }
      case 'measure': push(o, String(d.date), 'measure', `${String(d.code ?? 'Mesure')} : ${String(d.value)} ${String(d.unit ?? '')}`, d.goalId ? `/horizon?sel=goal:${String(d.goalId)}` : d.variableId ? `/prisme?v=${String(d.variableId)}` : null); break;
      case 'occurrence': { const r = by.get(String(d.routineId)); if (d.status) push(o, String(d.date), 'occurrence', `${r ? titleOf(r) : 'Routine'} · ${d.event ? 'séance' : STATE_LABEL[d.status as SlotState] ?? String(d.status)}`, `/pulse?onglet=routines&r=${String(d.routineId)}`); break; }
      case 'journal': push(o, String(d.date ?? d.from ?? (d.month ? `${String(d.month)}-01` : o.createdAt)), 'journal', ({ daily: 'Bilan du jour', weekly: 'Bilan de la semaine', monthly: 'Bilan du mois', cycle: 'Bilan de cycle', recovery: 'Point de reprise', workout: `Séance ${String(d.type ?? '')}`, finance_month: `Finance ${String(d.month)} (${d.status === 'forecast' ? 'prévision' : 'réel'})` } as Record<string, string>)[String(d.kind)] ?? 'Journal',
        d.kind === 'daily' ? '/bilan' : d.kind === 'workout' ? '/prisme?onglet=body' : d.kind === 'finance_month' ? '/prisme?onglet=finance' : d.kind === 'weekly' || d.kind === 'monthly' ? '/prisme?onglet=bilans' : d.kind === 'cycle' ? `/cycle?id=${String(d.cycleId)}` : null); break;
      case 'milestone': if (d.doneAt) push(o, String(d.doneAt), 'milestone', `Jalon validé : ${titleOf(o)}`); break;
      case 'cycle': // E74 — cycle démarré / clôturé
        if (d.activatedAt) push(o, String(d.activatedAt), 'cycle', `Cycle démarré : ${titleOf(o)}`);
        if (d.closedAt) push({ ...o, id: `${o.id}:fin` }, String(d.closedAt), 'cycle', `Cycle ${d.status === 'abandoned' ? 'abandonné' : 'clôturé'} : ${titleOf(o)}`, hrefOf(o));
        break;
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
