import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && key);

/**
 * Mode découverte (première version) : sans session, l'app s'ouvre sur un profil local,
 * sans compte ni synchronisation. Les données restent sur cet appareil.
 * À couper (VITE_OPEN_ACCESS absent) quand les comptes Supabase seront activés.
 */
export const openAccess = import.meta.env.VITE_OPEN_ACCESS === '1';
export const LOCAL_USER = { id: 'local-decouverte', email: '' } as const;

/** Client public : seule la clé publiable est embarquée. Jamais de clé service_role côté client. */
export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'byk-auth' },
});

const LAST = 'byk-last-user';
export interface LastUser { id: string; email: string }
export const rememberUser = (u: LastUser) => localStorage.setItem(LAST, JSON.stringify(u));
export const lastUser = (): LastUser | null => {
  try { return JSON.parse(localStorage.getItem(LAST) ?? 'null'); } catch { return null; }
};
export const forgetUser = () => localStorage.removeItem(LAST);
