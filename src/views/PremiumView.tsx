import { useSync } from '../sync/controller';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog, Icon, toast, type IconName } from '../ui/primitives';

/**
 * Offre Pro (version pilote) : 9 900 FCFA par an ou 1 200 FCFA par mois.
 * Aucun paiement n'est encore ouvert : rien n'est demandé ni prélevé, et toutes les fonctions restent accessibles.
 */
export const PLANS = {
  annual: { label: 'Annuel', price: 9900, per: 'an', note: 'soit 825 FCFA par mois' },
  monthly: { label: 'Mensuel', price: 1200, per: 'mois', note: 'sans engagement' },
} as const;
export type PlanKey = keyof typeof PLANS;
/** Économie de l'annuel par rapport à 12 mois : 1 − 9 900 / 14 400 ≈ 31 %. */
export const SAVING = Math.round((1 - PLANS.annual.price / (PLANS.monthly.price * 12)) * 100);
export const PLAN_INFO = {
  free: { key: 'free' as const, label: 'Free', detail: 'Version pilote : toutes les fonctions sont ouvertes' },
  pro: { key: 'pro' as const, label: 'Pro', detail: 'Offre Pro de base attribuée à ton compte' },
};
/** Offre du compte connecté : lue dans le profil serveur (app_metadata), que seul l'administrateur peut modifier. */
export function useCurrentPlan() {
  const s = useSync();
  return PLAN_INFO[s.user?.plan ?? 'free'];
}
export const CURRENT_PLAN = PLAN_INFO.free;

const BENEFITS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'sync', title: 'Synchronisation illimitée', text: 'Téléphone, tablette et ordinateur, en direct.' },
  { icon: 'wallet', title: 'Finances avancées', text: 'Bilan, débiteurs, points hebdomadaires et estimation de richesse.' },
  { icon: 'images', title: 'Thèmes et décors premium', text: 'Paysages, couleurs et couvertures supplémentaires.' },
  { icon: 'download', title: 'Exports complets', text: 'PDF, CSV et sauvegardes automatiques.' },
  { icon: 'help', title: 'Assistance prioritaire', text: 'Réponse rapide et accès aux nouveautés en avant-première.' },
];

const nf = (n: number) => new Intl.NumberFormat('fr-FR').format(n);
const WAIT_KEY = 'byk-pro-waitlist';

export function PremiumOffer({ onLater, compact }: { onLater?: () => void; compact?: boolean }) {
  const [plan, setPlan] = useState<PlanKey>('annual');
  const [waiting, setWaiting] = useState(() => { try { return !!localStorage.getItem(WAIT_KEY); } catch { return false; } });
  return (
    <div className={`byk-pro ${compact ? 'is-compact' : ''}`}>
      <div className="byk-pro__hero">
        <img className="byk-pro__scene" src="/art/pro-hero.webp" alt="" width="1600" height="628" decoding="async" />
        <div className="byk-pro__ticket" aria-hidden><Icon name="crown" size={22} /><span>B.I.KUGAN</span><em>Pro</em></div>
        <h2 className="byk-pro__title">B.I.KUGAN <em>Pro</em></h2>
        <p className="byk-pro__lead">Va plus loin dans ton organisation, tes savoirs et tes finances.</p>
      </div>
      <div className="byk-pro__plans" role="radiogroup" aria-label="Formule">
        {(Object.keys(PLANS) as PlanKey[]).map((k) => {
          const p = PLANS[k];
          return (
            <label key={k} className={`byk-pro__plan ${plan === k ? 'is-on' : ''}`}>
              <input type="radio" name="pro-plan" checked={plan === k} onChange={() => setPlan(k)} />
              {k === 'annual' && <span className="byk-pro__save">−{SAVING} %</span>}
              <span className="byk-pro__planname">{p.label}</span>
              <span className="byk-pro__price"><span className="byk-measure">{nf(p.price)}<span className="byk-unit">{' '}FCFA</span></span><small>/{p.per}</small></span>
              <span className="byk-pro__note">{p.note}</span>
              <span className="byk-pro__radio" aria-hidden />
            </label>
          );
        })}
      </div>
      <h3 className="byk-pro__h">Ce que Pro apportera</h3>
      <ul className="byk-plain byk-pro__benefits">
        {BENEFITS.map((b) => <li key={b.title}><span className="byk-pro__bico"><Icon name={b.icon} size={18} /></span><span><strong>{b.title}</strong><small>{b.text}</small></span></li>)}
      </ul>
      <button type="button" className="byk-btn byk-pro__cta" aria-pressed={waiting} onClick={() => { try { localStorage.setItem(WAIT_KEY, plan); } catch { /* indisponible */ } setWaiting(true); toast('Noté sur cet appareil : tu seras prévenu ici à l’ouverture de l’offre Pro.'); }}>
        {waiting ? <><Icon name="check" size={18} />Tu seras prévenu à l’ouverture</> : <>Me prévenir à l’ouverture · {nf(PLANS[plan].price)} FCFA/{PLANS[plan].per}</>}
      </button>
      <p className="byk-pro__honest"><Icon name="info" size={14} /> Le paiement n’est pas encore ouvert : aucune somme n’est demandée ni prélevée. Pendant la version pilote, toutes les fonctions restent accessibles gratuitement.</p>
      {onLater && <button type="button" className="byk-btn byk-btn--ghost byk-pro__later" onClick={onLater}>Plus tard</button>}
    </div>
  );
}

