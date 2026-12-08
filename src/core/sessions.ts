import { addAttachment, MAX_BYTES } from './attachments';
import type { Repo } from '../db/repo';
import type { Data, LocalObject } from './types';
import { effectiveSeconds, pause, resume, type Segment } from '../domain/session';

/** Démarre une session PLONGÉE. Une seule session active à la fois. */
export async function startSession(repo: Repo, opts: { actionId: string | null; label: string; plannedMin: number | null }) {
  const active = (await repo.list('session')).find((s) => s.data.state === 'running' || s.data.state === 'paused');
  if (active) throw new Error('Une session est déjà en cours.');
  const now = new Date().toISOString();
  const id = await repo.create('session', {
    actionId: opts.actionId, label: opts.label, plannedMin: opts.plannedMin, state: 'running',
    startedAt: now, segments: [{ start: now, end: null }],
  });
  if (opts.actionId) {
    const a = await repo.get(opts.actionId);
    if (a && (a.data.status === 'todo' || a.data.status === 'planned')) await repo.updateWithHistory(opts.actionId, { status: 'in_progress' }, 'Session démarrée');
  }
  return id;
}

export const segmentsOf = (s: LocalObject) => (Array.isArray(s.data.segments) ? (s.data.segments as unknown as Segment[]) : []);

export async function pauseSession(repo: Repo, s: LocalObject) {
  await repo.update(s.id, { state: 'paused', segments: pause(segmentsOf(s)) as unknown as Data[] });
}
export async function resumeSession(repo: Repo, s: LocalObject) {
  await repo.update(s.id, { state: 'running', segments: resume(segmentsOf(s)) as unknown as Data[] });
}

export type Outcome = 'complete' | 'partial' | 'abandoned';

/**
 * Clôture (S06). Terminer le minuteur ne valide rien : le résultat déclaré décide.
 * complete → action terminée (preuve exigée si la règle le demande) ; partial → action ouverte + prochaine étape ;
 * abandoned → session conservée ou non, sans effet sur l'action.
 */
export async function closeSession(repo: Repo, s: LocalObject, input: {
  outcome: Outcome; result: string; durationSec: number; proof?: string; proofFile?: File | Blob | null; proofFileName?: string; nextStep?: string; keep?: boolean; durationCorrected?: boolean;
}) {
  if (input.proofFile && input.proofFile.size > MAX_BYTES) throw new Error('Fichier de preuve trop volumineux : 10 Mo au maximum.');
  const end = new Date().toISOString();
  const segs = pause(segmentsOf(s), new Date(end));
  const measured = effectiveSeconds(segs);
  const actionId = s.data.actionId as string | null;
  // Ordre voulu : l'action, la preuve et le fichier d'abord ; la session passe « terminée » en dernier.
  // L'écran de clôture reste affiché tant que tout n'est pas écrit (aucune perte si l'on quitte aussitôt).
  if (actionId && input.outcome === 'complete') {
    let proofId: string | null = null;
    const fileName = input.proofFile ? (input.proofFileName || 'preuve') : null;
    if (input.proof?.trim() || input.proofFile) {
      // PIL-06 : preuve déclarée (texte, fichier ou les deux). Le fichier est joint à l'action (visible dans ses pièces jointes) et référencé par la preuve.
      proofId = await repo.create('proof', { description: input.proof?.trim() || `Fichier : ${fileName}`, status: 'declared', targetIds: [actionId], sessionId: s.id, date: end.slice(0, 10), hasFile: Boolean(input.proofFile) });
      if (input.proofFile) {
        const action = await repo.get(actionId);
        if (action) {
          const attId = await addAttachment(repo, action, input.proofFile, fileName!);
          await repo.update(attId, { note: 'Preuve de clôture', proofId });
          await repo.update(proofId, { attachmentId: attId });
        }
      }
    }
    await repo.updateWithHistory(actionId, { status: 'done', completedAt: end, result: input.result || null, proofId }, 'Terminée');
  } else if (actionId && input.outcome === 'partial') {
    await repo.updateWithHistory(actionId, { status: 'in_progress', nextStep: input.nextStep || null, lastResult: input.result || null }, 'Résultat partiel');
  }
  await repo.update(s.id, {
    state: input.outcome === 'abandoned' ? 'abandoned' : 'finished', segments: segs as unknown as Data[], endedAt: end,
    measuredSec: measured, effectiveSec: input.durationSec, durationCorrected: input.durationSec !== measured,
    outcome: input.outcome, result: input.result || null,
  });
  if (input.outcome === 'abandoned' && input.keep === false) await repo.trash(s.id);
}

/** Saisie manuelle d'une session (PIL-05) : événement daté, sans effet sur le statut de l'action. */
export async function manualSession(repo: Repo, actionId: string | null, label: string, minutes: number, date: string) {
  const start = new Date(`${date}T12:00:00Z`).toISOString();
  return repo.create('session', {
    actionId, label, state: 'finished', manual: true, startedAt: start, endedAt: start, segments: [],
    effectiveSec: Math.round(minutes * 60), measuredSec: null, outcome: null, result: null, effectiveDate: date,
  });
}
