import { useShared, useSharedList } from './live';
import { useEffect, useState } from 'react';
import { db } from './db';
import { DEFAULT_SETTINGS, type Settings } from './types';
import { today as todayIn } from '../domain/dates';
import { getSaveState, onSaveState, type SaveState } from './save';

export function useSettings(): Settings {
  return full(useShared('settings', () => db.settings.get('main')));
}
// Même objet tant que les réglages n'ont pas changé : les calculs qui en dépendent ne sont pas refaits à chaque affichage.
let lastRaw: Settings | undefined, lastFull: Settings = DEFAULT_SETTINGS;
function full(s: Settings | undefined): Settings {
  if (s !== lastRaw) { lastRaw = s; lastFull = { ...DEFAULT_SETTINGS, ...(s ?? {}), notify: { ...DEFAULT_SETTINGS.notify, ...(s?.notify ?? {}) } }; }
  return lastFull;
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

export const useTasks = () => useSharedList('tasks', () => db.tasks.toArray());
export const useLists = () => useSharedList('lists', () => db.lists.orderBy('order').toArray());
export const useGroups = () => useSharedList('groups', () => db.groups.orderBy('order').toArray());
export const useDays = () => useSharedList('days', () => db.days.toArray());
export const useNotes = () => useSharedList('notes', () => db.notes.toArray());
export const useArbitrations = () => useSharedList('arbitrations', () => db.arbitrations.toArray());

export function useSaveState(): SaveState {
  const [s, setS] = useState(getSaveState());
  useEffect(() => onSaveState(setS), []);
  return s;
}
