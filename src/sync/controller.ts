import { updateSettings } from '../data/actions';
import { useSyncExternalStore } from 'react';
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import Dexie from 'dexie';
import { db, dbOwner } from '../data/db';
import { abortStale, authMessage, getClient, hasSessionHint, supabaseRemote, syncConfigured, urlAuthError } from './client';
import { disablePush } from './push';
import { bindAccount, isRemoteWrite, pkOf, resetCursor, SYNC_TABLES, syncData, syncFiles, syncMeta, type Dirty, type SyncReport, type SyncTable } from './engine';

/**
 * Pilote de la synchronisation : compte, activation (toujours un choix explicite de l'utilisateur),
 * déclenchement (au démarrage, au retour en ligne, au retour sur l'onglet, après une modification, chaque minute).
 */
export interface SyncState {
  configured: boolean;
  ready: boolean;
  user: { id: string; email: string; provider: string; name: string; avatar: string; firstName: string; plan: 'free' | 'pro'; lastSignIn: string; demo: boolean } | null;
  enabled: boolean;
  includePersonal: boolean;
  includeFinance: boolean;
  includeVault: boolean;      // Coffre : accord distinct, désactivé par défaut
  status: 'idle' | 'syncing' | 'error' | 'offline';
  lastSync: string | null;
  last: SyncReport | null;
  error: string | null;
  recovery: boolean;          // retour d'un lien « mot de passe oublié »
  isAdmin: boolean;           // vérifié côté serveur (byk_is_admin), jamais déduit côté client
  mfaRequired: boolean;       // compte protégé par un code : la session doit être vérifiée (aal2) avant tout accès aux données
}

let state: SyncState = {
  configured: syncConfigured, ready: !syncConfigured, user: null, enabled: false, includePersonal: false, includeFinance: false, includeVault: false,
  status: 'idle', lastSync: null, last: null, error: null, recovery: false, isAdmin: false, mfaRequired: false,
};
const listeners = new Set<() => void>();
const set = (p: Partial<SyncState>) => {
  const prev = state.user?.id;
  state = { ...state, ...p };
  if ('user' in p && state.user?.id !== prev) { state = { ...state, isAdmin: false }; if (state.user) void checkAdmin(); }
  listeners.forEach((l) => l());
};
async function checkAdmin() {
  try { const { data } = await (await client()).rpc('byk_is_admin'); if (data === true && state.user) set({ isAdmin: true }); } catch { /* non admin */ }
}
export interface AdminStats { users: number; users_confirmed: number; users_7d: number; active_7d: number; google: number; objects: number; syncing_users: number; ops_24h: number; conflicts_open: number; files: number; files_mb: number; at: string }
/** Statistiques agrégées (aucune donnée personnelle) ; refusées côté serveur si le compte n'est pas administrateur. */
export async function adminStats(): Promise<AdminStats> {
  const { data, error } = await (await client()).rpc('byk_admin_stats');
  if (error) throw new Error(error.message.includes('forbidden') ? 'Accès réservé à l’administrateur.' : 'Statistiques indisponibles.');
  return data as AdminStats;
}
export const getSyncState = () => state;
export function useSync(): SyncState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state, () => state);
}

/** Session seulement : ne change pas à chaque cycle de synchronisation (évite de redessiner toute l'application). */
type Session = Pick<SyncState, 'configured' | 'ready' | 'user' | 'mfaRequired'>;
let session: Session = { configured: state.configured, ready: state.ready, user: state.user, mfaRequired: state.mfaRequired };
const getSession = () => {
  if (session.ready !== state.ready || session.user !== state.user || session.mfaRequired !== state.mfaRequired) session = { configured: state.configured, ready: state.ready, user: state.user, mfaRequired: state.mfaRequired };
  return session;
};
export const useSession = (): Session => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, getSession, getSession);

let sb: SupabaseClient | null = null;
let channel: RealtimeChannel | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let interval: ReturnType<typeof setInterval> | null = null;
let running = false, again = false, hooked = false, started = false, attached = false;

async function client() {
  sb ??= await getClient();
  return sb;
}

