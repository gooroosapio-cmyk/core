import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { useSlides, type Slide } from '../views/VisionView';
import { useObjectUrl } from './Markdown';
import { Icon } from './primitives';

/** Accès au vision board : carrousel défilant des images et post-its (en pause au survol). */
export function VisionStrip({ onOpen }: { onOpen: () => void }) {
  const { slides } = useSlides();
  const loop = slides.length ? [...slides, ...slides].slice(0, Math.max(8, slides.length * 2)) : [];
  return (
    <button type="button" className="byk-vstrip" onClick={onOpen} aria-label={`Ouvrir le vision board : ${slides.length} élément${slides.length > 1 ? 's' : ''}`}>
      <span className="byk-vstrip__head"><Icon name="vision" size={20} /><strong>Vision board</strong><small>{slides.length ? `${slides.length} élément${slides.length > 1 ? 's' : ''} · diaporama et fonds d'écran` : 'Images de tes objectifs et post-its'}</small><Icon name="chevron-right" size={18} /></span>
      {loop.length > 0 && (
        <span className="byk-vstrip__track" aria-hidden style={{ ['--n' as string]: loop.length }}>
          {loop.map((s, i) => <Thumb key={`${s.key}-${i}`} s={s} />)}
        </span>
      )}
    </button>
  );
}

function Thumb({ s }: { s: Slide }) {
  const f = useLiveQuery(() => (s.fileId ? db.files.get(s.fileId) : undefined), [s.fileId]);
  const url = useObjectUrl(f?.blob);
  if (s.kind === 'note') return <span className={`byk-vstrip__note byk-vnote--${s.color}`}>{s.text.slice(0, 40)}</span>;
  return <span className="byk-vstrip__img">{url && <img src={url} alt="" />}</span>;
}
