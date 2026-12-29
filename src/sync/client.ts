import type { SupabaseClient } from '@supabase/supabase-js';
import type { PushOp, PushResult, Remote, RemoteRow } from './types';

/** Seules l'URL du projet et la clé PUBLIQUE sont dans l'application ; l'accès aux données est protégé par RLS (owner_id = auth.uid()). */
const URL = import.meta.env.VITE_SUPABASE_URL ?? '';
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';
export const syncConfigured = Boolean(URL && KEY);
const REF = URL.replace(/^https:\/\/([^.]+)\..*$/, '$1');

/**
 * 3.17.1 : aucune requête n'attend sans fin. Sur mobile, une réponse peut se perdre (veille, changement de réseau) sans que
 * le navigateur ne le signale : sans délai, toute la synchronisation restait bloquée derrière elle.
 */
const RPC_TIMEOUT = 30_000, FILE_TIMEOUT = 300_000;
const inflight = new Map<AbortController, number>();
const boundedFetch: typeof fetch = (input, init) => {
  const file = /\/storage\/v1\//.test(typeof input === 'string' ? input : input instanceof Request ? input.url : input.href);
  const c = new AbortController();
  if (init?.signal?.aborted) c.abort(); else init?.signal?.addEventListener('abort', () => c.abort(), { once: true });
  if (!file) inflight.set(c, Date.now());
  // Le délai couvre aussi la lecture du corps ; interrompre une requête déjà finie est sans effet.
  setTimeout(() => { inflight.delete(c); c.abort(); }, file ? FILE_TIMEOUT : RPC_TIMEOUT);
  return fetch(input, { ...init, signal: c.signal });
};
/** Retour au premier plan ou du réseau : les requêtes parties depuis plus de `ms` sont abandonnées, puis refaites. */
export function abortStale(ms: number) {
  for (const [c, at] of inflight) if (Date.now() - at > ms) { inflight.delete(c); c.abort(); }
}

let client: Promise<SupabaseClient> | null = null;
/** Le client Supabase n'est chargé qu'à la demande (connexion, ou session déjà ouverte sur cet appareil). */
export function getClient(): Promise<SupabaseClient> {
  if (!syncConfigured) return Promise.reject(new Error('Synchronisation non configurée.'));
  client ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(URL, KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    global: { fetch: boundedFetch },
  }));
  return client;
}

/** Une session existe-t-elle déjà (ou revient-on d'une connexion Google / d'un lien e-mail) ? */
export function hasSessionHint(): boolean {
  if (!syncConfigured) return false;
  try {
    if (localStorage.getItem(`sb-${REF}-auth-token`)) return true;
  } catch { /* stockage indisponible */ }
  const q = new URLSearchParams(location.search), h = location.hash;
  return q.has('code') || q.has('error_description') || q.has('error') || /access_token|type=recovery|error=/.test(h);
}

/** Identifiant du compte dont la session est enregistrée sur cet appareil (lecture locale, aucun appel réseau). */
export function sessionUserId(): string | null {
  if (!syncConfigured) return null;
  try {
    const raw = localStorage.getItem(`sb-${REF}-auth-token`);
    const id = raw ? (JSON.parse(raw) as { user?: { id?: unknown } })?.user?.id : null;
    return typeof id === 'string' ? id : null;
  } catch { return null; }
}

/** Erreur renvoyée dans l'adresse par Supabase ou Google (?error=… ou #error=…), sinon null. */
export function urlAuthError(): string | null {
  const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.replace(/^#/, ''));
  const get = (k: string) => q.get(k) ?? h.get(k);
  const code = get('error_code') ?? get('error');
  const desc = get('error_description');
  return code || desc ? `${code ?? ''} ${desc ?? ''}`.trim() : null;
}

export function supabaseRemote(c: SupabaseClient, uid: string): Remote {
  const bucket = () => c.storage.from('attachments');
  return {
    uid,
    async pull(since, max) {
      const { data, error } = await c.rpc('byk_pull', { since, max_rows: max });
      if (error) throw new Error(error.message);
      return (data ?? []) as RemoteRow[];
    },
    async push(ops: PushOp[]) {
      const { data, error } = await c.rpc('byk_push', { ops });
      if (error) throw new Error(error.message);
      return ((data as { results: PushResult[] }).results ?? []);
    },
    async upload(path, blob) {
      const { error } = await bucket().upload(path, blob, { upsert: true, contentType: blob.type || 'application/octet-stream' });
      if (error) throw new Error(error.message);
    },
    async download(path) {
      const { data, error } = await bucket().download(path);
      if (error || !data) throw new Error(error?.message ?? 'Fichier introuvable');
      return data;
    },
    async remove(path) {
      const { error } = await bucket().remove([path]);
      if (error) throw new Error(error.message);
    },
  };
}

/** Messages d'erreur d'authentification en français clair. */
export function authMessage(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou mot de passe incorrect.';
  if (/Email not confirmed|email_not_confirmed/i.test(m)) return 'Confirme d’abord ton adresse e-mail grâce au lien reçu (tu peux le renvoyer ci-dessous).';
  if (/otp_expired|invalid or has expired|One-time token/i.test(m)) return 'Ce lien a expiré ou a déjà servi (un nouvel e-mail annule le précédent). Renvoie l’e-mail de confirmation ou connecte-toi.';
  if (/code verifier|code_verifier|flow_state|bad_code_verifier/i.test(m)) return 'Lien ouvert dans un autre navigateur que celui de l’inscription : ton adresse est bien confirmée, connecte-toi ici avec ton e-mail et ton mot de passe.';
  if (/access_denied/i.test(m)) return 'Connexion Google annulée ou refusée par Google. Si tu n’as rien annulé, l’application est sans doute encore « en test » dans Google Cloud.';
  if (/server_error|unexpected_failure|Unable to exchange external code/i.test(m)) return 'Google a refusé l’échange avec le serveur : vérifie l’ID client et le code secret Google saisis dans Supabase.';
  if (/you can only request this after/i.test(m)) return 'Patiente une minute avant de redemander un e-mail.';
  if (/already registered|already exists/i.test(m)) return 'Un compte existe déjà avec cet e-mail : connecte-toi.';
  if (/provider is not enabled|Unsupported provider/i.test(m)) return 'La connexion Google n’est pas encore activée sur le serveur.';
  if (/Password should be|weak/i.test(m)) return 'Mot de passe trop faible : au moins 8 caractères, mélange lettres et chiffres.';
  if (/rate limit|too many/i.test(m)) return 'Trop de tentatives : réessaie dans quelques minutes.';
  if (/abort|timed? ?out/i.test(m)) return 'Le serveur met trop de temps à répondre. Nouvel essai automatique.';
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Pas de connexion au serveur. Tes changements partiront à la reconnexion.';
  return m;
}
