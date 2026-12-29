import * as A from '../data/actions';
import { useSettings, useToday } from '../data/hooks';
import { relDay } from '../domain/dates';
import { EmptyState, Icon, InfoTip, type IconName } from '../ui/primitives';
import type { Notif } from '../domain/notifications';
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
  const markOne = (ids: string[]) => void A.updateSettings({ seenNotifications: [...new Set([...settings.seenNotifications, ...ids])].slice(-500) });
  // Une ligne par tâche : un retard et un rappel de la même tâche sont regroupés, avec leurs motifs.
  const rows: { n: Notif; ids: string[]; details: string[] }[] = [];
  const byTask = new Map<string, (typeof rows)[number]>();
  const detailOf = (n: Notif) => `${n.detail}${n.kind === 'reminder' ? ` · ${new Date(n.at).toLocaleString('fr-FR', { timeZone: settings.timeZone, dateStyle: 'short', timeStyle: 'short' })}` : ''}${n.kind === 'arbitration' && n.date ? ` · ${relDay(n.date, today).toLowerCase()}` : ''}`;
  for (const n of list) {
    const g = n.taskId ? byTask.get(n.taskId) : undefined;
    if (g) { g.ids.push(n.id); g.details.push(detailOf(n).toLowerCase()); continue; }
    const r = { n, ids: [n.id], details: [detailOf(n)] };
    rows.push(r);
    if (n.taskId) byTask.set(n.taskId, r);
  }

  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <h1 className="byk-hand byk-viewhead__title">Notifications</h1>
          <InfoTip label="À propos des notifications">Rappels, échéances, retards, arbitrage, révisions, objectifs et abonnements. Les notifications de l’appareil ne s’affichent que pendant que l’application est ouverte.</InfoTip>
          {unread.length > 0 && <button type="button" className="byk-btn byk-btn--ghost" onClick={markAll}><Icon name="check-double" size={20} />Tout marquer comme lu</button>}
        </div>
      </header>
      <div className="byk-page">
        {!rows.length && <EmptyState title="Rien à signaler" />}
        <ul className="byk-plain byk-history">
          {rows.map(({ n, ids, details }) => {
            const isUnread = ids.some((i) => unreadIds.has(i));
            return (
            <li key={n.id} className={`byk-history__row byk-notif ${isUnread ? 'is-unread' : ''}`}>
              <button type="button" className="byk-result" onClick={() => { markOne(ids); if (n.taskId) open(n.taskId); else nav(n.kind === 'review' ? '/reviser' : n.goalId ? `/objectifs/${n.goalId}` : n.resourceId ? `/ressources/${n.resourceId}` : '/'); }}>
                <Icon name={ICON[n.kind]} size={20} />
                <span className="byk-result__body">
                  <span className="byk-result__title">{n.title}</span>
                  <span className="byk-result__origin">{details.join(' · ')}</span>
                </span>
              </button>
              {isUnread && <button type="button" className="byk-iconbtn" aria-label="Marquer comme lu" onClick={() => markOne(ids)}><Icon name="check" size={20} /></button>}
            </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
