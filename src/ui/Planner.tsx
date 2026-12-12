import { useMemo, useState } from 'react';
import * as A from '../data/actions';
import type { DayEntry, Task } from '../data/types';
import { addDays, longDay, relDay, weekday } from '../domain/dates';
import { isLive, myDayEntries } from '../domain/views';
import { Icon, IconButton } from './primitives';
import { fmtDur } from './TaskDetail';
import { completeWithFeedback } from './TaskRow';

const DAY_SHORT = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const fromMin = (m: number) => `${String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, '0')}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`;

/** Tâches du jour : sélection Ma journée de ce jour + tâches à échéance ce jour-là. */
export function dayTasks(tasks: Task[], days: DayEntry[], date: string): Task[] {
  const ids = new Set(myDayEntries(days, date).map((e) => e.taskId));
  return tasks.filter((t) => isLive(t) && t.status !== 'cancelled' && (ids.has(t.id) || t.dueDate === date));
}

/**
 * Planner heure par heure. Seules les tâches avec une heure de début sont placées sur la frise ;
 * les autres restent listées à part (« rien si non précisé »).
 */
export function Planner({ tasks, days, today, nowMin, onOpen }: { tasks: Task[]; days: DayEntry[]; today: string; nowMin: number; onOpen: (id: string) => void }) {
  const [date, setDate] = useState(today);
  const monday = addDays(date, -((weekday(date) + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const list = useMemo(() => dayTasks(tasks, days, date), [tasks, days, date]);
  const timed = list.filter((t) => t.startTime).sort((a, b) => a.startTime!.localeCompare(b.startTime!) || a.order - b.order);
  const untimed = list.filter((t) => !t.startTime);
  const countFor = (d: string) => dayTasks(tasks, days, d).filter((t) => t.startTime).length;
  const isToday = date === today;
  const toggle = (t: Task) => (t.status === 'done' ? void A.reopenTask(t.id) : void completeWithFeedback(t, today, onOpen));

  const rows: JSX.Element[] = [];
  let prevEnd: number | null = null;
  let nowPlaced = !isToday;
  timed.forEach((t, i) => {
    const s = toMin(t.startTime!);
    const dur = t.durationMin ?? 0;
    const e = s + dur;
    if (!nowPlaced && nowMin < s) { rows.push(<NowLine key="now" nowMin={nowMin} />); nowPlaced = true; }
    if (prevEnd !== null) {
      const gap = s - prevEnd;
      rows.push(<li key={`g${i}`} className={`byk-plan__gap ${gap < 0 ? 'is-overlap' : ''}`}><Icon name="clock" size={14} />{gap < 0 ? `Chevauchement de ${fmtDur(-gap)}` : gap === 0 ? 'Enchaîné' : `${fmtDur(gap)} d'écart`}</li>);
    }
    const running = isToday && nowMin >= s && nowMin < (dur ? e : s + 1) && t.status !== 'done';
    const h = Math.max(48, Math.min(220, dur * 1.1));
    rows.push(
      <li key={t.id} className={`byk-plan__item ${t.status === 'done' ? 'is-done' : ''} ${running ? 'is-now' : ''}`}>
        <span className="byk-plan__time">{t.startTime}{dur > 0 && <small>{fromMin(e)}</small>}</span>
        <span className="byk-plan__node" style={{ height: h }} aria-hidden>
          <span className="byk-plan__clock"><Icon name={i === 0 && s < 600 ? 'bell' : 'clock'} size={18} /></span>
          {running && dur > 0 && <i className="byk-plan__fill" style={{ height: `${((nowMin - s) / dur) * 100}%` }} />}
        </span>
        <button type="button" className="byk-plan__body" onClick={() => onOpen(t.id)}>
          {dur > 0 ? <span className="byk-plan__range">{t.startTime} – {fromMin(e)} · {fmtDur(dur)}</span> : <span className="byk-plan__range byk-plan__at">{t.startTime}</span>}
          <span className="byk-plan__title">{t.title}</span>
          {running && <span className="byk-plan__live">En cours</span>}
        </button>
        <button type="button" className={`byk-plan__check ${t.status === 'done' ? 'is-on' : ''}`} aria-pressed={t.status === 'done'} aria-label={t.status === 'done' ? `Rouvrir « ${t.title} »` : `Terminer « ${t.title} »`} onClick={() => toggle(t)}>
          <Icon name="check" size={18} />
        </button>
      </li>,
    );
    prevEnd = Math.max(prevEnd ?? 0, e);
  });
  if (!nowPlaced) rows.push(<NowLine key="now" nowMin={nowMin} />);

  return (
    <div className="byk-plan">
      <div className="byk-plan__week">
        <IconButton icon="arrow-left" label="Semaine précédente" size={18} onClick={() => setDate(addDays(date, -7))} />
        <ol className="byk-plan__days">
          {week.map((d) => (
            <li key={d}>
              <button type="button" className={`byk-plan__day ${d === date ? 'is-on' : ''} ${d === today ? 'is-today' : ''}`} aria-pressed={d === date} aria-label={`${longDay(d)}${countFor(d) ? `, ${countFor(d)} créneau(x)` : ''}`} onClick={() => setDate(d)}>
                <small>{DAY_SHORT[weekday(d)]}</small><strong>{Number(d.slice(8, 10))}</strong>{countFor(d) > 0 && <i aria-hidden />}
              </button>
            </li>
          ))}
        </ol>
        <IconButton icon="arrow-right" label="Semaine suivante" size={18} onClick={() => setDate(addDays(date, 7))} />
      </div>
      <p className="byk-plan__date">{relDay(date, today)} · {longDay(date)}{date !== today && <> · <button type="button" className="byk-link" onClick={() => setDate(today)}>revenir à aujourd'hui</button></>}</p>
      <div className="byk-plan__cols">
      {timed.length ? <ol className="byk-plan__line">{rows}</ol> : (
        <p className="byk-plan__empty">Aucun créneau horaire ce jour-là. Ouvre une tâche et renseigne <strong>Horaire (planning)</strong> pour la placer sur la frise.</p>
      )}
      {untimed.length > 0 && (
        <section className="byk-plan__untimed">
          <h3>Sans horaire <span className="byk-count">{untimed.length}</span></h3>
          <ul>{untimed.map((t) => (
            <li key={t.id} className={t.status === 'done' ? 'is-done' : ''}>
              <button type="button" className={`byk-plan__mini ${t.status === 'done' ? 'is-on' : ''}`} aria-label={t.status === 'done' ? `Rouvrir « ${t.title} »` : `Terminer « ${t.title} »`} onClick={() => toggle(t)}><Icon name="check" size={14} /></button>
              <button type="button" className="byk-link" onClick={() => onOpen(t.id)}>{t.title}</button>
            </li>
          ))}</ul>
        </section>
      )}
      </div>
    </div>
  );
}

function NowLine({ nowMin }: { nowMin: number }) {
  return <li className="byk-plan__now" aria-label={`Maintenant, ${fromMin(nowMin)}`}><span>{fromMin(nowMin)}</span><i /></li>;
}
