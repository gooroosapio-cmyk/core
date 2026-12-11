import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { db } from '../data/db';
import { useSettings } from '../data/hooks';
import { useGoals, useMeasures } from '../data/useGoals';
import * as V from '../data/vision';
import type { Goal, VisionNote } from '../data/types';
import { resultProgress } from '../domain/goals';
import { useObjectUrl } from '../ui/Markdown';
import { Dialog, EmptyState, Icon, IconButton, Menu, toast } from '../ui/primitives';

export interface Slide { key: string; kind: 'image' | 'note'; fileId?: string; title: string; text: string; color?: string; goalId: string | null; pct: number | null }

const NOTE_BG: Record<string, string> = { jaune: '#F6E27A', rose: '#F4B8C5', ciel: '#B7D7F0', sauge: '#BFD8B0', lavande: '#D3C4EE' };
const SHOWN: Goal['state'][] = ['active', 'paused', 'draft', 'achieved'];

/** Diapositives du board : images des objectifs (sauf masquées) puis post-its, entremêlés. */
export function useSlides() {
  const goals = useGoals();
  const measures = useMeasures();
  const notes = V.useVisionNotes();
  const settings = useSettings();
  return useMemo(() => {
    const hidden = new Set(settings.visionHidden ?? []);
    const pct = (g: Goal) => { const p = resultProgress(g, measures.filter((m) => m.goalId === g.id)); return p.kind === 'ok' ? Math.round(p.bar) : null; };
    const imgs: Slide[] = [];
    const hiddenImgs: Slide[] = [];
    for (const g of goals.filter((x) => SHOWN.includes(x.state))) for (const f of g.images ?? []) {
      const s: Slide = { key: f, kind: 'image', fileId: f, title: g.title, text: g.outcome || g.specific || '', goalId: g.id, pct: pct(g) };
      (hidden.has(f) ? hiddenImgs : imgs).push(s);
    }
    const byId = new Map(goals.map((g) => [g.id, g]));
    const ns: Slide[] = notes.map((n) => ({ key: n.id, kind: 'note', title: n.goalId ? byId.get(n.goalId)?.title ?? '' : '', text: n.text, color: n.color, goalId: n.goalId, pct: null }));
    const out: Slide[] = [];
    for (let i = 0; i < Math.max(imgs.length, ns.length); i++) { if (imgs[i]) out.push(imgs[i]); if (ns[i]) out.push(ns[i]); }
    return { slides: out, hidden: hiddenImgs, notes, goals };
  }, [goals, measures, notes, settings.visionHidden]);
}

