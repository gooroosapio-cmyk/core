import { useLiveQuery } from 'dexie-react-hooks';
import { useRef } from 'react';
import { addAttachment, deleteAttachment } from '../data/atlas';
import { db } from '../data/db';
import type { Attachment, Task } from '../data/types';
import { fmtSize, useObjectUrl } from './Markdown';
import { Icon, IconButton, toast } from './primitives';

/** Vignette d'une pièce jointe : image en aperçu, sinon icône de type. */
export function FileThumb({ file, onRemove }: { file: Attachment; onRemove?: () => void }) {
  const url = useObjectUrl(file.blob);
  const isImg = file.type.startsWith('image/');
  const ext = (file.name.split('.').pop() ?? '').slice(0, 4).toUpperCase();
  return (
    <li className="byk-thumb">
      <a className="byk-thumb__link" href={url} download={file.name} target="_blank" rel="noopener" aria-label={`Ouvrir ${file.name}`}>
        {isImg && url ? <img src={url} alt="" loading="lazy" /> : <span className="byk-thumb__ext" aria-hidden>{file.type === 'application/pdf' ? 'PDF' : ext || 'FIC'}</span>}
      </a>
      <span className="byk-thumb__name" title={file.name}>{file.name}<small>{fmtSize(file.size)}</small></span>
      {onRemove && <IconButton icon="trash" label={`Supprimer la pièce jointe ${file.name}`} onClick={onRemove} />}
    </li>
  );
}

/** Pièces jointes directement attachées à une tâche (hors notes). Elles apparaissent dans les médias de la liste. */
export function TaskAttachments({ task }: { task: Task }) {
  const files = useLiveQuery(() => db.files.where('taskId').equals(task.id).toArray(), [task.id]) ?? [];
  const input = useRef<HTMLInputElement>(null);
  const add = async (list: FileList | null) => {
    for (const f of Array.from(list ?? [])) {
      try { await addAttachment('', task.id, f); } catch (e) { toast((e as Error).message); }
    }
    if (input.current) input.current.value = '';
  };
  return (
    <section className="byk-sheet" aria-labelledby={`att-${task.id}`}>
      <div className="byk-sheet__head">
        <h3 id={`att-${task.id}`} className="byk-hand byk-sheet__title">Pièces jointes{files.length ? ` (${files.length})` : ''}</h3>
        <button type="button" className="byk-btn byk-btn--ghost" onClick={() => input.current?.click()}><Icon name="attachment" size={18} /> Ajouter</button>
        <input ref={input} type="file" multiple hidden aria-label="Ajouter des pièces jointes à la tâche" onChange={(e) => void add(e.target.files)} />
      </div>
      {files.length === 0
        ? <p className="byk-hint">Photos, PDF, documents (20 Mo max par fichier). Ils apparaissent dans les médias de la liste et ne quittent l'appareil que si la synchronisation est activée.</p>
        : <ul className="byk-plain byk-thumbs">{files.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((f) => (
            <FileThumb key={f.id} file={f} onRemove={() => { if (confirm(`Supprimer « ${f.name} » ?`)) void deleteAttachment(f.id); }} />
          ))}</ul>}
    </section>
  );
}