export function PremiumView() {
  const nav = useNavigate();
  const CURRENT_PLAN = useCurrentPlan();
  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row"><div>
          <button type="button" className="byk-link byk-back" onClick={() => nav('/parametres#compte')}><Icon name="arrow-left" size={16} />Compte</button>
          <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Version Pro</span></h1>
          <p className="byk-viewhead__date">Ta version actuelle : {CURRENT_PLAN.label} · {CURRENT_PLAN.detail}</p>
        </div></div>
      </header>
      <div className="byk-page"><PremiumOffer /></div>
    </div>
  );
}

const SEEN_KEY = 'byk-pro-prompted';
export const PROMPT_DELAY = 2 * 60 * 1000;

/** Présente l'offre une seule fois par appareil, 2 minutes après l'ouverture de l'application (jamais par-dessus un dialogue). */
/**
 * Vrai si l'utilisateur est occupé : une fenêtre est déjà ouverte (une seule fenêtre principale à la fois),
 * un éditeur ou une fiche est affiché, un champ a le focus, ou une touche a été frappée il y a moins de 20 s.
 */
export function userIsBusy(lastKey: number, now = Date.now()): boolean {
  if (now - lastKey < 20_000) return true;
  if (document.querySelector('[role="dialog"], [role="alertdialog"], [aria-modal="true"], .byk-editor, .byk-detail:not(.byk-detail--empty), .byk-jeditor')) return true;
  const a = document.activeElement as HTMLElement | null;
  return !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
}

export function PremiumPrompt() {
  const [open, setOpen] = useState(false);
  const plan = useCurrentPlan();
  useEffect(() => {
    if (plan.key === 'pro') return; // déjà Pro : rien à proposer
    let seen = true;
    try { seen = !!localStorage.getItem(SEEN_KEY); } catch { /* stockage indisponible : on ne dérange pas */ }
    if (seen) return;
    let lastKey = 0;
    const onKey = () => { lastKey = Date.now(); };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('input', onKey, true);
    let t = 0;
    const tryOpen = () => {
      // Mise en attente pendant une saisie ou tant qu'une autre fenêtre est ouverte : on réessaie plus tard.
      if (userIsBusy(lastKey)) { t = window.setTimeout(tryOpen, 15_000); return; }
      try { localStorage.setItem(SEEN_KEY, new Date().toISOString()); } catch { /* indisponible */ }
      setOpen(true);
    };
    t = window.setTimeout(tryOpen, PROMPT_DELAY);
    return () => { clearTimeout(t); window.removeEventListener('keydown', onKey, true); window.removeEventListener('input', onKey, true); };
  }, [plan.key]);
  if (!open) return null;
  return <Dialog title="Découvre B.I.KUGAN Pro" onClose={() => setOpen(false)}><PremiumOffer compact onLater={() => setOpen(false)} /></Dialog>;
}
