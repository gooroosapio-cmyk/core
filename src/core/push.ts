import { supabase, supabaseConfigured } from '../auth/supabase';

/**
 * Notifications push (§8.6). La clé publique VAPID vient de la fonction serveur ; la clé privée
 * ne quitte jamais Supabase. L'abonnement de l'appareil est enregistré dans `push_subscriptions` (RLS).
 */
export type PushSupport = 'ok' | 'unsupported' | 'ios-not-installed' | 'not-configured';

export function pushSupport(): PushSupport {
  if (!supabaseConfigured) return 'not-configured';
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  if (ios && !standalone) return 'ios-not-installed';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return 'ok';
}

export const permission = (): NotificationPermission | 'unsupported' => ('Notification' in window ? Notification.permission : 'unsupported');

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) throw new Error('Le service worker n’est pas actif : recharge l’application installée puis réessaie.');
  return reg;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'ok') return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Demande la permission, abonne l'appareil et l'enregistre côté serveur. */
export async function enablePush(): Promise<void> {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'Notifications refusées : elles se réactivent dans les réglages du navigateur ou du téléphone.' : 'Permission non accordée.');
  const { data, error } = await supabase.functions.invoke('byk-notify', { method: 'GET' });
  if (error || !data?.publicKey) throw new Error('Clé de notification indisponible (connexion requise).');
  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(data.publicKey) }));
  const j = sub.toJSON();
  const row = { endpoint: sub.endpoint, p256dh: j.keys?.p256dh ?? '', auth: j.keys?.auth ?? '', user_agent: navigator.userAgent.slice(0, 200) };
  // Pas de droit UPDATE côté client : on remplace la ligne de cet appareil.
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  const { error: e2 } = await supabase.from('push_subscriptions').insert(row);
  if (e2) throw new Error(`Abonnement non enregistré : ${e2.message}`);
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

export async function sendTest(): Promise<{ sent: number; devices: number }> {
  const { data, error } = await supabase.functions.invoke('byk-notify', { body: { test: true } });
  if (error) throw new Error('Envoi impossible (connexion requise).');
  return data as { sent: number; devices: number };
}
