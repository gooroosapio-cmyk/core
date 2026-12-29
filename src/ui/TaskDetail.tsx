import { useSharedList } from '../data/live';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../data/db';
import * as A from '../data/actions';
import type { Recurrence, RecurrenceUnit, Step, Task } from '../data/types';
import { addDays, dayOf, weekday, fmtInstant, longDay, nextMonday, relDay, timeOf } from '../domain/dates';
import { describeRecurrence, MODE_HINT, MODE_LABEL, modeOf, RECURRENCE_LABEL, WEEKDAYS_SHORT } from '../domain/recurrence';
import { AutoField, Dialog, Icon, IconButton, Menu, StarFilled, toast } from './primitives';
import { completeWithFeedback } from './TaskRow';
import { NotesSection } from './Notes';
import { TaskAttachments } from './TaskAttachments';
import { TaskKnowledge } from './TaskKnowledge';
import { ProjectLine } from './ProjectParts';
import { TaskResources } from './TaskResources';
import { useNavigate } from 'react-router-dom';
import { useGoals } from '../data/useGoals';
import { tagTone } from './tagTone';
import { goalChangeMessage } from '../domain/goals';

export function TaskDetail({ id, today, tz, onClose, onOpen }: { id: string; today: string; tz: string; onClose: () => void; onOpen: (id: string) => void }) {
  const t = useSharedList('tasks', () => db.tasks.toArray()).find((x) => x.id === id);
  const lists = useSharedList('lists', () => db.lists.orderBy('order').toArray());
  const entry = useLiveQuery(() => db.days.get(`${today}|${id}`), [id, today]);
  const [picker, setPicker] = useState<null | 'due' | 'reminder' | 'repeat' | 'purge'>(null);
  const goals = useGoals();
  const nav = useNavigate();

  if (t === undefined) return <aside className="byk-detail" aria-busy="true" />;
  if (t === null || !t) {
    return (
      <aside className="byk-detail" aria-label="Fiche tâche">
        <div className="byk-detail__bar"><IconButton icon="close" label="Fermer la fiche" onClick={onClose} /></div>
        <p className="byk-muted byk-pad">Cette tâche n'existe plus.</p>
      </aside>
    );
  }
  const inMyDay = !!entry && !entry.removed;
  const done = t.status === 'done';
  const liveLists = lists.filter((l) => !l.archived || l.id === t.listId);
  const onlyThis = !!t.recurrence && !!t.seriesTemplate;
  const setDue = (d: string) => (t.recurrence ? A.setSeriesDue(t, d, onlyThis ? 'this' : 'following') : A.setDue(t.id, d));
  const rec = t.recurrence;
  const mode = rec ? modeOf(rec) : 'fixed';

  return (
    <aside className="byk-detail" aria-label={`Fiche de la tâche « ${t.title} »`}>
      <div className="byk-detail__bar">
        <IconButton icon="arrow-left" label="Fermer la fiche" onClick={onClose} className="byk-detail__back" />
        <span className="byk-detail__crumb">{lists.find((l) => l.id === t.listId)?.title ?? 'Liste'}</span>
        <Menu label="Plus d'actions sur la tâche" items={[
          { label: 'Dupliquer', icon: 'copy', onSelect: async () => { const c = await A.duplicateTask(t.id); if (c) { toast('Copie créée.'); onOpen(c.id); } } },
          t.status === 'cancelled'
            ? { label: 'Rétablir (à faire)', icon: 'restore', onSelect: () => void A.setStatus(t.id, 'todo') }
            : { label: 'Annuler la tâche', icon: 'close', onSelect: () => void A.setStatus(t.id, 'cancelled') },
          t.status === 'archived'
            ? { label: 'Désarchiver', icon: 'restore', onSelect: () => void A.setStatus(t.id, 'todo') }
            : { label: 'Archiver', icon: 'archive', onSelect: () => { void A.setStatus(t.id, 'archived'); toast('Tâche archivée (consultable dans Historique).'); } },
          t.recurrence && { label: 'Arrêter la récurrence', icon: 'repeat', onSelect: () => void A.setRecurrence(t, null, today) },
          { label: 'Mettre à la corbeille', icon: 'trash', danger: true, onSelect: () => { void A.trashTask(t.id); onClose(); toast('Tâche placée dans la corbeille.', [{ label: 'Annuler', run: () => void A.restoreTask(t.id) }]); } },
        ]} />
      </div>

      <div className="byk-detail__scroll">
        <section className="byk-sheet">
          <div className="byk-detail__head">
            <button type="button" className={`byk-check ${done ? 'is-checked' : ''}`} role="checkbox" aria-checked={done}
              aria-label={done ? 'Rouvrir la tâche' : 'Terminer la tâche'} disabled={t.status === 'cancelled'}
              onClick={() => (done ? void A.reopenTask(t.id) : void completeWithFeedback(t, today, onOpen))}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><circle cx="12" cy="12" r="9.2" /><path d="M7.6 12.4l3 3 5.8-6.4" /></svg>
            </button>
            <AutoField value={t.title} label="Titre de la tâche" className={`byk-detail__title ${done ? 'is-done' : ''}`} multiline rows={1}
              onSave={(v) => { if (v.trim()) void A.updateTask(t.id, { title: v.trim().replace(/\n/g, ' ') }); }} />
            <button type="button" className={`byk-star ${t.important ? 'is-on' : ''}`} aria-pressed={t.important} aria-label={t.important ? "Retirer l'importance" : 'Marquer comme importante'} onClick={() => void A.toggleImportant(t)}>
              {t.important ? <StarFilled /> : <Icon name="star" size={22} />}
            </button>
          </div>
          {t.status === 'cancelled' && <p className="byk-note-inline">Tâche annulée.</p>}
          {t.status === 'archived' && <p className="byk-note-inline">Tâche archivée.</p>}
          <Steps task={t} />
        </section>

        <section className="byk-sheet byk-props">
          <button type="button" className={`byk-prop ${inMyDay ? 'is-set' : ''}`} onClick={() => (inMyDay ? void A.removeFromMyDay(t.id, today) : void A.addToMyDay([t.id], today))}>
            <Icon name="sun" size={20} /><span>{inMyDay ? 'Ajoutée à Ma journée' : 'Ajouter à Ma journée'}</span>
            {inMyDay && <span className="byk-prop__x" aria-hidden><Icon name="close" size={16} /></span>}
            {inMyDay && <span className="byk-sr"> — retirer</span>}
          </button>
          <PropMenu icon="bell" set={!!t.reminderAt} text={t.reminderAt ? `Rappel ${fmtInstant(t.reminderAt, tz, today).toLowerCase()}` : 'Me rappeler'} items={[
            { label: "Aujourd'hui (fin de journée)", onSelect: () => { const r = A.reminderToday(tz); void A.setReminder(t.id, r.day, r.time, tz); } },
            { label: 'Demain (9 h)', onSelect: () => void A.setReminder(t.id, addDays(today, 1), '09:00', tz) },
            { label: 'Date et heure…', icon: 'clock', onSelect: () => setPicker('reminder') },
            !!t.reminderAt && { label: 'Supprimer le rappel', icon: 'trash', danger: true, onSelect: () => void A.setReminder(t.id, null, '', tz) },
          ]} />
          <PropMenu icon="calendar" set={!!t.dueDate} late={!!t.dueDate && t.dueDate < today && !done}
            text={t.dueDate ? `Échéance : ${relDay(t.dueDate, today).toLowerCase()}${t.dueDate < today && !done ? ' (en retard)' : ''}` : "Ajouter une date d'échéance"} items={[
              { label: "Aujourd'hui", onSelect: () => void setDue(today) },
              { label: 'Demain', onSelect: () => void setDue(addDays(today, 1)) },
              { label: 'La semaine prochaine (lundi)', onSelect: () => void setDue(nextMonday(today)) },
              { label: 'Choisir une date…', icon: 'calendar', onSelect: () => setPicker('due') },
              !!t.dueDate && { label: "Supprimer l'échéance", icon: 'trash', danger: true, onSelect: () => void A.setDue(t.id, null) },
            ]} />
          <div className={`byk-prop byk-prop--slot ${t.startTime ? 'is-set' : ''}`}>
            <Icon name="planner" size={20} />
            <span className="byk-prop__text">{t.startTime ? `Planning : ${fmtSlot(t.startTime, t.durationMin)}` : 'Horaire (planning)'}</span>
            <input type="time" className="byk-input byk-slot__time" aria-label="Heure de début" value={t.startTime ?? ''} onChange={(e) => void A.updateTask(t.id, { startTime: e.target.value || null, durationMin: e.target.value ? t.durationMin ?? 30 : t.durationMin })} />
            <select className="byk-input byk-slot__dur" aria-label="Durée" value={t.durationMin ?? ''} disabled={!t.startTime} onChange={(e) => void A.updateTask(t.id, { durationMin: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Durée</option>{DURATIONS.map((m) => <option key={m} value={m}>{fmtDur(m)}</option>)}
            </select>
            {t.startTime && <IconButton icon="close" label="Retirer l'horaire" size={18} onClick={() => void A.updateTask(t.id, { startTime: null, durationMin: null })} />}
          </div>
          <PropMenu icon="repeat" set={!!t.recurrence} text={t.recurrence ? describeRecurrence(t.recurrence) : 'Répéter'} items={[
            ...(['daily', 'weekdays', 'weekly', 'monthly', 'yearly'] as const).map((k) => ({ label: RECURRENCE_LABEL[k], onSelect: () => void A.setRecurrence(t, { kind: k, interval: 1, unit: 'day' }, today) })),
            { label: 'Personnalisée…', icon: 'settings', onSelect: () => setPicker('repeat') },
            t.recurrence && { label: 'Ne plus répéter', icon: 'close', danger: true, onSelect: () => void A.setRecurrence(t, null, today) },
          ]} />
          {t.recurrence && (
            <div className="byk-seg byk-seg--sm" role="radiogroup" aria-label="Pointage dans les habitudes">
              <span className="byk-seg__lead"><Icon name="tracker" size={16} />Habitudes</span>
              {([['check', 'Oui / non'], ['measure', 'Mesure %']] as const).map(([k, l]) => (
                <label key={k} className={`byk-seg__opt ${(t.trackKind ?? 'check') === k ? 'is-on' : ''}`}><input type="radio" name={`tk-${t.id}`} checked={(t.trackKind ?? 'check') === k} onChange={() => void A.updateTask(t.id, { trackKind: k })} />{l}</label>
              ))}
            </div>
          )}
          {rec && <>
            <div className="byk-seg byk-seg--sm" role="radiogroup" aria-label="Mode de répétition">
              <span className="byk-seg__lead"><Icon name="repeat" size={16} />Mode</span>
              {(['fixed', 'after', 'days'] as const).map((m) => (
                <label key={m} className={`byk-seg__opt ${mode === m ? 'is-on' : ''}`} title={MODE_HINT[m]}><input type="radio" name={`rm-${t.id}`} checked={mode === m}
                  onChange={() => void A.setRecurrence(t, { ...rec, mode: m, ...(m === 'days' ? { days: rec.days?.length ? rec.days : [weekday(t.dueDate ?? today)] } : {}) }, today)} />{MODE_LABEL[m]}</label>
              ))}
            </div>
            {mode === 'days' && (
              <div className="byk-wdays" role="group" aria-label="Jours programmés">
                {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                  const on = (rec.days ?? []).includes(d);
                  return <button key={d} type="button" className={`byk-wday ${on ? 'is-on' : ''}`} aria-pressed={on}
                    onClick={() => { const days = on ? (rec.days ?? []).filter((x) => x !== d) : [...(rec.days ?? []), d]; if (days.length) void A.setRecurrence(t, { ...rec, days }, today); }}>{WEEKDAYS_SHORT[d]}</button>;
                })}
              </div>
            )}
            <p className="byk-hint">{MODE_HINT[mode]} Une seule occurrence ouverte à la fois{mode !== 'after' ? ' : une occurrence non faite passe à l\'historique (« manquée ») quand la suivante arrive' : ''}.</p>
            <div className="byk-seg byk-seg--sm" role="radiogroup" aria-label="Portée des modifications">
              <span className="byk-seg__lead"><Icon name="edit" size={16} />Modifier</span>
              <label className={`byk-seg__opt ${!onlyThis ? 'is-on' : ''}`}><input type="radio" name={`rs-${t.id}`} checked={!onlyThis} onChange={() => void A.setOccurrenceOnly(t, false)} />Celle-ci et les suivantes</label>
              <label className={`byk-seg__opt ${onlyThis ? 'is-on' : ''}`}><input type="radio" name={`rs-${t.id}`} checked={onlyThis} onChange={() => void A.setOccurrenceOnly(t, true)} />Cette occurrence</label>
            </div>
            {onlyThis && <p className="byk-hint">Les changements (titre, étapes, échéance…) ne valent que pour cette occurrence ; les suivantes reprendront la version précédente et le calendrier de la série.</p>}
            <SeriesHistory t={t} />
          </>}
        </section>

        <section className="byk-sheet">
          <label className="byk-field">
            <span className="byk-field__label">Liste</span>
            <select className="byk-input" value={t.listId} onChange={(e) => {
              const to = liveLists.find((l) => l.id === e.target.value);
              const from = lists.find((l) => l.id === t.listId);
              const goalMsg = goalChangeMessage(goals.find((g) => g.id === from?.goalId) ?? null, goals.find((g) => g.id === to?.goalId) ?? null);
              void A.moveTask(t.id, e.target.value).then(() => toast(`Déplacée dans « ${to?.title} ». Notes, étapes et historique sont conservés.${goalMsg ? ` ${goalMsg}` : ''}`, undefined, goalMsg ? 9000 : 6000));
            }}>
              {liveLists.map((l) => <option key={l.id} value={l.id}>{l.icon ? `${l.icon} ` : ''}{l.title}{l.archived ? ' (archivée)' : ''}</option>)}
            </select>
          </label>
          {(() => { const g = goals.find((x) => x.id === lists.find((l) => l.id === t.listId)?.goalId); return g ? (
            <p className="byk-kline"><Icon name="target" size={18} />Contribue à l'objectif <button type="button" className="byk-link" onClick={() => nav(`/objectifs/${g.id}?t=${t.id}`)}>{g.title}</button> (par sa liste)</p>
          ) : null; })()}
          <ProjectLine listId={t.listId} />
          <Tags task={t} />
          <label className="byk-field">
            <span className="byk-field__label">Description courte</span>
            <AutoField value={t.description} label="Description courte" multiline rows={2} placeholder="Facultatif" onSave={(v) => void A.updateTask(t.id, { description: v })} />
          </label>
        </section>

        <NotesSection taskId={t.id} />

        <TaskResources task={t} />
        <TaskKnowledge task={t} />
        <TaskAttachments task={t} />

        <section className="byk-sheet">
          <details className="byk-details" open={!!(t.expected || t.result)}>
            <summary>Résultat attendu et obtenu</summary>
            <label className="byk-field"><span className="byk-field__label">Résultat attendu</span>
              <AutoField value={t.expected} label="Résultat attendu" multiline rows={2} placeholder="Facultatif" onSave={(v) => void A.updateTask(t.id, { expected: v })} /></label>
            <label className="byk-field"><span className="byk-field__label">Résultat obtenu</span>
              <AutoField value={t.result} label="Résultat obtenu" multiline rows={2} placeholder="Facultatif" onSave={(v) => void A.updateTask(t.id, { result: v })} /></label>
          </details>
          {t.postpones.length > 0 && (
            <details className="byk-details">
              <summary>Historique des reports ({t.postpones.length})</summary>
              <ul className="byk-plain">{t.postpones.map((p) => (
                <li key={p.at}>{longDay(p.from)} → {longDay(p.to)}{p.dueChanged ? ' · échéance déplacée' : ''}</li>
              ))}</ul>
            </details>
          )}
        </section>

        <p className="byk-detail__foot byk-muted">
          Créée le {longDay(dayOf(t.createdAt, tz)).toLowerCase()} · modifiée {relDay(dayOf(t.updatedAt, tz), today).toLowerCase()} à {timeOf(t.updatedAt, tz)}
          {t.completedAt && <> · terminée le {longDay(dayOf(t.completedAt, tz)).toLowerCase()}</>}
        </p>
      </div>

      {picker === 'due' && <DateDialog title="Date d'échéance" initial={t.dueDate ?? today} onClose={() => setPicker(null)} onSave={(d) => void setDue(d)} />}
      {picker === 'reminder' && <ReminderDialog initial={t.reminderAt} tz={tz} today={today} onClose={() => setPicker(null)} onSave={(d, h) => void A.setReminder(t.id, d, h, tz)} />}
      {picker === 'repeat' && <RepeatDialog initial={t.recurrence} onClose={() => setPicker(null)} onSave={(r) => void A.setRecurrence(t, r, today)} />}
    </aside>
  );
}

const DURATIONS = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480];
export const fmtDur = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`);
const addMin = (hhmm: string, m: number) => { const [h, mi] = hhmm.split(':').map(Number); const x = (h * 60 + mi + m) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
export const fmtSlot = (start: string, dur?: number | null) => (dur ? `${start} – ${addMin(start, dur)} · ${fmtDur(dur)}` : start);

function PropMenu({ icon, text, set, late, items }: { icon: 'bell' | 'calendar' | 'repeat'; text: string; set: boolean; late?: boolean; items: Parameters<typeof Menu>[0]['items'] }) {
  return (
    <div className={`byk-prop byk-prop--menu ${set ? 'is-set' : ''} ${late ? 'is-late' : ''}`}>
      <Icon name={icon} size={20} /><span className="byk-prop__text">{text}</span>
      <Menu label={text} items={items} icon="chevron-down" className="byk-prop__btn" />
    </div>
  );
}

function Steps({ task: t }: { task: Task }) {
  const [v, setV] = useState('');
  const save = (fn: (steps: Step[]) => Step[]) => void A.editSteps(t.id, fn);
  const done = t.steps.filter((s) => s.done).length;
  return (
    <div className="byk-steps">
      {t.steps.length > 0 && <p className="byk-steps__progress">{done}/{t.steps.length} étape{t.steps.length > 1 ? 's' : ''}</p>}
      <ul className="byk-plain">
        {t.steps.map((s, i) => (
          <li key={s.id} className={`byk-step ${s.done ? 'is-done' : ''}`}>
            <button type="button" className={`byk-check byk-check--sm ${s.done ? 'is-checked' : ''}`} role="checkbox" aria-checked={s.done} aria-label={`${s.done ? 'Décocher' : 'Cocher'} l'étape « ${s.title} »`}
              onClick={() => save((st) => st.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><circle cx="12" cy="12" r="9.2" /><path d="M7.6 12.4l3 3 5.8-6.4" /></svg>
            </button>
            <AutoField value={s.title} label={`Étape ${i + 1}`} className="byk-step__title" multiline rows={1} onSave={(nv) => { if (nv.trim()) save((st) => st.map((x) => (x.id === s.id ? { ...x, title: nv.trim() } : x))); }} />
            <Menu label={`Actions pour l'étape « ${s.title} »`} items={[
              i > 0 && { label: 'Monter', icon: 'arrow-left', onSelect: () => save((st) => { const a = [...st]; const j = a.findIndex((x) => x.id === s.id); if (j > 0) [a[j - 1], a[j]] = [a[j], a[j - 1]]; return a; }) },
              i < t.steps.length - 1 && { label: 'Descendre', icon: 'arrow-right', onSelect: () => save((st) => { const a = [...st]; const j = a.findIndex((x) => x.id === s.id); if (j >= 0 && j < a.length - 1) [a[j + 1], a[j]] = [a[j], a[j + 1]]; return a; }) },
              { label: "Supprimer l'étape", icon: 'trash', danger: true, onSelect: () => save((st) => st.filter((x) => x.id !== s.id)) },
            ]} />
          </li>
        ))}
      </ul>
      <form className="byk-step byk-step--add" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { const step = A.newStep(v.trim()); save((st) => [...st, step]); setV(''); } }}>
        <span className="byk-step__plus" aria-hidden><Icon name="plus" size={18} /></span>
        <input className="byk-input byk-step__title" value={v} onChange={(e) => setV(e.target.value)} placeholder={t.steps.length ? 'Étape suivante' : 'Ajouter une étape'} aria-label="Ajouter une étape" enterKeyHint="done" />
      </form>
    </div>
  );
}

