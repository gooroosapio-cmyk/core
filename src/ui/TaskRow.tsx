import { useState } from 'react';
import type { Task } from '../data/types';
import { completeTask, reopenTask, toggleImportant } from '../data/actions';
import { relDay } from '../domain/dates';
import { tagTone } from './tagTone';
import { Icon, Menu, StarFilled, toast, type MenuItem } from './primitives';

export interface RowCtx {
  today: string;
  listName?: string;          // affichée hors de la liste d'origine
  inMyDay?: boolean;          // indicateur « Ma journée » (hors vue Ma journée)
  notesCount?: number;
  onOpen: (id: string) => void;
  menu?: (MenuItem | null | false)[];
}

export async function completeWithFeedback(t: Task, today: string, onOpen: (id: string) => void) {
  const r = await completeTask(t.id, today);
  const parts = ['Tâche terminée.'];
  if (r.openSteps) parts.push(`${r.openSteps} étape${r.openSteps > 1 ? 's' : ''} restai${r.openSteps > 1 ? 'en' : ''}t ouverte${r.openSteps > 1 ? 's' : ''}.`);
  if (r.next?.dueDate) parts.push(`Prochaine occurrence : ${relDay(r.next.dueDate, today).toLowerCase()}.`);
  toast(parts.join(' '), [
    { label: 'Annuler', run: () => void reopenTask(t.id) },
    { label: 'Ajouter un résultat', run: () => onOpen(t.id) },
  ]);
}

export function TaskRow({ task: t, ctx }: { task: Task; ctx: RowCtx }) {
  const [leaving, setLeaving] = useState(false);
  const done = t.status === 'done';
  const cancelled = t.status === 'cancelled';
  const stepsDone = t.steps.filter((s) => s.done).length;
  const overdue = !done && !cancelled && !!t.dueDate && t.dueDate < ctx.today;

  const toggle = () => {
    if (done) { void reopenTask(t.id); return; }
    setLeaving(true);
    setTimeout(() => { void completeWithFeedback(t, ctx.today, ctx.onOpen).finally(() => setLeaving(false)); }, 260);
  };

  return (
    <li className={`byk-task ${done ? 'is-done' : ''} ${cancelled ? 'is-cancelled' : ''} ${leaving ? 'is-leaving' : ''}`}>
      <button type="button" className={`byk-check ${done || leaving ? 'is-checked' : ''}`} role="checkbox" aria-checked={done}
        aria-label={done ? `Rouvrir « ${t.title} »` : `Terminer « ${t.title} »`} onClick={toggle} disabled={cancelled}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><circle cx="12" cy="12" r="9.2" /><path d="M7.6 12.4l3 3 5.8-6.4" /></svg>
      </button>
      <button type="button" className="byk-task__main" onClick={() => ctx.onOpen(t.id)} aria-label={`Ouvrir « ${t.title} »`}>
        <span className="byk-task__title">{t.title}</span>
        <span className="byk-task__meta">
          {cancelled && (t.missed ? <span className="byk-tag byk-tag--quiet">Manquée</span> : <span className="byk-tag">Annulée</span>)}
          {ctx.listName && <span>{ctx.listName}</span>}
          {ctx.inMyDay && <span className="byk-meta-ico"><Icon name="sun" size={14} />Ma journée</span>}
          {t.steps.length > 0 && <span>{stepsDone}/{t.steps.length} étape{t.steps.length > 1 ? 's' : ''}</span>}
          {t.dueDate && <span className={`byk-meta-ico ${overdue ? 'is-late' : ''}`}><Icon name="calendar" size={14} />{overdue ? 'En retard · ' : ''}{relDay(t.dueDate, ctx.today)}</span>}
          {t.reminderAt && !done && <span className="byk-meta-ico" title="Rappel"><Icon name="bell" size={14} /><span className="byk-sr">Rappel</span></span>}
          {t.recurrence && <span className="byk-meta-ico" title="Récurrente"><Icon name="repeat" size={14} /><span className="byk-sr">Récurrente</span></span>}
          {!!ctx.notesCount && <span className="byk-meta-ico"><Icon name="edit" size={14} />{ctx.notesCount} note{ctx.notesCount > 1 ? 's' : ''}</span>}
          {t.tags.slice(0, 3).map((g) => <span key={g} className="byk-hash" data-tone={tagTone(g)}>#{g}</span>)}
        </span>
      </button>
      <button type="button" className={`byk-star ${t.important ? 'is-on' : ''}`} aria-pressed={t.important}
        aria-label={t.important ? `Retirer l'importance de « ${t.title} »` : `Marquer « ${t.title} » comme importante`} onClick={() => void toggleImportant(t)}>
        {t.important ? <StarFilled /> : <Icon name="star" size={22} />}
      </button>
      {ctx.menu && <Menu label={`Actions pour « ${t.title} »`} items={ctx.menu} className="byk-task__menu" />}
    </li>
  );
}
