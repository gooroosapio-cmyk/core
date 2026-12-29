import { useSharedList } from './live';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, nowIso, uid } from './db';
import { saving } from './save';
import type { Annotation, Attachment, BlockType, Journal, JournalBlock, JournalEntry, JournalModel, Sticker } from './types';
import { MODEL, newBlock, withIds } from '../domain/journals';

export const useJournals = () => useSharedList('journals', () => db.journals.toArray());
export const useEntries = () => useSharedList('entries', () => db.entries.toArray());
export const useEntry = (id: string | undefined) => useLiveQuery(() => (id ? db.entries.get(id) : undefined), [id]);

const MAX_IMAGE = 20 * 1024 * 1024;

export const createJournal = (title: string, model: JournalModel) => saving(async () => {
  const now = nowIso();
  const j: Journal = { id: uid(), title: title.trim() || MODEL[model].label, model, favorite: false, archived: false, order: Date.now(), createdAt: now, updatedAt: now };
  await db.journals.add(j);
  return j;
});

export const updateJournal = (id: string, patch: Partial<Pick<Journal, 'title' | 'favorite' | 'archived' | 'model'>>) => saving(async () => {
  if (patch.title !== undefined && !patch.title.trim()) throw new Error('Donne un titre au journal.');
  await db.journals.update(id, { ...patch, ...(patch.title !== undefined ? { title: patch.title.trim() } : {}), updatedAt: nowIso() });
});

/** Supprime un journal, ses pages et leurs images (l'interface fait confirmer). */
export const deleteJournal = (id: string) => saving(async () => {
  await db.transaction('rw', db.journals, db.entries, db.files, async () => {
    const ids = (await db.entries.where('journalId').equals(id).primaryKeys()) as string[];
    if (ids.length) await db.files.where('entryId').anyOf(ids).delete();
    await db.entries.bulkDelete(ids);
    await db.journals.delete(id);
  });
});

/** Nouvelle page à partir du modèle du journal (blocs de départ modifiables). */
export const createEntry = (journalId: string, date: string) => saving(async () => {
  const j = await db.journals.get(journalId);
  if (!j) throw new Error('Journal introuvable.');
  const now = nowIso();
  const e: JournalEntry = { id: uid(), journalId, date, title: '', blocks: withIds(MODEL[j.model].template()), stickers: [], favorite: false, createdAt: now, updatedAt: now };
  await db.entries.add(e);
  await db.journals.update(journalId, { updatedAt: now });
  return e;
});

export const deleteEntry = (id: string) => saving(async () => {
  await db.transaction('rw', db.entries, db.files, async () => {
    await db.files.where('entryId').equals(id).delete();
    await db.entries.delete(id);
  });
});

/** Écriture atomique : la page est relue dans la transaction (deux saisies rapides ne s'écrasent pas). */
function mutate(id: string, f: (e: JournalEntry) => Partial<JournalEntry> | void) {
  return saving(() => db.transaction('rw', db.entries, db.files, async () => {
    const e = await db.entries.get(id);
    if (!e) throw new Error('Page introuvable.');
    const patch = f(e) ?? {};
    await db.entries.update(id, { ...patch, updatedAt: nowIso() });
  }));
}

export const updateEntry = (id: string, patch: Partial<Pick<JournalEntry, 'title' | 'date' | 'favorite'>>) => mutate(id, () => patch);

export const updateBlock = (id: string, blockId: string, patch: Partial<JournalBlock>) =>
  mutate(id, (e) => ({ blocks: e.blocks.map((b) => (b.id === blockId ? ({ ...b, ...patch, id: b.id, type: b.type } as JournalBlock) : b)) }));

/** Modification d'un bloc à partir de son état enregistré (cases à cocher : aucune perte entre deux clics rapides). */
export const editBlock = <T extends JournalBlock>(id: string, blockId: string, f: (b: T) => Partial<T>) =>
  mutate(id, (e) => ({ blocks: e.blocks.map((b) => (b.id === blockId ? ({ ...b, ...f(b as T), id: b.id, type: b.type } as JournalBlock) : b)) }));

