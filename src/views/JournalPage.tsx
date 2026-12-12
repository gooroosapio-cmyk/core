import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../data/db';
import * as J from '../data/journals';
import type { BlockType, JournalBlock, JournalEntry, Sticker } from '../data/types';
import { longDay } from '../domain/dates';
import { BLOCK_LABEL, MODEL, MOOD_LABEL, MOODS, STICKERS } from '../domain/journals';
import { shrinkImage } from '../ui/GoalImages';
import { useObjectUrl } from '../ui/Markdown';
import { Divider, JournalReader } from '../ui/JournalReader';
import { AutoField, Dialog, EmptyState, Icon, IconButton, Menu, StarFilled, toast } from '../ui/primitives';

const ADDABLE: BlockType[] = ['text', 'heading', 'field', 'checklist', 'number', 'mood', 'rating', 'quote', 'image', 'divider'];

/** Éditeur d'une page : blocs typés, enregistrés au fil de la saisie, et autocollants déplaçables. */
export function JournalPage({ journalId, entryId }: { journalId: string; entryId: string }) {
  const e = J.useEntry(entryId);
  const journal = useLiveQuery(() => db.journals.get(journalId), [journalId]);
  const nav = useNavigate();
  const [stickers, setStickers] = useState(false);
  const [reading, setReading] = useState(false);
  if (e === undefined || journal === undefined) {
    return <div className="byk-view"><div className="byk-page"><EmptyState title="Page introuvable"><button type="button" className="byk-link" onClick={() => nav(`/journaux/${journalId}`)}>Retour au journal</button></EmptyState></div></div>;
  }
  const remove = async () => {
    if (!confirm('Supprimer cette page et ses images ? Cette action est définitive.')) return;
    await J.deleteEntry(e.id); nav(`/journaux/${journalId}`); toast('Page supprimée.');
  };
  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <IconButton icon="arrow-left" label="Retour au journal" onClick={() => nav(`/journaux/${journalId}`)} />
          <div>
            <p className="byk-viewhead__date">{journal.title} · {MODEL[journal.model].label}</p>
            <h1 className="byk-hand byk-viewhead__title">{longDay(e.date)}</h1>
          </div>
          <button type="button" className={`byk-iconbtn byk-fav ${e.favorite ? 'is-on' : ''}`} aria-pressed={e.favorite} aria-label={e.favorite ? 'Retirer la page des favoris' : 'Ajouter la page aux favoris'} onClick={() => void J.updateEntry(e.id, { favorite: !e.favorite })}>
            {e.favorite ? <StarFilled size={22} /> : <Icon name="star" size={22} />}
          </button>
          <button type="button" className={`byk-btn byk-btn--sm byk-jmode ${reading ? 'byk-btn--accent' : ''}`} aria-pressed={reading} onClick={() => setReading((r) => !r)}>
            <Icon name={reading ? 'edit' : 'book'} size={18} />{reading ? 'Écrire' : 'Lire'}
          </button>
          <Menu label="Options de la page" items={[{ label: 'Supprimer la page', icon: 'trash', danger: true, onSelect: () => void remove() }]} />
        </div>
      </header>
      <div className="byk-page">
        {reading ? (
          <div className={`byk-jsheet byk-jsheet--${journal.model} is-reading`}>
            <StickerLayer e={e} readOnly />
            <JournalReader entry={e} title={e.title} />
          </div>
        ) : <>
        <article className={`byk-jsheet byk-jsheet--${journal.model}`}>
          <StickerLayer e={e} />
          <div className="byk-jsheet__top">
            <AutoField value={e.title} onSave={(v) => void J.updateEntry(e.id, { title: v.slice(0, 120) })} label="Titre de la page" placeholder="Titre (facultatif)" className="byk-jsheet__title" />
            <label className="byk-jsheet__date"><span className="byk-sr">Date de la page</span>
              <input type="date" className="byk-input" value={e.date} onChange={(ev) => ev.target.value && void J.updateEntry(e.id, { date: ev.target.value })} /></label>
          </div>
          {e.blocks.map((b, i) => <BlockView key={b.id} entry={e} b={b} first={i === 0} last={i === e.blocks.length - 1} />)}
          {!e.blocks.length && <p className="byk-muted">Page vide : ajoute un bloc.</p>}
        </article>
        <div className="byk-row byk-jtools">
          <Menu label="Ajouter un bloc" icon="plus" className="byk-btnmenu" items={ADDABLE.map((t) => ({ label: BLOCK_LABEL[t], onSelect: () => void J.addBlock(e.id, t) }))} />
          <span className="byk-muted">Ajouter un bloc</span>
          <span className="byk-grow" />
          <button type="button" className="byk-btn" onClick={() => setStickers(true)}>🌸 Autocollants</button>
        </div>
        </>}
      </div>
      {stickers && (
        <Dialog title="Autocollants" onClose={() => setStickers(false)}>
          <p className="byk-muted">Touche un autocollant pour le coller sur la page, puis fais-le glisser où tu veux (ou flèches du clavier).</p>
          <div className="byk-stickers">
            {STICKERS.map((s) => <button key={s} type="button" className="byk-stickerbtn" aria-label={`Coller ${s}`} onClick={() => { void J.addSticker(e.id, s); toast(`${s} collé sur la page.`); }}>{s}</button>)}
          </div>
          {e.stickers.length > 0 && <>
            <h3 className="byk-field__label">Sur cette page</h3>
            <div className="byk-stickers">
              {e.stickers.map((s) => <button key={s.id} type="button" className="byk-stickerbtn is-placed" aria-label={`Retirer ${s.emoji}`} onClick={() => void J.removeSticker(e.id, s.id)}>{s.emoji}<span aria-hidden>×</span></button>)}
            </div>
            <h3 className="byk-field__label">Taille</h3>
            <ul className="byk-plain byk-stsizes">{e.stickers.map((s) => (
              <li key={s.id}><span style={{ fontSize: `${1.2 * s.size}rem` }} aria-hidden>{s.emoji}</span>
                <input type="range" min={0.5} max={3} step={0.25} value={s.size} aria-label={`Taille de ${s.emoji}`} aria-valuetext={`${Math.round(s.size * 100)} %`} onChange={(ev) => void J.updateSticker(e.id, s.id, { size: Number(ev.target.value) })} />
                <span className="byk-muted">{Math.round(s.size * 100)} %</span></li>
            ))}</ul>
            <p className="byk-hint">Astuce : sur la page, les touches + et − agrandissent ou réduisent l'autocollant sélectionné.</p>
          </>}
        </Dialog>
      )}
    </div>
  );
}

