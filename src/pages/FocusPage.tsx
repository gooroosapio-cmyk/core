import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { FUNCTIONS, ORGANS } from '../core/labels';
import { fmtToday } from '../ui/format';

export function FocusPage() {
  const { repo } = useApp();
  const inbox = useLiveQuery(() => repo.list('thought').then((l) => l.filter((t) => t.data.status === 'inbox')), [repo]);
  return (
    <div className="byk-stack">
      <header>
        <p className="byk-muted byk-cap">{fmtToday()}</p>
        <h1 className="byk-heading">{ORGANS.pilot.name}</h1>
        <p className="byk-muted">{ORGANS.pilot.tagline}</p>
      </header>
      <div className="byk-grid">
        <section className="byk-card byk-card--accent" aria-labelledby="mission">
          <h2 id="mission" className="byk-heading byk-heading--sm">Mission du jour</h2>
          <p>Les missions, actions et sessions {FUNCTIONS.session.name} arrivent au Lot 1.</p>
          <p className="byk-muted">En attendant, capture tout ce qui te passe par la tête : rien ne sera perdu.</p>
        </section>
        <section className="byk-card" aria-labelledby="sas">
          <h2 id="sas" className="byk-heading byk-heading--sm">{FUNCTIONS.inbox.name} · {FUNCTIONS.inbox.tagline}</h2>
          {inbox === undefined ? <p className="byk-muted">Chargement…</p> : (
            <>
              <p><strong>{inbox.length}</strong> pensée{inbox.length > 1 ? 's' : ''} à trier.</p>
              <ul className="byk-list">
                {inbox.slice(0, 3).map((t) => <li key={t.id} className="byk-clamp">{String(t.data.text)}</li>)}
              </ul>
              <Link to="/sas" className="byk-btn">Ouvrir le {FUNCTIONS.inbox.name}</Link>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
