import { PersoPanel } from '../ui/PersoPanel';

/** Profil : mes ressources personnelles (sommeil, poids, taille, budget, activité), stockées sur cet appareil. */
export function ProfileView() {
  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <div>
            <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Profil</span></h1>
            <p className="byk-viewhead__date">Mes ressources personnelles · sur cet appareil</p>
          </div>
        </div>
      </header>
      <div className="byk-page">
        <PersoPanel />
      </div>
    </div>
  );
}
