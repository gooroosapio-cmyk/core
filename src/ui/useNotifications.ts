import { useMemo } from 'react';
import { useArbitrations, useDays, useNow, useSettings, useTasks, useToday } from '../data/hooks';
import { timeOf } from '../domain/dates';
import { computeNotifications, groupNotifications } from '../domain/notifications';
import { useKnowledge } from '../data/useAtlas';
import { useGoals, useMeasures } from '../data/useGoals';
import { useResources } from '../data/useResources';
import { usePeople, useProjects } from '../data/projects';

export function useNotifications() {
  const tasks = useTasks();
  const days = useDays();
  const arbs = useArbitrations();
  const settings = useSettings();
  const now = useNow();
  const today = useToday();
  const knowledge = useKnowledge();
  const goals = useGoals();
  const measures = useMeasures();
  const resources = useResources();
  const projects = useProjects(), people = usePeople();
  const list = useMemo(
    () => computeNotifications(tasks, days, new Set(arbs.map((a) => a.date)), settings, now, today, timeOf(now, settings.timeZone), knowledge, goals, measures, resources, projects, people),
    [tasks, days, arbs, settings, now, today, knowledge, goals, measures, resources, projects, people],
  );
  const groups = useMemo(() => groupNotifications(list, settings.notifState, now), [list, settings.notifState, now]);
  return { list, groups, settings, now, today };
}
