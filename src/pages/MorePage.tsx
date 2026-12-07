import { Link } from 'react-router-dom';
import { FUNCTIONS, ORGANS } from '../core/labels';
import { Icon } from '../ui/Icon';

export function MorePage() {
  const items = [
    { to: '/horizon', icon: 'horizon', ...ORGANS.vision },
    { to: '/pulse', icon: 'pulse', ...ORGANS.rhythm },
    { to: '/prisme', icon: 'prisme', ...ORGANS.evolution },
    { to: '/sas', icon: 'inbox', ...FUNCTIONS.inbox },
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
