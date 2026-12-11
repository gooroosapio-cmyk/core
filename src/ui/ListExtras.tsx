import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../data/db';
import type { Attachment, Knowledge, Note, Resource, Task } from '../data/types';
import { plainText } from '../domain/markdown';
import { Dialog, Icon, type IconName } from './primitives';
import { ResourceLogo } from './ResourceParts';
import { FileThumb } from './TaskAttachments';

type Pane = 'notes' | 'res' | 'kn' | 'media';
const safeUrl = (u: string) => /^https?:\/\//i.test(u) ? u : /^[a-z][\w+.-]*:\/\//i.test(u) && !/^(javascript|data|vbscript):/i.test(u) ? u : '';

/** Données complémentaires d'une liste : notes, ressources, connaissances et médias de ses tâches. */
export function ListExtras({ tasks, onOpenTask }: { tasks: Task[]; onOpenTask: (id: string) => void }) {
  const ids = tasks.map((t) => t.id);
  const key = ids.join(',');
  const notes = useLiveQuery(() => (ids.length ? db.notes.where('taskId').anyOf(ids).toArray() : []), [key]) ?? [];
  const res = useLiveQuery(() => (ids.length ? db.resources.where('taskIds').anyOf(ids).distinct().toArray() : []), [key]) ?? [];
  const kn = useLiveQuery(() => (ids.length ? db.knowledge.where('taskIds').anyOf(ids).distinct().toArray() : []), [key]) ?? [];
  const files = useLiveQuery(() => (ids.length ? db.files.where('taskId').anyOf(ids).toArray() : []), [key]) ?? [];
  const [pane, setPane] = useState<Pane | null>(null);
  const [links, setLinks] = useState(false);
  const nav = useNavigate();
  const title = new Map(tasks.map((t) => [t.id, t.title]));
  const liveNotes = notes.filter((n) => !n.archived).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const shortcuts = res.flatMap((r) => [
    r.website && safeUrl(r.website) ? { r, url: safeUrl(r.website), label: 'Site' } : null,
    r.appUrl && safeUrl(r.appUrl) ? { r, url: safeUrl(r.appUrl), label: 'Application' } : null,
  ].filter(Boolean) as { r: Resource; url: string; label: string }[]);
  const images = files.filter((f) => f.type.startsWith('image/'));

  const card = (k: Pane, icon: IconName, label: string, count: number, preview: string[]) => (
    <li key={k}>
      <button type="button" className={`byk-xcard byk-xcard--${k}`} onClick={() => setPane(k)} aria-label={`${label} : ${count}`}>
        <span className="byk-xcard__head"><span className="byk-xcard__ico" aria-hidden><Icon name={icon} size={18} /></span><strong>{label}</strong><b>{count}</b></span>
        <span className="byk-xcard__preview">{preview.length ? preview.slice(0, 2).map((p, i) => <span key={i}>{p}</span>) : <span className="byk-muted">Rien pour l'instant</span>}</span>
      </button>
    </li>
  );

  return (
    <section className="byk-extras" aria-label="Données complémentaires de la liste">
      <div className="byk-extras__bar">
        <h2 className="byk-extras__title">Compléments</h2>
        <button type="button" className="byk-btn byk-btn--ghost byk-extras__links" onClick={() => setLinks(true)} disabled={!shortcuts.length} title={shortcuts.length ? '' : 'Ajoute un site ou une application à une ressource liée'}>
          <Icon name="link" size={16} /> Liens et applications{shortcuts.length ? ` (${shortcuts.length})` : ''}
        </button>
      </div>
      <ul className="byk-extras__grid">
        {card('notes', 'note', 'Notes', liveNotes.length, liveNotes.map((n) => n.title || plainText(n.body).slice(0, 60)))}
        {card('res', 'source', 'Ressources', res.length, res.map((r) => r.name))}
        {card('kn', 'atlas', 'Connaissances', kn.length, kn.map((k) => k.title))}
        <li>
          <button type="button" className="byk-xcard byk-xcard--media" onClick={() => setPane('media')} aria-label={`Pièces jointes : ${files.length}`}>
            <span className="byk-xcard__head"><span className="byk-xcard__ico" aria-hidden><Icon name="images" size={18} /></span><strong>Pièces jointes</strong><b>{files.length}</b></span>
            <span className="byk-xcard__preview">{images.length ? <span className="byk-xcard__mini">{images.slice(0, 4).map((f) => <MiniImg key={f.id} file={f} />)}</span> : files.length ? files.slice(0, 2).map((f) => <span key={f.id}>{f.name}</span>) : <span className="byk-muted">Rien pour l'instant</span>}</span>
          </button>
        </li>
      </ul>
      {pane && (
        <Dialog title={{ notes: 'Notes de la liste', res: 'Ressources de la liste', kn: 'Connaissances de la liste', media: 'Médias et pièces jointes' }[pane]} onClose={() => setPane(null)} wide>
          {pane === 'notes' && <ItemList empty="Aucune note dans les tâches de cette liste." items={liveNotes.map((n: Note) => ({ id: n.id, title: n.title || plainText(n.body).split('\n')[0] || 'Note sans titre', sub: title.get(n.taskId) ?? '', go: () => { setPane(null); onOpenTask(n.taskId); } }))} />}
          {pane === 'res' && <ItemList empty="Aucune ressource liée." items={res.map((r: Resource) => ({ id: r.id, title: r.name, sub: r.category, lead: <ResourceLogo r={r} size={28} />, go: () => nav(`/ressources/${r.id}`) }))} />}
          {pane === 'kn' && <ItemList empty="Aucune connaissance liée." items={kn.map((k: Knowledge) => ({ id: k.id, title: k.title, sub: k.category, go: () => nav(`/savoirs/${k.id}`) }))} />}
          {pane === 'media' && (files.length
            ? <ul className="byk-plain byk-thumbs">{files.map((f) => <FileThumb key={f.id} file={f} />)}</ul>
            : <p className="byk-hint">Ajoute des pièces jointes depuis la fiche d'une tâche (section « Pièces jointes ») ou dans ses notes.</p>)}
        </Dialog>
      )}
      {links && (
        <Dialog title="Liens et applications" onClose={() => setLinks(false)}>
          <p className="byk-hint">Raccourcis vers les sites et applications des ressources liées aux tâches de la liste. Ils s'ouvrent hors de B.I.KUGAN.</p>
          <ul className="byk-plain byk-extras__linklist">{shortcuts.map((s) => (
            <li key={s.r.id + s.label}><a className="byk-result" href={s.url} target="_blank" rel="noopener noreferrer">
              <ResourceLogo r={s.r} size={28} /><span className="byk-result__body"><span className="byk-result__title">{s.r.name}</span><span className="byk-result__origin">{s.label} · {s.url.replace(/^https?:\/\//, '').slice(0, 48)}</span></span><Icon name="arrow-right" size={16} />
            </a></li>
          ))}</ul>
        </Dialog>
      )}
    </section>
  );
}

function MiniImg({ file }: { file: Attachment }) {
  const [url] = useState(() => URL.createObjectURL(file.blob));
  return <img src={url} alt="" loading="lazy" onLoad={() => setTimeout(() => URL.revokeObjectURL(url), 1000)} />;
}

function ItemList({ items, empty }: { items: { id: string; title: string; sub: string; lead?: React.ReactNode; go: () => void }[]; empty: string }) {
  if (!items.length) return <p className="byk-hint">{empty}</p>;
  return <ul className="byk-plain">{items.map((i) => (
    <li key={i.id}><button type="button" className="byk-result" onClick={i.go}>{i.lead}<span className="byk-result__body"><span className="byk-result__title">{i.title}</span>{i.sub && <span className="byk-result__origin">{i.sub}</span>}</span></button></li>
  ))}</ul>;
}