function BlockView({ entry, b, first, last }: { entry: JournalEntry; b: JournalBlock; first: boolean; last: boolean }) {
  const id = entry.id;
  const upd = (patch: Partial<JournalBlock>) => void J.updateBlock(id, b.id, patch);
  const name = 'label' in b && b.label ? b.label : BLOCK_LABEL[b.type];
  const tools = (
    <Menu label={`Options du bloc « ${name} »`} className="byk-jblock__menu" items={[
      { label: 'Monter', icon: 'arrow-left', disabled: first, onSelect: () => void J.moveBlock(id, b.id, -1) },
      { label: 'Descendre', icon: 'arrow-right', disabled: last, onSelect: () => void J.moveBlock(id, b.id, 1) },
      ...ADDABLE.filter((t) => t !== 'divider').slice(0, 5).map((t) => ({ label: `Insérer dessous : ${BLOCK_LABEL[t].toLowerCase()}`, icon: 'plus' as const, onSelect: () => void J.addBlock(id, t, b.id) })),
      { label: 'Supprimer le bloc', icon: 'trash', danger: true, onSelect: () => void J.removeBlock(id, b.id) },
    ]} />
  );
  const label = (ph: string) => 'label' in b && (
    <AutoField value={b.label} onSave={(v) => upd({ label: v.slice(0, 60) } as Partial<JournalBlock>)} label={`Intitulé du bloc ${BLOCK_LABEL[b.type].toLowerCase()}`} placeholder={ph} className="byk-jblock__label" />
  );
  let body: React.ReactNode;
  switch (b.type) {
    case 'heading':
      body = <AutoField value={b.text} onSave={(v) => upd({ text: v })} label="Titre de section" placeholder="Titre de section" className="byk-jblock__heading" />;
      break;
    case 'text':
      body = <>{label('Intitulé (facultatif)')}<AutoField multiline rows={4} value={b.text} onSave={(v) => upd({ text: v })} label={b.label || 'Texte'} placeholder="Écris ici…" className="byk-jblock__text" /></>;
      break;
    case 'field':
      body = <div className="byk-jfield">{label('Intitulé')}<AutoField value={b.text} onSave={(v) => upd({ text: v })} label={b.label || 'Champ'} placeholder="…" /></div>;
      break;
    case 'number':
      body = (
        <div className="byk-jfield">{label('Intitulé')}
          <span className="byk-jnum">
            <NumberInput value={b.value} label={b.label || 'Valeur'} onSave={(v) => upd({ value: v })} />
            <AutoField value={b.unit} onSave={(v) => upd({ unit: v.slice(0, 12) })} label={`Unité de ${b.label || 'la valeur'}`} placeholder="unité" className="byk-jnum__unit" />
          </span>
        </div>
      );
      break;
    case 'checklist':
      body = <Checklist entryId={id} b={b} label={label('Intitulé de la liste')} />;
      break;
    case 'mood':
      body = (
        <>{label('Humeur')}
          <div className="byk-moods" role="radiogroup" aria-label={b.label || 'Humeur'}>
            {MOODS.map((m, i) => (
              <button key={m} type="button" role="radio" aria-checked={b.value === i + 1} aria-label={MOOD_LABEL[i]} title={MOOD_LABEL[i]} className={`byk-mood ${b.value === i + 1 ? 'is-on' : ''}`}
                onClick={() => upd({ value: b.value === i + 1 ? null : i + 1 })}>{m}</button>
            ))}
          </div>
        </>
      );
      break;
    case 'rating':
      body = (
        <>{label('Note')}
          <div className="byk-rating" role="radiogroup" aria-label={b.label || 'Note'}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={b.value === n} aria-label={`${n} sur 5`} className={`byk-rating__star ${(b.value ?? 0) >= n ? 'is-on' : ''}`}
                onClick={() => upd({ value: b.value === n ? null : n })}>{(b.value ?? 0) >= n ? <StarFilled size={26} /> : <Icon name="star" size={26} />}</button>
            ))}
          </div>
        </>
      );
      break;
    case 'quote':
      body = (
        <blockquote className="byk-jquote">
          <AutoField multiline rows={2} value={b.text} onSave={(v) => upd({ text: v })} label="Citation" placeholder="« Une phrase à garder »" />
          <AutoField value={b.source} onSave={(v) => upd({ source: v })} label="Source de la citation" placeholder="— source" className="byk-jquote__src" />
        </blockquote>
      );
      break;
    case 'image':
      body = <ImageBlock entryId={id} b={b} />;
      break;
    case 'divider':
      body = <Divider />;
      break;
  }
  return <section className={`byk-jblock byk-jblock--${b.type}`} aria-label={name}>{body}{tools}</section>;
}