export function VisionView() {
  const { slides, hidden, notes, goals } = useSlides();
  const nav = useNavigate();
  const [dialog, setDialog] = useState<null | { note?: VisionNote } | 'export'>(null);
  const [show, setShow] = useState<number | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <IconButton icon="arrow-left" label="Retour aux objectifs" onClick={() => nav('/objectifs')} />
          <div>
            <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Vision board</span></h1>
            <p className="byk-viewhead__date">{slides.filter((s) => s.kind === 'image').length} image{slides.filter((s) => s.kind === 'image').length > 1 ? 's' : ''} d'objectifs · {notes.length} post-it{notes.length > 1 ? 's' : ''}</p>
          </div>
        </div>
        <div className="byk-row byk-vtools">
          <button type="button" className="byk-btn" onClick={() => setDialog({})}><Icon name="plus" size={18} />Post-it</button>
          <button type="button" className="byk-btn" disabled={!slides.length} onClick={() => setShow(0)}><Icon name="play" size={18} />Diaporama</button>
          <button type="button" className="byk-btn" disabled={!slides.length} onClick={() => setDialog('export')}><Icon name="download" size={18} />Fonds d'écran</button>
        </div>
      </header>
      <div className="byk-page">
        {!slides.length && (
          <EmptyState title="Ta planche est vide">
            Ajoute des images à tes objectifs (fiche objectif › Images) : elles apparaissent ici automatiquement. Ajoute aussi des post-its pour tes mots-clés.
          </EmptyState>
        )}
        <ul className="byk-plain byk-board">
          {slides.map((s, i) => (
            <li key={s.key} className={`byk-board__item byk-board__item--${s.kind}`} style={{ ['--i' as string]: i, ['--tilt' as string]: `${((i * 37) % 7) - 3}deg`, ...(s.kind === 'note' ? { ['--note' as string]: NOTE_BG[s.color ?? 'jaune'] } : {}) }}>
              {s.kind === 'image' ? <BoardImage s={s} onOpen={() => setShow(i)} /> : (
                <button type="button" className="byk-postit" onClick={() => setShow(i)} aria-label={`Post-it : ${s.text}${s.title ? `, objectif ${s.title}` : ''}`}>
                  <span className="byk-postit__text">{s.text}</span>
                  {s.title && <span className="byk-postit__goal">→ {s.title}</span>}
                </button>
              )}
              <Menu label={s.kind === 'image' ? `Options de l'image de « ${s.title} »` : 'Options du post-it'} className="byk-board__menu" items={s.kind === 'image' ? [
                { label: 'Voir en diaporama', icon: 'play', onSelect: () => setShow(i) },
                { label: "Ouvrir l'objectif", icon: 'target', onSelect: () => nav(`/objectifs/${s.goalId}`) },
                { label: 'Retirer du board', icon: 'eye-off', onSelect: () => void V.toggleVisionImage(s.fileId!) },
              ] : [
                { label: 'Modifier', icon: 'edit', onSelect: () => setDialog({ note: notes.find((n) => n.id === s.key) }) },
                { label: 'Supprimer', icon: 'trash', danger: true, onSelect: () => void V.deleteVisionNote(s.key).then(() => toast('Post-it supprimé.')) },
              ]} />
            </li>
          ))}
        </ul>
        {hidden.length > 0 && (
          <section className="byk-section">
            <button type="button" className="byk-link" aria-expanded={showHidden} onClick={() => setShowHidden((v) => !v)}>{showHidden ? 'Masquer' : 'Afficher'} les images retirées ({hidden.length})</button>
            {showHidden && (
              <ul className="byk-plain byk-board byk-board--hidden">
                {hidden.map((s) => (
                  <li key={s.key} className="byk-board__item byk-board__item--image">
                    <BoardImage s={s} />
                    <button type="button" className="byk-btn byk-board__restore" onClick={() => void V.toggleVisionImage(s.fileId!)}><Icon name="eye" size={18} />Remettre</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
      {dialog && dialog !== 'export' && <NoteDialog note={dialog.note} goals={goals} onClose={() => setDialog(null)} />}
      {dialog === 'export' && <ExportDialog slides={slides} onClose={() => setDialog(null)} />}
      {show !== null && <Slideshow slides={slides} start={show} onClose={() => setShow(null)} />}
    </div>
  );
}

function useFileUrl(id?: string) {
  const f = useLiveQuery(() => (id ? db.files.get(id) : undefined), [id]);
  return useObjectUrl(f?.blob);
}

function BoardImage({ s, onOpen }: { s: Slide; onOpen?: () => void }) {
  const url = useFileUrl(s.fileId);
  const inner = (
    <>
      <span className="byk-board__tape" aria-hidden />
      {url ? <img src={url} alt="" /> : <span className="byk-board__ph" />}
      <span className="byk-board__cap"><strong>{s.title}</strong>{s.pct !== null && <small>{s.pct} % du résultat</small>}</span>
    </>
  );
  return onOpen
    ? <button type="button" className="byk-board__img" onClick={onOpen} aria-label={`Image de l'objectif « ${s.title} »${s.pct !== null ? `, ${s.pct} %` : ''}`}>{inner}</button>
    : <div className="byk-board__img">{inner}</div>;
}

function NoteDialog({ note, goals, onClose }: { note?: VisionNote; goals: Goal[]; onClose: () => void }) {
  const [text, setText] = useState(note?.text ?? '');
  const [color, setColor] = useState(note?.color ?? 'jaune');
  const [goalId, setGoalId] = useState(note?.goalId ?? '');
  const save = async () => {
    try {
      if (note) await V.updateVisionNote(note.id, { text, color, goalId: goalId || null });
      else await V.createVisionNote(text, color, goalId || null);
      onClose();
    } catch (e) { toast((e as Error).message); }
  };
  return (
    <Dialog title={note ? 'Modifier le post-it' : 'Nouveau post-it'} onClose={onClose}
      footer={<><button type="button" className="byk-btn" onClick={onClose}>Annuler</button><button type="button" className="byk-btn byk-btn--accent" onClick={() => void save()}>Enregistrer</button></>}>
      <label className="byk-field"><span>Texte</span><textarea className="byk-input" rows={3} maxLength={280} value={text} onChange={(e) => setText(e.target.value)} placeholder="Un mot, une phrase, une promesse" /></label>
      <fieldset className="byk-field"><legend className="byk-field__label">Couleur</legend>
        <div className="byk-tones" role="radiogroup" aria-label="Couleur du post-it">
          {V.NOTE_COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} className={`byk-toneSw ${color === c ? 'is-on' : ''}`} style={{ background: NOTE_BG[c] }} onClick={() => setColor(c)} />)}
        </div>
      </fieldset>
      <label className="byk-field"><span>Objectif lié (facultatif)</span>
        <select className="byk-input" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
          <option value="">Aucun</option>
          {goals.filter((g) => SHOWN.includes(g.state)).map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
        </select>
      </label>
    </Dialog>
  );
}

/** Diaporama plein écran : fondu et léger zoom (désactivés si l'appareil demande moins d'animations). */
function Slideshow({ slides, start, onClose }: { slides: Slide[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start);
  const [playing, setPlaying] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const n = slides.length;
  const go = (d: number) => setI((x) => (x + d + n) % n);
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => go(1), 6000);
    return () => clearTimeout(t);
  }, [i, playing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    root.current?.focus();
    const el = root.current;
    el?.requestFullscreen?.().catch(() => { /* plein écran refusé : la vue couvre déjà la fenêtre */ });
    const onFs = () => { if (!document.fullscreenElement) { /* l'utilisateur a quitté le plein écran : on reste ouvert */ } };
    document.addEventListener('fullscreenchange', onFs);
    return () => { document.removeEventListener('fullscreenchange', onFs); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); };
  }, []);
  const s = slides[i];
  return createPortal(
    <div ref={root} className="byk-show" role="dialog" aria-modal="true" aria-label="Diaporama du vision board" tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
        if (e.key === 'ArrowRight') go(1);
        if (e.key === 'ArrowLeft') go(-1);
        if (e.key === ' ') { e.preventDefault(); setPlaying((p) => !p); }
      }}>
      <ShowSlide key={s.key + i} s={s} />
      <div className="byk-show__bar">
        <IconButton icon="arrow-left" label="Précédente" onClick={() => go(-1)} />
        <IconButton icon={playing ? 'pause' : 'play'} label={playing ? 'Pause' : 'Lecture'} onClick={() => setPlaying((p) => !p)} />
        <IconButton icon="arrow-right" label="Suivante" onClick={() => go(1)} />
        <span className="byk-show__count" aria-live="polite">{i + 1} / {n}</span>
        <IconButton icon="close" label="Fermer le diaporama" onClick={onClose} />
      </div>
      {playing && <span className="byk-show__timer" key={`t${i}`} aria-hidden />}
    </div>,
    document.body,
  );
}

