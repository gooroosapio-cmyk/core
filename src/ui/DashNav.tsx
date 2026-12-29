import { NavLink, useNavigate } from 'react-router-dom';
import { Icon } from './primitives';

/** Navigation interne du Dash : vue d'ensemble, évolutions, et accès à l'historique. */
export function DashNav() {
  const nav = useNavigate();
  return (
    <div className="byk-dashnav">
      <nav className="byk-dashnav__tabs" aria-label="Dash">
        <NavLink end to="/tableau-de-bord" className="byk-dashnav__tab">Vue d'ensemble</NavLink>
        <NavLink to="/tableau-de-bord/evolutions" className="byk-dashnav__tab"><Icon name="evolution" size={16} />Évolutions</NavLink>
      </nav>
      <button type="button" className="byk-btn byk-btn--ghost byk-dashnav__hist" aria-label="Historique" title="Historique" onClick={() => nav('/historique')}><Icon name="clock" size={16} /><span>Historique</span></button>
    </div>
  );
}
