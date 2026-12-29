import { useSyncExternalStore } from 'react';
import { getClient, sessionUserId, syncConfigured } from './client';

/**
 * 3.17 : inscription de l'appareil aux notifications envoyées par le serveur (application fermée).
 * Aucune inscription sans l'accord donné dans Paramètres › Notifications et l'autorisation du navigateur.
 * L'inscription est liée au compte connecté ; elle est retirée à la désactivation et à la déconnexion.
 */
export type PushState = 'off' | 'pending' | 'on' | 'error' | 'unsupported';
const KEY = 'byk-push'; // compte pour lequel cet appareil est inscrit
const FN = `${import.meta.env.VITE_SUPABASE_URL ?? ''}/functions/v1/byk-notify`;
export const pushSupported = () => syncConfigured && typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in globalThis;
const stored = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const store = (uid: string | null) => { try { if (uid) localStorage.setItem(KEY, uid); else localStorage.removeItem(KEY); } catch { /* indisponible */ } };

let state: PushState = !pushSupported() ? 'unsupported' : stored() && stored() === sessionUserId() ? 'on' : 'off';
const listeners = new Set<() => void>();
const set = (s: PushState) => { state = s; listeners.forEach((l) => l()); };
const sub = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const usePushState = () => useSyncExternalStore(sub, () => state, () => state);
/** Le serveur s'occupe-t-il de cet appareil ? Si oui, l'application ouverte n'affiche rien en double. */
export const serverHandles = () => state === 'pending' || (state === 'on' && navigator.onLine);

export const keyBytes = (b64url: string): Uint8Array<ArrayBuffer> => {
  const s = atob(b64url.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
};
const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => { const x = a ? new Uint8Array(a) : null; return !!x && x.length === b.length && x.every((v, i) => v === b[i]); };

const registration = () => Promise.race([navigator.serviceWorker.ready, new Promise<never>((_, ko) => setTimeout(() => ko(new Error('service worker')), 10_000))]);

let running: Promise<boolean> | null = null;
/** Inscrit l'appareil, ou renouvelle son inscription (à chaque ouverture : le navigateur peut l'avoir changée). */
export function enablePush(): Promise<boolean> {
  running ??= subscribe().finally(() => { running = null; });
  return running;
}
async function subscribe(): Promise<boolean> {
  const uid = sessionUserId();
  if (!pushSupported() || !uid || Notification.permission !== 'granted') return false;
  if (!navigator.onLine) return state === 'on';
  if (state !== 'on') set('pending');
  try {
    const reg = await registration();
    const r = await fetch(FN);
    if (!r.ok) throw new Error('clé');
    const key = keyBytes(((await r.json()) as { publicKey: string }).publicKey);
    let s = await reg.pushManager.getSubscription();
    if (s && !sameKey(s.options.applicationServerKey, key)) { await s.unsubscribe(); s = null; }
    s ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const j = s.toJSON();
    const { error } = await (await getClient()).rpc('byk_push_subscribe', { p_endpoint: s.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_agent: navigator.userAgent.slice(0, 300) });
    if (error) throw new Error(error.message);
    if (sessionUserId() !== uid) { await s.unsubscribe(); throw new Error('session'); } // déconnexion entre-temps
    store(uid); set('on');
    return true;
  } catch { store(null); set('error'); return false; }
}

/** Retire l'inscription : sur l'appareil (plus rien ne peut s'afficher), puis sur le serveur. `everywhere` : tous les appareils du compte. */
export async function disablePush(everywhere = false): Promise<void> {
  if (!syncConfigured) return;
  const had = stored();
  store(null);
  if (state !== 'unsupported') set('off');
  let endpoint: string | null = null;
  try {
    const s = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
    if (s) { endpoint = s.endpoint; await s.unsubscribe(); }
  } catch { /* déjà retirée */ }
  const uid = sessionUserId();
  if (!uid || !navigator.onLine || (!endpoint && !had && !everywhere)) return;
  try {
    const q = (await getClient()).from('push_subscriptions').delete().eq('owner_id', uid);
    await Promise.race([everywhere ? q : endpoint ? q.eq('endpoint', endpoint) : null, new Promise((r) => setTimeout(r, 4000))]);
  } catch { /* l'adresse, désormais morte, sera retirée par le serveur au premier envoi */ }
}

/** Notification d'essai envoyée par le serveur vers cet appareil. */
export async function testPush(): Promise<boolean> {
  try {
    const s = await (await registration()).pushManager.getSubscription();
    const { data } = await (await getClient()).auth.getSession();
    if (!s || !data.session) return false;
    const r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify({ test: true, endpoint: s.endpoint }) });
    return r.ok && ((await r.json()) as { sent: number }).sent > 0;
  } catch { return false; }
}