function Tags({ task: t }: { task: Task }) {
  const [v, setV] = useState('');
  const add = () => {
    const tags = v.split(/[\s,]+/).map((x) => x.replace(/^#/, '').toLowerCase()).filter(Boolean);
    if (tags.length) void A.editTags(t.id, (cur) => [...new Set([...cur, ...tags])]);
    setV('');
  };
  return (
    <div className="byk-field">
      <span className="byk-field__label">Tags</span>
      <div className="byk-tags">
        {t.tags.map((g) => (
          <span key={g} className="byk-chip byk-chip--tag" data-tone={tagTone(g)}>#{g}
            <button type="button" aria-label={`Retirer le tag ${g}`} onClick={() => void A.editTags(t.id, (cur) => cur.filter((x) => x !== g))}><Icon name="close" size={14} /></button>
          </span>
        ))}
        <input className="byk-input byk-tags__input" value={v} placeholder="#finance, #lecture…" aria-label="Ajouter des tags" onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } }} onBlur={add} />
      </div>
    </div>
  );
}

export function DateDialog({ title, initial, onClose, onSave }: { title: string; initial: string; onClose: () => void; onSave: (d: string) => void }) {
  const [d, setD] = useState(initial);
  return (
    <Dialog title={title} onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" disabled={!d} onClick={() => { onSave(d); onClose(); }}>Enregistrer</button>
    </>}>
      <label className="byk-field"><span className="byk-field__label">Date</span><input type="date" className="byk-input" value={d} onChange={(e) => setD(e.target.value)} /></label>
    </Dialog>
  );
}

