import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { db } from '../data/db';
import * as A from '../data/actions';
import type { Note, NoteType } from '../data/types';
import { useSaveState, useSettings, useToday } from '../data/hooks';
import { dayOf, relDay } from '../domain/dates';
import { AutoField, Dialog, Icon, Menu, toast } from './primitives';
import { addAttachment, deleteAttachment } from '../data/atlas';
import { applyFormat, insertAt, plainText, toggleTodo, type FormatKind } from '../domain/markdown';
import { FileLink, Markdown } from './Markdown';
import { KnowledgeDialog } from './KnowledgeDialog';
import { useNavigate } from 'react-router-dom';

export const NOTE_TYPES: Record<NoteType, string> = {
  '': 'Sans type', libre: 'Note libre', resume: 'Résumé', observation: 'Observation', methode: 'Méthode',
  idee: 'Idée', resultat: 'Résultat', question: 'Question', 'compte-rendu': 'Compte rendu',
};

const sortNotes = (a: Note, b: Note) => Number(b.pinned) - Number(a.pinned) || a.order - b.order;

/** Notes multiples d'une tâche : accessibles depuis la fiche, conservées à la clôture. */
export function NotesSection({ taskId }: { taskId: string }) {
  const notes = useLiveQuery(() => db.notes.where('taskId').equals(taskId).toArray(), [taskId]) ?? [];
  const [editing, setEditing] = useState<string | null>(null);
  const [transform, setTransform] = useState<Note | null>(null);
  const nav = useNavigate();
  const fromNotes = useLiveQuery(() => db.knowledge.where('originTaskId').equals(taskId).toArray(), [taskId]) ?? [];
  const kOf = (noteId: string) => fromNotes.filter((k) => k.originNoteId === noteId);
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
            {kOf(n.id).map((k) => (
              <button key={k.id} type="button" className="byk-kbadge" title={`Connaissance issue de cette note : ${k.title}`} aria-label={`Ouvrir la connaissance « ${k.title} »`} onClick={() => nav(`/connaissances/${k.id}`)}>
                <Icon name="atlas" size={16} /><span>Connaissance</span>
              </button>
            ))}
            <Menu label={`Actions pour la note « ${n.title || 'sans titre'} »`} items={[
              { label: n.pinned ? 'Désépingler' : 'Épingler', icon: 'link', onSelect: () => void A.updateNote(n.id, { pinned: !n.pinned }) },
              { label: 'Transformer en connaissance…', icon: 'atlas', onSelect: () => setTransform(n) },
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
      {transform && (
        <KnowledgeDialog heading="Transformer en connaissance" onClose={() => setTransform(null)}
          initial={{ title: transform.title || firstLine(transform.body), explanation: transform.body, originTaskId: taskId, originNoteId: transform.id }} />
      )}
    </section>
  );
}

const firstLine = (s: string) => plainText(s).split('\n').find((l) => l.trim())?.slice(0, 80) ?? '';
const preview = (n: Note) => plainText(n.title ? n.body : n.body.split('\n').slice(1).join('\n')).replace(/\s+/g, ' ').slice(0, 140);

function NoteEditor({ id, onClose }: { id: string; onClose: () => void }) {
  const n = useLiveQuery(() => db.notes.get(id), [id]);
  const files = useLiveQuery(() => db.files.where('noteId').equals(id).toArray(), [id]) ?? [];
  const save = useSaveState();
  const [mode, setMode] = useState<'write' | 'read'>('write');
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
      <div className="byk-tabs byk-tabs--sm" role="tablist" aria-label="Mode d'affichage">
        <button type="button" role="tab" aria-selected={mode === 'write'} className={`byk-tabbtn ${mode === 'write' ? 'is-on' : ''}`} onClick={() => setMode('write')}>Écrire</button>
        <button type="button" role="tab" aria-selected={mode === 'read'} className={`byk-tabbtn ${mode === 'read' ? 'is-on' : ''}`} onClick={() => setMode('read')}>Aperçu</button>
      </div>
      {mode === 'write'
        ? <BodyEditor note={n} />
        : <div className="byk-notepreview"><Markdown src={n.body} onToggle={(line) => void A.updateNote(id, { body: toggleTodo(n.body, line) })} /></div>}
      {files.length > 0 && (
        <section className="byk-attach" aria-label="Pièces jointes">
          <h4 className="byk-field__label">Pièces jointes ({files.length})</h4>
          <ul className="byk-plain">{files.map((f) => (
            <li key={f.id} className="byk-attach__row">
              <FileLink file={f} />
              <button type="button" className="byk-iconbtn" aria-label={`Supprimer la pièce jointe ${f.name}`} onClick={() => { if (confirm(`Supprimer « ${f.name} » ?`)) void deleteAttachment(f.id); }}><Icon name="trash" size={18} /></button>
            </li>
          ))}</ul>
        </section>
      )}
    </Dialog>
  );
}

