import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { lastUser, rememberUser, supabase, supabaseConfigured } from './auth/supabase';
import { Login } from './auth/Login';
import { AppProvider } from './core/AppContext';
import { Shell } from './ui/Shell';
import { FocusPage } from './pages/FocusPage';
import { InboxPage } from './pages/InboxPage';
import { SyncPage } from './pages/SyncPage';
import { SettingsPage } from './pages/SettingsPage';
import { PrismePage } from './pages/PrismePage';
import { CodexPage } from './pages/CodexPage';
import { NexusPage } from './pages/NexusPage';
import { EngramPage } from './pages/EngramPage';
import { MorePage } from './pages/MorePage';
import { ActionsPage } from './pages/ActionsPage';
import { SessionPage } from './pages/SessionPage';
import { BilanPage } from './pages/BilanPage';
import { ScanPage } from './pages/ScanPage';
import { HorizonPage } from './pages/HorizonPage';
import { CortexPage } from './pages/CortexPage';
import { RecallPage } from './pages/RecallPage';
import { ForgePage } from './pages/ForgePage';
import { PulsePage } from './pages/PulsePage';
import { UpdateBanner } from './ui/UpdateBanner';

type Gate = { state: 'loading' } | { state: 'login' } | { state: 'recovery' }
  | { state: 'ready'; userId: string; email: string; hasSession: boolean };

export function App() {
  const [gate, setGate] = useState<Gate>({ state: 'loading' });

  useEffect(() => {
    const fromSession = (s: Session | null): Gate => {
      if (s?.user) { rememberUser({ id: s.user.id, email: s.user.email ?? '' }); return { state: 'ready', userId: s.user.id, email: s.user.email ?? '', hasSession: true }; }
      // Hors ligne avec un compte déjà ouvert sur cet appareil : accès local, synchro à la reconnexion.
      const lu = lastUser();
      if (lu && !navigator.onLine) return { state: 'ready', userId: lu.id, email: lu.email, hasSession: false };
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
    <AppProvider userId={gate.userId} email={gate.email} hasSession={gate.hasSession}>
      <BrowserRouter>
        <Shell>
          <UpdateBanner />
          <Routes>
            <Route path="/" element={<FocusPage />} />
            <Route path="/sas" element={<InboxPage />} />
            <Route path="/actions" element={<ActionsPage />} />
            <Route path="/plongee" element={<SessionPage />} />
            <Route path="/bilan" element={<BilanPage />} />
            <Route path="/scan" element={<ScanPage />} />
            <Route path="/horizon" element={<HorizonPage />} />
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
            <Route path="/plus" element={<MorePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Shell>
      </BrowserRouter>
    </AppProvider>
  );
}
