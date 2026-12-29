import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { updateSettings } from '../data/actions';
import { useSettings } from '../data/hooks';
import { useSync } from '../sync/controller';
import { userIsBusy } from '../views/PremiumView';
import { Dialog, Icon, type IconName } from './primitives';

/** Présentation (3.14) : carrousel court, montré une fois par compte (réglage `tourSeen`, enregistré sur le serveur), relançable. */
let asked = false;
const subs = new Set<() => void>();
const ask = (v: boolean) => { asked = v; subs.forEach((f) => f()); };
export const openTour = () => ask(true);
const useAsked = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => asked, () => asked);

const Row = ({ icon, children, aside, on }: { icon: IconName; children: ReactNode; aside?: ReactNode; on?: boolean }) => (
  <span className={`byk-tour__row ${on ? 'is-on' : ''}`}><Icon name={icon} size={18} /><span>{children}</span>{aside && <small>{aside}</small>}</span>
);

const SLIDES: { title: string; text: string; tip: string; scene: ReactNode }[] = [
  {
    title: 'Note tout, tout de suite',
    text: 'Une tâche ou une idée ? Touche le bouton + et écris-la. Tu la rangeras plus tard.',
    tip: 'Écris une action claire : « Appeler la banque » plutôt que « Banque ».',
    scene: <><Row icon="inbox">Appeler la banque</Row><Row icon="inbox">Idée de cadeau</Row><span className="byk-tour__fab"><Icon name="plus" size={26} /></span></>,
  },
  {
    title: 'Choisis ta journée',
    text: 'Chaque matin, ouvre Ma journée et ajoutes-y seulement ce que tu feras aujourd’hui.',
    tip: 'Trois tâches importantes suffisent. Le reste peut attendre.',
    scene: <><Row icon="check" on aside="fait">Marcher 20 min</Row><Row icon="star">Finir le devis</Row><Row icon="sun">Appeler la banque</Row></>,
  },
  {
    title: 'Vise un objectif',
    text: 'Donne-lui une échéance et une mesure : il se classe en court, moyen ou long terme, et sa progression s’affiche.',
    tip: 'Garde peu d’objectifs à la fois et mets la mesure à jour chaque semaine.',
    scene: <><Row icon="target" aside="Court">Épargner 600 000 FCFA</Row><span className="byk-tour__bar"><i /></span><Row icon="chart" aside="60 %">360 000 sur 600 000</Row></>,
  },
  {
    title: 'Pilote tes projets',
    text: 'Un projet réunit ses tâches, son budget, ses outils, ses personnes et ses documents sur une seule fiche.',
    tip: 'Garde toujours une prochaine action visible et passe tes projets en revue chaque semaine.',
    scene: <><Row icon="project" aside="En cours">Lancer ma formation</Row><span className="byk-tour__bar"><i /></span><Row icon="play">Enregistrer la leçon 1</Row></>,
  },
  {
    title: 'Retiens ce que tu apprends',
    text: 'Dans Savoirs, crée une fiche par notion. L’application te la fait réviser à J+1, J+3, J+7, J+14 et J+30.',
    tip: 'Relie plusieurs fiches à une Grande question pour comprendre un sujet entier.',
    scene: <><Row icon="brain">Neuroplasticité</Row><span className="byk-tour__steps">{['J+1', 'J+3', 'J+7', 'J+14', 'J+30'].map((s, i) => <b key={s} className={i < 2 ? 'is-on' : ''}>{s}</b>)}</span></>,
  },
  {
    title: 'Garde le rythme',
    text: 'Matin : choisis. Journée : coche. Soir : pointe tes habitudes et décide du sort des tâches restantes.',
    tip: 'Une fois par semaine, regarde le tableau de bord, puis ajuste.',
    scene: <><Row icon="sun" aside="2 min">Choisir ma journée</Row><Row icon="check-double">Cocher au fur et à mesure</Row><Row icon="moon" aside="3 min">Habitudes et arbitrage</Row></>,
  },
];

export function Tour() {
  const forced = useAsked();
  const settings = useSettings();
  const sync = useSync();
  const [auto, setAuto] = useState(false);
  // On attend la première lecture du compte : si la présentation a été vue sur un autre appareil, elle ne revient pas.
  const due = !!sync.user && !!sync.last && !settings.tourSeen;
  useEffect(() => {
    if (!due) return;
    let t = 0;
    const tryOpen = () => { if (userIsBusy(0) || document.querySelector('.byk-toast')) t = window.setTimeout(tryOpen, 1500); else setAuto(true); };
    t = window.setTimeout(tryOpen, 700);
    return () => clearTimeout(t);
  }, [due]);
  if (!forced && !(auto && due)) return null;
  return <Carousel onClose={() => { ask(false); setAuto(false); if (!settings.tourSeen) void updateSettings({ tourSeen: true }); }} />;
}

function Carousel({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const track = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const last = i === SLIDES.length - 1;
  const go = (n: number) => {
    const el = track.current, to = Math.max(0, Math.min(SLIDES.length - 1, n));
    if (!el) return;
    el.scrollTo({ left: to * el.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const goRef = useRef(go); goRef.current = go;
  const iRef = useRef(i); iRef.current = i;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') goRef.current(iRef.current + 1); if (e.key === 'ArrowLeft') goRef.current(iRef.current - 1); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return (
    <Dialog title="Bien démarrer" onClose={onClose} footer={
      <div className="byk-tour__foot">
        <div className="byk-tour__dots">
          {SLIDES.map((s, n) => <button key={s.title} type="button" aria-label={`Étape ${n + 1} : ${s.title}`} aria-current={n === i ? 'step' : undefined} onClick={() => go(n)} />)}
        </div>
        <div className="byk-tour__acts">
          {!last && <button type="button" className="byk-btn byk-btn--ghost" onClick={onClose}>Passer</button>}
          <button type="button" className="byk-btn byk-btn--accent" onClick={() => { if (last) { onClose(); nav('/'); } else go(i + 1); }}>{last ? 'Ouvrir Ma journée' : 'Suivant'}</button>
        </div>
      </div>}>
      <div className="byk-tour" ref={track} role="group" aria-roledescription="carrousel" aria-label="Présentation de l’application" tabIndex={0}
        onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}>
        {SLIDES.map((s, n) => (
          <section key={s.title} className={`byk-tour__slide ${n === i ? 'is-on' : ''}`} aria-hidden={n !== i} aria-label={`Étape ${n + 1} sur ${SLIDES.length}`}>
            <div className="byk-tour__scene" aria-hidden>{s.scene}</div>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
            <p className="byk-tour__tip"><Icon name="ideas" size={18} /><span>{s.tip}</span></p>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
