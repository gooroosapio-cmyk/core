import { useLiveQuery } from 'dexie-react-hooks';
import { db, nowIso, uid } from './db';
import { saving } from './save';
import type { VisionNote } from './types';

export const useVisionNotes = () => useLiveQuery(() => db.vision.orderBy('order').toArray(), []) ?? [];
export const NOTE_COLORS = ['jaune', 'rose', 'ciel', 'sauge', 'lavande'] as const;

export const createVisionNote = (text: string, color: string, goalId: string | null) => saving(async () => {
  if (!text.trim()) throw new Error('Écris quelques mots sur le post-it.');
  const now = nowIso();
  const n: VisionNote = { id: uid(), text: text.trim().slice(0, 280), color, goalId, order: Date.now(), createdAt: now, updatedAt: now };
  await db.vision.add(n);
  return n;
});
export const updateVisionNote = (id: string, patch: Partial<Pick<VisionNote, 'text' | 'color' | 'goalId'>>) => saving(async () => {
  if (patch.text !== undefined && !patch.text.trim()) throw new Error('Écris quelques mots sur le post-it.');
  await db.vision.update(id, { ...patch, ...(patch.text !== undefined ? { text: patch.text.trim().slice(0, 280) } : {}), updatedAt: nowIso() });
});
export const deleteVisionNote = (id: string) => saving(() => db.vision.delete(id));

/** Masque ou réaffiche une image d'objectif sur le board (l'image reste dans l'objectif). */
export const toggleVisionImage = (fileId: string) => saving(async () => {
  const s = await db.settings.get('main');
  const hidden = new Set(s?.visionHidden ?? []);
  if (hidden.has(fileId)) hidden.delete(fileId); else hidden.add(fileId);
  await db.settings.update('main', { visionHidden: [...hidden] });
});