const TOOLS: { kind: FormatKind; label: string; text: string }[] = [
  { kind: 'h2', label: 'Titre', text: 'T' }, { kind: 'h3', label: 'Sous-titre', text: 't' },
  { kind: 'bold', label: 'Gras', text: 'G' }, { kind: 'italic', label: 'Italique', text: 'I' },
  { kind: 'ul', label: 'Liste à puces', text: '•' }, { kind: 'ol', label: 'Liste numérotée', text: '1.' },
  { kind: 'todo', label: 'Case à cocher', text: '☐' }, { kind: 'quote', label: 'Citation', text: '❝' },
  { kind: 'code', label: 'Code', text: '{ }' }, { kind: 'link', label: 'Lien', text: '🔗' },
];

/** Zone de texte avec barre d'outils ; enregistrement automatique (pause de frappe et sortie du champ). */
function BodyEditor({ note }: { note: Note }) {
  const [v, setV] = useState(note.body);
  const ref = useRef<HTMLTextAreaElement>(null);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const latest = useRef(v);
  const imgInput = useRef<HTMLInputElement>(null);
  const docInput = useRef<HTMLInputElement>(null);
  const pending = useRef(0);
  // Une valeur venue de la base ne remplace jamais la saisie en cours : seulement si le champ
  // n'a pas le focus, n'a rien de non enregistré et qu'aucune écriture n'est en vol.
  useEffect(() => {
    if (dirty.current || pending.current > 0 || document.activeElement === ref.current) return;
    setV(note.body); latest.current = note.body;
  }, [note.body]);
  const flush = () => {
    clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    pending.current++;
    void A.updateNote(note.id, { body: latest.current }).finally(() => { pending.current--; });
  };
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (next: string, sel?: [number, number]) => {
    setV(next); latest.current = next; dirty.current = true;
    clearTimeout(timer.current); timer.current = setTimeout(flush, 600);
    if (sel) wantSel.current = sel;
  };
  // Sélection posée dans le même rendu que le nouveau texte (pas de décalage avec la frappe suivante).
  const wantSel = useRef<[number, number] | null>(null);
  useLayoutEffect(() => {
    const s = wantSel.current;
    if (!s || !ref.current) return;
    wantSel.current = null;
    ref.current.focus();
    ref.current.setSelectionRange(s[0], s[1]);
  }, [v]);
  const format = (kind: FormatKind) => {
    const el = ref.current!;
    const e = applyFormat(latest.current, el.selectionStart, el.selectionEnd, kind);
    change(e.text, [e.start, e.end]);
  };
  const attach = async (list: FileList | File[], asImage: boolean) => {
    let text = latest.current;
    let pos = ref.current?.selectionStart ?? text.length;
    for (const f of Array.from(list)) {
      try {
        const a = await addAttachment(note.id, note.taskId, f);
        const isImg = asImage && f.type.startsWith('image/');
        const e = insertAt(text, pos, isImg ? `![${a.name}](file:${a.id})` : `[📎 ${a.name}](file:${a.id})`);
        text = e.text; pos = e.start;
      } catch (err) { toast((err as Error).message); }
    }
    change(text, [pos, pos]);
  };
  return (
    <div className="byk-editor">
      <div className="byk-toolbar" role="toolbar" aria-label="Mise en forme">
        {TOOLS.map((t) => <button key={t.kind} type="button" className="byk-tool" aria-label={t.label} title={t.label} onMouseDown={(e) => e.preventDefault()} onClick={() => format(t.kind)}>{t.text}</button>)}
        <button type="button" className="byk-tool" aria-label="Insérer une image" title="Image" onClick={() => imgInput.current?.click()}><Icon name="eye" size={18} /></button>
        <button type="button" className="byk-tool" aria-label="Joindre un document" title="Document" onClick={() => docInput.current?.click()}><Icon name="attachment" size={18} /></button>
        <input ref={imgInput} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files?.length) void attach(e.target.files, true); e.target.value = ''; }} />
        <input ref={docInput} type="file" multiple hidden onChange={(e) => { if (e.target.files?.length) void attach(e.target.files, false); e.target.value = ''; }} />
      </div>
      <textarea ref={ref} className="byk-input byk-notebody" rows={14} value={v} aria-label="Contenu de la note"
        placeholder={'Écris librement. # Titre, - liste, - [ ] case, > citation, ``` code, [lien](https://…)'}
        onChange={(e) => change(e.target.value)} onBlur={flush}
        onPaste={(e) => { const imgs = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith('image/')); if (imgs.length) { e.preventDefault(); void attach(imgs, true); } }} />
      <p className="byk-hint">Enregistrement automatique. Images et documents restent sur cet appareil (20 Mo maximum par fichier) et sont inclus dans l'export JSON.</p>
    </div>
  );
}
