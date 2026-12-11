import { useMemo } from 'react';
import { useArbitrations, useDays, useNow, useSettings, useTasks, useToday } from '../data/hooks';
import { timeOf } from '../domain/dates';
import { computeNotifications } from '../domain/notifications';

export function useNotifications() {
  const tasks = useTasks();
  const days = useDays();
  const arbs = useArbitrations();
  const settings = useSettings();
  const now = useNow();
  const today = useToday();
  const list = useMemo(
    () => computeNotifications(tasks, days, new Set(arbs.map((a) => a.date)), settings, now, today, timeOf(now, settings.timeZone)),
    [tasks, days, arbs, settings, now, today],
  );
  const seen = new Set(settings.seenNotifications);
  return { list, unread: list.filter((n) => !seen.has(n.id)) };
}
