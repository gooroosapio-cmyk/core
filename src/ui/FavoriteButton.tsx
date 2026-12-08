import { useApp } from '../core/AppContext';
import type { LocalObject } from '../core/types';
import { Icon } from './Icon';

/** Favori (bibliothèque, §6.1) : simple marque sur l'objet, synchronisée ; aucun effet sur les révisions ni le classement. */
export function FavoriteButton({ o, label }: { o: LocalObject; label: string }) {
  const { repo } = useApp();
  const on = o.data.favorite === true;
  return (
    <button type="button" className={`byk-btn byk-btn--sm byk-fav ${on ? 'is-on' : ''}`} aria-pressed={on}
      aria-label={on ? `Retirer ${label} des favoris` : `Ajouter ${label} aux favoris`}
      onClick={() => void repo.update(o.id, { favorite: !on })}>
      <Icon name="star" /> {on ? 'Favori' : 'Ajouter aux favoris'}
    </button>
  );
}
