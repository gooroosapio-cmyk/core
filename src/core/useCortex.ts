import { useLiveQuery } from 'dexie-react-hooks';
import { useApp } from './AppContext';
import type { LocalObject } from './types';
import { toLog } from './cortex';
import { demonstratedLevel, queueRank, schedule, type ReviewLog, type Schedule } from '../domain/revision';

export interface ConceptView {
  c: LocalObject;
  questions: LocalObject[];
  logs: ReviewLog[];
  sched: Schedule | null;
  demonstrated: number;
  applications: LocalObject[];
}

const KNOWLEDGE_TYPES = ['knowledge', 'skill'];

/** Données CORTEX en direct : concepts avec échéancier dérivé et niveau démontré. */
export function useCortex(today: string) {
  const { repo } = useApp();
  return useLiveQuery(async () => {
    const [concepts, questions, logsRaw, sources, skills, relations, proofs] = await Promise.all([
      repo.list('knowledge'), repo.list('question'), repo.list('review_log'), repo.list('source'), repo.list('skill'), repo.list('relation'), repo.list('proof'),
    ]);
    const logs = logsRaw.map(toLog);
    const views: ConceptView[] = concepts.map((c) => {
      const myLogs = logs.filter((l) => l.conceptId === c.id);
      const active = c.data.status === 'active';
      const sched = c.data.status === 'merged' ? null : schedule((c.data.j0 as string) ?? null, myLogs, today, active);
      const rels = relations.filter((r) => r.data.status !== 'rejected' && (r.data.fromId === c.id || r.data.toId === c.id)
        && KNOWLEDGE_TYPES.includes(String(r.data.fromId === c.id ? r.data.toType : r.data.fromType)));
      const mine = proofs.filter((p) => Array.isArray(p.data.targetIds) && (p.data.targetIds as string[]).includes(c.id) && p.data.status !== 'rejected');
      const applications = mine.filter((p) => p.data.kind === 'application');
      return {
        c, questions: questions.filter((q) => q.data.conceptId === c.id), logs: myLogs, sched, applications,
        demonstrated: demonstratedLevel({ reformulated: Boolean(c.data.j0) && Boolean(String(c.data.definition ?? '').trim()), j0: (c.data.j0 as string) ?? null, logs: myLogs, relations: rels.length, applications: applications.length, transmission: mine.some((p) => p.data.kind === 'transmission') }),
      };
    });
    const queue = views.filter((v) => v.sched?.due).sort((a, b) => queueRank(a.sched!, today) - queueRank(b.sched!, today));
    return { views, queue, sources, skills, proofs, relations };
  }, [repo, today]);
}
