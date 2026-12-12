import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState, type ReactNode } from 'react';
import * as K from '../data/atlas';
import { db } from '../data/db';
import type { KBlock, KBlockType, Knowledge } from '../data/types';
import { shrinkImage } from './GoalImages';
import { ReadImage, type Marker } from './JournalReader';
import { useObjectUrl } from './Markdown';
import { AutoField, Icon, IconButton, Menu, toast, type IconName } from './primitives';

const TYPES: { type: KBlockType; icon: IconName }[] = [
  { type: 'text', icon: 'edit' }, { type: 'heading', icon: 'type' }, { type: 'quote', icon: 'quote' }, { type: 'list', icon: 'list' },
  { type: 'image', icon: 'images' }, { type: 'file', icon: 'attachment' }, { type: 'example', icon: 'ideas' }, { type: 'question', icon: 'help' },
  { type: 'table', icon: 'dashboard' }, { type: 'formula', icon: 'graph' }, { type: 'code', icon: 'source' },
];
const ICON = Object.fromEntries(TYPES.map((t) => [t.type, t.icon])) as Record<KBlockType, IconName>;

/** Espace de blocs sous l'essentiel d'une fiche : ajout, modification, déplacement, suppression. */
export function KBlocksEditor({ k }: { k: Knowledge }) {
  const blocks = k.blocks ?? [];
  return (
    <section className="byk-sheet byk-kblocks" aria-labelledby="kb-title">
      <h2 id="kb-title" className="byk-hand byk-sheet__title">Approfondir</h2>
      {!blocks.length && <p className="byk-hint">Ajoute ici tout ce qui enrichit la fiche : texte, citation, liste, image, pièce jointe, exemple personnel, question de rappel, tableau, formule ou code.</p>}
      {blocks.map((b, i) => (
        <div key={b.id} className={`byk-kblock byk-kblock--${b.type}`}>
          <div className="byk-kblock__bar">
            <span className="byk-kblock__type"><Icon name={ICON[b.type]} size={14} />{K.KBLOCK_LABEL[b.type]}</span>
            <span className="byk-grow" />
            <IconButton icon="arrow-left" size={16} className="byk-kblock__up" label="Monter le bloc" disabled={i === 0} onClick={() => void K.moveKBlock(k.id, b.id, -1)} />
            <IconButton icon="arrow-right" size={16} className="byk-kblock__down" label="Descendre le bloc" disabled={i === blocks.length - 1} onClick={() => void K.moveKBlock(k.id, b.id, 1)} />
            <IconButton icon="trash" size={16} label={`Supprimer le bloc ${K.KBLOCK_LABEL[b.type]}`} onClick={() => void K.removeKBlock(k.id, b.id)} />
          </div>
          <BlockEdit kid={k.id} b={b} />
        </div>
      ))}
      <div className="byk-row byk-jtools">
        <Menu label="Ajouter un bloc" icon="plus" className="byk-btnmenu" items={TYPES.map((t) => ({ label: K.KBLOCK_LABEL[t.type], icon: t.icon, onSelect: () => void K.addKBlock(k.id, t.type) }))} />
        <span className="byk-muted">Ajouter un bloc</span>
      </div>
    </section>
  );
}