function ShowSlide({ s }: { s: Slide }) {
  const url = useFileUrl(s.fileId);
  if (s.kind === 'note') {
    return (
      <div className="byk-show__slide byk-show__slide--note" style={{ ['--note' as string]: NOTE_BG[s.color ?? 'jaune'] }}>
        <p className="byk-show__note">{s.text}</p>
        {s.title && <p className="byk-show__goal">{s.title}</p>}
      </div>
    );
  }
  return (
    <div className="byk-show__slide">
      {url && <img className="byk-show__img" src={url} alt={`Image de l'objectif « ${s.title} »`} />}
      <div className="byk-show__caption"><p className="byk-show__title">{s.title}</p>{s.text && <p>{s.text.slice(0, 140)}</p>}{s.pct !== null && <p className="byk-show__pct">{s.pct} % du résultat</p>}</div>
    </div>
  );
}

// ---------- Export en fond d'écran ----------

const FORMATS = [
  { key: 'phone', label: 'Téléphone (1080 × 2340)', w: 1080, h: 2340 },
  { key: 'cover', label: 'Fold7 écran externe (1080 × 2520)', w: 1080, h: 2520 },
  { key: 'inner', label: 'Fold7 déplié (2184 × 1968)', w: 2184, h: 1968 },
] as const;

async function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/); const lines: string[] = []; let cur = '';
  for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  return lines;
}