export const addBlock = (id: string, type: BlockType, after?: string) => mutate(id, (e) => {
  const b = { ...newBlock(type), id: uid() } as JournalBlock;
  const i = after ? e.blocks.findIndex((x) => x.id === after) : -1;
  const blocks = [...e.blocks];
  blocks.splice(i < 0 ? blocks.length : i + 1, 0, b);
  return { blocks };
});

export const removeBlock = (id: string, blockId: string) => mutate(id, (e) => {
  const b = e.blocks.find((x) => x.id === blockId);
  if (b?.type === 'image' && b.fileId) void db.files.delete(b.fileId);
  return { blocks: e.blocks.filter((x) => x.id !== blockId) };
});

export const moveBlock = (id: string, blockId: string, dir: -1 | 1) => mutate(id, (e) => {
  const i = e.blocks.findIndex((x) => x.id === blockId), j = i + dir;
  if (i < 0 || j < 0 || j >= e.blocks.length) return {};
  const blocks = [...e.blocks];
  [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
  return { blocks };
});

/** Image d'un bloc (déjà réduite par l'interface) ; l'ancienne est supprimée. */
export const setBlockImage = (id: string, blockId: string, file: { name: string; type: string; size: number } & Blob) => {
  if (!file.type.startsWith('image/')) return Promise.reject(new Error(`« ${file.name} » n'est pas une image.`));
  if (file.size > MAX_IMAGE) return Promise.reject(new Error(`« ${file.name} » dépasse 20 Mo.`));
  return mutate(id, (e) => {
    const a: Attachment = { id: uid(), noteId: '', taskId: '', entryId: id, name: file.name || 'image', type: file.type, size: file.size, blob: file, createdAt: nowIso() };
    void db.files.add(a);
    return { blocks: e.blocks.map((b) => {
      if (b.id !== blockId || b.type !== 'image') return b;
      if (b.fileId) void db.files.delete(b.fileId);
      return { ...b, fileId: a.id };
    }) };
  });
};

export const addSticker = (id: string, emoji: string) => mutate(id, (e) => {
  const n = e.stickers.length;
  const s: Sticker = { id: uid(), emoji, x: 70 + ((n * 17) % 22), y: 8 + ((n * 23) % 60), rot: ((n * 37) % 30) - 15, size: 1 };
  return { stickers: [...e.stickers, s] };
});
export const updateSticker = (id: string, sid: string, patch: Partial<Sticker>) =>
  mutate(id, (e) => ({ stickers: e.stickers.map((s) => (s.id === sid ? { ...s, ...patch, id: s.id } : s)) }));
export const removeSticker = (id: string, sid: string) => mutate(id, (e) => ({ stickers: e.stickers.filter((s) => s.id !== sid) }));

// ---------- Annotations du mode lecture (3.7) ----------
export const addAnnotation = (id: string, a: Omit<Annotation, 'id' | 'createdAt'>) => {
  const quote = a.quote.trim().slice(0, 400), text = a.text.trim().slice(0, 2000);
  if (!quote) throw new Error('Sélectionne un passage à annoter.');
  return mutate(id, (e) => ({ annotations: [...(e.annotations ?? []), { ...a, quote, text, id: uid(), createdAt: nowIso() }] }));
};
export const updateAnnotation = (id: string, aid: string, patch: Partial<Pick<Annotation, 'text' | 'color'>>) =>
  mutate(id, (e) => ({ annotations: (e.annotations ?? []).map((a) => (a.id === aid ? { ...a, ...patch } : a)) }));
export const removeAnnotation = (id: string, aid: string) => mutate(id, (e) => ({ annotations: (e.annotations ?? []).filter((a) => a.id !== aid) }));
