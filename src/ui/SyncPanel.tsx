import { useLiveQuery } from 'dexie-react-hooks';
import { BrandLogo } from './BrandLogo';
import { useEffect, useState, type FormEvent } from 'react';
import { exportJson } from '../data/backup';
import { db } from '../data/db';
import { copyGuestData, guestDataCount } from '../data/profiles';
import { relDay } from '../domain/dates';
import { dismissConflict, takeRemote } from '../sync/engine';
import * as S from '../sync/controller';
import type { SyncConflict } from '../sync/types';
import { useNavigate } from 'react-router-dom';
import { initials } from '../domain/resources';
import { CURRENT_PLAN } from '../views/PremiumView';
import { Scenery } from './Scenery';
import { Dialog, Icon, toast } from './primitives';

const TABLE_LABEL: Record<string, string> = {
  tasks: 'Tâche', lists: 'Liste', groups: 'Groupe', days: 'Ma journée', arbitrations: 'Arbitrage', notes: 'Note', knowledge: 'Savoir',
  reviews: 'Révision', goals: 'Objectif', measures: 'Mesure', resources: 'Ressource', habits: 'Habitude', trackLogs: 'Pointage',
  journals: 'Journal', entries: 'Page de journal', vision: 'Post-it', files: 'Pièce jointe', settings: 'Réglages', metrics: 'Profil', finAccounts: 'Compte financier', finBalances: 'Solde', finPoints: 'Point hebdomadaire', finItems: 'Bilan', debtors: 'Débiteur', finMoves: 'Opération',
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
  const [join, setJoin] = useState(false);
  const [admin, setAdmin] = useState(false);
  const nav = useNavigate();

  if (!s.configured) return <><PlanRow /><p className="byk-muted">La synchronisation n'est pas configurée sur cette installation : tout reste sur cet appareil.</p></>;
  if (!s.ready) return <p className="byk-muted">Chargement du compte…</p>;
  if (s.recovery) return <NewPassword />;
  if (!s.user) return <GuestCard />;

  const when = s.lastSync ? new Date(s.lastSync) : null;
  const state = s.status === 'syncing' ? 'Synchronisation…' : s.status === 'offline' ? 'Hors ligne : les changements partiront au retour du réseau.'
    : s.status === 'error' ? `Erreur : ${s.error}` : when ? `Synchronisé ${relDay(s.lastSync!.slice(0, 10), new Date().toISOString().slice(0, 10)).toLowerCase()} à ${when.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'Jamais synchronisé';
  const name = s.user.name || s.user.email.split('@')[0];
  return (
    <div className="byk-sync">
      <article className="byk-acct" aria-label="Mon compte">
        <div className="byk-acct__banner"><Scenery /></div>
        <div className="byk-acct__body">
          <span className="byk-acct__avatar" aria-hidden>{s.user.avatar ? <img src={s.user.avatar} alt="" referrerPolicy="no-referrer" /> : initials(name)}</span>
          <h3 className="byk-acct__name">{name}</h3>
          <p className="byk-acct__sub">{s.isAdmin ? 'Administrateur · ' : 'Utilisateur · '}{s.enabled ? 'synchronisation active sur cet appareil' : 'appareil non relié'}</p>
          <p className="byk-acct__meta"><span><Icon name="mail" size={14} />{s.user.email}</span><span><Icon name={s.user.provider === 'google' ? 'globe' : 'lock'} size={14} />{s.user.provider === 'google' ? 'Google' : 'E-mail et mot de passe'}</span></p>
          <div className="byk-acct__foot">
            <dl className="byk-acct__stats">
              <div><dt>Version</dt><dd><Icon name="crown" size={14} />{CURRENT_PLAN.label}</dd></div>
              <div><dt>Dernière synchro</dt><dd>{when ? when.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—'}</dd></div>
              <div><dt>À vérifier</dt><dd>{conflicts.length}</dd></div>
            </dl>
            <div className="byk-acct__ctas">
            <button type="button" className="byk-btn byk-acct__cta byk-acct__cta--pro" onClick={() => nav('/premium')}><Icon name="crown" size={18} />{CURRENT_PLAN.key === 'free' ? 'Devenir Pro' : 'Voir mon abonnement'}</button>
            {s.isAdmin && <button type="button" className="byk-btn byk-acct__cta" onClick={() => setAdmin(true)}><Icon name="shield" size={18} />Administration</button>}
            {s.enabled
              ? <button type="button" className="byk-btn byk-acct__cta" disabled={s.status === 'syncing'} onClick={() => void S.syncNow().then((r) => r && toast(`Synchronisé : ${r.pulled} reçu(s), ${r.pushed} envoyé(s).`))}><Icon name="sync" size={18} />Synchroniser maintenant</button>
              : <button type="button" className="byk-btn byk-acct__cta" onClick={() => setJoin(true)}><Icon name="sync" size={18} />Activer la synchronisation…</button>}
            </div>
          </div>
        </div>
      </article>
      {s.enabled ? (
        <>
          <p className={`byk-sync__state is-${s.status}`} role="status"><Icon name={s.status === 'error' ? 'warning' : s.status === 'offline' ? 'offline' : 'sync'} size={16} />{state}</p>
          {s.last && s.last.pendingFiles > 0 && <p className="byk-muted">{s.last.pendingFiles} pièce(s) jointe(s) en attente de téléchargement.</p>}
          <label className="byk-switch"><input type="checkbox" checked={s.includePersonal} onChange={(e) => void S.setIncludePersonal(e.target.checked)} /> Inclure mes données du Profil (poids, sommeil, budget…)</label>
          <label className="byk-switch"><input type="checkbox" checked={s.includeFinance} onChange={(e) => void S.setIncludeFinance(e.target.checked)} /> Inclure mes ressources financières (comptes, bilan, débiteurs, dépenses)</label>
          {(!s.includePersonal || !s.includeFinance) && <p className="byk-hint">Ce qui n'est pas coché reste sur cet appareil.</p>}
          <button type="button" className="byk-btn byk-btn--ghost" onClick={() => void S.disableSync().then(() => toast('Synchronisation arrêtée sur cet appareil. Tes données restent ici.'))}>Arrêter sur cet appareil</button>
          <p className="byk-hint">Pour changer de compte ou laisser l’appareil à quelqu’un d’autre, utilise « Se déconnecter » en bas des paramètres : les données de ce compte quittent alors l’appareil.</p>
        </>
      ) : s.error ? <p className="byk-auth__err" role="alert">{s.error}</p> : <p className="byk-hint">Cet appareil n'est pas encore relié : rien n'est envoyé tant que tu n'as pas activé la synchronisation.</p>}
      <GuestImport />
      {conflicts.length > 0 && <Conflicts items={conflicts} />}
      {join && <JoinDialog onClose={() => setJoin(false)} />}
      {admin && <AdminDialog onClose={() => setAdmin(false)} />}
    </div>
  );
}

export /** Compte non connecté : carte « invité » ; la connexion se fait sur sa propre page. */
function GuestCard() {
  const nav = useNavigate();
  return (
    <article className="byk-acct" aria-label="Mon compte">
      <div className="byk-acct__banner"><Scenery /></div>
      <div className="byk-acct__body">
        <span className="byk-acct__avatar" aria-hidden><Icon name="user" size={30} /></span>
        <h3 className="byk-acct__name">Invité</h3>
        <p className="byk-acct__sub">Non connecté · tout reste sur cet appareil</p>
        <div className="byk-acct__foot">
          <dl className="byk-acct__stats">
            <div><dt>Version</dt><dd><Icon name="crown" size={14} />{CURRENT_PLAN.label}</dd></div>
            <div><dt>Compte</dt><dd>Aucun</dd></div>
            <div><dt>Synchro</dt><dd>Désactivée</dd></div>
          </dl>
          <div className="byk-acct__ctas">
            <button type="button" className="byk-btn byk-btn--accent byk-acct__cta" onClick={() => nav('/connexion')}><Icon name="user" size={18} />Se connecter ou créer un compte</button>
            <button type="button" className="byk-btn byk-acct__cta byk-acct__cta--pro" onClick={() => nav('/premium')}><Icon name="crown" size={18} />Devenir Pro</button>
          </div>
        </div>
        <p className="byk-acct__note"><small>{CURRENT_PLAN.detail}</small></p>
      </div>
    </article>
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

export function AuthForm({ onDone }: { onDone?: () => void } = {}) {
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
        if (pw.length < 8) { setInfo('Mot de passe : au moins 8 caractères.'); return; }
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
        <p className="byk-login__note"><Icon name="lock" size={13} /> Sans compte, tout reste sur cet appareil.</p>
        {onDone && <button type="button" className="byk-login__link byk-login__skip" onClick={onDone}>Continuer sans compte</button>}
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

function JoinDialog({ onClose }: { onClose: () => void }) {
  const [prefer, setPrefer] = useState<'local' | 'remote'>('local');
  const [perso, setPerso] = useState(false);
  const [fin, setFin] = useState(false);
  const [busy, setBusy] = useState(false);
  const counts = useLiveQuery(async () => ({ tasks: await db.tasks.count(), notes: await db.notes.count(), goals: await db.goals.count() }), []);
  const go = async () => {
    setBusy(true);
    await S.enableSync(prefer, perso, fin);
    toast('Synchronisation activée.');
    onClose();
  };
  return (
    <Dialog title="Relier cet appareil à ton compte" onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" disabled={busy} onClick={() => void go()}>Activer la synchronisation</button>
    </>}>
      <p>Les données de cet appareil{counts ? ` (${counts.tasks} tâche(s), ${counts.notes} note(s), ${counts.goals} objectif(s))` : ''} et celles du compte seront <strong>fusionnées</strong>. Rien n'est supprimé.</p>
      <fieldset className="byk-field">
        <legend className="byk-field__label">Si un même élément existe des deux côtés avec des différences</legend>
        <label className="byk-radio"><input type="radio" name="prefer" checked={prefer === 'local'} onChange={() => setPrefer('local')} /> Garder la version de cet appareil</label>
        <label className="byk-radio"><input type="radio" name="prefer" checked={prefer === 'remote'} onChange={() => setPrefer('remote')} /> Garder la version du compte</label>
      </fieldset>
      <label className="byk-switch"><input type="checkbox" checked={perso} onChange={(e) => setPerso(e.target.checked)} /> Inclure mes données du Profil (santé, budget)</label>
      <label className="byk-switch"><input type="checkbox" checked={fin} onChange={(e) => setFin(e.target.checked)} /> Inclure mes ressources financières</label>
      <p className="byk-hint">Ensuite, un changement fait des deux côtés sur un même champ est signalé ici et tu choisis la version à garder. Conseil : <button type="button" className="byk-link" onClick={() => void exportJson()}>exporter une sauvegarde</button> avant la première synchronisation.</p>
    </Dialog>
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

/** Données laissées en mode invité sur cet appareil : copie dans le compte uniquement sur demande explicite. */
function GuestImport() {
  const [n, setN] = useState(0);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void guestDataCount().then(setN).catch(() => setN(0)); }, []);
  if (!n) return null;
  return (
    <div className="byk-guestimport">
      <p className="byk-hint">Le mode invité de cet appareil contient {n} élément{n > 1 ? 's' : ''}. Ils restent séparés de ce compte.</p>
      <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setAsk(true)}>Copier les données invité dans ce compte…</button>
      {ask && (
        <Dialog title="Copier les données du mode invité ?" onClose={() => setAsk(false)} footer={<>
          <button type="button" className="byk-btn" onClick={() => setAsk(false)}>Annuler</button>
          <button type="button" className="byk-btn byk-btn--accent" disabled={busy} onClick={() => { setBusy(true); void copyGuestData().then((k) => { toast(`${k} élément(s) copié(s) dans ce compte.`); setAsk(false); setN(0); }).catch((e) => toast((e as Error).message)).finally(() => setBusy(false)); }}>Copier dans ce compte</button>
        </>}>
          <p>Les {n} élément{n > 1 ? 's' : ''} du mode invité seront <strong>ajoutés</strong> à ce compte{S.getSyncState().enabled ? ', puis envoyés avec la synchronisation' : ''}. Rien n’est remplacé ni effacé : le mode invité garde sa copie. Le Coffre et les réglages ne sont pas copiés.</p>
        </Dialog>
      )}
    </div>
  );
}
