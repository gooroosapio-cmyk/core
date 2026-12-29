import { useLiveQuery } from 'dexie-react-hooks';
import { BrandLogo } from './BrandLogo';
import { useEffect, useState, type FormEvent } from 'react';
import { exportJson } from '../data/backup';
import { db } from '../data/db';
import { relDay } from '../domain/dates';
import { dismissConflict, takeRemote } from '../sync/engine';
import * as S from '../sync/controller';
import type { SyncConflict } from '../sync/types';
import { useNavigate } from 'react-router-dom';
import { initials } from '../domain/resources';
import { CURRENT_PLAN, useCurrentPlan } from '../views/PremiumView';
import { Scenery } from './Scenery';
import { Dialog, Icon, toast } from './primitives';

const TABLE_LABEL: Record<string, string> = {
  tasks: 'Tâche', lists: 'Liste', groups: 'Groupe', days: 'Ma journée', arbitrations: 'Arbitrage', notes: 'Note', knowledge: 'Savoir',
  reviews: 'Révision', goals: 'Objectif', measures: 'Mesure', resources: 'Ressource', habits: 'Habitude', trackLogs: 'Pointage',
  journals: 'Journal', entries: 'Page de journal', vision: 'Post-it', files: 'Pièce jointe', settings: 'Réglages', questions: 'Grande question', projects: 'Projet', people: 'Personne', vault: 'Coffre', vaultFiles: 'Fichier du coffre', metrics: 'Profil', finAccounts: 'Compte financier', finBalances: 'Solde', finPoints: 'Point hebdomadaire', finItems: 'Bilan', debtors: 'Débiteur', finMoves: 'Opération',
};
const short = (v: unknown) => { const s = typeof v === 'string' ? v : JSON.stringify(v); return s == null ? '—' : s.length > 60 ? `${s.slice(0, 57)}…` : s; };

const GOOGLE = <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.4 0 24 0 14.6 0 6.6 5.4 2.6 13.3l8 6.2C12.5 13.6 17.8 9.5 24 9.5z" /><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z" /><path fill="#FBBC05" d="M10.6 28.5c-.5-1.4-.8-2.9-.8-4.5s.3-3.1.8-4.5l-8-6.2C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l8-6.2z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.2 0-11.5-4.1-13.4-9.8l-8 6.2C6.6 42.6 14.6 48 24 48z" /></svg>;

/** Version de l'application (Free pendant la version pilote) et accès à l'offre Pro. */
function PlanRow() {
  const nav = useNavigate();
  return (
    <div className="byk-planrow">
      <span className="byk-planrow__ico"><Icon name="crown" size={20} /></span>
      <span className="byk-planrow__body"><strong>Version {CURRENT_PLAN.label}</strong><small>{CURRENT_PLAN.detail}</small></span>
      <button type="button" className="byk-btn byk-btn--sm byk-plan__btn" onClick={() => nav('/premium')}>Découvrir Pro</button>
    </div>
  );
}

