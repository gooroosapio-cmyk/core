import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { db } from '../data/db';
import * as J from '../data/journals';
import type { Annotation, JournalBlock, JournalEntry } from '../data/types';
import { MOOD_LABEL, MOODS } from '../domain/journals';
import { useObjectUrl } from './Markdown';
import { Dialog, Icon, IconButton, StarFilled, toast } from './primitives';

const COLORS: Annotation['color'][] = ['jaune', 'rose', 'ciel', 'sauge'];

/** Surligne dans `text` les passages annotés (première occurrence de chaque citation, sans chevauchement). */
function marked(text: string, anns: Annotation[], onPick: (a: Annotation) => void): ReactNode[] {
  const ranges = anns.map((a) => ({ a, i: text.indexOf(a.quote) })).filter((r) => r.i >= 0).sort((x, y) => x.i - y.i);
  const out: ReactNode[] = [];
  let pos = 0;
  for (const { a, i } of ranges) {
    if (i < pos) continue;
    if (i > pos) out.push(text.slice(pos, i));
    out.push(<mark key={a.id} className={`byk-ann is-${a.color}`} tabIndex={0} role="button" aria-label={`Annotation : ${a.text || 'sans commentaire'}`} onClick={() => onPick(a)} onKeyDown={(e) => { if (e.key === 'Enter') onPick(a); }}>{a.quote}</mark>);
    pos = i + a.quote.length;
  }
  if (pos < text.length) out.push(text.slice(pos));
  return out;
}

export interface AnnotationApi {
  add: (a: Omit<Annotation, 'id' | 'createdAt'>) => unknown;
  update: (aid: string, patch: Partial<Pick<Annotation, 'text' | 'color'>>) => unknown;
  remove: (aid: string) => unknown;
}
export type Marker = (blockId: string, text: string) => ReactNode;

/**
 * Lecture annotée générique : le contenu (rendu par `children(txt)`) marque ses passages avec `txt(blockId, texte)` ;
 * sélection d'un passage → « Annoter » (surlignage + commentaire), liste des annotations à côté.
 */
