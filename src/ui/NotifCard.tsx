import { useRef, useState, type PointerEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../data/db';
import { markSeen, patchNotifs, postponeTask, snooze, type PostponeTo } from '../data/notifs';
import { useSettings, useToday } from '../data/hooks';
import { addDays, relDay } from '../domain/dates';
import { shortTime, type Notif, type NotifKind, type NotifLevel } from '../domain/notifications';
import { useOpenTask } from './nav';
import { Dialog, Icon, Menu, toast, type IconName, type MenuItem } from './primitives';
import { completeWithFeedback } from './TaskRow';

const ICON: Record<NotifKind, IconName> = { task: 'calendar', arbitration: 'decision', review: 'brain', goal: 'target', renewal: 'wallet', project: 'project' };
const KIND: Record<NotifKind, string> = { task: 'Tâche', arbitration: 'Ma journée', review: 'Savoirs', goal: 'Objectif', renewal: 'Abonnement', project: 'Projet' };
export const LEVEL: Record<NotifLevel, string> = { urgent: 'En retard', today: "Aujourd'hui", soon: 'Bientôt' };
const SWIPE = 80;
/** Le jour et le mois restent sur la même ligne. */
const glue = (s: string) => s.replace(/(\d|er) (?=(janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc))/g, '$1\u00a0');

/** Une chose à faire : une phrase, une action principale, le reste dans « … ». Glisser à droite = vu, à gauche = plus tard. */
export function NotifCard({ n, seen, onLeave }: { n: Notif; seen?: boolean; onLeave?: () => void }) {
  const settings = useSettings();
  const today = useToday();
  const nav = useNavigate();
  const { open } = useOpenTask();
  const [leaving, setLeaving] = useState<'' | 'left' | 'right' | 'done'>('');
  const [dx, setDx] = useState(0);
  const [picking, setPicking] = useState(false);
  const drag = useRef<{ x: number; y: number; on: boolean } | null>(null);
  const swiped = useRef(false);

  /** La carte s'efface, puis l'action est enregistrée. En cas d'échec, elle revient. */
  const leave = (how: 'left' | 'right' | 'done', run: () => Promise<unknown>) => {
    if (leaving) return;
    setLeaving(how);
    setTimeout(() => { void run().catch(() => undefined).finally(() => { setLeaving(''); setDx(0); }); }, 180);
  };
  const see = () => leave('right', async () => { const b = await markSeen([n]); toast('Marqué comme vu.', [{ label: 'Annuler', run: () => void patchNotifs(b) }]); });
  const later = () => leave('left', async () => { const b = await snooze(n, today, settings.timeZone); toast('Masqué jusqu’à demain 8 h.', [{ label: 'Annuler', run: () => void patchNotifs(b) }]); });
  const goTo = (path: string) => { if (!seen) void markSeen([n]); onLeave?.(); nav(path); };
  const openIt = () => {
    if (n.taskId) { if (!seen) void markSeen([n]); if (onLeave) { onLeave(); nav(`/notifications?t=${n.taskId}`); } else open(n.taskId); return; }
    goTo(n.kind === 'review' ? '/reviser' : n.kind === 'goal' ? `/objectifs/${n.goalId}` : n.kind === 'renewal' ? `/ressources/${n.resourceId}` : n.kind === 'project' ? `/projets/${n.projectId}` : `/?arbitrer=${n.date}`);
  };
  const finish = () => leave('done', async () => { const t = await db.tasks.get(n.taskId!); if (t) await completeWithFeedback(t, today, (id) => nav(`/notifications?t=${id}`)); });
  const postpone = (to: PostponeTo) => leave('done', async () => {
    const r = await postponeTask(n.taskId!, to, today, settings.timeZone);
    if (r) toast(`Reportée : ${relDay(r.day, today).toLowerCase()}${r.time ? ` à ${shortTime(r.time)}` : ''}.`, [{ label: 'Annuler', run: () => void r.undo() }]);
  });

  const main: { label: string; run: () => void } = n.actions[0] === 'done' ? { label: 'Terminer', run: finish }
    : n.actions[0] === 'review' ? { label: 'Réviser maintenant', run: () => goTo('/reviser?seance=1') }
    : n.actions[0] === 'validate' ? { label: 'Valider', run: () => goTo(`/objectifs/${n.goalId}?valider=1`) }
    : n.actions[0] === 'arbitrate' ? { label: 'Arbitrer', run: openIt }
    : { label: n.kind === 'goal' ? "Ouvrir l'objectif" : n.kind === 'project' ? 'Ouvrir le projet' : "Voir l'abonnement", run: openIt };
  const menu: (MenuItem | false)[] = [
    ...(n.kind === 'task' ? [
      { label: 'Reporter à ce soir', icon: 'moon', onSelect: () => postpone('tonight') },
      { label: 'Reporter à demain', icon: 'sun', onSelect: () => postpone('tomorrow') },
      { label: 'Reporter à la semaine prochaine', icon: 'calendar', onSelect: () => postpone('nextweek') },
      { label: 'Choisir une date…', icon: 'calendar', onSelect: () => setPicking(true) },
      { label: 'Ouvrir la tâche', icon: 'inbox', onSelect: openIt },
    ] satisfies MenuItem[] : []),
    n.actions[0] === 'validate' && { label: "Ouvrir l'objectif", icon: 'target', onSelect: openIt },
    !seen && { label: 'Marquer comme vu', icon: 'check', onSelect: see },
    { label: 'Plus tard (demain 8 h)', icon: 'clock', onSelect: later },
  ];

  // Glissement au doigt : le défilement vertical reste au navigateur (touch-action: pan-y).
  const down = (e: PointerEvent<HTMLElement>) => {
    swiped.current = false;
    if (e.pointerType === 'mouse' || leaving || !e.currentTarget.contains(e.target as Node)) return;
    drag.current = { x: e.clientX, y: e.clientY, on: false };
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const x = e.clientX - d.x;
    if (!d.on) {
      if (Math.abs(x) < 12 || Math.abs(x) < Math.abs(e.clientY - d.y)) return;
      d.on = true; swiped.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setDx(seen ? Math.min(0, x) : x);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    if (dx > SWIPE) see(); else if (dx < -SWIPE) later(); else setDx(0);
  };

  return (
    <li className={`byk-ncard-wrap ${dx ? (dx > 0 ? 'is-right' : 'is-left') : ''} ${leaving ? `is-leaving is-${leaving}` : ''}`}>
      {dx !== 0 && <span className="byk-ncard__hint" aria-hidden><Icon name={dx > 0 ? 'check' : 'clock'} size={20} />{dx > 0 ? 'Vu' : 'Plus tard'}</span>}
      <div className={`byk-ncard is-${n.level}`} style={dx ? { transform: `translateX(${dx}px)`, transition: 'none' } : undefined}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; setDx(0); }}
        onClickCapture={(e) => { if (swiped.current) { swiped.current = false; e.preventDefault(); e.stopPropagation(); } }}>
        <button type="button" className="byk-ncard__main" onClick={openIt}>
          <span className="byk-ncard__ico" aria-hidden><Icon name={n.kind === 'task' && n.level === 'urgent' ? 'warning' : n.kind === 'task' && !n.dueToday ? 'bell' : ICON[n.kind]} size={20} /></span>
          <span className="byk-ncard__txt">
            <span className="byk-ncard__meta">{KIND[n.kind]}{seen ? ` · ${LEVEL[n.level]}` : ''}{n.when ? ` · ${n.when}` : ''}</span>
            <span className="byk-ncard__title">{n.title}</span>
            <span className="byk-ncard__sum">{glue(n.summary)}</span>
          </span>
        </button>
        <button type="button" className="byk-btn byk-ncard__act" aria-label={`${main.label} : ${n.title}`} onClick={main.run}>{n.actions[0] === 'done' && <Icon name="check" size={18} />}{main.label}</button>
        <Menu label={`Autres actions pour « ${n.title} »`} items={menu} className="byk-ncard__more" />
      </div>
      {picking && <PickDate title={n.title} today={today} onClose={() => setPicking(false)} onPick={(day) => { setPicking(false); postpone({ day }); }} />}
    </li>
  );
}

function PickDate({ title, today, onClose, onPick }: { title: string; today: string; onClose: () => void; onPick: (day: string) => void }) {
  const [day, setDay] = useState(addDays(today, 1));
  return (
    <Dialog title="Reporter la tâche" onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" disabled={!day || day < today} onClick={() => onPick(day)}>Reporter</button>
    </>}>
      <label className="byk-field"><span>Nouvelle date pour « {title} »</span>
        <input type="date" className="byk-input" min={today} value={day} onChange={(e) => setDay(e.target.value)} /></label>
    </Dialog>
  );
}