function NumberInput({ value, label, onSave }: { value: number | null; label: string; onSave: (v: number | null) => void }) {
  const [v, setV] = useState(value === null ? '' : String(value).replace('.', ','));
  useEffect(() => { setV(value === null ? '' : String(value).replace('.', ',')); }, [value]);
  const commit = () => {
    const t = v.trim().replace(/\s/g, '').replace(',', '.');
    if (!t) { if (value !== null) onSave(null); return; }
    const n = Number(t);
    if (!Number.isFinite(n)) { toast(`« ${v} » n'est pas un nombre.`); return; }
    if (n !== value) onSave(n);
  };
  return <input className="byk-input byk-jnum__val" inputMode="decimal" value={v} aria-label={label} placeholder="0" onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />;
}

function Checklist({ entryId, b, label }: { entryId: string; b: Extract<JournalBlock, { type: 'checklist' }>; label: React.ReactNode }) {
  type CL = Extract<JournalBlock, { type: 'checklist' }>;
  const edit = (f: (items: CL['items']) => CL['items']) => void J.editBlock<CL>(entryId, b.id, (cur) => ({ items: f(cur.items) }));
  const filled = b.items.filter((i) => i.text.trim());
  const done = filled.filter((i) => i.done).length;
  return (
    <>
      {label}
      {filled.length > 0 && <div className="byk-jcheck__bar" aria-hidden><span style={{ width: `${(done / filled.length) * 100}%` }} /></div>}
      <ul className="byk-plain byk-jcheck">
        {b.items.map((it, i) => (
          <li key={it.id} className={it.done ? 'is-done' : ''}>
            <input type="checkbox" checked={it.done} aria-label={`Cocher « ${it.text || `case ${i + 1}`} »`} onChange={() => edit((items) => items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))} />
            <AutoField value={it.text} onSave={(v) => edit((items) => items.map((x) => (x.id === it.id ? { ...x, text: v.slice(0, 200) } : x)))} label={`Case ${i + 1}`} placeholder="…" />
            <IconButton icon="close" size={18} label={`Retirer la case ${i + 1}`} onClick={() => edit((items) => items.filter((x) => x.id !== it.id))} />
          </li>
        ))}
      </ul>
      <button type="button" className="byk-link" onClick={() => edit((items) => [...items, { id: crypto.randomUUID(), text: '', done: false }])}><Icon name="plus" size={16} /> Ajouter une case</button>
    </>
  );
}