type AuthUser = { id: string; email?: string; last_sign_in_at?: string; app_metadata?: { provider?: string; plan?: unknown; test?: unknown }; user_metadata?: Record<string, unknown> };
function toUser(u: AuthUser | null | undefined): SyncState['user'] {
  if (!u) return null;
  const m = u.user_metadata ?? {};
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const avatar = str(m.avatar_url) || str(m.picture);
  // L'offre vient de app_metadata : seul le serveur peut l'écrire, jamais l'utilisateur.
  const plan = u.app_metadata?.plan === 'pro' ? 'pro' : 'free';
  return { id: u.id, email: u.email ?? '', provider: u.app_metadata?.provider ?? 'email', name: str(m.full_name) || str(m.name), avatar: /^https:\/\//.test(avatar) ? avatar : '', firstName: str(m.first_name).trim(), plan, lastSignIn: u.last_sign_in_at ?? '', demo: u.app_metadata?.test === true };
}

/** Démarrage : ne charge Supabase que si une session existe déjà sur cet appareil (rien n'est envoyé sans compte ni accord). */
export async function initSync() {
  if (started || !syncConfigured) return;
  started = true;
  const [enabled, includePersonal, includeFinance, includeVault, lastSync] = await Promise.all([syncMeta('enabled', false), syncMeta('includePersonal', false), syncMeta('includeFinance', false), syncMeta('includeVault', false), syncMeta<string | null>('lastSync', null)]);
  set({ enabled, includePersonal, includeFinance, includeVault, lastSync });
  if (!hasSessionHint()) { void disablePush(); set({ ready: true }); return; }
  await attach();
}

async function attach() {
  if (attached) return;
  attached = true;
  const c = await client();
  c.auth.onAuthStateChange((event, session) => {
    set({ user: toUser(session?.user), ...(event === 'PASSWORD_RECOVERY' ? { recovery: true } : {}) });
    if (event === 'SIGNED_OUT') { stopLoop(); void disablePush(); if (dbOwner) switchProfile(); }
    if ((event === 'SIGNED_IN' || event === 'MFA_CHALLENGE_VERIFIED') && session) void resume(session.user.id);
  });
  // Retour de Google ou d'un lien e-mail : l'erreur éventuelle est affichée, jamais avalée.
  const urlErr = urlAuthError();
  const hadCode = new URLSearchParams(location.search).has('code');
  const { data, error } = await c.auth.getSession();
  set({ user: toUser(data.session?.user) });
  if (urlErr) set({ error: authMessage(urlErr) });
  else if (hadCode && !data.session) set({ error: authMessage(error ?? new Error('code verifier')) });
  if (urlErr || /[?&](code|error|error_description)=/.test(location.search)) history.replaceState(null, '', location.pathname);
  if (state.user) {
    // Profil à jour depuis le serveur (offre, prénom) ; une session refusée par le serveur est fermée.
    try { const { data: u, error: e } = await c.auth.getUser(); if (u.user) set({ user: toUser(u.user) }); else if (e && /session|jwt|not found/i.test(e.message)) { await c.auth.signOut({ scope: 'local' }); set({ user: null }); } } catch { /* hors ligne : on garde la session locale */ }
  }
  set({ ready: true });
  if (state.user) await resume(state.user.id);
  else if (dbOwner) { await disablePush(); switchProfile(); } // session expirée ou retirée : la base du compte reste fermée
}

/** Change de profil : la page se recharge et ouvre la base locale du compte (ou l'écran de connexion). Une seule fois par cible. */
function switchProfile() {
  const target = sessionStorage.getItem('byk-profile-switch');
  const want = state.user?.id ?? 'guest';
  if (target === want) return; // déjà tenté : on évite une boucle si le stockage refuse la session
  try { sessionStorage.setItem('byk-profile-switch', want); } catch { /* indisponible */ }
  location.reload();
}

/** Clé locale : choix de synchronisation déjà faits sur cet appareil pour un compte (aucune donnée personnelle). */
const prefKey = (uid: string) => `byk-sync-pref:${uid}`;
let resuming: string | null = null;

/** Le compte exige-t-il un code (double authentification) pour cette session ? */
async function mfaPending(): Promise<boolean> {
  try {
    const { data } = await (await client()).auth.mfa.getAuthenticatorAssuranceLevel();
    return !!data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
  } catch { return false; }
}

/**
 * Comptes hermétiques (3.11) : chaque compte a sa base locale, simple copie de travail de ses données serveur,
 * synchronisée automatiquement et retirée à la déconnexion. Pas de mode sans compte.
 */
async function resume(uid: string) {
  if (resuming === uid) return;
  if (dbOwner !== uid) { switchProfile(); return; } // la base ouverte n'est pas celle de ce compte : on bascule
  try { sessionStorage.removeItem('byk-profile-switch'); } catch { /* indisponible */ }
  resuming = uid;
  try {
    if (await mfaPending()) { stopLoop(); set({ mfaRequired: true }); return; }
    set({ mfaRequired: false });
    const prev = await syncMeta<string | null>('uid', null);
    if (prev && prev !== uid) {
      // Garde-fou : une base liée à un autre compte n'est jamais envoyée ; elle est retirée et l'appli repart du serveur.
      stopLoop();
      const name = db.name; db.close();
      try { await Dexie.delete(name); } catch { /* occupée */ }
      location.reload();
      return;
    }
    if (state.enabled) { await bindAccount(uid); startLoop(); return; }
    let pref: { includePersonal?: boolean; includeFinance?: boolean } | null = null;
    try { pref = JSON.parse(localStorage.getItem(prefKey(uid)) ?? 'null'); } catch { pref = null; }
    // Synchronisation automatique : tout le compte, Profil et finances compris, sauf refus déjà exprimé sur cet appareil.
    await enableSync('remote', pref?.includePersonal ?? true, pref?.includeFinance ?? true);
  } finally { resuming = null; }
}
export const FOREIGN = 'Cet appareil contenait les données d’un autre compte : elles ont été retirées, rien n’a été mélangé.';

async function deviceIsEmpty() {
  const n = await Promise.all([db.tasks.count(), db.notes.count(), db.goals.count(), db.knowledge.count(), db.journals.count(), db.resources.count(), db.habits.count()]);
  return n.every((x) => x === 0);
}

// ---------- Compte ----------
const redirect = () => `${location.origin}/connexion`;
async function run(fn: (c: SupabaseClient) => Promise<{ error: Error | null; data?: unknown }>): Promise<unknown> {
  set({ error: null });
  try {
    const c = await client();
    await attach();
    const { error, data } = await fn(c);
    if (error) throw error;
    return data;
  } catch (e) { const m = authMessage(e); set({ error: m }); throw new Error(m); }
}
export const signIn = (email: string, password: string) => run((c) => c.auth.signInWithPassword({ email, password }));
export async function signUp(email: string, password: string): Promise<'confirm' | 'signed'> {
  const data = await run((c) => c.auth.signUp({ email, password, options: { emailRedirectTo: redirect() } }));
  return (data as { session: unknown } | undefined)?.session ? 'signed' : 'confirm';
}
export const sendReset = (email: string) => run((c) => c.auth.resetPasswordForEmail(email, { redirectTo: redirect() }));
export async function setNewPassword(password: string) { await run((c) => c.auth.updateUser({ password })); set({ recovery: false }); }
export const resendConfirmation = (email: string) => run((c) => c.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirect() } }));
export const signInGoogle = () => run((c) => c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirect() } }));
/**
 * Déconnexion : dernier envoi des modifications, fermeture de la session, retrait de la copie locale du compte.
 * L'appelant renvoie ensuite à l'écran de connexion.
 */