function BlockEdit({ kid, b }: { kid: string; b: KBlock }) {
  const up = (p: Partial<KBlock>) => void K.updateKBlock(kid, b.id, p);
  switch (b.type) {
    case 'heading': return <AutoField value={b.text} label="Titre du bloc" className="byk-kblock__h" placeholder="Intertitre" onSave={(v) => up({ text: v })} />;
    case 'text': return <AutoField value={b.text} label="Texte" multiline rows={4} placeholder="Texte libre (Markdown simple : **gras**, listes…)" onSave={(v) => up({ text: v })} />;
    case 'example': return <AutoField value={b.text} label="Exemple personnel" multiline rows={3} placeholder="Une situation vécue où cette idée s'applique…" onSave={(v) => up({ text: v })} />;
    case 'formula': return <AutoField value={b.text} label="Formule" className="byk-kblock__formula" placeholder="Ex. A = P × (1 + r)ⁿ" onSave={(v) => up({ text: v })} />;
    case 'code': return <>
      <AutoField value={b.lang} label="Langage" placeholder="Langage (facultatif)" onSave={(v) => up({ lang: v.slice(0, 30) })} />
      <AutoField value={b.text} label="Code" multiline rows={5} className="byk-kblock__code" placeholder="Code…" onSave={(v) => up({ text: v })} />
    </>;
    case 'quote': return <>
      <AutoField value={b.text} label="Citation" multiline rows={2} placeholder="« … »" onSave={(v) => up({ text: v })} />
      <AutoField value={b.source} label="Source de la citation" placeholder="Auteur, livre, page…" onSave={(v) => up({ source: v })} />
    </>;
    case 'question': return <>
      <AutoField value={b.q} label="Question" multiline rows={2} placeholder="Question à se poser de mémoire" onSave={(v) => up({ q: v })} />
      <AutoField value={b.a} label="Réponse" multiline rows={2} placeholder="Réponse attendue" onSave={(v) => up({ a: v })} />
    </>;
    case 'list': return <ListEdit kid={kid} b={b} />;
    case 'table': return <TableEdit kid={kid} b={b} />;
    case 'image': case 'file': return <FileEdit kid={kid} b={b} />;
  }
}

function ListEdit({ kid, b }: { kid: string; b: Extract<KBlock, { type: 'list' }> }) {
  const set = (items: string[]) => void K.updateKBlock(kid, b.id, { items });
  return (
    <div className="byk-kblock__list">
      <label className="byk-switch"><input type="checkbox" checked={b.ordered} onChange={(e) => void K.updateKBlock(kid, b.id, { ordered: e.target.checked })} /> Liste numérotée</label>
      {b.items.map((it, i) => (
        <div key={i} className="byk-row">
          <span className="byk-kblock__bullet" aria-hidden>{b.ordered ? `${i + 1}.` : '•'}</span>
          <AutoField value={it} label={`Élément ${i + 1}`} className="byk-grow" placeholder="Élément" onSave={(v) => set(b.items.map((x, j) => (j === i ? v : x)))} />
          <IconButton icon="close" size={16} label={`Retirer l'élément ${i + 1}`} onClick={() => set(b.items.filter((_x, j) => j !== i))} />
        </div>
      ))}
      <button type="button" className="byk-link" onClick={() => set([...b.items, ''])}>+ Ajouter un élément</button>
    </div>
  );
}

function TableEdit({ kid, b }: { kid: string; b: Extract<KBlock, { type: 'table' }> }) {
  const set = (rows: string[][]) => void K.updateKBlock(kid, b.id, { rows });
  const cols = Math.max(1, ...b.rows.map((r) => r.length));
  return (
    <div className="byk-kblock__tablewrap">
      <table className="byk-kblock__table">
        <tbody>{b.rows.map((r, i) => (
          <tr key={i}>{Array.from({ length: cols }, (_x, j) => (
            <td key={j}><input className="byk-input" aria-label={`Ligne ${i + 1}, colonne ${j + 1}`} defaultValue={r[j] ?? ''}
              onBlur={(e) => { if ((r[j] ?? '') !== e.target.value) set(b.rows.map((row, x) => (x === i ? Array.from({ length: cols }, (_y, y) => (y === j ? e.target.value : row[y] ?? '')) : row))); }} /></td>
          ))}</tr>
        ))}</tbody>
      </table>
      <div className="byk-row">
        <button type="button" className="byk-link" onClick={() => set([...b.rows, Array(cols).fill('')])}>+ Ligne</button>
        <button type="button" className="byk-link" onClick={() => set(b.rows.map((r) => [...r, '']))}>+ Colonne</button>
        {b.rows.length > 1 && <button type="button" className="byk-link" onClick={() => set(b.rows.slice(0, -1))}>− Ligne</button>}
        {cols > 1 && <button type="button" className="byk-link" onClick={() => set(b.rows.map((r) => r.slice(0, cols - 1)))}>− Colonne</button>}
      </div>
      <p className="byk-hint">La première ligne sert d'en-tête.</p>
    </div>
  );
}

