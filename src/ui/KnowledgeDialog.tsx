import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { createKnowledge, type KnowledgeDraft } from '../data/atlas';
import { db } from '../data/db';
import { useToday } from '../data/hooks';
import type { AtlasDomain, Knowledge } from '../data/types';
import { categoriesFor, DOMAINS, KNOWLEDGE_FIELDS } from '../domain/atlas';
import { longDay } from '../domain/dates';
import { OFFSETS, STEP_LABEL } from '../domain/review';
import { Dialog, toast } from './primitives';

/**
 * Création d'une fiche de connaissance, directement ou depuis une tâche ou une note.
 * La fiche est modifiable avant validation ; rien n'est créé tant que l'utilisateur ne valide pas.
 */
export function KnowledgeDialog({ initial, heading, onClose, onCreated }: { initial: KnowledgeDraft; heading: string; onClose: () => void; onCreated?: (k: Knowledge) => void }) {
  const today = useToday();
  const all = useLiveQuery(() => db.knowledge.toArray(), []) ?? [];
  const [d, setD] = useState<KnowledgeDraft>({ learnedOn: today, ...initial });
  const [tags, setTags] = useState((initial.tags ?? []).map((t) => '#' + t).join(' '));
  const [review, setReview] = useState(true);
  const set = (p: Partial<KnowledgeDraft>) => setD((x) => ({ ...x, ...p }));
  const j0 = d.learnedOn || today;

  const submit = async () => {
    if (!d.title.trim()) { toast('Donne un titre à la connaissance.'); return; }
    const k = await createKnowledge({ ...d, tags: [...new Set(tags.split(/[\s,]+/).map((x) => x.replace(/^#/, '').toLowerCase()).filter(Boolean))] }, today, review);
    toast(review ? `Fiche créée. Première révision ${longDay(k.review.next!).toLowerCase()}.` : 'Fiche ajoutée aux savoirs.');
    onCreated?.(k);
    onClose();
  };

  return (
    <Dialog title={heading} onClose={onClose} wide footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={() => void submit()}>Créer la fiche</button>
    </>}>
      {initial.originNoteId && <p className="byk-hint">La note d'origine est conservée telle quelle ; la fiche garde le lien vers elle et vers sa tâche.</p>}
      <label className="byk-field"><span className="byk-field__label">Titre</span>
        <input className="byk-input" value={d.title} onChange={(e) => set({ title: e.target.value })} placeholder="Ex. Intérêts composés" /></label>
      <div className="byk-row">
        <label className="byk-field byk-grow"><span className="byk-field__label">Domaine</span>
          <select className="byk-input" value={d.domain ?? ''} onChange={(e) => set({ domain: e.target.value as AtlasDomain })}>
            <option value="">À classer</option>
            {DOMAINS.map((x) => <option key={x.key} value={x.key}>{x.label} — {x.hint.split(' :')[0]}</option>)}
          </select></label>
        <label className="byk-field byk-grow"><span className="byk-field__label">Catégorie</span>
          <input className="byk-input" list="byk-cats" value={d.category ?? ''} onChange={(e) => set({ category: e.target.value })} placeholder="Choisir ou créer" />
          <datalist id="byk-cats">{categoriesFor(d.domain ?? '', all).map((c) => <option key={c} value={c} />)}</datalist></label>
      </div>
      <div className="byk-row">
        <label className="byk-field byk-grow"><span className="byk-field__label">Tags</span>
          <input className="byk-input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="#finance #epargne" /></label>
        <label className="byk-field"><span className="byk-field__label">Date d'apprentissage (J0)</span>
          <input type="date" className="byk-input" value={j0} max={today} onChange={(e) => e.target.value && set({ learnedOn: e.target.value })} /></label>
      </div>
      {KNOWLEDGE_FIELDS.map((f) => (
        <label key={f.key} className="byk-field"><span className="byk-field__label">{f.label}</span>
          <textarea className="byk-input" rows={f.rows} value={d[f.key] ?? ''} placeholder={f.hint} onChange={(e) => set({ [f.key]: e.target.value })} /></label>
      ))}
      <label className="byk-switch"><input type="checkbox" checked={review} onChange={(e) => setReview(e.target.checked)} /> Activer le cycle de révision</label>
      {review && <p className="byk-hint">Révisions prévues : {OFFSETS.map((o, i) => `${STEP_LABEL[i]} (${new Date(Date.parse(j0) + o * 864e5).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })})`).join(', ')}. Elles n'apparaissent pas dans tes listes de tâches.</p>}
    </Dialog>
  );
}