function ImageBlock({ entryId, b }: { entryId: string; b: Extract<JournalBlock, { type: 'image' }> }) {
  const f = useLiveQuery(() => (b.fileId ? db.files.get(b.fileId) : undefined), [b.fileId]);
  const url = useObjectUrl(f?.blob);
  const input = useRef<HTMLInputElement>(null);
  const pick = async (file?: File) => {
    if (!file) return;
    try { await J.setBlockImage(entryId, b.id, await shrinkImage(file)); } catch (e) { toast((e as Error).message); }
  };
  return (
    <figure className="byk-jimage">
      {url ? <img src={url} alt={b.caption || 'Image de la page'} /> : (
        <button type="button" className="byk-jimage__pick" onClick={() => input.current?.click()}><Icon name="images" size={28} /><span>Choisir une image</span></button>
      )}
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      <figcaption>
        <AutoField value={b.caption} onSave={(v) => void J.updateBlock(entryId, b.id, { caption: v.slice(0, 160) })} label="Légende de l'image" placeholder="Légende" />
        {url && <button type="button" className="byk-link" onClick={() => input.current?.click()}>Changer d'image</button>}
      </figcaption>
    </figure>
  );
}

/** Autocollants : glisser (souris, doigt) ou flèches ; Suppr pour retirer, R pour tourner. Position en % de la page. */
export function StickerLayer({ e, readOnly }: { e: JournalEntry; readOnly?: boolean }) {
  const layer = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const pos = (s: Sticker) => (drag?.id === s.id ? drag : s);
  const clamp = (v: number) => Math.max(0, Math.min(94, v));
  const toPct = (cx: number, cy: number) => {
    const r = layer.current!.getBoundingClientRect();
    return { x: clamp(((cx - r.left) / r.width) * 100 - 3), y: clamp(((cy - r.top) / r.height) * 100 - 2) };
  };
  if (readOnly) return <div className="byk-jstickers" aria-hidden>{e.stickers.map((s) => <span key={s.id} className="byk-jsticker is-static" style={{ left: `${s.x}%`, top: `${s.y}%`, ['--rot' as string]: `${s.rot}deg`, fontSize: `${2 * s.size}rem` }}>{s.emoji}</span>)}</div>;
  return (
    <div ref={layer} className="byk-jstickers">
      {e.stickers.map((s) => {
        const p = pos(s);
        return (
          <button key={s.id} type="button" className={`byk-jsticker ${drag?.id === s.id ? 'is-drag' : ''}`}
            style={{ left: `${p.x}%`, top: `${p.y}%`, ['--rot' as string]: `${s.rot}deg`, fontSize: `${2 * s.size}rem` }}
            aria-label={`Autocollant ${s.emoji} : glisser ou flèches pour déplacer, + et − pour la taille, R pour tourner, Suppr pour retirer`}
            onPointerDown={(ev) => { ev.currentTarget.setPointerCapture(ev.pointerId); setDrag({ id: s.id, ...toPct(ev.clientX, ev.clientY) }); }}
            onPointerMove={(ev) => { if (drag?.id === s.id) setDrag({ id: s.id, ...toPct(ev.clientX, ev.clientY) }); }}
            onPointerUp={() => { if (drag?.id === s.id) { void J.updateSticker(e.id, s.id, { x: drag.x, y: drag.y }); setDrag(null); } }}
            onPointerCancel={() => setDrag(null)}
            onKeyDown={(ev) => {
              const step = ev.shiftKey ? 8 : 2;
              const mv: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
              if (mv[ev.key]) { ev.preventDefault(); void J.updateSticker(e.id, s.id, { x: clamp(s.x + mv[ev.key][0]), y: clamp(s.y + mv[ev.key][1]) }); }
              if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); void J.removeSticker(e.id, s.id); }
              if (ev.key === '+' || ev.key === '=') void J.updateSticker(e.id, s.id, { size: Math.min(3, s.size + 0.25) });
              if (ev.key === '-' || ev.key === '_') void J.updateSticker(e.id, s.id, { size: Math.max(0.5, s.size - 0.25) });
              if (ev.key === 'r' || ev.key === 'R') void J.updateSticker(e.id, s.id, { rot: ((s.rot + 30 + 180) % 360) - 180 });
            }}
            onDoubleClick={() => void J.removeSticker(e.id, s.id)}>
            {s.emoji}
          </button>
        );
      })}
    </div>
  );
}
