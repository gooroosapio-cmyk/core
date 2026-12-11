import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../data/db';
import * as A from '../data/actions';
import type { Note, NoteType } from '../data/types';
import { useSaveState, useSettings, useToday } from '../data/hooks';
import { dayOf, relDay } from '../domain/dates';
import { AutoField, Dialog, Icon, Menu, toast } from './primitives';

export const NOTE_TYPES: Record<NoteType, string> = {
  '': 'Sans type', libre: 'Note libre', resume: 'Résumé', observation: 'Observation', methode: 'Méthode',
  idee: 'Idée', resultat: 'Résultat', question: 'Question', 'compte-rendu': 'Compte rendu',
};

const sortNotes = (a: Note, b: Note) => Number(b.pinned) - Number(a.pinned) || a.order - b.order;

/** Notes multiples d'une tâche : accessibles depuis la fiche, conservées à la clôture. */
export function NotesSection({ taskId }: { taskId: string }) {
  const notes = useLiveQuery(() => db.notes.where('taskId').equals(taskId).toArray(), [taskId]) ?? [];
  const [editing, setEditing] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const { timeZone } = useSettings();
  const today = useToday();
  const active = notes.filter((n) => !n.archived).sort(sortNotes);
  const archived = notes.filter((n) => n.archived).sort(sortNotes);
  const shown = showArchived ? [...active, ...archived] : active;

  const move = (n: Note, dir: -1 | 1) => {
    const i = active.findIndex((x) => x.id === n.id), j = i + dir;
    if (j < 0 || j >= active.length) return;
    void A.updateNote(n.id, { order: active[j].order });
    void A.updateNote(active[j].id, { order: n.order === active[j].order ? n.order - dir : n.order });
  };

  return (
    <section className="byk-sheet" aria-labelledby={`notes-${taskId}`}>
      <div className="byk-sheet__head">
        <h3 id={`notes-${taskId}`} className="byk-hand byk-sheet__title">Notes{active.length ? ` (${active.length})` : ''}</h3>
        <button type="button" className="byk-btn byk-btn--ghost" onClick={async () => { const n = await A.createNote(taskId); setEditing(n.id); }}>
          <Icon name="plus" size={18} /> Ajouter une note
        </button>
      </div>
      {shown.length === 0 && <p className="byk-hint">Aucune note. Une tâche peut en contenir plusieurs : méthode, résumé, compte rendu…</p>}
      <ul className="byk-plain byk-notes">
        {shown.map((n) => (
          <li key={n.id} className={`byk-noterow ${n.archived ? 'is-archived' : ''}`}>
            <button type="button" className="byk-noterow__main" onClick={() => setEditing(n.id)}>
              <span className="byk-noterow__title">{n.pinned && <Icon name="link" size={14} label="Épinglée" />} {n.title || firstLine(n.body) || 'Note sans titre'}</span>
              <span className="byk-noterow__meta">{n.type ? `${NOTE_TYPES[n.type]} · ` : ''}{relDay(dayOf(n.updatedAt, timeZone), today)}{n.archived ? ' · archivée' : ''}</span>
              {n.body && <span className="byk-noterow__preview">{preview(n)}</span>}
            </button>
            <Menu label={`Actions pour la note « ${n.title || 'sans titre'} »`} items={[
              { label: n.pinned ? 'Désépingler' : 'Épingler', icon: 'link', onSelect: () => void A.updateNote(n.id, { pinned: !n.pinned }) },
              { label: 'Copier le texte', icon: 'copy', onSelect: () => void navigator.clipboard.writeText(`${n.title ? n.title + '\n\n' : ''}${n.body}`).then(() => toast('Note copiée.'), () => toast('Copie impossible sur cet appareil.')) },
              !n.archived && { label: 'Monter', icon: 'arrow-left', onSelect: () => move(n, -1) },
              !n.archived && { label: 'Descendre', icon: 'arrow-right', onSelect: () => move(n, 1) },
              { label: n.archived ? 'Désarchiver' : 'Archiver', icon: 'archive', onSelect: () => void A.updateNote(n.id, { archived: !n.archived }) },
              { label: 'Supprimer', icon: 'trash', danger: true, onSelect: () => { if (confirm('Supprimer définitivement cette note ?')) void A.deleteNote(n.id); } },
            ]} />
          </li>
        ))}
      </ul>
      {archived.length > 0 && <button type="button" className="byk-link" onClick={() => setShowArchived((s) => !s)}>{showArchived ? 'Masquer' : 'Afficher'} les notes archivées ({archived.length})</button>}
      {editing && <NoteEditor id={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

const firstLine = (s: string) => s.split('\n').find((l) => l.trim())?.slice(0, 80) ?? '';
const preview = (n: Note) => (n.title ? n.body : n.body.split('\n').slice(1).join(' ')).replace(/\s+/g, ' ').slice(0, 140);

function NoteEditor({ id, onClose }: { id: string; onClose: () => void }) {
  const n = useLiveQuery(() => db.notes.get(id), [id]);
  const save = useSaveState();
  if (!n) return null;
  return (
    <Dialog title={n.title || 'Note'} onClose={onClose} wide footer={<>
      <span className={`byk-save byk-save--${save.phase}`} aria-live="polite">{save.phase === 'saving' ? 'Enregistrement…' : save.phase === 'error' ? 'Erreur : non enregistré' : 'Enregistré sur cet appareil'}</span>
      <button type="button" className="byk-btn byk-btn--accent" onClick={onClose}>Terminé</button>
    </>}>
      <div className="byk-row">
        <label className="byk-field byk-grow"><span className="byk-field__label">Titre (facultatif)</span>
          <AutoField value={n.title} label="Titre de la note" onSave={(v) => void A.updateNote(id, { title: v })} /></label>
        <label className="byk-field"><span className="byk-field__label">Type</span>
          <select className="byk-input" value={n.type} onChange={(e) => void A.updateNote(id, { type: e.target.value as NoteType })}>
            {Object.entries(NOTE_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></label>
      </div>
      <label className="byk-field"><span className="byk-field__label">Contenu</span>
        <AutoField value={n.body} label="Contenu de la note" multiline rows={14} className="byk-notebody" placeholder={'Texte, listes (- …), cases (- [ ] …), liens, citations (> …), code…'} onSave={(v) => void A.updateNote(id, { body: v })} />
      </label>
      <p className="byk-hint">Enregistrement automatique pendant la frappe. L'éditeur enrichi (titres, images, documents) et la transformation en connaissance ATLAS arrivent en phase 3.</p>
    </Dialog>
  );
}
