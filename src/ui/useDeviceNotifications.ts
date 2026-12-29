import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as A from '../data/actions';
import { db } from '../data/db';
import { patchNotifs, snoozeTask } from '../data/notifs';
import { timeOf, today as todayIn } from '../domain/dates';
import { devicePushes, type DevicePush } from '../domain/notifications';
import { isOpen } from '../domain/views';
import { enablePush, serverHandles, usePushState } from '../sync/push';
import { toast } from './primitives';
import { completeWithFeedback } from './TaskRow';
import { useNotifications } from './useNotifications';

/** Affiche une notification de l'appareil. `tag` remplace la précédente du même objet au lieu d'empiler. */
export async function showOnDevice(p: DevicePush): Promise<boolean> {
  const data = { url: p.url, key: p.tag };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    // `actions` et `renotify` ne sont pas dans les types TypeScript du navigateur.
    if (reg) await reg.showNotification(p.title, { body: p.body, tag: p.tag, renotify: true, data, icon: '/icons/icon-192.png?v=2', badge: '/icons/badge-96.png', actions: p.actions } as NotificationOptions);
    else new Notification(p.title, { body: p.body, tag: p.tag });
    return true;
  } catch { return false; }
}

/** Notifications déjà montrées, propres à l'appareil et au compte. */
const sentKey = () => `byk-notif-sent:${db.name}`;
function readSent(): string[] { try { return JSON.parse(localStorage.getItem(sentKey()) ?? '[]') as string[]; } catch { return []; } }

/** Le serveur envoie les notifications (3.17) ; l'application ouverte prend le relais seulement s'il ne peut pas (hors ligne, inscription impossible). */
export function useDeviceNotifications() {
  const { list, settings, now, today } = useNotifications();
  const push = usePushState();
  const on = settings.deviceNotifications;
  useEffect(() => { if (on && typeof Notification !== 'undefined' && Notification.permission === 'granted') void enablePush(); }, [on]);
  useEffect(() => {
    if (!settings.deviceNotifications || typeof Notification === 'undefined' || Notification.permission !== 'granted' || serverHandles()) return;
    const sent = readSent();
    const due = devicePushes(list, settings, now, today, timeOf(now, settings.timeZone), new Set(sent));
    if (!due.length) return;
    // Noté avant l'affichage : un second passage pendant l'attente n'envoie pas de doublon.
    try { localStorage.setItem(sentKey(), JSON.stringify([...sent, ...due.flatMap((d) => d.ids)].slice(-300))); } catch { return; }
    for (const p of due) void showOnDevice(p);
  }, [list, settings, now, today, push]);
}

/** Bouton pressé dans une notification de l'appareil : `?notif=<clé>&do=done|snooze`, appliqué une seule fois. */
export function useNotifCommand() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const key = params.get('notif'), what = params.get('do');
  useEffect(() => {
    if (!key) return;
    setParams((p) => { p.delete('notif'); p.delete('do'); return p; }, { replace: true });
    if (!key.startsWith('task:')) return;
    void (async () => {
      const t = await db.tasks.get(key.slice(5));
      if (!t || !isOpen(t)) { toast('Cette tâche est déjà réglée.'); return; }
      const { timeZone } = await A.getSettings();
      const day = todayIn(timeZone);
      if (what === 'done') await completeWithFeedback(t, day, (id) => nav(`/?t=${id}`));
      else if (what === 'snooze') {
        const before = await snoozeTask(t, day, timeZone);
        toast(`« ${t.title} » : à revoir demain à 8 h.`, [{ label: 'Annuler', run: () => void patchNotifs(before) }]);
      }
    })().catch(() => undefined);
  }, [key, what]); // eslint-disable-line react-hooks/exhaustive-deps
}