function ReminderDialog({ initial, tz, today, onClose, onSave }: { initial: string | null; tz: string; today: string; onClose: () => void; onSave: (d: string, h: string) => void }) {
  const [d, setD] = useState(initial ? dayOf(initial, tz) : today);
  const [h, setH] = useState(initial ? timeOf(initial, tz) : '09:00');
  return (
    <Dialog title="Rappel" onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" disabled={!d || !h} onClick={() => { onSave(d, h); onClose(); }}>Enregistrer</button>
    </>}>
      <div className="byk-row">
        <label className="byk-field"><span className="byk-field__label">Date</span><input type="date" className="byk-input" value={d} onChange={(e) => setD(e.target.value)} /></label>
        <label className="byk-field"><span className="byk-field__label">Heure</span><input type="time" className="byk-input" value={h} onChange={(e) => setH(e.target.value)} /></label>
      </div>
      <p className="byk-hint">Fuseau : {tz}. Le rappel apparaît dans le centre de notifications ; si tu as activé les notifications de cet appareil, il te prévient aussi application fermée.</p>
    </Dialog>
  );
}

function RepeatDialog({ initial, onClose, onSave }: { initial: Recurrence | null; onClose: () => void; onSave: (r: Recurrence) => void }) {
  const [n, setN] = useState(initial?.kind === 'custom' ? initial.interval : 2);
  const [u, setU] = useState<RecurrenceUnit>(initial?.kind === 'custom' ? initial.unit : 'day');
  return (
    <Dialog title="Répétition personnalisée" onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={() => { onSave({ kind: 'custom', interval: Math.max(1, Math.floor(n) || 1), unit: u }); onClose(); }}>Enregistrer</button>
    </>}>
      <div className="byk-row">
        <label className="byk-field"><span className="byk-field__label">Tous les</span><input type="number" min={1} max={365} className="byk-input" value={n} onChange={(e) => setN(Number(e.target.value))} /></label>
        <label className="byk-field"><span className="byk-field__label">Unité</span>
          <select className="byk-input" value={u} onChange={(e) => setU(e.target.value as RecurrenceUnit)}>
            <option value="day">jours</option><option value="week">semaines</option><option value="month">mois</option><option value="year">ans</option>
          </select></label>
      </div>
    </Dialog>
  );
}

