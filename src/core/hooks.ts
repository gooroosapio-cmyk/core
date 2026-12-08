import { useLiveQuery } from 'dexie-react-hooks';
import { loadCtx } from './prisme';
import { useEffect, useState } from 'react';
import { useApp } from './AppContext';
import { toAction, type Action } from '../domain/action';
import { localDate } from '../domain/dates';
import { naturalId } from '../db/repo';
import type { LocalObject } from './types';
import { dropout, evaluate } from './pulse';

/** Date du jour (fuseau Africa/Abidjan), actualisée au passage de minuit. */
export function useToday(): string {
  const [d, setD] = useState(localDate());
  useEffect(() => { const t = setInterval(() => setD(localDate()), 30_000); return () => clearInterval(t); }, []);
  return d;
}

export function useActions(): Action[] | undefined {
  const { repo } = useApp();
  return useLiveQuery(async () => (await repo.list('action', { includeTrashed: true })).map((o) => toAction(o.id, o.data, o.createdAt)), [repo]);
}

export function useNatural(type: import('./types').ObjectType, key: string): LocalObject | null | undefined {
  const { repo, userId } = useApp();
  return useLiveQuery(async () => (await repo.get(naturalId(userId, type, key))) ?? null, [repo, userId, type, key]);
}

export function useActiveSession(): LocalObject | null | undefined {
  const { repo } = useApp();
  return useLiveQuery(async () => {
    const all = await repo.list('session');
    return all.find((s) => s.data.state === 'running' || s.data.state === 'paused') ?? null;
  }, [repo]);
}

/** Tick d'horloge pour l'affichage du minuteur (aucune donnée n'en dépend). */
export function useNow(ms = 1000): Date {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

/** Objets actifs (hors corbeille) d'un type, en direct. */
export function useObjects(type: import('./types').ObjectType, includeTrashed = false): LocalObject[] | undefined {
  const { repo } = useApp();
  return useLiveQuery(() => repo.list(type, { includeTrashed }), [repo, type, includeTrashed]);
}

/** PULSE : routines évaluées jusqu'à `until`. */
export function usePulse(today: string, until: string) {
  const { repo } = useApp();
  return useLiveQuery(async () => {
    const [routines, occ] = await Promise.all([repo.list('routine'), repo.list('occurrence')]);
    const views = evaluate(routines, occ, today, until);
    return { routines, views, dropout: dropout(views, today) };
  }, [repo, today, until]);
}

/** Contexte PRISME : toutes les sources de calcul (recalcul à chaque modification). */
export function usePrismeCtx(today: string) {
  const { repo } = useApp();
  return useLiveQuery(() => loadCtx(repo, today), [repo, today]);
}
