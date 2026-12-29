import { DEFAULT_SETTINGS, type DayEntry, type Knowledge, type Settings, type Task } from '../data/types';
import { dayOf, timeOf } from './dates';
import { computeNotifications, devicePushes, type DevicePush } from './notifications';

/** Ce que rend `byk_push_data` : l'extrait du compte utile aux notifications. */
export interface PushData { settings: Partial<Settings> | null; days: DayEntry[]; closed: string[]; tasks: Task[]; knowledge: Knowledge[] }

/** 3.17 : même calcul que dans l'application, exécuté par la fonction serveur `byk-notify`. */
export function serverPushes(d: PushData, now: Date, sent: Set<string>): DevicePush[] {
  const s: Settings = { ...DEFAULT_SETTINGS, ...(d.settings ?? {}), notify: { ...DEFAULT_SETTINGS.notify, ...(d.settings?.notify ?? {}) } };
  const today = dayOf(now, s.timeZone), time = timeOf(now, s.timeZone);
  return devicePushes(computeNotifications(d.tasks, d.days, new Set(d.closed), s, now, today, time, d.knowledge), s, now, today, time, sent);
}
