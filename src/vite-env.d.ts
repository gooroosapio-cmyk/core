/// <reference types="vite/client" />
declare const __APP_VERSION__: string;
declare module '*.svg?raw' { const s: string; export default s; }
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}