export async function signOut(opts: { everywhere?: boolean } = {}) {
  const uid = state.user?.id;
  // Dernier envoi (10 s au plus) ; s'il échoue (hors ligne), la copie locale du compte est gardée, fermée et invisible
  // des autres comptes, et part à la prochaine connexion de ce même compte. Rien n'est demandé à l'utilisateur.
  let sent = !state.enabled;
  if (state.enabled && uid) {
    if (state.status === 'error') set({ status: 'idle' }); // une erreur passée n'empêche pas ce dernier essai
    // Un cycle peut démarrer entre l'attente et l'envoi (syncNow rend alors null) : on réessaie dans la limite de 10 s.
    const until = Date.now() + 10_000;
    while (!sent && Date.now() < until && navigator.onLine && state.status !== 'error') {
      if (running) { await new Promise((r) => setTimeout(r, 200)); continue; }
      sent = !!(await Promise.race([syncNow().then((r) => (r ? filesRun ?? true : false)), new Promise<null>((r) => setTimeout(() => r(null), Math.max(0, until - Date.now())))]));
    }
  }
  stopLoop();
  set({ enabled: false, status: 'idle' });
  await disablePush(!!opts.everywhere); // plus aucune notification de ce compte sur cet appareil
  try { await (await client()).auth.signOut({ scope: opts.everywhere ? 'global' : 'local' }); } catch { /* hors ligne : la session locale est tout de même retirée ci-dessous */ }
  try { for (const k of Object.keys(localStorage)) if (/^sb-.*-auth-token/.test(k)) localStorage.removeItem(k); } catch { /* indisponible */ }
  if (dbOwner && sent) {
    const name = db.name;
    db.close();
    try { await Dexie.delete(name); } catch { /* base occupée par un autre onglet : elle reste fermée, invisible des autres comptes */ }
  }
  try { sessionStorage.clear(); } catch { /* indisponible */ }
  set({ user: null, enabled: false, includePersonal: false, includeFinance: false, includeVault: false, lastSync: null, last: null, status: 'idle', error: null, isAdmin: false, mfaRequired: false });
}

