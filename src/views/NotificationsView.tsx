import { Link } from 'react-router-dom';
import { markSeen, patchNotifs } from '../data/notifs';
import { headline, type NotifLevel } from '../domain/notifications';
import { usePushState } from '../sync/push';
import { LEVEL, NotifCard } from '../ui/NotifCard';
import { EmptyState, Icon, toast } from '../ui/primitives';
import { useNotifications } from '../ui/useNotifications';

const ORDER: NotifLevel[] = ['urgent', 'today', 'soon'];

export function NotificationsView() {
  const { groups: g } = useNotifications();
  const push = usePushState();
  const fresh = ORDER.flatMap((l) => g[l]);
  const markAll = async () => {
    const before = await markSeen(fresh);
    toast('Tout est marqué comme lu.', [{ label: 'Annuler', run: () => void patchNotifs(before) }]);
  };

  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <div>
            <h1 className="byk-hand byk-viewhead__title">Notifications</h1>
            <p className="byk-viewhead__date">{headline(g)}</p>
          </div>
          {fresh.length > 0 && <button type="button" className="byk-btn byk-btn--ghost byk-notifall" onClick={() => void markAll()}><Icon name="check-double" size={20} />Tout marquer comme lu</button>}
        </div>
      </header>
      <div className="byk-page">
        {!fresh.length && <EmptyState title="Rien à signaler.">Tes rappels et révisions apparaîtront ici.</EmptyState>}
        {ORDER.map((l) => g[l].length > 0 && (
          <section key={l} className="byk-section" aria-labelledby={`notif-${l}`}>
            <h2 id={`notif-${l}`} className="byk-section__title">{LEVEL[l]} <span className="byk-count">{g[l].length}</span></h2>
            <ul className="byk-ncards">{g[l].map((n) => <NotifCard key={n.key} n={n} />)}</ul>
          </section>
        ))}
        {g.seen.length > 0 && (
          <details className="byk-notifseen">
            <summary><Icon name="chevron-right" size={18} />Déjà vu <span className="byk-count">{g.seen.length}</span></summary>
            <ul className="byk-ncards">{g.seen.map((n) => <NotifCard key={n.key} n={n} seen />)}</ul>
          </details>
        )}
        <p className="byk-notiffoot">{push === 'on' ? 'Cet appareil est prévenu même quand B.I.KUGAN est fermée.' : 'Pour être prévenu quand B.I.KUGAN est fermée, active les notifications de cet appareil.'} <Link to="/parametres#notifications">Régler les notifications</Link></p>
      </div>
    </div>
  );
}
