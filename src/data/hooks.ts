import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from './db';
import { DEFAULT_SETTINGS, type Settings } from './types';
import { today as todayIn } from '../domain/dates';
import { getSaveState, onSaveState, type SaveState } from './save';

export function useSettings(): Settings {
  const s = useLiveQuery(() => db.settings.get('main'), []);
  return { ...DEFAULT_SETTINGS, ...(s ?? {}), notify: { ...DEFAULT_SETTINGS.notify, ...(s?.notify ?? {}) } };
}

/** Horloge à la minute : la journée change à minuit dans le fuseau configuré, sans rechargement. */
export function useNow(stepMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const iv = setInterval(() => setNow(new Date()), stepMs);
    const vis = () => { if (document.visibilityState === 'visible') setNow(new Date()); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', vis); };
  }, [stepMs]);
  return now;
}

export function useToday(): string {
  const { timeZone } = useSettings();
  const now = useNow();
  return todayIn(timeZone, now);
}

export const useTasks = () => useLiveQuery(() => db.tasks.toArray(), []) ?? [];
export const useLists = () => useLiveQuery(() => db.lists.orderBy('order').toArray(), []) ?? [];
export const useGroups = () => useLiveQuery(() => db.groups.orderBy('order').toArray(), []) ?? [];
export const useDays = () => useLiveQuery(() => db.days.toArray(), []) ?? [];
export const useNotes = () => useLiveQuery(() => db.notes.toArray(), []) ?? [];
export const useArbitrations = () => useLiveQuery(() => db.arbitrations.toArray(), []) ?? [];

export function useSaveState(): SaveState {
  const [s, setS] = useState(getSaveState());
  useEffect(() => onSaveState(setS), []);
  return s;
}