// ---------- Sécurité du compte ----------
/** Prénom affiché (salutation) : enregistré dans le profil du compte, sur le serveur. */
export async function setFirstName(firstName: string) {
  await run((c) => c.auth.updateUser({ data: { first_name: firstName.trim().slice(0, 40) } }).then((r) => { if (r.data.user) set({ user: toUser(r.data.user) }); return r; }));
}
/** Nouveau mot de passe (compte connecté). */
export async function changePassword(password: string) {
  await run((c) => c.auth.updateUser({ password }));
}
export interface Factor { id: string; name: string; status: string; created: string }
export async function listFactors(): Promise<Factor[]> {
  const { data, error } = await (await client()).auth.mfa.listFactors();
  if (error) throw new Error(authMessage(error));
  return (data?.totp ?? []).map((f) => ({ id: f.id, name: f.friendly_name ?? 'Application d’authentification', status: f.status, created: f.created_at }));
}
/** Double authentification : prépare un code TOTP (QR code et clé à saisir dans l'application d'authentification). */
export async function enrollTotp(): Promise<{ id: string; qr: string; secret: string }> {
  const c = await client();
  // Une inscription non terminée est retirée avant d'en commencer une autre.
  const { data: list } = await c.auth.mfa.listFactors();
  for (const f of list?.all ?? []) if (f.status === 'unverified') await c.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await c.auth.mfa.enroll({ factorType: 'totp', friendlyName: `B.I.KUGAN ${new Date().toLocaleDateString('fr-FR')}` });
  if (error || !data) throw new Error(authMessage(error ?? new Error('MFA indisponible')));
  return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}
/** Vérifie un code à 6 chiffres (inscription ou connexion) ; la session passe au niveau vérifié. */
export async function verifyTotp(factorId: string, code: string) {
  const c = await client();
  const { error } = await c.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\s/g, '') });
  if (error) throw new Error(/invalid|expired/i.test(error.message) ? 'Code incorrect ou expiré : saisis le code affiché maintenant.' : authMessage(error));
  set({ mfaRequired: false });
  if (state.user) void resume(state.user.id);
}
/** Connexion d'un compte protégé : vérifie le code avec le premier facteur actif. */
export async function verifyLogin(code: string) {
  const f = (await listFactors()).find((x) => x.status === 'verified');
  if (!f) throw new Error('Aucune application d’authentification active sur ce compte.');
  await verifyTotp(f.id, code);
}
export async function unenrollTotp(factorId: string) {
  const { error } = await (await client()).auth.mfa.unenroll({ factorId });
  if (error) throw new Error(/aal2|AAL2/i.test(error.message) ? 'Confirme d’abord ton code de connexion (déconnecte-toi puis reconnecte-toi).' : authMessage(error));
}

/**
 * Suppression définitive du compte (droit à l'effacement) : fichiers, données serveur, compte, puis cette copie locale.
 * L'appelant a fait confirmer et proposé une sauvegarde.
 */
export async function deleteAccount() {
  const uid = state.user?.id;
  if (!uid) return;
  const c = await client();
  stopLoop();
  const bucket = c.storage.from('attachments');
  for (let i = 0; i < 50; i++) {
    const { data, error } = await bucket.list(uid, { limit: 100 });
    if (error) throw new Error(authMessage(error));
    if (!data?.length) break;
    const { error: e2 } = await bucket.remove(data.map((f) => `${uid}/${f.name}`));
    if (e2) throw new Error(authMessage(e2));
  }
  await disablePush(true);
  const { error } = await c.rpc('byk_delete_account');
  if (error) throw new Error(/mfa_required/.test(error.message) ? 'Confirme ton code de double authentification avant de supprimer le compte.' : authMessage(error));
  try { await c.auth.signOut({ scope: 'local' }); } catch { /* le compte n'existe plus */ }
  try { for (const k of Object.keys(localStorage)) if (/^sb-.*-auth-token/.test(k) || k === prefKey(uid)) localStorage.removeItem(k); } catch { /* indisponible */ }
  const name = db.name; db.close();
  try { await Dexie.delete(name); } catch { /* occupée */ }
  try { sessionStorage.clear(); } catch { /* indisponible */ }
  set({ user: null, enabled: false, status: 'idle', isAdmin: false, mfaRequired: false });
}

