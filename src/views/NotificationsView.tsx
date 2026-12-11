import * as A from '../data/actions';
import { useSettings, useToday } from '../data/hooks';
import { relDay } from '../domain/dates';
import { EmptyState, Icon, type IconName } from '../ui/primitives';
import { useOpenTask } from '../ui/nav';
import { useNotifications } from '../ui/useNotifications';
import { useNavigate } from 'react-router-dom';
import type { NotifKind } from '../domain/notifications';

const ICON: Record<NotifKind, IconName> = { reminder: 'bell', due: 'calendar', overdue: 'warning', arbitration: 'decision', review: 'brain', goal: 'target', renewal: 'wallet' };

export function NotificationsView() {
  const { list, unread } = useNotifications();
  const settings = useSettings();
  const today = useToday();
  const { open } = useOpenTask();
  const nav = useNavigate();
  const unreadIds = new Set(unread.map((n) => n.id));
  const markAll = () => void A.updateSettings({ seenNotifications: [...new Set([...settings.seenNotifications, ...list.map((n) => n.id)])].slice(-500) });
  const markOne = (id: string) => void A.updateSettings({ seenNotifications: [...settings.seenNotifications, id].slice(-500) });

  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <h1 className="byk-hand byk-viewhead__title">Notifications</h1>
          {unread.length > 0 && <button type="button" className="byk-btn byk-btn--ghost" onClick={markAll}><Icon name="check-double" size={20} />Tout marquer comme lu</button>}
        </div>
      </header>
      <div className="byk-page">
        <p className="byk-hint">Centre interne : rappels arrivés, échéances du jour, retards, arbitrage, révisions, échéances d'objectifs et renouvellements d'abonnements. Les notifications de l'appareil (Paramètres) ne s'affichent que pendant que l'application est ouverte.</p>
        {!list.length && <EmptyState title="Rien à signaler" />}
        <ul className="byk-plain byk-history">
          {list.map((n) => (
            <li key={n.id} className={`byk-history__row byk-notif ${unreadIds.has(n.id) ? 'is-unread' : ''}`}>
              <button type="button" className="byk-result" onClick={() => { markOne(n.id); if (n.taskId) open(n.taskId); else nav(n.kind === 'review' ? '/reviser' : n.goalId ? `/objectifs/${n.goalId}` : n.resourceId ? `/ressources/${n.resourceId}` : '/'); }}>
                <Icon name={ICON[n.kind]} size={20} />
                <span className="byk-result__body">
                  <span className="byk-result__title">{n.title}</span>
                  <span className="byk-result__origin">{n.detail}{n.kind === 'reminder' && ` · ${new Date(n.at).toLocaleString('fr-FR', { timeZone: settings.timeZone, dateStyle: 'short', timeStyle: 'short' })}`}{n.kind === 'arbitration' && n.date && ` · ${relDay(n.date, today).toLowerCase()}`}</span>
                </span>
              </button>
              {unreadIds.has(n.id) && <button type="button" className="byk-iconbtn" aria-label="Marquer comme lu" onClick={() => markOne(n.id)}><Icon name="check" size={20} /></button>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
