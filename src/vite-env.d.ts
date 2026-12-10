/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
  /** « 1 » : mode découverte, l'app s'ouvre sans compte et garde les données sur l'appareil. */
  readonly VITE_OPEN_ACCESS?: string;
}
declare const __APP_VERSION__: string;