// ---------- Activation ----------
/** L'utilisateur relie cet appareil : fusion, jamais d'écrasement silencieux (voir engine.ts). */
export async function enableSync(prefer: 'local' | 'remote', includePersonal: boolean, includeFinance = false) {
  if (!state.user) return;
  const prev = await syncMeta<string | null>('uid', null);
  if (prev && prev !== state.user.id) { set({ error: FOREIGN }); throw new Error(FOREIGN); }
  await bindAccount(state.user.id);
  await db.syncMeta.bulkPut([{ key: 'enabled', value: true }, { key: 'includePersonal', value: includePersonal }, { key: 'includeFinance', value: includeFinance }, { key: 'prefer', value: prefer }]);
  set({ enabled: true, includePersonal, includeFinance });
  startLoop();
}
export async function disableSync() {
  stopLoop();
  await db.syncMeta.put({ key: 'enabled', value: false });
  set({ enabled: false, status: 'idle' });
}
/** Ressources financières : accord distinct du Profil (désactivé par défaut). */
export async function setIncludeFinance(on: boolean) {
  await db.syncMeta.put({ key: 'includeFinance', value: on });
  if (on) await resetCursor();
  dirty = null;
  set({ includeFinance: on });
  schedule(0);
}
/** Coffre : accord distinct (désactivé par défaut), enregistré dans le compte pour valoir sur tous les appareils. */
export async function setIncludeVault(on: boolean) {
  await updateSettings({ vaultSync: on });
  await applyVaultChoice();
}
/** Applique l'accord enregistré dans le compte (choisi ici ou sur un autre appareil). */
async function applyVaultChoice() {
  const on = (await db.settings.get('main'))?.vaultSync === true;
  if (on === state.includeVault) return;
  await db.syncMeta.put({ key: 'includeVault', value: on });
  if (on) await resetCursor();
  dirty = null;
  set({ includeVault: on });
  schedule(0);
}
export async function setIncludePersonal(on: boolean) {
  await db.syncMeta.put({ key: 'includePersonal', value: on });
  if (on) await resetCursor(); // relit le compte pour récupérer le Profil déjà envoyé depuis un autre appareil
  dirty = null;
  set({ includePersonal: on });
  schedule(0);
}

// ---------- Boucle ----------
export function schedule(ms = 1000) {
  if (!state.enabled || !state.user) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; void syncNow(); }, ms);
}

/** Éléments modifiés ici depuis le dernier envoi réussi. `null` : tout comparer (démarrage, nouvel accord, échec, contrôle régulier). */
let dirty: Dirty | null = null;
let lastFull = 0;
const FULL_EVERY = 15 * 60_000;
function mark(t: SyncTable, pk: unknown) {
  if (dirty) { const s = dirty.get(t) ?? new Set<string>(); s.add(String(pk)); dirty.set(t, s); }
  schedule();
}

let fails = 0;

const remoteOptions = async () => ({ includePersonal: state.includePersonal, includeFinance: state.includeFinance, includeVault: state.includeVault, prefer: await syncMeta<'local' | 'remote'>('prefer', 'local') });
/** Transferts de fichiers, en parallèle des données : une photo qui part lentement ne retient pas les tâches. */
let filesRun: Promise<boolean> | null = null;
let filesNext: Dirty | null | undefined;
function queueFiles(only: Dirty | null) {
  if (filesNext === undefined || only === null) filesNext = only;
  else if (filesNext) for (const [t, s] of only) filesNext.set(t, new Set([...(filesNext.get(t) ?? []), ...s]));
  filesRun ??= (async () => {
    try {
      while (filesNext !== undefined && state.user && state.enabled) {
        const next: Dirty | null = filesNext;
        filesNext = undefined;
        const r = await syncFiles(supabaseRemote(await client(), state.user.id), { ...(await remoteOptions()), only: next });
        if (state.last) set({ last: { ...state.last, pushed: state.last.pushed + r.pushed, pendingFiles: r.pendingFiles } });
        if (r.conflicts || r.rejected) { dirty = null; schedule(500); }
      }
      return true;
    } catch { filesNext = undefined; dirty = null; return false; } // tout sera recomparé au prochain cycle
    finally { filesRun = null; }
  })();
}