/** Historique de la série : occurrences faites et manquées (sans rouge). */
function SeriesHistory({ t }: { t: Task }) {
  const sid = t.seriesId ?? t.id;
  const occ = useLiveQuery(() => db.tasks.filter((x) => (x.seriesId ?? x.id) === sid && x.id !== t.id && !x.deletedAt).toArray(), [sid, t.id]) ?? [];
  const done = occ.filter((x) => x.status === 'done').length, missed = occ.filter((x) => x.missed).length;
  if (!done && !missed) return null;
  const last = occ.filter((x) => x.status === 'done' || x.missed).sort((a, b) => (b.dueDate ?? '').localeCompare(a.dueDate ?? '')).slice(0, 6);
  return (
    <details className="byk-serieshist">
      <summary>Historique de la série : {done} faite{done > 1 ? 's' : ''}{missed ? ` · ${missed} manquée${missed > 1 ? 's' : ''}` : ''}</summary>
      <ul className="byk-plain">{last.map((x) => <li key={x.id}><span className={`byk-serieshist__dot ${x.missed ? 'is-missed' : 'is-done'}`} aria-hidden />{x.dueDate ? new Date(x.dueDate + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : '—'} · {x.missed ? 'manquée' : 'faite'}</li>)}</ul>
    </details>
  );
}
