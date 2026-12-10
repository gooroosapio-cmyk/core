import { useState } from 'react';
import { supabase } from './supabase';

export function Login({ recovery = false, onDone }: { recovery?: boolean; onDone?: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'login' | 'forgot' | 'recovery'>(recovery ? 'recovery' : 'login');

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/` });
        if (error) throw error;
        setMsg({ tone: 'info', text: 'Si ce compte existe, un lien de réinitialisation vient d’être envoyé.' });
      } else {
        if (password.length < 10) throw new Error('Choisis au moins 10 caractères.');
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setMsg({ tone: 'info', text: 'Mot de passe mis à jour.' });
        onDone?.();
      }
    } catch (err) {
      const m = (err as Error).message;
      setMsg({ tone: 'error', text: /invalid login/i.test(m) ? 'Email ou mot de passe incorrect.' : /fetch|network/i.test(m) ? 'Pas de connexion réseau. La première connexion nécessite Internet.' : m });
    } finally { setBusy(false); }
  }

  return (
    <main className="byk-login byk-paper">
      <form className="byk-card byk-login__card" onSubmit={(e) => void submit(e)}>
        <h1 className="byk-heading">Byakugan</h1>
        <p className="byk-muted">Voir clairement. Comprendre profondément. Agir délibérément.</p>
        {mode !== 'recovery' && (
          <label className="byk-field"><span>Email</span>
            <input className="byk-input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        )}
        {mode !== 'forgot' && (
          <label className="byk-field"><span>{mode === 'recovery' ? 'Nouveau mot de passe' : 'Mot de passe'}</span>
            <input className="byk-input" type="password" autoComplete={mode === 'recovery' ? 'new-password' : 'current-password'} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        )}
        {msg && <p role="alert" className={msg.tone === 'error' ? 'byk-error' : 'byk-muted'}>{msg.text}</p>}
        <div className="byk-toolbar">
          <button className="byk-btn byk-btn--primary" disabled={busy} type="submit">
            {mode === 'login' ? 'Se connecter' : mode === 'forgot' ? 'Envoyer le lien' : 'Enregistrer'}
          </button>
          {mode === 'login' && <button type="button" className="byk-btn" onClick={() => setMode('forgot')}>Mot de passe oublié</button>}
          {mode === 'forgot' && <button type="button" className="byk-btn" onClick={() => setMode('login')}>Retour</button>}
        </div>
        <p className="byk-muted byk-small">Compte personnel unique : les inscriptions publiques sont désactivées.</p>
      </form>
    </main>
  );
}
