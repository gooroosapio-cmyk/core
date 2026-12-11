import { useLiveQuery } from 'dexie-react-hooks';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { db } from '../data/db';
import * as G from '../data/goals';
import type { Goal } from '../data/types';
import { useObjectUrl } from './Markdown';
import { Dialog, Icon, toast } from './primitives';

const MAX_EDGE = 1920;

/**
 * Réduit une photo avant stockage (bord le plus long ≤ 1920 px, JPEG) pour garder la base locale
 * et les sauvegardes légères. GIF et petites images sont gardés tels quels ; en cas d'échec, l'original.
 */
export async function shrinkImage(file: File): Promise<File> {
  if (file.type === 'image/gif' || file.type === 'image/svg+xml' || typeof createImageBitmap !== 'function') return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size <= 1.5 * 1024 * 1024) { bmp.close(); return file; }
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    const ctx = c.getContext('2d');
    if (!ctx) { bmp.close(); return file; }
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); // fond blanc pour les PNG transparents
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.86));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch { return file; }
}

function useFileUrl(id: string | null | undefined) {
  const f = useLiveQuery(() => (id ? db.files.get(id) : undefined), [id]);
  return useObjectUrl(f?.blob);
}

/** Image de fond fondue (décorative) : en-tête de fiche ou carte du catalogue. */
export function GoalCover({ g, variant = 'head' }: { g: Goal; variant?: 'head' | 'card' }) {
  const url = useFileUrl(g.coverId);
  if (!g.coverId || !url) return null;
  return (
    <div className={`byk-cover byk-cover--${variant}`} aria-hidden="true">
      <img src={url} alt="" style={{ objectPosition: `50% ${g.coverY ?? 50}%` }} />
    </div>
  );
}

export interface ImagePickerHandle { pick: () => void }

/** Sélecteur de fichiers caché : réduit puis enregistre les images de l'objectif. */
export const GoalImagePicker = forwardRef<ImagePickerHandle, { g: Goal }>(function GoalImagePicker({ g }, ref) {
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => ({ pick: () => input.current?.click() }), []);
  const onFiles = async (list: FileList) => {
    const files = await Promise.all([...list].map(shrinkImage));
    try {
      const r = await G.addGoalImages(g.id, files);
      const had = (g.images ?? []).length;
      toast(r.skipped ? `${r.added} image(s) ajoutée(s) ; ${r.skipped} ignorée(s) (${G.MAX_GOAL_IMAGES} au maximum).`
        : had === 0 && !g.coverId ? 'Image ajoutée en fond d’en-tête.' : r.added > 1 ? `${r.added} images ajoutées.` : 'Image ajoutée.');
    } catch (e) { toast((e as Error).message); }
  };
  return <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files?.length) void onFiles(e.target.files); e.target.value = ''; }} />;
});

/** Galerie des images de visualisation, choix du fond d'en-tête et de son cadrage. */
export const VisionSection = forwardRef<HTMLDetailsElement, { g: Goal; onAdd: () => void }>(function VisionSection({ g, onAdd }, ref) {
  const ids = g.images ?? [];
  const [removing, setRemoving] = useState<string | null>(null);
  const [y, setY] = useState<number | null>(null);
  const shownY = y ?? g.coverY ?? 50;
  return (
    <details ref={ref} className="byk-sheet byk-details byk-vision" open={ids.length > 0 || undefined}>
      <summary className="byk-hand byk-sheet__title">Images de visualisation ({ids.length})</summary>
      <p className="byk-muted">Des images qui représentent l'objectif atteint. L'une d'elles peut servir de fond, en fondu, à l'en-tête de la fiche et à sa carte. Elles restent sur cet appareil.</p>
      {ids.length > 0 && (
        <ul className="byk-vgrid">
          {ids.map((id, i) => (
            <VisionThumb key={id} id={id} n={i + 1} cover={g.coverId === id}
              onCover={() => void G.setGoalCover(g.id, g.coverId === id ? null : id).then(() => toast(g.coverId === id ? 'Fond d’en-tête retiré. L’image reste dans la galerie.' : 'Fond d’en-tête choisi.'))}
              onRemove={() => setRemoving(id)} />
          ))}
        </ul>
      )}
      {g.coverId && (
        <label className="byk-field byk-vframe">
          <span className="byk-field__label">Cadrage du fond : {shownY <= 20 ? 'haut' : shownY >= 80 ? 'bas' : 'centre'} de l'image</span>
          <input type="range" min={0} max={100} step={1} value={shownY}
            onChange={(e) => { const v = Number(e.target.value); setY(v); void G.setGoalCover(g.id, g.coverId!, v); }}
            onBlur={() => setY(null)} />
        </label>
      )}
      <div className="byk-inline">
        <button type="button" className="byk-btn" onClick={onAdd} disabled={ids.length >= G.MAX_GOAL_IMAGES}><Icon name="upload" size={18} />{ids.length ? 'Ajouter des images' : 'Charger une image'}</button>
        {ids.length >= G.MAX_GOAL_IMAGES && <span className="byk-muted">{G.MAX_GOAL_IMAGES} images au maximum.</span>}
      </div>
      {removing && (
        <Dialog title="Supprimer cette image ?" onClose={() => setRemoving(null)}
          footer={<><button type="button" className="byk-btn" onClick={() => setRemoving(null)}>Annuler</button>
            <button type="button" className="byk-btn byk-btn--danger" onClick={() => { const id = removing; setRemoving(null); void G.removeGoalImage(g.id, id).then(() => toast('Image supprimée.')); }}>Supprimer l'image</button></>}>
          <p>L'image est retirée de cet appareil. {removing === g.coverId ? "L'en-tête n'aura plus de fond. " : ''}L'objectif, ses listes et ses mesures ne changent pas.</p>
        </Dialog>
      )}
    </details>
  );
});

function VisionThumb({ id, n, cover, onCover, onRemove }: { id: string; n: number; cover: boolean; onCover: () => void; onRemove: () => void }) {
  const url = useFileUrl(id);
  return (
    <li className={`byk-vthumb ${cover ? 'is-cover' : ''}`}>
      <div className="byk-vthumb__img">{url ? <img src={url} alt={`Image de visualisation ${n}`} loading="lazy" /> : null}</div>
      <div className="byk-vthumb__tools">
        <button type="button" className="byk-btn byk-btn--sm" aria-pressed={cover} onClick={onCover}>
          {cover ? <><Icon name="check" size={16} />En fond</> : 'Mettre en fond'}
        </button>
        <button type="button" className="byk-iconbtn" aria-label={`Supprimer l'image ${n}`} title="Supprimer" onClick={onRemove}><Icon name="trash" size={18} /></button>
      </div>
    </li>
  );
}
