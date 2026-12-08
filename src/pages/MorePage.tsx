import { Link } from 'react-router-dom';
import { FUNCTIONS, ORGANS } from '../core/labels';
import { Icon } from '../ui/Icon';

export function MorePage() {
  const items = [
    { to: '/sas', icon: 'inbox', ...FUNCTIONS.inbox },
    { to: '/pulse', icon: 'pulse', ...ORGANS.rhythm },
    { to: '/actions', icon: 'list', name: 'Actions', tagline: 'Toutes les actions' },
    { to: '/plongee', icon: 'timer', ...FUNCTIONS.session },
    { to: '/bilan', icon: 'journal', name: 'Bilan', tagline: 'Bilan du jour' },
    { to: '/scan', icon: 'search', ...FUNCTIONS.search },
    { to: '/horizon', icon: 'horizon', ...ORGANS.vision },
    { to: '/cycle', icon: 'calendar', name: 'Cycles', tagline: 'Cycles de 90 jours et bilan' },
    { to: '/collections', icon: 'list', name: 'Collections', tagline: 'Bibliothèque transversale' },
    { to: '/graphe', icon: 'cortex', name: 'Graphe', tagline: 'Relations entre objets' },
    { to: '/forge', icon: 'forge', ...ORGANS.ideas },
    { to: '/prisme', icon: 'prisme', ...ORGANS.evolution },
    { to: '/engram', icon: 'engram', ...FUNCTIONS.memory },
    { to: '/codex', icon: 'codex', ...FUNCTIONS.profile },
    { to: '/nexus', icon: 'nexus', ...FUNCTIONS.coreLink },
    { to: '/sync', icon: 'sync', name: 'Synchronisation', tagline: 'État, conflits' },
    { to: '/reglages', icon: 'settings', name: 'Réglages', tagline: 'Apparence, export, compte' },
  ];
  return (
    <div className="byk-stack">
      <h1 className="byk-heading">Plus</h1>
      <ul className="byk-cards">
        {items.map((i) => (
          <li key={i.to}><Link className="byk-card byk-item byk-item--row" to={i.to}><Icon name={i.icon} /><span><strong>{i.name}</strong><br /><span className="byk-muted byk-small">{i.tagline}</span></span></Link></li>
        ))}
      </ul>
    </div>
  );
}
