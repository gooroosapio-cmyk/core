import { useLiveQuery } from 'dexie-react-hooks';
import { useApp } from './AppContext';
import type { LocalObject } from './types';
import { conceptEvidence, toLog } from './cortex';
import { naturalId } from '../db/repo';
import { adaptiveRuleOf, queueRank, schedule, type ReviewLog, type Schedule } from '../domain/revision';

export interface ConceptView {
  c: LocalObject;
  questions: LocalObject[];
  logs: ReviewLog[];
  sched: Schedule | null;
  demonstrated: number;
  applications: LocalObject[];
}

/** Données CORTEX en direct : concepts avec échéancier dérivé et niveau démontré. */
export function useCortex(today: string) {
  const { repo } = useApp();
  return useLiveQuery(async () => {
    const [concepts, questions, logsRaw, sources, skills, relations, proofs] = await Promise.all([
      repo.list('knowledge'), repo.list('question'), repo.list('review_log'), repo.list('source'), repo.list('skill'), repo.list('relation'), repo.list('proof'),
    ]);
    const logs = logsRaw.map(toLog);
    const rule = adaptiveRuleOf((await repo.get(naturalId(repo.ownerId, 'setting', 'revision')))?.data);
    const views: ConceptView[] = concepts.map((c) => {
      const { myLogs, applications, demonstrated } = conceptEvidence(c, logs, relations, proofs);
      const active = c.data.status === 'active';
      const sched = c.data.status === 'merged' ? null : schedule((c.data.j0 as string) ?? null, myLogs, today, active, rule);
      return {
        c, questions: questions.filter((q) => q.data.conceptId === c.id), logs: myLogs, sched, applications,
        demonstrated,
      };
    });
    const queue = views.filter((v) => v.sched?.due).sort((a, b) => queueRank(a.sched!, today) - queueRank(b.sched!, today));
    return { views, queue, sources, skills, proofs, relations, rule };
  }, [repo, today]);
}
