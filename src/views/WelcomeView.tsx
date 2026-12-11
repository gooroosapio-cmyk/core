import { useEffect } from 'react';
import { BrandLogo } from '../ui/BrandLogo';
import { useNavigate } from 'react-router-dom';
import * as S from '../sync/controller';
import { AuthForm, NewPassword } from '../ui/SyncPanel';
import { Icon, toast } from '../ui/primitives';
import { Scenery } from '../ui/Scenery';

export const WELCOMED_KEY = 'byk-welcomed';
export const markWelcomed = () => { try { localStorage.setItem(WELCOMED_KEY, '1'); } catch { /* stockage indisponible */ } };
export const wasWelcomed = () => { try { return localStorage.getItem(WELCOMED_KEY) === '1'; } catch { return true; } };

/** Écran d'accueil (premier lancement, déconnecté) : précède la page de connexion. */
export function WelcomeView() {
  const nav = useNavigate();
  const skip = () => { markWelcomed(); nav('/', { replace: true }); };
  return (
    <div className="byk-welcome">
      <div className="byk-welcome__scene" aria-hidden><Scenery /></div>
      <div className="byk-welcome__card">
        <h1 className="byk-welcome__title"><BrandLogo variant="full" height={52} className="byk-welcome__logo" title="B.I.KUGAN" /></h1>
        <p className="byk-welcome__tag">Think. Act. Remember. Evolve.</p>
        <ul className="byk-welcome__points">
          <li><Icon name="check-double" size={20} /><span><strong>Agir</strong> : tâches, Ma journée, tracker et séries</span></li>
          <li><Icon name="atlas" size={20} /><span><strong>Retenir</strong> : notes, savoirs, journaux, coffre</span></li>
          <li><Icon name="evolution" size={20} /><span><strong>Évoluer</strong> : objectifs, finances, tableau de bord</span></li>
        </ul>
        <button type="button" className="byk-btn byk-btn--accent byk-wide byk-welcome__go" onClick={() => { markWelcomed(); nav('/connexion'); }}>Commencer<Icon name="arrow-right" size={18} /></button>
        <button type="button" className="byk-login__link" onClick={skip}>Continuer sans compte</button>
        <p className="byk-welcome__foot">Version pilote · Propulsé par gooroo · Patrick Dali</p>
      </div>
    </div>
  );
}

/** Page de connexion dédiée (détachée des paramètres). */
export function LoginView() {
  const s = S.useSync();
  const nav = useNavigate();
  useEffect(() => { markWelcomed(); if (s.configured && !s.ready) void S.initSync(); }, [s.configured, s.ready]);
  useEffect(() => {
    if (s.user && !s.recovery) { toast(`Connecté : ${s.user.email}`); nav('/parametres#compte', { replace: true }); }
  }, [s.user, s.recovery, nav]);
  return (
    <div className="byk-welcome byk-welcome--login">
      <div className="byk-welcome__scene" aria-hidden><Scenery /></div>
      <div className="byk-welcome__login">
        {!s.configured ? <p className="byk-welcome__card">La synchronisation n'est pas configurée sur cette installation : l'application fonctionne sans compte.</p>
          : s.recovery ? <div className="byk-welcome__card"><NewPassword /></div>
          : <AuthForm onDone={() => nav('/', { replace: true })} />}
      </div>
    </div>
  );
}
