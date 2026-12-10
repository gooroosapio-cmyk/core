import { addDays } from './dates';
import { type Action, isOpen } from './action';

export interface Ranked {
  action: Action;
  urgent: boolean;
  overdue: boolean;
  fits: boolean | null; // compatible avec la disponibilité (null = non renseignée)
  reasons: string[];
}

export interface Excluded { action: Action; reason: string }

export interface PriorityInput {
  actions: Action[];
  today: string;
  availabilityMin?: number | null;
}

const IMPACT_RANK = { high: 0, medium: 1, low: 2 } as const;

/**
 * PIL-01 / PIL-02 / PIL-04 — classement transparent et stable des actions candidates.
 * 1. Échéances réelles urgentes (en retard, aujourd'hui, demain) ; 2. impact déclaré ;
 * 3. échéance ; 4. priorité ; 5. compatibilité avec la disponibilité ; 6. départage stable (création, id).
 */
export function rankCandidates({ actions, today, availabilityMin = null }: PriorityInput): { ranked: Ranked[]; excluded: Excluded[] } {
  const byId = new Map(actions.map((a) => [a.id, a]));
  const excluded: Excluded[] = [];
  const candidates: Ranked[] = [];
  const soon = addDays(today, 1);

  for (const a of actions) {
    if (a.trashed) continue;
    if (!isOpen(a)) {
      if (a.status === 'blocked') excluded.push({ action: a, reason: 'Bloquée' });
      continue;
    }
    const unmet = a.dependsOn.map((id) => byId.get(id)).filter((d) => !d || d.status !== 'done');
    if (unmet.length > 0) {
      excluded.push({ action: a, reason: `Dépend de : ${unmet.map((d) => d?.title ?? 'action introuvable').join(', ')}` });
      continue;
    }
    const overdue = a.dueDate !== null && a.dueDate < today;
    const urgent = a.dueIsHard && a.dueDate !== null && a.dueDate <= soon;
    const need = a.minDurationMin ?? a.estimateMin;
    const fits = availabilityMin == null ? null : need == null ? true : need <= availabilityMin;
    const reasons: string[] = [];
    if (urgent) reasons.push(overdue ? 'Échéance réelle dépassée' : a.dueDate === today ? "Échéance réelle aujourd'hui" : 'Échéance réelle demain');
    else if (overdue) reasons.push('Échéance dépassée');
    if (a.impact) reasons.push(`Impact ${a.impact === 'high' ? 'fort' : a.impact === 'medium' ? 'moyen' : 'faible'}`);
    if (a.dueDate && !urgent) reasons.push(`Échéance ${a.dueDate}`);
    if (a.priority) reasons.push(`Priorité ${a.priority}`);
    if (fits === false) reasons.push(`Demande ${need} min (> disponibilité)`);
    candidates.push({ action: a, urgent, overdue, fits, reasons });
  }

  candidates.sort((x, y) => {
    if (x.urgent !== y.urgent) return x.urgent ? -1 : 1;
    if (x.urgent && y.urgent && x.action.dueDate !== y.action.dueDate) return x.action.dueDate! < y.action.dueDate! ? -1 : 1;
    const ix = x.action.impact ? IMPACT_RANK[x.action.impact] : 3;
    const iy = y.action.impact ? IMPACT_RANK[y.action.impact] : 3;
    if (ix !== iy) return ix - iy;
    const dx = x.action.dueDate ?? '9999-12-31';
    const dy = y.action.dueDate ?? '9999-12-31';
    if (dx !== dy) return dx < dy ? -1 : 1;
    const px = x.action.priority ?? 4;
    const py = y.action.priority ?? 4;
    if (px !== py) return px - py;
    if (x.fits !== y.fits) return x.fits === false ? 1 : y.fits === false ? -1 : 0;
    if (x.action.createdAt !== y.action.createdAt) return x.action.createdAt < y.action.createdAt ? -1 : 1;
    return x.action.id < y.action.id ? -1 : 1;
  });
  return { ranked: candidates, excluded };
}

export interface MissionSelection { primaryId: string | null; secondaryIds: string[]; pinned: boolean }

export interface Mission {
  primary: Ranked | null;
  secondaries: Ranked[];
  pinned: boolean;
  /** Message de compromis : plusieurs échéances réelles urgentes. */
  tradeoff: string | null;
  /** L'épinglage précédent n'est plus valide (action terminée, bloquée…). */
  stalePin: boolean;
}

/** PIL-02 / PIL-03 — une mission principale et au plus deux secondaires. Un choix épinglé n'est jamais déplacé. */
export function buildMission(ranked: Ranked[], sel: MissionSelection | null): Mission {
  const byId = new Map(ranked.map((r) => [r.action.id, r]));
  let primary: Ranked | null = null;
  let pinned = false;
  let stalePin = false;
  if (sel?.pinned && sel.primaryId) {
    primary = byId.get(sel.primaryId) ?? null;
    pinned = primary !== null;
    stalePin = primary === null;
  }
  if (!primary) primary = ranked[0] ?? null;
  const chosenSecondaries = (sel?.secondaryIds ?? []).map((id) => byId.get(id)).filter((r): r is Ranked => !!r && r !== primary);
  const fill = ranked.filter((r) => r !== primary && !chosenSecondaries.includes(r));
  const secondaries = [...chosenSecondaries, ...fill].slice(0, 2);
  const urgent = ranked.filter((r) => r.urgent);
  const tradeoff = urgent.length >= 2
    ? `${urgent.length} échéances réelles urgentes : ${urgent.map((u) => u.action.title).join(' · ')}. Tout ne pourra peut-être pas être terminé : choisis la mission principale.`
    : null;
  return { primary, secondaries, pinned, tradeoff, stalePin };
}

/** PIL-04 — durées de session proposées compatibles avec la disponibilité et la durée minimale du résultat. */
export function sessionOptions(a: Action, availabilityMin: number | null): number[] {
  const min = a.minDurationMin ?? 5;
  const cap = availabilityMin ?? Infinity;
  return [5, 10, 20, 25].filter((m) => m >= min && m <= cap && (a.estimateMin == null || m <= Math.max(a.estimateMin, min)));
}
