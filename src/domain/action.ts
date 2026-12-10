import type { Data } from '../core/types';

export const ACTION_STATUSES = ['draft', 'todo', 'planned', 'in_progress', 'done', 'blocked', 'deferred', 'cancelled'] as const;
export type ActionStatus = (typeof ACTION_STATUSES)[number];
export const STATUS_LABEL: Record<ActionStatus, string> = {
  draft: 'Brouillon', todo: 'À faire', planned: 'Planifiée', in_progress: 'En cours', done: 'Terminée',
  blocked: 'Bloquée', deferred: 'Reportée', cancelled: 'Annulée',
};
export type Impact = 'high' | 'medium' | 'low';
export const IMPACT_LABEL: Record<Impact, string> = { high: 'Fort', medium: 'Moyen', low: 'Faible' };

/** Vue typée d'une action (O09). Les champs absents sont inconnus, pas nuls. */
export interface Action {
  id: string;
  title: string;
  status: ActionStatus;
  impact: Impact | null;
  priority: 1 | 2 | 3 | null;
  dueDate: string | null;      // échéance (date effective)
  dueIsHard: boolean;          // échéance réelle (engagement) vs indicative
  plannedDate: string | null;  // date planifiée, distincte de l'échéance
  plannedTime: string | null;  // heure de démarrage prévue (HH:MM), facultative — sert à COG04
  estimateMin: number | null;
  minDurationMin: number | null; // durée minimale pour obtenir un résultat utile
  dependsOn: string[];
  proofRequired: boolean;
  expectedProof: string | null;
  nextStep: string | null;
  pillar: string | null;
  projectId: string | null;   // rattachement principal (0 ou 1 projet)
  goalId: string | null;      // rattachement principal (0 ou 1 objectif)
  createdAt: string;
  trashed: boolean;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v : null);

export function toAction(id: string, d: Data, createdAt: string): Action {
  const status = (ACTION_STATUSES as readonly string[]).includes(d.status as string) ? (d.status as ActionStatus) : 'todo';
  const impact = ['high', 'medium', 'low'].includes(d.impact as string) ? (d.impact as Impact) : null;
  const pr = num(d.priority);
  return {
    id, title: String(d.title ?? ''), status, impact,
    priority: pr === 1 || pr === 2 || pr === 3 ? pr : null,
    dueDate: str(d.dueDate), dueIsHard: d.dueIsHard === true, plannedDate: str(d.plannedDate), plannedTime: str(d.plannedTime),
    estimateMin: num(d.estimateMin), minDurationMin: num(d.minDurationMin),
    dependsOn: Array.isArray(d.dependsOn) ? (d.dependsOn as string[]) : [],
    proofRequired: d.proofRequired === true, expectedProof: str(d.expectedProof), nextStep: str(d.nextStep),
    pillar: str(d.pillar), projectId: str(d.projectId), goalId: str(d.goalId), createdAt, trashed: Boolean(d.trashedAt),
  };
}

export const OPEN_STATUSES: ActionStatus[] = ['todo', 'planned', 'in_progress'];
export const isOpen = (a: Action) => !a.trashed && OPEN_STATUSES.includes(a.status);

/** Actions qui peuvent devenir prérequis de `selfId` sans créer de cycle de dépendance. */
export function allowedPrerequisites(selfId: string | null, all: Action[]): Action[] {
  const byId = new Map(all.map((a) => [a.id, a]));
  const dependsOnSelf = (id: string, seen = new Set<string>()): boolean => {
    if (!selfId) return false;
    if (id === selfId) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return (byId.get(id)?.dependsOn ?? []).some((d) => dependsOnSelf(d, seen));
  };
  return all.filter((a) => a.id !== selfId && !a.trashed && a.status !== 'cancelled' && !dependsOnSelf(a.id));
}