export function Annotated({ anns, api, children, className = '' }: { anns: Annotation[]; api: AnnotationApi; children: (txt: Marker) => ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<{ blockId: string; quote: string; x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<{ blockId: string; quote: string } | null>(null);
  const [focus, setFocus] = useState<string | null>(null);

  useEffect(() => {
    const on = () => {
      const s = document.getSelection();
      if (!s || s.isCollapsed || !root.current) { setSel(null); return; }
      const node = s.anchorNode?.parentElement?.closest<HTMLElement>('[data-block]');
      const q = s.toString().trim();
      if (!node || !root.current.contains(node) || !q || q.length > 400) { setSel(null); return; }
      const r = s.getRangeAt(0).getBoundingClientRect(), box = root.current.getBoundingClientRect();
      setSel({ blockId: node.dataset.block!, quote: q, x: r.left - box.left + r.width / 2, y: r.top - box.top });
    };
    document.addEventListener('selectionchange', on);
    return () => document.removeEventListener('selectionchange', on);
  }, []);

  const pick = (a: Annotation) => { setFocus(a.id); document.getElementById(`ann-${a.id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  const txt: Marker = (blockId, t) => <span data-block={blockId}>{marked(t, anns.filter((a) => a.blockId === blockId), pick)}</span>;

  return (
    <div className={`byk-reader ${className}`} ref={root}>
      {children(txt)}
      {sel && (
        <button type="button" className="byk-reader__pop" style={{ left: sel.x, top: sel.y }} onMouseDown={(e) => e.preventDefault()}
          onClick={() => { setDraft({ blockId: sel.blockId, quote: sel.quote }); setSel(null); }}>
          <Icon name="edit" size={14} />Annoter
        </button>
      )}
      <aside className="byk-reader__notes" aria-label="Annotations">
        <h3>Annotations <span>{anns.length}</span></h3>
        {!anns.length && <p className="byk-hint">Sélectionne un passage du texte puis touche « Annoter » pour le surligner et le commenter.</p>}
        <ul className="byk-plain">{anns.map((a) => (
          <li key={a.id} id={`ann-${a.id}`} className={`byk-reader__note is-${a.color} ${focus === a.id ? 'is-focus' : ''}`}>
            <q>{a.quote}</q>
            <EditableNote a={a} onSave={(text) => void api.update(a.id, { text })} />
            <div className="byk-reader__noteactions">
              {COLORS.map((c) => <button key={c} type="button" className={`byk-reader__dot is-${c} ${a.color === c ? 'is-on' : ''}`} aria-label={`Couleur ${c}`} aria-pressed={a.color === c} onClick={() => void api.update(a.id, { color: c })} />)}
              <span className="byk-grow" />
              <IconButton icon="trash" size={18} label="Supprimer l'annotation" onClick={() => void api.remove(a.id)} />
            </div>
          </li>
        ))}</ul>
      </aside>
      {draft && <AnnotateDialog quote={draft.quote} onClose={() => setDraft(null)} onSave={(text, color) => {
        try { void api.add({ blockId: draft.blockId, quote: draft.quote, text, color }); setDraft(null); document.getSelection()?.removeAllRanges(); toast('Annotation ajoutée.'); } catch (e) { toast((e as Error).message); }
      }} />}
    </div>
  );
}

/** Mode lecture d'une page de journal : page mise en forme et annotations. */
export function JournalReader({ entry, title }: { entry: JournalEntry; title: string }) {
  const api: AnnotationApi = {
    add: (a) => J.addAnnotation(entry.id, a),
    update: (aid, p) => J.updateAnnotation(entry.id, aid, p),
    remove: (aid) => J.removeAnnotation(entry.id, aid),
  };
  return (
    <Annotated anns={entry.annotations ?? []} api={api}>
      {(m) => (
        <article className="byk-reader__page">
          {title && <h2 className="byk-reader__title">{title}</h2>}
          {entry.blocks.map((b) => <ReadBlock key={b.id} b={b} txt={(bb, t) => m(bb.id, t)} />)}
          {!entry.blocks.length && <p className="byk-muted">Page vide.</p>}
        </article>
      )}
    </Annotated>
  );
}

function EditableNote({ a, onSave }: { a: Annotation; onSave: (t: string) => void }) {
  const [v, setV] = useState(a.text);
  useEffect(() => setV(a.text), [a.text]);
  return <textarea className="byk-input byk-reader__ta" rows={2} value={v} placeholder="Ton commentaire…" aria-label="Commentaire de l'annotation" onChange={(e) => setV(e.target.value)} onBlur={() => v !== a.text && onSave(v)} />;
}

function AnnotateDialog({ quote, onClose, onSave }: { quote: string; onClose: () => void; onSave: (text: string, color: Annotation['color']) => void }) {
  const [text, setText] = useState('');
  const [color, setColor] = useState<Annotation['color']>('jaune');
  return (
    <Dialog title="Annoter le passage" onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={() => onSave(text, color)}>Enregistrer l'annotation</button>
    </>}>
      <blockquote className={`byk-reader__quote is-${color}`}>{quote}</blockquote>
      <label className="byk-field"><span className="byk-field__label">Commentaire</span><textarea className="byk-input" rows={3} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Ce que ce passage t'inspire, à vérifier, à relire…" /></label>
      <div className="byk-row" role="radiogroup" aria-label="Couleur du surlignage">
        {COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={color === c} className={`byk-reader__dot is-big is-${c} ${color === c ? 'is-on' : ''}`} aria-label={c} onClick={() => setColor(c)} />)}
      </div>
    </Dialog>
  );
}

function ReadBlock({ b, txt }: { b: JournalBlock; txt: (b: JournalBlock, t: string) => ReactNode }) {
  switch (b.type) {
    case 'heading': return b.text ? <h3 className="byk-reader__h">{txt(b, b.text)}</h3> : null;
    case 'text': return b.text ? <section>{b.label && <h4 className="byk-reader__label">{b.label}</h4>}<p className="byk-reader__p">{txt(b, b.text)}</p></section> : null;
    case 'field': return b.text ? <p className="byk-reader__field"><b>{b.label || 'Champ'}</b>{txt(b, b.text)}</p> : null;
    case 'number': return b.value != null ? <p className="byk-reader__field"><b>{b.label || 'Valeur'}</b>{b.value.toLocaleString('fr-FR')} {b.unit}</p> : null;
    case 'checklist': return b.items.some((i) => i.text.trim()) ? <section>{b.label && <h4 className="byk-reader__label">{b.label}</h4>}<ul className="byk-reader__check">{b.items.filter((i) => i.text.trim()).map((i) => <li key={i.id} className={i.done ? 'is-done' : ''}><Icon name={i.done ? 'check' : 'close'} size={14} />{i.text}</li>)}</ul></section> : null;
    case 'mood': return b.value ? <p className="byk-reader__field"><b>{b.label || 'Humeur'}</b>{MOODS[b.value - 1]} {MOOD_LABEL[b.value - 1]}</p> : null;
    case 'rating': return b.value ? <p className="byk-reader__field"><b>{b.label || 'Note'}</b><span className="byk-reader__stars" role="img" aria-label={`${b.value} sur 5`}>{[1, 2, 3, 4, 5].map((n) => n <= b.value! ? <StarFilled key={n} size={16} /> : <Icon key={n} name="star" size={16} />)}</span></p> : null;
    case 'quote': return b.text ? <blockquote className="byk-reader__quote">{txt(b, b.text)}{b.source && <cite>— {b.source}</cite>}</blockquote> : null;
    case 'image': return b.fileId ? <ReadImage id={b.fileId} caption={b.caption} /> : null;
    case 'divider': return <Divider />;
  }
}

export function Divider() {
  return (
    <div className="byk-jdivider" role="separator">
      <span className="byk-jdivider__line" />
      <svg viewBox="0 0 40 14" width="40" height="14" aria-hidden><path d="M6 7l4-4 4 4-4 4zM16 7l4-5 4 5-4 5zM26 7l4-4 4 4-4 4z" fill="currentColor" /></svg>
      <span className="byk-jdivider__line" />
    </div>
  );
}

export function ReadImage({ id, caption }: { id: string; caption: string }) {
  const f = useLiveQuery(() => db.files.get(id), [id]);
  const url = useObjectUrl(f?.blob);
  return url ? <figure className="byk-reader__fig"><img src={url} alt={caption || ''} />{caption && <figcaption>{caption}</figcaption>}</figure> : null;
}
