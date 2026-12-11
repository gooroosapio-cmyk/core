import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, type ReactNode } from 'react';
import { db } from '../data/db';
import type { Attachment } from '../data/types';
import { parseMarkdown, type Inline } from '../domain/markdown';
import { Icon } from './primitives';

/** URL locale (blob:) d'une pièce jointe, libérée au démontage. */
export function useObjectUrl(blob: Blob | undefined) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) { setUrl(undefined); return; }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export const fmtSize = (n: number) => (n < 1024 ? `${n} o` : n < 1024 * 1024 ? `${Math.round(n / 1024)} Ko` : `${(n / 1024 / 1024).toFixed(1)} Mo`);

function FileImage({ id, alt }: { id: string; alt: string }) {
  const f = useLiveQuery(() => db.files.get(id), [id]);
  const url = useObjectUrl(f?.blob);
  if (f === undefined) return <span className="byk-md__missing">[image indisponible]</span>;
  return url ? <img className="byk-md__img" src={url} alt={alt || f.name} loading="lazy" /> : null;
}

export function FileLink({ file, label }: { file: Attachment; label?: string }) {
  const url = useObjectUrl(file.blob);
  return (
    <a className="byk-md__file" href={url} download={file.name} target="_blank" rel="noopener">
      <Icon name="link" size={16} />{label || file.name}<span className="byk-muted"> · {fmtSize(file.size)}</span>
    </a>
  );
}

function FileRef({ id, label }: { id: string; label: string }) {
  const f = useLiveQuery(() => db.files.get(id), [id]);
  if (!f) return <span className="byk-md__missing">[{label} — pièce jointe supprimée]</span>;
  return <FileLink file={f} label={label} />;
}

function inline(nodes: Inline[]): ReactNode[] {
  return nodes.map((n, i) => {
    switch (n.t) {
      case 'text': return n.v.split('\n').flatMap((part, j) => (j ? [<br key={`${i}-${j}`} />, part] : [part]));
      case 'b': return <strong key={i}>{inline(n.c)}</strong>;
      case 'i': return <em key={i}>{inline(n.c)}</em>;
      case 'code': return <code key={i}>{n.v}</code>;
      case 'link': return <a key={i} href={n.href} target="_blank" rel="noopener noreferrer">{inline(n.c)}</a>;
      case 'img': return <FileImage key={i} id={n.id} alt={n.alt} />;
      case 'file': return <FileRef key={i} id={n.id} label={n.label} />;
    }
  });
}

/** Rendu sûr (éléments React, aucun HTML injecté). Les cases sont cochables si `onToggle` est fourni. */
export function Markdown({ src, onToggle }: { src: string; onToggle?: (line: number) => void }) {
  const blocks = parseMarkdown(src);
  if (!blocks.length) return <p className="byk-muted">Note vide.</p>;
  return (
    <div className="byk-md">
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'h': { const H = (`h${b.level + 2}`) as 'h3' | 'h4' | 'h5'; return <H key={i}>{inline(b.c)}</H>; }
          case 'p': return <p key={i}>{inline(b.c)}</p>;
          case 'ul': return <ul key={i}>{b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}</ul>;
          case 'ol': return <ol key={i}>{b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}</ol>;
          case 'quote': return <blockquote key={i}>{inline(b.c)}</blockquote>;
          case 'code': return <pre key={i}><code>{b.v}</code></pre>;
          case 'todo': return (
            <ul key={i} className="byk-md__todo">{b.items.map((it) => (
              <li key={it.line} className={it.done ? 'is-done' : ''}>
                <label><input type="checkbox" checked={it.done} disabled={!onToggle} onChange={() => onToggle?.(it.line)} /><span>{inline(it.c)}</span></label>
              </li>
            ))}</ul>
          );
        }
      })}
    </div>
  );
}
