import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BykDB, dbNameFor } from '../db/db';
import { Repo } from '../db/repo';
import { SyncEngine, type SyncStatus } from '../sync/engine';
import { SupabaseTransport } from '../sync/supabaseTransport';
import { supabase } from '../auth/supabase';
import { flushUploads } from './attachments';
import { watchServerChanges } from '../sync/realtime';

interface Ctx {
  userId: string;
  email: string;
  online: boolean; // true si une session serveur est active (sinon mode local)
  localOnly: boolean; // mode découverte : aucun compte, aucune synchronisation
  db: BykDB;
  repo: Repo;
  engine: SyncEngine;
}
const AppCtx = createContext<Ctx | null>(null);

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('AppContext manquant');
  return c;
}

export function useSyncStatus(): SyncStatus {
  const { engine } = useApp();
  const [s, setS] = useState(engine.getStatus());
  useEffect(() => { const off = engine.subscribe(setS); return () => { off(); }; }, [engine]);
  return s;
}

const PERIODIC_MS = 60_000;
const AFTER_WRITE_MS = 1_500;

export function AppProvider({ userId, email, hasSession, localOnly = false, children }: { userId: string; email: string; hasSession: boolean; localOnly?: boolean; children: ReactNode }) {
  const value = useMemo(() => {
    const db = new BykDB(dbNameFor(userId));
    const repo = new Repo(db, userId);
    const engine = new SyncEngine(db, new SupabaseTransport(supabase));
    return { userId, email, online: hasSession, localOnly, db, repo, engine };
  }, [userId, email, hasSession, localOnly]);

  useEffect(() => {
    const { engine, repo } = value;
    void engine.refreshStatus();
    // Mode découverte : rien ne part vers le serveur.
    if (value.localOnly) return;
    // Déclencheurs : ouverture, retour réseau, premier plan, après écriture, périodique.
    // Les fichiers joints partent après la synchro des métadonnées, seulement avec une session serveur.
    const run = () => { void engine.sync().then(() => (value.online && navigator.onLine !== false ? flushUploads(repo, supabase) : 0)).catch(() => undefined); };
    run();
    let t: ReturnType<typeof setTimeout> | undefined;
    const offWrite = repo.onWrite(() => {
      void engine.refreshStatus();
      clearTimeout(t);
      t = setTimeout(run, AFTER_WRITE_MS);
    });
    const onVis = () => { if (document.visibilityState === 'visible') run(); };
    const onOffline = () => { void engine.sync(); };
    window.addEventListener('online', run);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVis);
    const iv = setInterval(run, PERIODIC_MS);
    // Rattrapage lorsque la session se renouvelle (ex. après reconnexion).
    const { data: sub } = supabase.auth.onAuthStateChange((evt) => { if (evt === 'SIGNED_IN' || evt === 'TOKEN_REFRESHED') run(); });
    // Temps réel : changement venu d'un autre appareil → PULL quasi immédiat (seulement avec une session serveur).
    const offRealtime = value.online ? watchServerChanges(supabase, value.userId, run) : () => undefined;
    return () => {
      offRealtime();
      offWrite(); clearTimeout(t); clearInterval(iv);
      window.removeEventListener('online', run);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVis);
      sub.subscription.unsubscribe();
    };
  }, [value]);

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
