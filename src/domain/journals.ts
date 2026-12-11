import type { BlockDraft, BlockType, JournalBlock, JournalEntry, JournalModel } from '../data/types';
import { normalize } from './views';

export interface ModelDef {
  key: JournalModel;
  label: string;
  hint: string;
  motif: string;          // émoji décoratif de la couverture
  template: () => BlockDraft[];
}

const items = (n: number) => Array.from({ length: n }, () => ({ id: crypto.randomUUID(), text: '', done: false }));

/** Les 7 modèles : chacun a sa couverture et ses blocs de départ (modifiables page par page). */
export const MODELS: ModelDef[] = [
  { key: 'daily', label: 'Quotidien', hint: 'Humeur, énergie, priorités et gratitude', motif: '☀️', template: () => [
    { type: 'mood', label: 'Humeur', value: null },
    { type: 'rating', label: 'Énergie', value: null },
    { type: 'checklist', label: '3 priorités', items: items(3) },
    { type: 'text', label: 'Aujourd’hui', text: '' },
    { type: 'text', label: 'Gratitude', text: '' },
  ] },
  { key: 'project', label: 'Projet', hint: 'Étape, prochaines actions, décisions, blocages', motif: '🧭', template: () => [
    { type: 'field', label: 'Projet', text: '' },
    { type: 'field', label: 'Étape', text: '' },
    { type: 'checklist', label: 'Prochaines actions', items: items(3) },
    { type: 'text', label: 'Décisions', text: '' },
    { type: 'text', label: 'Blocages et risques', text: '' },
  ] },
  { key: 'reading', label: 'Lecture et apprentissage', hint: 'Source, note, citation, idées clés', motif: '📚', template: () => [
    { type: 'field', label: 'Titre', text: '' },
    { type: 'field', label: 'Auteur ou source', text: '' },
    { type: 'rating', label: 'Note', value: null },
    { type: 'quote', text: '', source: '' },
    { type: 'text', label: 'Idées clés', text: '' },
    { type: 'text', label: 'Ce que j’applique', text: '' },
  ] },
  { key: 'trading', label: 'Finances et trading', hint: 'Actif, entrée, sortie, résultat, discipline', motif: '📈', template: () => [
    { type: 'field', label: 'Actif', text: '' },
    { type: 'field', label: 'Sens (achat ou vente)', text: '' },
    { type: 'number', label: 'Entrée', value: null, unit: '' },
    { type: 'number', label: 'Sortie', value: null, unit: '' },
    { type: 'number', label: 'Résultat', value: null, unit: 'FCFA' },
    { type: 'text', label: 'Raisonnement', text: '' },
    { type: 'rating', label: 'Discipline', value: null },
    { type: 'text', label: 'Leçon', text: '' },
  ] },
  { key: 'travel', label: 'Voyage', hint: 'Lieu, photo, récit, à voir, dépenses', motif: '✈️', template: () => [
    { type: 'field', label: 'Lieu', text: '' },
    { type: 'image', fileId: null, caption: '' },
    { type: 'text', label: 'Récit du jour', text: '' },
    { type: 'checklist', label: 'À voir, à faire', items: items(3) },
    { type: 'number', label: 'Dépenses du jour', value: null, unit: 'FCFA' },
  ] },
  { key: 'checklist', label: 'Check-list', hint: 'Une liste à cocher, rien de plus', motif: '✅', template: () => [
    { type: 'checklist', label: 'À faire', items: items(5) },
  ] },
  { key: 'free', label: 'Page libre', hint: 'Une page blanche, à composer bloc par bloc', motif: '✒️', template: () => [
    { type: 'text', label: '', text: '' },
  ] },
];
export const MODEL: Record<JournalModel, ModelDef> = Object.fromEntries(MODELS.map((m) => [m.key, m])) as Record<JournalModel, ModelDef>;

export const BLOCK_LABEL: Record<BlockType, string> = {
  heading: 'Titre', text: 'Texte', field: 'Champ court', number: 'Nombre', checklist: 'Cases à cocher', mood: 'Humeur',
  rating: 'Étoiles', quote: 'Citation', image: 'Image', divider: 'Séparateur',
};
export const MOODS = ['😞', '😕', '😐', '🙂', '😄'];
export const MOOD_LABEL = ['Difficile', 'Bof', 'Neutre', 'Bien', 'Excellent'];
export const STICKERS = ['⭐', '❤️', '🌿', '🌸', '☕', '🔥', '💡', '🎯', '✅', '📌', '🌙', '☀️', '🦋', '🍀', '🎉', '💰', '📈', '✈️', '📚', '🧠'];

export function newBlock(type: BlockType): BlockDraft {
  switch (type) {
    case 'heading': return { type, text: '' };
    case 'text': return { type, label: '', text: '' };
    case 'field': return { type, label: 'Champ', text: '' };
    case 'number': return { type, label: 'Valeur', value: null, unit: '' };
    case 'checklist': return { type, label: 'Liste', items: items(1) };
    case 'mood': return { type, label: 'Humeur', value: null };
    case 'rating': return { type, label: 'Note', value: null };
    case 'quote': return { type, text: '', source: '' };
    case 'image': return { type, fileId: null, caption: '' };
    case 'divider': return { type };
  }
}

export const withIds = (bs: BlockDraft[]): JournalBlock[] => bs.map((b) => ({ ...b, id: crypto.randomUUID() }) as JournalBlock);

/** Texte indexable d'une page (recherche, aperçu). */
export function entryText(e: Pick<JournalEntry, 'title' | 'blocks'>): string {
  const parts = [e.title];
  for (const b of e.blocks) {
    if (b.type === 'heading') parts.push(b.text);
    else if (b.type === 'text' || b.type === 'field') parts.push(b.label, b.text);
    else if (b.type === 'checklist') parts.push(b.label, ...b.items.map((i) => i.text));
    else if (b.type === 'quote') parts.push(b.text, b.source);
    else if (b.type === 'image') parts.push(b.caption);
    else if (b.type === 'number' && b.value !== null) parts.push(b.label, String(b.value), b.unit);
  }
  return parts.filter(Boolean).join(' ');
}

/** Premier texte saisi : aperçu d'une page dans la liste. */
export function entryExcerpt(e: Pick<JournalEntry, 'blocks'>): string {
  for (const b of e.blocks) {
    if ((b.type === 'text' || b.type === 'field' || b.type === 'heading' || b.type === 'quote') && b.text.trim()) return b.text.trim().slice(0, 120);
    if (b.type === 'checklist') { const t = b.items.find((i) => i.text.trim()); if (t) return `${b.items.filter((i) => i.done).length}/${b.items.filter((i) => i.text.trim()).length} · ${t.text}`; }
  }
  return '';
}

export function searchEntries(entries: JournalEntry[], q: string): JournalEntry[] {
  const words = normalize(q).split(/\s+/).filter(Boolean);
  if (!words.length) return entries;
  return entries.filter((e) => { const t = normalize(entryText(e)); return words.every((w) => t.includes(w)); });
}

/** Progression d'une page check-list (cases renseignées seulement). */
export function checkProgress(e: Pick<JournalEntry, 'blocks'>): { done: number; total: number } {
  let done = 0, total = 0;
  for (const b of e.blocks) if (b.type === 'checklist') for (const i of b.items) if (i.text.trim()) { total++; if (i.done) done++; }
  return { done, total };
}
