import type { JournalModel } from '../data/types';
import { MODEL } from '../domain/journals';

/** Couverture propre à chaque modèle, titre écrit sur l'étiquette (décorative : le titre est aussi donné en texte). */
export function JournalCover({ model, title, size = 'md' }: { model: JournalModel; title: string; size?: 'sm' | 'md' | 'lg' }) {
  const m = MODEL[model];
  return (
    <span className={`byk-jcover byk-jcover--${model} byk-jcover--${size}`} aria-hidden="true">
      <span className="byk-jcover__spine" />
      <span className="byk-jcover__motif">{m.motif}</span>
      <span className="byk-jcover__label">
        <span className="byk-jcover__kind">{m.label}</span>
        <span className="byk-jcover__title">{title}</span>
      </span>
      <span className="byk-jcover__band" />
    </span>
  );
}