export async function syncNow(): Promise<SyncReport | null> {
  if (!state.enabled || !state.user) return null;
  if (running) { again = true; return null; }
  if (!navigator.onLine) { set({ status: 'offline' }); return null; }
  running = true;
  set({ status: 'syncing', error: null });
  const only = Date.now() - lastFull > FULL_EVERY ? null : dirty;
  dirty = new Map();
  try {
    const c = await client();
    await applyVaultChoice();
    const report = await syncData(supabaseRemote(c, state.user.id), { ...(await remoteOptions()), only });
    fails = 0;
    queueFiles(only);
    if (!only) lastFull = Date.now();
    if (report.rejected) dirty = null;
    await applyVaultChoice(); // l'accord vient peut-être d'arriver d'un autre appareil
    await db.syncMeta.put({ key: 'prefer', value: 'local' }); // le choix « compte prioritaire » ne vaut que pour la première fusion
    set({ status: 'idle', last: report, lastSync: new Date().toISOString() });
    return report;
  } catch (e) {
    dirty = null; // rien n'est oublié : le prochain cycle compare tout
    // Une réponse perdue arrive souvent sur mobile : nouvel essai tout seul, bandeau d'erreur seulement si cela dure.
    fails++;
    set({ status: !navigator.onLine ? 'offline' : fails > 1 ? 'error' : 'idle', error: authMessage(e) });
    if (navigator.onLine) schedule(Math.min(60_000, 2000 * 2 ** fails));
    return null;
  } finally {
    running = false;
    if (again) { again = false; schedule(500); }
  }
}

function hookTables() {
  if (hooked) return;
  hooked = true;
  for (const t of SYNC_TABLES) {
    const tb = db.table(t);
    tb.hook('creating', (pk, obj, tx) => { if (!isRemoteWrite(tx)) mark(t, pk ?? (obj as Record<string, unknown>)[pkOf(t)]); });
    tb.hook('updating', (_mods, pk, _obj, tx) => { if (!isRemoteWrite(tx)) mark(t, pk); });
    tb.hook('deleting', (pk, _obj, tx) => { if (!isRemoteWrite(tx)) mark(t, pk); });
  }
}

const onOnline = () => { abortStale(0); schedule(0); };
const onVisible = () => {
  // En quittant l'application, ce qui attend part tout de suite ; au retour, une requête restée sans réponse est refaite.
  if (document.visibilityState === 'visible') { abortStale(5000); schedule(0); } else if (timer) schedule(0);
};

function startLoop() {
  dirty = null;
  hookTables();
  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);
  interval ??= setInterval(() => { if (document.visibilityState === 'visible') void syncNow(); }, 60_000);
  void (async () => {
    const c = await client();
    if (!channel && state.user) {
      channel = c.channel(`byk-${state.user.id}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'objects', filter: `owner_id=eq.${state.user.id}` }, () => schedule(1200))
        .subscribe();
    }
  })();
  schedule(0);
}

function stopLoop() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (interval) clearInterval(interval);
  interval = null;
  window.removeEventListener('online', onOnline);
  document.removeEventListener('visibilitychange', onVisible);
  if (channel && sb) void sb.removeChannel(channel);
  channel = null;
}

/** Aperçu du contenu du compte (nombres seulement, lus avec la session de l'utilisateur), pour un appareil pas encore relié. */
export const PREVIEW_TABLES = [['tasks', 'tâches'], ['journals', 'journaux'], ['entries', 'pages de journal'], ['knowledge', 'fiches de savoir'], ['goals', 'objectifs'], ['projects', 'projets'], ['habits', 'habitudes'], ['resources', 'ressources'], ['files', 'fichiers']] as const;
export async function remoteCounts(): Promise<{ table: string; label: string; n: number }[] | null> {
  if (!state.user) return null;
  try {
    const c = await client();
    const uid = state.user.id;
    return await Promise.all(PREVIEW_TABLES.map(async ([t, label]) => {
      const { count, error } = await c.from('objects').select('id', { count: 'exact', head: true }).eq('owner_id', uid).eq('type', `b3_${t}`).eq('deleted', false);
      if (error) throw error;
      return { table: t, label, n: count ?? 0 };
    }));
  } catch { return null; }
}
export const isDeviceEmpty = deviceIsEmpty;
