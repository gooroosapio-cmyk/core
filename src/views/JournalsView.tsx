import { EmptyState, Icon } from '../ui/primitives';

/** Journaux : arrivent avec le lot B de la V3 (modèles, couvertures, favoris, blocs et autocollants). */
export function JournalsView() {
  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Journal</span></h1>
        <p className="byk-viewhead__date">Bientôt : 6 modèles de journaux avec couverture</p>
      </header>
      <div className="byk-page">
        <EmptyState title="En préparation (lot B)">
          <Icon name="journal" size={20} /> Quotidien, Projet, Lecture et apprentissage, Finances et trading, Voyage et check-list, Page libre : chaque modèle aura sa couverture, ses blocs (texte, cases à cocher, image, humeur, étoiles…) et ses autocollants, avec des favoris.
        </EmptyState>
      </div>
    </div>
  );
}