/** Paramètres › Compte et synchronisation (lot C, présentation 3.6). */
export function SyncPanel() {
  const s = S.useSync();
  const conflicts = useLiveQuery(() => db.syncConflicts.orderBy('at').reverse().toArray(), []) ?? [];
  const [admin, setAdmin] = useState(false);
  const nav = useNavigate();
  const plan = useCurrentPlan();

  if (!s.configured) return <><PlanRow /><p className="byk-muted">Les comptes ne sont pas configurés sur cette installation (développement) : les données restent sur cet appareil.</p></>;
  if (!s.ready) return <p className="byk-muted">Chargement du compte…</p>;
  if (s.recovery) return <NewPassword />;
  if (!s.user) return <p className="byk-muted">Non connecté.</p>;

  const when = s.lastSync ? new Date(s.lastSync) : null;
  const state = s.status === 'syncing' ? 'Synchronisation…' : s.status === 'offline' ? 'Hors ligne : les changements partiront au retour du réseau.'
    : s.status === 'error' ? `Erreur : ${s.error}` : when ? `Enregistré sur ton compte ${relDay(s.lastSync!.slice(0, 10), new Date().toISOString().slice(0, 10)).toLowerCase()} à ${when.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'Première synchronisation en cours…';
  const name = s.user.name || s.user.email.split('@')[0];
  return (
    <div className="byk-sync">
      <article className="byk-acct" aria-label="Mon compte">
        <div className="byk-acct__banner"><Scenery /></div>
        <div className="byk-acct__body">
          <span className="byk-acct__avatar" aria-hidden>{s.user.avatar ? <img src={s.user.avatar} alt="" referrerPolicy="no-referrer" /> : initials(name)}</span>
          <h3 className="byk-acct__name">{name}</h3>
          <p className="byk-acct__sub">{s.isAdmin ? 'Administrateur' : 'Utilisateur'} · {plan.key === 'pro' ? 'offre Pro' : 'offre Free'} · synchronisation automatique</p>
          <p className="byk-acct__meta"><span><Icon name="mail" size={14} />{s.user.email}</span><span><Icon name={s.user.provider === 'google' ? 'globe' : 'lock'} size={14} />{s.user.provider === 'google' ? 'Google' : 'E-mail et mot de passe'}</span></p>
          <div className="byk-acct__foot">
            <dl className="byk-acct__stats">
              <div><dt>Version</dt><dd><Icon name="crown" size={14} />{plan.label}</dd></div>
              <div><dt>Dernière synchro</dt><dd>{when ? when.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—'}</dd></div>
              <div><dt>À vérifier</dt><dd>{conflicts.length}</dd></div>
            </dl>
            <div className="byk-acct__ctas">
              <button type="button" className="byk-btn byk-acct__cta byk-acct__cta--pro" onClick={() => nav('/premium')}><Icon name="crown" size={18} />{plan.key === 'free' ? 'Devenir Pro' : 'Voir mon offre'}</button>
              {s.isAdmin && <button type="button" className="byk-btn byk-acct__cta" onClick={() => setAdmin(true)}><Icon name="shield" size={18} />Administration</button>}
              <button type="button" className="byk-btn byk-acct__cta" disabled={s.status === 'syncing'} onClick={() => void S.syncNow().then((r) => r && toast(`Synchronisé : ${r.pulled} reçu(s), ${r.pushed} envoyé(s).`))}><Icon name="sync" size={18} />Synchroniser maintenant</button>
            </div>
          </div>
        </div>
      </article>
      <p className={`byk-sync__state is-${s.status}`} role="status"><Icon name={s.status === 'error' ? 'warning' : s.status === 'offline' ? 'offline' : 'sync'} size={16} />{state}</p>
      {s.last && s.last.pendingFiles > 0 && <p className="byk-muted">{s.last.pendingFiles} pièce(s) jointe(s) en attente de téléchargement.</p>}
      {!!s.last?.rejected && <p className="byk-muted">{s.last.rejected} élément(s) refusé(s) par le serveur (identifiant déjà utilisé par un autre compte) : rien n’a été écrit chez l’autre compte.</p>}
      {conflicts.length > 0 && <Conflicts items={conflicts} />}
      {admin && <AdminDialog onClose={() => setAdmin(false)} />}
    </div>
  );
}

/** Sécurité du compte : prénom, mot de passe, double authentification, sessions. */
export function SecurityPanel() {
  const s = S.useSync();
  const [first, setFirst] = useState(s.user?.firstName ?? '');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [factors, setFactors] = useState<S.Factor[] | null>(null);
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [everywhere, setEverywhere] = useState(false);
  const reload = () => void S.listFactors().then(setFactors).catch(() => setFactors([]));
  useEffect(() => { if (s.user) reload(); }, [s.user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setFirst(s.user?.firstName ?? ''); }, [s.user?.firstName]);
  if (!s.configured || !s.user) return null;
  const act = async (fn: () => Promise<void>, ok: string) => { setBusy(true); setErr(''); try { await fn(); toast(ok); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  const active = (factors ?? []).filter((f) => f.status === 'verified');
  const strong = pw.length >= 8 && /[A-Za-zÀ-ÿ]/.test(pw) && /\d/.test(pw);
  return (
    <div className="byk-secure">
      <form className="byk-secure__row" onSubmit={(e) => { e.preventDefault(); void act(() => S.setFirstName(first), 'Prénom enregistré dans ton compte.'); }}>
        <label className="byk-field"><span>Prénom (salutation de Ma journée)</span><input className="byk-input" value={first} maxLength={40} autoComplete="given-name" onChange={(e) => setFirst(e.target.value)} /></label>
        <button type="submit" className="byk-btn" disabled={busy || first.trim() === (s.user.firstName ?? '')}>Enregistrer</button>
      </form>

      <h3 className="byk-set__sub"><Icon name="shield" size={16} /> Double authentification</h3>
      {active.length > 0 ? (
        <>
          <p className="byk-hint">Activée : à chaque connexion, un code à 6 chiffres de ton application d’authentification est demandé. Sans ce code, le serveur refuse l’accès à tes données.</p>
          {active.map((f) => <p key={f.id} className="byk-row"><span>{f.name}</span><button type="button" className="byk-btn byk-btn--sm byk-btn--ghost" disabled={busy} onClick={() => { if (confirm('Désactiver la double authentification ? Ton compte ne sera plus protégé que par son mot de passe.')) void act(async () => { await S.unenrollTotp(f.id); reload(); }, 'Double authentification désactivée.'); }}>Désactiver</button></p>)}
        </>
      ) : enroll ? (
        <form className="byk-mfa" onSubmit={(e) => { e.preventDefault(); void act(async () => { await S.verifyTotp(enroll.id, code); setEnroll(null); setCode(''); reload(); }, 'Double authentification activée.'); }}>
          <p>1. Scanne ce QR code avec une application d’authentification (Google Authenticator, Microsoft Authenticator, Aegis…).</p>
          <img className="byk-mfa__qr" src={enroll.qr} alt="QR code à scanner avec l’application d’authentification" width={180} height={180} />
          <p className="byk-hint">Ou saisis cette clé : <code className="byk-mfa__secret">{enroll.secret}</code></p>
          <label className="byk-field"><span>2. Code à 6 chiffres affiché par l’application</span><input className="byk-input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required value={code} onChange={(e) => setCode(e.target.value)} /></label>
          <div className="byk-row"><button type="button" className="byk-btn" onClick={() => setEnroll(null)}>Annuler</button><button type="submit" className="byk-btn byk-btn--accent" disabled={busy}>Activer</button></div>
        </form>
      ) : (
        <>
          <p className="byk-hint">Recommandé : protège ton compte même si ton mot de passe est découvert.</p>
          <button type="button" className="byk-btn" disabled={busy || factors === null} onClick={() => void act(async () => setEnroll(await S.enrollTotp()), 'Scanne le QR code.')}>Activer la double authentification</button>
        </>
      )}

      <>
          <h3 className="byk-set__sub"><Icon name="lock" size={16} /> Mot de passe</h3>
          <form className="byk-secure__pw" onSubmit={(e) => { e.preventDefault(); if (pw !== pw2) { setErr('Les deux mots de passe ne correspondent pas.'); return; } void act(async () => { await S.changePassword(pw); setPw(''); setPw2(''); }, 'Nouveau mot de passe enregistré.'); }}>
            <label className="byk-field"><span>Nouveau mot de passe</span><input className="byk-input" type="password" autoComplete="new-password" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} /></label>
            <label className="byk-field"><span>Confirmer</span><input className="byk-input" type="password" autoComplete="new-password" minLength={8} required value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
            <p className="byk-hint">8 caractères minimum, avec des lettres et des chiffres. Avec Google, ce mot de passe permet aussi de se connecter par e-mail.</p>
            <button type="submit" className="byk-btn" disabled={busy || !strong}>Changer le mot de passe</button>
          </form>
      </>

      <h3 className="byk-set__sub"><Icon name="user" size={16} /> Sessions</h3>
      <p className="byk-hint">Dernière connexion : {s.user.lastSignIn ? new Date(s.user.lastSignIn).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : '—'}. Un appareil perdu ? Déconnecte toutes les sessions : chaque appareil devra se reconnecter.</p>
      <button type="button" className="byk-btn byk-btn--ghost" disabled={busy} onClick={() => setEverywhere(true)}>Se déconnecter de tous les appareils…</button>
      {err && <p className="byk-auth__err" role="alert">{err}</p>}
      {everywhere && (
        <Dialog title="Se déconnecter partout ?" onClose={() => setEverywhere(false)} footer={<>
          <button type="button" className="byk-btn" onClick={() => setEverywhere(false)}>Annuler</button>
          <button type="button" className="byk-btn byk-btn--logout" disabled={busy} onClick={() => { setBusy(true); void S.signOut({ everywhere: true }).then(() => window.location.replace('/connexion')).catch((e) => { setErr((e as Error).message); setBusy(false); setEverywhere(false); }); }}>Se déconnecter partout</button>
        </>}>
          <p>Toutes les sessions de ton compte sont fermées, y compris celle-ci. Tes données restent dans ton compte.</p>
        </Dialog>
      )}
    </div>
  );
}

/** Données et confidentialité : ce qui est stocké, export, suppression du compte. */
export function PrivacyPanel() {
  const s = S.useSync();
  const [del, setDel] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!s.configured || !s.user) return null;
  return (
    <div className="byk-privacy">
      <p className="byk-hint">Tes données sont enregistrées dans ton compte sur le serveur (Supabase, Union européenne), accessibles uniquement avec ta session : chaque ligne est liée à ton compte et le serveur refuse toute lecture par un autre compte. Les échanges sont chiffrés (HTTPS). Cet appareil n’en garde qu’une copie de travail, retirée à la déconnexion.</p>
      <label className="byk-switch"><input type="checkbox" checked={s.includePersonal} onChange={(e) => void S.setIncludePersonal(e.target.checked)} /> Enregistrer aussi mes données de santé du Profil (poids, sommeil, budget…)</label>
      <label className="byk-switch"><input type="checkbox" checked={s.includeFinance} onChange={(e) => void S.setIncludeFinance(e.target.checked)} /> Enregistrer aussi mes ressources financières (comptes, bilan, débiteurs, dépenses)</label>
      <label className="byk-switch"><input type="checkbox" checked={s.includeVault} onChange={(e) => void S.setIncludeVault(e.target.checked)} /> Enregistrer aussi mon Coffre (pièces d’identité, documents)</label>
      {(!s.includePersonal || !s.includeFinance || !s.includeVault) && <p className="byk-hint">Ce qui n’est pas coché n’est pas envoyé : il reste sur cet appareil et disparaît à la déconnexion.</p>}
      <p className="byk-hint">Tes projets (budget prévu compris) et ton carnet de personnes sont enregistrés avec tes tâches. Les dépenses, elles, suivent la case des ressources financières.</p>
      <p className="byk-hint">Décocher arrête l’envoi, sans effacer ce qui est déjà dans ton compte. Pour retirer un document du serveur, supprime-le avant de décocher.</p>
      <div className="byk-row">
        <button type="button" className="byk-btn" onClick={() => void exportJson({ vault: true })}><Icon name="download" size={16} />Télécharger toutes mes données (JSON)</button>
      </div>
      <h3 className="byk-set__sub byk-danger"><Icon name="warning" size={16} /> Supprimer mon compte</h3>
      {s.user.demo
        ? <p className="byk-hint">Compte de présentation : ses données de démonstration sont protégées, il ne peut pas être supprimé depuis l’application.</p>
        : <>
          <p className="byk-hint">Suppression définitive du compte, de toutes ses données sur le serveur et de ses pièces jointes.</p>
          <button type="button" className="byk-btn byk-btn--logout" onClick={() => setDel(true)}>Supprimer mon compte…</button>
        </>}
      {del && (
        <Dialog title="Supprimer définitivement le compte ?" onClose={() => setDel(false)} footer={<>
          <button type="button" className="byk-btn" onClick={() => setDel(false)}>Annuler</button>
          <button type="button" className="byk-btn byk-btn--logout" disabled={busy || typed !== 'SUPPRIMER'} onClick={() => { setBusy(true); setErr(''); void S.deleteAccount().then(() => window.location.replace('/bienvenue')).catch((e) => { setErr((e as Error).message); setBusy(false); }); }}>Supprimer le compte</button>
        </>}>
          <p>Le compte <strong>{s.user.email}</strong>, toutes ses données et ses pièces jointes seront effacés du serveur. <strong>Action irréversible.</strong></p>
          <label className="byk-field"><span>Pour confirmer, écris SUPPRIMER</span><input className="byk-input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></label>
          {err && <p className="byk-auth__err" role="alert">{err}</p>}
        </Dialog>
      )}
    </div>
  );
}

/** Connexion d'un compte protégé : saisie du code à 6 chiffres. */
export function MfaLogin() {
  const s = S.useSync();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <form className="byk-login__card byk-mfa" onSubmit={(e) => { e.preventDefault(); setBusy(true); setErr(''); void S.verifyLogin(code).catch((x) => setErr((x as Error).message)).finally(() => setBusy(false)); }}>
      <BrandLogo height={40} className="byk-login__logo" />
      <h3 className="byk-login__title">Code de vérification</h3>
      <p className="byk-login__sub">Compte {s.user?.email} : saisis le code à 6 chiffres de ton application d’authentification.</p>
      <label className="byk-pill"><span className="byk-pill__label">Code</span><input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="123 456" autoFocus />
        <button type="submit" className="byk-pill__go" aria-label="Vérifier" disabled={busy}><Icon name="arrow-right" size={18} /></button></label>
      {err && <p className="byk-auth__err" role="alert">{err}</p>}
      <button type="button" className="byk-login__link" onClick={() => void S.signOut().then(() => window.location.replace('/connexion'))}>Utiliser un autre compte</button>
    </form>
  );
}

function AdminDialog({ onClose }: { onClose: () => void }) {
  const [st, setSt] = useState<S.AdminStats | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { void S.adminStats().then(setSt, (e: Error) => setErr(e.message)); }, []);
  const rows: [string, keyof S.AdminStats][] = [['Comptes', 'users'], ['Comptes confirmés', 'users_confirmed'], ['Nouveaux (7 j)', 'users_7d'], ['Actifs (7 j)', 'active_7d'], ['Via Google', 'google'], ['Comptes synchronisés', 'syncing_users'], ['Objets stockés', 'objects'], ['Opérations (24 h)', 'ops_24h'], ['Différences ouvertes', 'conflicts_open'], ['Pièces jointes', 'files'], ['Volume (Mo)', 'files_mb']];
  return (
    <Dialog title="Administration" onClose={onClose} wide>
      <p className="byk-hint">Vue réservée au compte administrateur (vérifié par le serveur). Chiffres agrégés uniquement : aucune donnée personnelle d'utilisateur n'est affichée ni lisible ici. Les autres comptes sont des utilisateurs standards.</p>
      {err && <p className="byk-auth__err" role="alert">{err}</p>}
      {!st && !err && <p className="byk-muted">Chargement…</p>}
      {st && <dl className="byk-admin">{rows.map(([l, k]) => <div key={k}><dt>{l}</dt><dd>{String(st[k])}</dd></div>)}</dl>}
      {st && <p className="byk-muted">Relevé du {new Date(st.at).toLocaleString('fr-FR')}. Gestion des comptes, sauvegardes et fournisseurs : tableau de bord Supabase.</p>}
    </Dialog>
  );
}

export function AuthForm() {
  const s = S.useSync();
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setInfo('');
    try {
      if (mode === 'in') await S.signIn(email.trim(), pw);
      else if (mode === 'up') {
        if (pw.length < 8 || !/[A-Za-zÀ-ÿ]/.test(pw) || !/\d/.test(pw)) { setInfo('Mot de passe : au moins 8 caractères, avec des lettres et des chiffres.'); return; }
        const r = await S.signUp(email.trim(), pw);
        if (r === 'confirm') setInfo('Compte créé. Ouvre le lien reçu par e-mail (de préférence dans ce même navigateur) pour le confirmer, puis connecte-toi.');
      } else { await S.sendReset(email.trim()); setInfo('Si un compte existe, un lien pour choisir un nouveau mot de passe vient d’être envoyé.'); }
    } catch { /* message affiché via l'état */ } finally { setBusy(false); }
  };
  const action = mode === 'in' ? 'Se connecter' : mode === 'up' ? 'Créer mon compte' : 'Envoyer le lien';
  return (
    <div className="byk-login">
      <span className="byk-login__glow is-a" aria-hidden /><span className="byk-login__glow is-b" aria-hidden /><span className="byk-login__glow is-c" aria-hidden />
      <form className="byk-login__card" onSubmit={(e) => void submit(e)}>
        <BrandLogo height={40} className="byk-login__logo" />
        <h3 className="byk-login__title">{mode === 'in' ? 'Bon retour' : mode === 'up' ? 'Crée ton compte' : 'Mot de passe oublié'}</h3>
        <p className="byk-login__sub">{mode === 'reset' ? 'Reçois un lien pour en choisir un nouveau' : 'Retrouve tes données sur tous tes appareils'}</p>
        {mode !== 'reset' && <>
          <button type="button" className="byk-pill byk-pill--btn byk-pill--google" disabled={busy} onClick={() => { setBusy(true); setInfo('Redirection vers Google…'); void S.signInGoogle().catch(() => { setBusy(false); setInfo(''); }); }}>
            {GOOGLE}<span className="byk-pill__text">Continuer avec Google</span><span className="byk-pill__arrow" aria-hidden><Icon name="arrow-right" size={16} /></span>
          </button>
          <div className="byk-login__or"><span>ou avec ton e-mail</span></div>
        </>}
        {mode !== 'reset' && (
          <div className="byk-login__seg" role="radiogroup" aria-label="Compte">
            {([['in', 'Se connecter'], ['up', 'Créer un compte']] as const).map(([k, l]) => (
              <label key={k} className={mode === k ? 'is-on' : ''}><input type="radio" name="auth" checked={mode === k} onChange={() => { setMode(k); setInfo(''); }} />{l}</label>
            ))}
          </div>
        )}
        <label className="byk-pill"><span className="byk-pill__label">E-mail</span><input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="toi@exemple.com" />
          {mode === 'reset' && <button type="submit" className="byk-pill__go" aria-label={action} disabled={busy}><Icon name="arrow-right" size={18} /></button>}</label>
        {mode !== 'reset' && (
          <label className="byk-pill"><span className="byk-pill__label">Mot de passe</span><input type="password" required minLength={mode === 'up' ? 8 : undefined} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} value={pw} onChange={(e) => setPw(e.target.value)} placeholder={mode === 'up' ? '8 caractères minimum' : '••••••••'} />
            <button type="submit" className="byk-pill__go" aria-label={action} title={action} disabled={busy}><Icon name="arrow-right" size={18} /></button></label>
        )}
        {(s.error || info) && <p className={s.error && !info ? 'byk-auth__err' : 'byk-login__info'} role="alert">{info || s.error}</p>}
        {!info && s.error && /Confirme d’abord|expiré/.test(s.error) && (
          <button type="button" className="byk-login__link" disabled={busy || !/@/.test(email)} title={/@/.test(email) ? undefined : 'Saisis d’abord ton e-mail'}
            onClick={() => { setBusy(true); void S.resendConfirmation(email.trim()).then(() => setInfo('E-mail de confirmation renvoyé : utilise uniquement le plus récent, dans ce même navigateur si possible.')).catch(() => undefined).finally(() => setBusy(false)); }}>
            Renvoyer l’e-mail de confirmation{/@/.test(email) ? '' : ' (saisis ton e-mail)'}
          </button>
        )}
        {mode === 'in' && <button type="button" className="byk-login__link" onClick={() => { setMode('reset'); setInfo(''); }}>Mot de passe oublié ?</button>}
        {mode === 'reset' && <button type="button" className="byk-login__link" onClick={() => setMode('in')}>Retour à la connexion</button>}
        <p className="byk-login__foot">{mode === 'up' ? <>Déjà un compte ? <button type="button" className="byk-login__link" onClick={() => setMode('in')}>Se connecter</button></> : <>Pas encore de compte ? <button type="button" className="byk-login__link" onClick={() => setMode('up')}>Créer un compte</button></>}</p>
        <p className="byk-login__note"><Icon name="lock" size={13} /> Tes données sont enregistrées dans ton compte et ne sont accessibles qu’avec ta session.</p>
      </form>
    </div>
  );
}

export function NewPassword() {
  const s = S.useSync();
  const [pw, setPw] = useState('');
  return (
    <form className="byk-auth" onSubmit={(e) => { e.preventDefault(); void S.setNewPassword(pw).then(() => toast('Nouveau mot de passe enregistré.')).catch(() => undefined); }}>
      <p className="byk-hint">Choisis un nouveau mot de passe pour ton compte.</p>
      <label className="byk-field"><span>Nouveau mot de passe</span><input className="byk-input" type="password" minLength={8} required autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
      {s.error && <p className="byk-auth__err" role="alert">{s.error}</p>}
      <button type="submit" className="byk-btn byk-btn--accent">Enregistrer</button>
    </form>
  );
}

function Conflicts({ items }: { items: SyncConflict[] }) {
  return (
    <section className="byk-sync__conf" aria-labelledby="sync-conf">
      <h3 id="sync-conf" className="byk-set__sub"><Icon name="warning" size={16} /> Différences à vérifier ({items.length})</h3>
      <ul>
        {items.map((c) => (
          <li key={c.id}>
            <p><strong>{TABLE_LABEL[c.table] ?? c.table}</strong> · {new Date(c.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</p>
            {c.kind === 'field' && <ul className="byk-sync__fields">{Object.entries(c.fields).map(([k, v]) => <li key={k}><code>{k}</code> : ici « {short(v.local)} » · ailleurs « {short(v.remote)} »</li>)}</ul>}
            {c.kind === 'deleted_remotely' && <p className="byk-muted">Supprimé sur un autre appareil alors qu'il était modifié ici : ta version a été gardée comme nouvel élément.</p>}
            {c.kind === 'restored' && <p className="byk-muted">Supprimé ici, mais modifié sur un autre appareil : il a été remis en place. Supprime-le à nouveau si besoin.</p>}
            <div className="byk-row">
              {c.kind === 'field' && <button type="button" className="byk-btn byk-btn--sm" onClick={() => void takeRemote(c)}>Prendre l'autre version</button>}
              <button type="button" className="byk-btn byk-btn--sm byk-btn--ghost" onClick={() => void dismissConflict(c.id)}>{c.kind === 'field' ? 'Garder ma version' : 'Compris'}</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