/** Dessine une diapositive au format choisi (image recadrée, dégradé, titre) et renvoie un PNG. */
export async function renderWallpaper(s: Slide, w: number, h: number): Promise<Blob> {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  const u = Math.min(w, h) / 1080;
  await document.fonts?.ready;
  if (s.kind === 'image' && s.fileId) {
    const f = await db.files.get(s.fileId);
    ctx.fillStyle = '#1d1b20'; ctx.fillRect(0, 0, w, h);
    if (f) {
      const img = await loadImage(f.blob);
      const sc = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
      ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    }
    const g = ctx.createLinearGradient(0, h * 0.55, 0, h);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.72)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
    ctx.font = `600 ${Math.round(96 * u)}px Caveat, 'Segoe Print', cursive`;
    const lines = wrap(ctx, s.title, w - 160 * u).slice(0, 3);
    let y = h - 220 * u - (lines.length - 1) * 100 * u;
    for (const l of lines) { ctx.fillText(l, 80 * u, y); y += 100 * u; }
    if (s.pct !== null) { ctx.font = `500 ${Math.round(38 * u)}px Inter, system-ui, sans-serif`; ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillText(`${s.pct} % du résultat`, 80 * u, y + 10 * u); }
  } else {
    ctx.fillStyle = NOTE_BG[s.color ?? 'jaune']; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,.05)'; for (let yy = 0; yy < h; yy += 64 * u) ctx.fillRect(0, yy, w, 2 * u);
    ctx.fillStyle = '#2b2620'; ctx.textAlign = 'center';
    ctx.font = `600 ${Math.round(110 * u)}px Caveat, 'Segoe Print', cursive`;
    const lines = wrap(ctx, s.text, w - 200 * u).slice(0, 8);
    let y = h / 2 - ((lines.length - 1) * 120 * u) / 2;
    for (const l of lines) { ctx.fillText(l, w / 2, y); y += 120 * u; }
    if (s.title) { ctx.font = `500 ${Math.round(40 * u)}px Inter, system-ui, sans-serif`; ctx.fillStyle = 'rgba(43,38,32,.7)'; ctx.fillText(s.title, w / 2, y + 40 * u); }
  }
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Export impossible.'))), 'image/png'));
}

function saveBlob(b: Blob, name: string) {
  const url = URL.createObjectURL(b);
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function ExportDialog({ slides, onClose }: { slides: Slide[]; onClose: () => void }) {
  const [fmt, setFmt] = useState<(typeof FORMATS)[number]['key']>('cover');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const f = FORMATS.find((x) => x.key === fmt)!;
  useEffect(() => {
    let url: string | null = null, live = true;
    void renderWallpaper(slides[0], Math.round(f.w / 4), Math.round(f.h / 4)).then((b) => { if (live) { url = URL.createObjectURL(b); setPreview(url); } });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [fmt, slides]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async () => {
    setBusy(true);
    try {
      for (let i = 0; i < slides.length; i++) {
        saveBlob(await renderWallpaper(slides[i], f.w, f.h), `byakugan-vision-${String(i + 1).padStart(2, '0')}-${f.key}.png`);
        await new Promise((r) => setTimeout(r, 350));
      }
      toast(`${slides.length} fond${slides.length > 1 ? 's' : ''} d'écran exporté${slides.length > 1 ? 's' : ''}.`);
    } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Dialog title="Fonds d'écran" onClose={onClose}
      footer={<><button type="button" className="byk-btn" onClick={onClose}>Fermer</button><button type="button" className="byk-btn byk-btn--accent" disabled={busy} onClick={() => void run()}><Icon name="download" size={18} />{busy ? 'Export en cours…' : `Exporter ${slides.length} image${slides.length > 1 ? 's' : ''}`}</button></>}>
      <label className="byk-field"><span>Format</span>
        <select className="byk-input" value={fmt} onChange={(e) => setFmt(e.target.value as typeof fmt)}>{FORMATS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
      </label>
      {preview && <img className={`byk-wallprev byk-wallprev--${fmt}`} src={preview} alt="Aperçu du premier fond d'écran" />}
      <p className="byk-muted">Chaque image et chaque post-it du board devient un PNG enregistré sur l'appareil. Une application web ne peut pas changer elle-même le fond d'écran : choisis ensuite les images dans la Galerie. Selon le téléphone, l'écran verrouillé peut faire défiler plusieurs images (sur Samsung : Fond d'écran et style › Écran verrouillé › Galerie, plusieurs images).</p>
    </Dialog>
  );
}