function FileEdit({ kid, b }: { kid: string; b: Extract<KBlock, { type: 'image' | 'file' }> }) {
  const f = useLiveQuery(() => (b.fileId ? db.files.get(b.fileId) : undefined), [b.fileId]);
  const url = useObjectUrl(b.type === 'image' ? f?.blob : undefined);
  const input = useRef<HTMLInputElement>(null);
  const pick = async (file?: File) => {
    if (!file) return;
    try { await K.setKBlockFile(kid, b.id, b.type === 'image' ? await shrinkImage(file) : file); } catch (e) { toast((e as Error).message); }
  };
  return (
    <figure className="byk-jimage">
      {b.type === 'image' && url ? <img src={url} alt={b.caption || 'Image de la fiche'} />
        : f ? <p className="byk-kblock__file"><Icon name="attachment" size={18} />{f.name} <span className="byk-muted">({Math.max(1, Math.round(f.size / 1024))} Ko)</span></p>
        : <button type="button" className="byk-jimage__pick" onClick={() => input.current?.click()}><Icon name={b.type === 'image' ? 'images' : 'attachment'} size={28} /><span>{b.type === 'image' ? 'Choisir une image' : 'Joindre un fichier'}</span></button>}
      <input ref={input} type="file" accept={b.type === 'image' ? 'image/*' : undefined} hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      <figcaption>
        <AutoField value={b.caption} onSave={(v) => void K.updateKBlock(kid, b.id, { caption: v.slice(0, 160) })} label="Légende" placeholder="Légende" />
        {f && <button type="button" className="byk-link" onClick={() => input.current?.click()}>Remplacer</button>}
      </figcaption>
    </figure>
  );
}

/** Rendu de lecture d'un bloc (annotable pour les textes). */
export function KBlockRead({ b, txt }: { b: KBlock; txt: Marker }) {
  switch (b.type) {
    case 'heading': return b.text ? <h3 className="byk-reader__h">{txt(b.id, b.text)}</h3> : null;
    case 'text': return b.text ? <p className="byk-reader__p">{txt(b.id, b.text)}</p> : null;
    case 'example': return b.text ? <section className="byk-kread__example"><h4 className="byk-reader__label"><Icon name="ideas" size={14} />Exemple personnel</h4><p className="byk-reader__p">{txt(b.id, b.text)}</p></section> : null;
    case 'formula': return b.text ? <p className="byk-kread__formula">{b.text}</p> : null;
    case 'code': return b.text ? <pre className="byk-kread__code"><code>{b.text}</code>{b.lang && <small>{b.lang}</small>}</pre> : null;
    case 'quote': return b.text ? <blockquote className="byk-reader__quote">{txt(b.id, b.text)}{b.source && <cite>— {b.source}</cite>}</blockquote> : null;
    case 'question': return b.q ? <Question q={b.q} a={b.a} /> : null;
    case 'list': { const items = b.items.filter((x) => x.trim()); if (!items.length) return null; const L = b.ordered ? 'ol' : 'ul'; return <L className="byk-kread__list">{items.map((x, i) => <li key={i}>{x}</li>)}</L>; }
    case 'table': return b.rows.some((r) => r.some((c) => c.trim())) ? (
      <div className="byk-kread__tablewrap"><table className="byk-kread__table"><thead><tr>{b.rows[0].map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>
        <tbody>{b.rows.slice(1).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>) : null;
    case 'image': return b.fileId ? <ReadImage id={b.fileId} caption={b.caption} /> : null;
    case 'file': return b.fileId ? <ReadFile id={b.fileId} caption={b.caption} /> : null;
  }
}

function Question({ q, a }: { q: string; a: string }): ReactNode {
  const [show, setShow] = useState(false);
  return (
    <section className="byk-kread__q">
      <h4 className="byk-reader__label"><Icon name="help" size={14} />Question de rappel</h4>
      <p className="byk-reader__p"><strong>{q}</strong></p>
      {a && (show ? <p className="byk-reader__p">{a}</p> : <button type="button" className="byk-btn byk-btn--sm" onClick={() => setShow(true)}><Icon name="eye" size={16} />Afficher la réponse</button>)}
    </section>
  );
}

function ReadFile({ id, caption }: { id: string; caption: string }) {
  const f = useLiveQuery(() => db.files.get(id), [id]);
  const url = useObjectUrl(f?.blob);
  return f && url ? <p className="byk-kblock__file"><Icon name="attachment" size={18} /><a href={url} download={f.name}>{f.name}</a>{caption && <span className="byk-muted"> · {caption}</span>}</p> : null;
}
