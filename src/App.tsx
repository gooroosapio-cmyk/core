import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { LOCAL_USER, lastUser, openAccess, rememberUser, supabase, supabaseConfigured } from './auth/supabase';
import { Login } from './auth/Login';
import { AppProvider } from './core/AppContext';
import { Shell } from './ui/Shell';
import { FocusPage } from './pages/FocusPage';
import { InboxPage } from './pages/InboxPage';
import { SyncPage } from './pages/SyncPage';
import { SettingsPage } from './pages/SettingsPage';
import { MorePage } from './pages/MorePage';
import { UpdateBanner } from './ui/UpdateBanner';
// Chargement par écran (premier affichage plus rapide) ; tous les morceaux restent pré-cachés pour le hors ligne.
const PrismePage = lazy(() => import('./pages/PrismePage').then((m) => ({ default: m.PrismePage })));
const CodexPage = lazy(() => import('./pages/CodexPage').then((m) => ({ default: m.CodexPage })));
const NexusPage = lazy(() => import('./pages/NexusPage').then((m) => ({ default: m.NexusPage })));
const EngramPage = lazy(() => import('./pages/EngramPage').then((m) => ({ default: m.EngramPage })));
const CollectionsPage = lazy(() => import('./pages/CollectionsPage').then((m) => ({ default: m.CollectionsPage })));
const GraphPage = lazy(() => import('./pages/GraphPage').then((m) => ({ default: m.GraphPage })));
const CyclePage = lazy(() => import('./pages/CyclePage').then((m) => ({ default: m.CyclePage })));
const BackupPage = lazy(() => import('./pages/BackupPage').then((m) => ({ default: m.BackupPage })));
const ActionsPage = lazy(() => import('./pages/ActionsPage').then((m) => ({ default: m.ActionsPage })));
const SessionPage = lazy(() => import('./pages/SessionPage').then((m) => ({ default: m.SessionPage })));
const BilanPage = lazy(() => import('./pages/BilanPage').then((m) => ({ default: m.BilanPage })));
const ScanPage = lazy(() => import('./pages/ScanPage').then((m) => ({ default: m.ScanPage })));
const HorizonPage = lazy(() => import('./pages/HorizonPage').then((m) => ({ default: m.HorizonPage })));
const CortexPage = lazy(() => import('./pages/CortexPage').then((m) => ({ default: m.CortexPage })));
const RecallPage = lazy(() => import('./pages/RecallPage').then((m) => ({ default: m.RecallPage })));
const ForgePage = lazy(() => import('./pages/ForgePage').then((m) => ({ default: m.ForgePage })));
const PulsePage = lazy(() => import('./pages/PulsePage').then((m) => ({ default: m.PulsePage })));


type Gate = { state: 'loading' } | { state: 'login' } | { state: 'recovery' }
  | { state: 'ready'; userId: string; email: string; hasSession: boolean; localOnly?: boolean };

export function App() {
  const [gate, setGate] = useState<Gate>({ state: 'loading' });

  useEffect(() => {
    const fromSession = (s: Session | null): Gate => {
      if (s?.user) { rememberUser({ id: s.user.id, email: s.user.email ?? '' }); return { state: 'ready', userId: s.user.id, email: s.user.email ?? '', hasSession: true }; }
      // Hors ligne avec un compte déjà ouvert sur cet appareil : accès local, synchro à la reconnexion.
      const lu = lastUser();
      if (lu && !navigator.onLine) return { state: 'ready', userId: lu.id, email: lu.email, hasSession: false };
      // Mode découverte : pas de compte, profil local sans synchronisation.
      if (openAccess) return { state: 'ready', userId: LOCAL_USER.id, email: LOCAL_USER.email, hasSession: false, localOnly: true };
      return { state: 'login' };
    };
    supabase.auth.getSession().then(({ data }) => setGate(fromSession(data.session))).catch(() => setGate(fromSession(null)));
    const { data } = supabase.auth.onAuthStateChange((evt, session) => {
      if (evt === 'PASSWORD_RECOVERY') { setGate({ state: 'recovery' }); return; }
      if (evt === 'SIGNED_IN' || evt === 'SIGNED_OUT') setGate((g) => {
        const next = fromSession(session);
        if (g.state === 'ready' && next.state === 'ready' && g.userId === next.userId && g.hasSession === next.hasSession) return g;
        return next;
      });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!supabaseConfigured) return <main className="byk-login"><div className="byk-card">Configuration manquante : VITE_SUPABASE_URL et VITE_SUPABASE_PUBLISHABLE_KEY.</div></main>;
  if (gate.state === 'loading') return <main className="byk-login" aria-busy="true"><p className="byk-muted">Ouverture…</p></main>;
  if (gate.state === 'login') return <Login />;
  if (gate.state === 'recovery') return <Login recovery onDone={() => location.assign('/')} />;

  return (
    <AppProvider userId={gate.userId} email={gate.email} hasSession={gate.hasSession} localOnly={gate.localOnly ?? false}>
      <BrowserRouter>
        <Shell>
          <UpdateBanner />
          <Suspense fallback={<p className="byk-muted" aria-busy="true">Chargement…</p>}>
          <Routes>
            <Route path="/" element={<FocusPage />} />
            <Route path="/sas" element={<InboxPage />} />
            <Route path="/actions" element={<ActionsPage />} />
            <Route path="/plongee" element={<SessionPage />} />
            <Route path="/bilan" element={<BilanPage />} />
            <Route path="/scan" element={<ScanPage />} />
            <Route path="/horizon" element={<HorizonPage />} />
            <Route path="/cycle" element={<CyclePage />} />
            <Route path="/collections" element={<CollectionsPage />} />
            <Route path="/graphe" element={<GraphPage />} />
            <Route path="/cortex" element={<CortexPage />} />
            <Route path="/cortex/rappel" element={<RecallPage />} />
            <Route path="/forge" element={<ForgePage />} />
            <Route path="/pulse" element={<PulsePage />} />
            <Route path="/prisme" element={<PrismePage />} />
            <Route path="/codex" element={<CodexPage />} />
            <Route path="/nexus" element={<NexusPage />} />
            <Route path="/engram" element={<EngramPage />} />
            <Route path="/sync" element={<SyncPage />} />
            <Route path="/reglages" element={<SettingsPage />} />
            <Route path="/sauvegarde" element={<BackupPage />} />
            <Route path="/plus" element={<MorePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </Shell>
      </BrowserRouter>
    </AppProvider>
  );
}
