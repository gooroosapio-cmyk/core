import { parseTime } from '../domain/notify';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useObjects, usePulse, useToday } from '../core/hooks';
import { ORGANS } from '../core/labels';
import type { Data, LocalObject } from '../core/types';
import { logQuotaEvent, recordOccurrence, toRule, type RoutineView } from '../core/pulse';
import { addDays, fmtDay } from '../domain/dates';
import {
  CADENCE_LABEL, STATE_LABEL, STATE_SYMBOL, WEEKDAYS, activationBlockers, canAddVersion, isRestDay, levelFor, slotsInRange, weekStart,
  type Cadence, type Levels, type OccStatus, type Slot, type SlotState,
} from '../domain/rhythm';
import { PILLARS } from '../domain/pillars';
import { History, LinksPanel } from '../ui/LinksPanel';
import { Icon } from '../ui/Icon';

const ROUTINE_STATUS: Record<string, string> = { draft: 'Brouillon', active: 'Active', paused: 'En pause', ended: 'Terminée', archived: 'Archivée' };

/** PULSE (S23–S26) — semaine, routines, occurrences, reprise. */
export function PulsePage() {
  const today = useToday();
  const [p, setP] = useSearchParams();
  const week = p.get('semaine') ?? weekStart(today);
  const data = usePulse(today, addDays(week, 6) > today ? addDays(week, 6) : today);
  const routines = useObjects('routine');
  const tab = p.get('onglet') ?? 'semaine';
  const set = (q: Record<string, string>) => setP({ ...(tab !== 'semaine' ? { onglet: tab } : {}), ...(p.get('semaine') ? { semaine: week } : {}), ...q });
  if (!data || !routines) return <p className="byk-muted">Chargement…</p>;
  const sel = p.get('r');
  const occ = p.get('occ');
  const creating = p.get('nouvelle') === '1';
  return (
    <div className="byk-stack">
      <header>
        <h1 className="byk-heading">{ORGANS.rhythm.name}</h1>
        <p className="byk-muted">{ORGANS.rhythm.tagline} · un jour sans donnée n'est jamais compté comme réussi ni comme zéro.</p>
        <div className="byk-tabs" role="group" aria-label="Sections">
          <button className="byk-btn" aria-pressed={tab === 'semaine'} onClick={() => setP({})}>Semaine</button>
          <button className="byk-btn" aria-pressed={tab === 'routines'} onClick={() => setP({ onglet: 'routines' })}>Routines ({routines.filter((r) => r.data.status !== 'archived').length})</button>
          <button className="byk-btn byk-btn--primary" onClick={() => setP({ onglet: 'routines', nouvelle: '1' })}><Icon name="plus" /> Routine</button>
        </div>
      </header>
      {data.dropout >= 2 && <Recovery days={data.dropout} />}
      {tab === 'semaine' ? (
        <div className={`byk-split ${occ ? 'has-detail' : ''}`}>
          <WeekGrid views={data.views} week={week} today={today} onWeek={(w) => setP(w === weekStart(today) ? {} : { semaine: w })} onOpen={(rid, key) => set({ occ: `${rid}|${key}` })} selected={occ} />
          {occ && <OccurrencePanel key={occ} views={data.views} occ={occ} today={today} onClose={() => set({})} />}
        </div>
      ) : (
        <div className={`byk-split ${sel || creating ? 'has-detail' : ''}`}>
          <section className="byk-listpane">
            {routines.length === 0 ? <div className="byk-card"><p>Aucune routine. Une routine a besoin d'une cadence et d'une règle d'accomplissement pour devenir active.</p></div> : (
              <ul className="byk-cards">{routines.map((r) => {
                const v = data.views.find((x) => x.o.id === r.id);
                return <li key={r.id}><button className={`byk-card byk-item ${r.id === sel ? 'is-selected' : ''}`} onClick={() => setP({ onglet: 'routines', r: r.id })}>
                  <strong>{String(r.data.title)}</strong>
                  <span className="byk-muted byk-small">{ROUTINE_STATUS[String(r.data.status)]} · {cadenceText(toRule(r).versions.at(-1)?.cadence)}{v ? ` · série ${v.streak.current}${v.streak.unconfirmed ? ' (non confirmée)' : ''}` : ''}</span>
                </button></li>;
              })}</ul>
            )}
          </section>
          {creating ? <RoutineEditor onDone={(id) => setP(id ? { onglet: 'routines', r: id } : { onglet: 'routines' })} />
            : sel && routines.some((r) => r.id === sel) ? <RoutinePanel key={sel} o={routines.find((r) => r.id === sel)!} view={data.views.find((v) => v.o.id === sel) ?? null} today={today} onClose={() => setP({ onglet: 'routines' })} /> : null}
        </div>
      )}
    </div>
  );
}

export function cadenceText(c?: Cadence): string {
  if (!c) return 'cadence à définir';
  switch (c.kind) {
    case 'weekdays': return c.days.map((d) => WEEKDAYS[d - 1]).join(' ');
    case 'multi': return `${c.perDay} fois par jour`;
    case 'quota': return `${c.perWeek} fois par semaine${c.distinctDays ? ' (jours distincts)' : ''}`;
    case 'weekly': return `chaque ${WEEKDAYS[c.day - 1]}`;
    case 'monthly': return `le ${c.day} du mois${c.day > 28 ? (c.overflow === 'last' ? ' (sinon dernier jour)' : ' (sauté si absent)') : ''}`;
    case 'yearly': return `chaque année le ${c.day}/${c.month}`;
    case 'every': return `tous les ${c.n} ${c.unit === 'week' ? 'semaines' : 'jours'} depuis le ${fmtDay(c.anchor)}`;
    case 'once': return `le ${fmtDay(c.date)}`;
    default: return CADENCE_LABEL[c.kind];
  }
}

function WeekGrid({ views, week, today, onWeek, onOpen, selected }: { views: RoutineView[]; week: string; today: string; onWeek: (w: string) => void; onOpen: (rid: string, key: string) => void; selected: string | null }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const active = views.filter((v) => ['active', 'paused', 'ended'].includes(String(v.o.data.status)));
  return (
    <section className="byk-card byk-listpane" aria-label="Semaine">
      <div className="byk-toolbar byk-toolbar--between">
        <button className="byk-btn" onClick={() => onWeek(addDays(week, -7))} aria-label="Semaine précédente">‹</button>
        <strong>Semaine du {fmtDay(week)}</strong>
        <button className="byk-btn" onClick={() => onWeek(addDays(week, 7))} aria-label="Semaine suivante">›</button>
      </div>
      {active.length === 0 ? <p>Aucune routine active. <Link to="/pulse?onglet=routines&nouvelle=1">Créer une routine</Link></p> : (
        <div className="byk-gridwrap">
          <table className="byk-week">
            <thead><tr><th scope="col">Routine</th>{days.map((d) => <th key={d} scope="col" className={d === today ? 'is-today' : ''}>{WEEKDAYS[(new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7]}<br /><span className="byk-small">{d.slice(8)}</span></th>)}</tr></thead>
            <tbody>{active.map((v) => {
              const quota = v.slots.find((s) => s.slot.week && s.slot.date === week);
              return (
                <tr key={v.o.id}>
                  <th scope="row"><Link to={`/pulse?onglet=routines&r=${v.o.id}`}>{String(v.o.data.title)}</Link><br /><span className="byk-muted byk-small">série {v.streak.current}{v.streak.unconfirmed ? ' ?' : ''}</span></th>
                  {quota ? (() => {
                    const c = v.rule.versions.at(-1)?.cadence;
                    const n = c?.kind === 'quota' ? (c.distinctDays ? new Set(v.events.filter((e) => e.date >= quota.slot.date && e.date <= quota.slot.end).map((e) => e.date)).size : v.events.filter((e) => e.date >= quota.slot.date && e.date <= quota.slot.end).length) : 0;
                    return <td colSpan={7}><button className={`byk-cell byk-cell--wide is-${quota.state} ${selected === `${v.o.id}|${quota.slot.key}` ? 'is-selected' : ''}`} onClick={() => onOpen(v.o.id, quota.slot.key)}>
                      {n}/{c?.kind === 'quota' ? c.perWeek : '?'} · {STATE_LABEL[quota.state]}</button></td>;
                  })() : days.map((d) => {
                    const cells = v.slots.filter((s) => !s.slot.week && s.slot.date === d);
                    if (cells.length === 0) return <td key={d}><span className="byk-cell is-rest" title={isRestDay(v.rule, d) ? 'Repos' : 'Hors période'}>{isRestDay(v.rule, d) ? STATE_SYMBOL.rest : ''}</span></td>;
                    return <td key={d}>{cells.map((s) => (
                      <button key={s.slot.key} className={`byk-cell is-${s.state} ${selected === `${v.o.id}|${s.slot.key}` ? 'is-selected' : ''}`} onClick={() => onOpen(v.o.id, s.slot.key)}
                        aria-label={`${String(v.o.data.title)}, ${fmtDay(d)}${cells.length > 1 ? `, créneau ${s.slot.slot}` : ''} : ${STATE_LABEL[s.state]}`}>
                        <span aria-hidden="true">{STATE_SYMBOL[s.state]}</span></button>))}</td>;
                  })}
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
      <p className="byk-muted byk-small byk-legend">{(['standard', 'advanced', 'minimal', 'rest', 'protected', 'missed', 'unknown', 'due', 'paused'] as SlotState[]).map((s) => <span key={s}>{STATE_SYMBOL[s]} {STATE_LABEL[s]}</span>)}</p>
    </section>
  );
}

function OccurrencePanel({ views, occ, today, onClose }: { views: RoutineView[]; occ: string; today: string; onClose: () => void }) {
  const { repo } = useApp();
  const [rid, key] = occ.split('|').length > 2 ? [occ.split('|')[0], occ.split('|').slice(1).join('|')] : occ.split('|');
  const v = views.find((x) => x.o.id === rid);
  const item = v?.slots.find((s) => s.slot.key === key);
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const [motive, setMotive] = useState('');
  const [evDate, setEvDate] = useState(today);
  const [msg, setMsg] = useState<string | null>(null);
  if (!v || !item) return <aside className="byk-card byk-detail"><p>Occurrence introuvable.</p><button className="byk-btn" onClick={onClose}>Fermer</button></aside>;
  const { slot, state, rec } = item;
  const l = v.rule.levels;
  const recorded = Boolean(rec?.data.status);
  const future = slot.date > today;
  const save = async (status: OccStatus, quantity: number | null = null) => {
    setMsg(null);
    try { await recordOccurrence(repo, v.o, slot, { status, quantity, note: note || null, motive: motive || null }); setMsg('Enregistré localement'); setMotive(''); }
    catch (x) { setMsg((x as Error).message); }
  };
  const c = v.rule.versions.at(-1)?.cadence;
  return (
    <aside className="byk-card byk-detail" aria-label="Occurrence">
      <div className="byk-toolbar byk-toolbar--between"><span className="byk-badge">{STATE_LABEL[state]}</span><button className="byk-btn" onClick={onClose} aria-label="Fermer"><Icon name="close" /></button></div>
      <h2 className="byk-title">{String(v.o.data.title)}</h2>
      <p className="byk-muted">{slot.week ? `Semaine du ${fmtDay(slot.date)} au ${fmtDay(slot.end)}` : `${fmtDay(slot.date)}${slot.slot > 1 || c?.kind === 'multi' ? ` · créneau ${slot.slot}` : ''}`}</p>
      {v.o.data.expectedResult ? <p>Résultat attendu : {String(v.o.data.expectedResult)}</p> : null}
      {slot.week ? (
        <>
          <h3 className="byk-sub">Séances de la semaine</h3>
          <ul className="byk-list">{v.events.filter((e) => e.date >= slot.date && e.date <= slot.end).map((e) => <li key={e.id}>{fmtDay(e.date)} <button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => void repo.trash(e.id)}>Retirer</button></li>)}</ul>
          <form className="byk-row" onSubmit={(e) => { e.preventDefault(); void logQuotaEvent(repo, v.o, slot, evDate, v.events, c?.kind === 'quota' && c.distinctDays).then(() => setMsg('Séance ajoutée')).catch((x) => setMsg((x as Error).message)); }}>
            <label className="byk-field byk-field--inline"><span>Date de la séance</span><input className="byk-input" type="date" min={slot.date} max={slot.end < today ? slot.end : today} value={evDate} onChange={(e) => setEvDate(e.target.value)} /></label>
            <button className="byk-btn byk-btn--primary" type="submit">Ajouter une séance</button>
          </form>
          <p className="byk-muted byk-small">Aucune obligation journalière : seule la semaine compte.</p>
        </>
      ) : future ? <p className="byk-muted">Occurrence à venir : rien à enregistrer pour l'instant.</p> : state === 'paused' ? <p className="byk-muted">Routine en pause à cette date.</p> : (
        <>
          {recorded && <label className="byk-field"><span>Motif de la correction (obligatoire pour modifier)</span><input className="byk-input" value={motive} onChange={(e) => setMotive(e.target.value)} /></label>}
          {l.binary ? (
            <button className="byk-btn byk-btn--primary" onClick={() => void save('done', 1)}><Icon name="check" /> Fait</button>
          ) : (
            <form className="byk-row" onSubmit={(e) => { e.preventDefault(); const q = Number(qty); const lv = levelFor(l, qty.trim() === '' ? null : q);
              if (!lv) return setMsg('Indique une quantité.'); void save(lv, q); }}>
              <label className="byk-field byk-field--inline"><span>Quantité{l.unit ? ` (${l.unit})` : ''}</span><input className="byk-input" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
              <button className="byk-btn byk-btn--primary" type="submit">Enregistrer</button>
            </form>
          )}
          {!l.binary && <p className="byk-muted byk-small">Seuils : minimum {l.min ?? '—'} · standard {l.std ?? '—'} · avancé {l.adv ?? '—'}{l.unit ? ` ${l.unit}` : ''}. {v.rule.countsMinimal ? 'Le minimum compte dans la série.' : 'Le minimum ne compte pas dans la série.'}</p>}
          <label className="byk-field"><span>Note (facultative)</span><input className="byk-input" value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <div className="byk-toolbar">
            {v.o.data.allowProtection === true && <button className="byk-btn" onClick={() => void save('protected')}>Protéger (pause exceptionnelle)</button>}
            {slot.date < today || recorded ? <button className="byk-btn" onClick={() => void save('missed')}>Confirmer manqué</button> : null}
            <button className="byk-btn" onClick={() => { const m = window.prompt('Motif de l’annulation ?'); if (m) void recordOccurrence(repo, v.o, slot, { status: 'cancelled', note: m, motive: recorded ? m : null }).then(() => setMsg('Annulée')).catch((x) => setMsg((x as Error).message)); }}>Annuler l'occurrence</button>
          </div>
        </>
      )}
      {msg && <p className="byk-muted byk-small" role="status">{msg}</p>}
      {rec && <details className="byk-more"><summary>Historique de l'occurrence</summary><History data={rec.data} /></details>}
    </aside>
  );
}

function Recovery({ days }: { days: number }) {
  const { repo } = useApp();
  const today = useToday();
  const [open, setOpen] = useState(false);
  const [obstacle, setObstacle] = useState('');
  const [step, setStep] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const long = days >= 7;
  const journals = useObjects('journal');
  if (journals?.some((j) => j.data.kind === 'recovery' && j.data.date === today) && !done) return null;
  if (done) return <section className="byk-card" role="status"><p>{done}</p></section>;
  return (
    <section className="byk-card byk-card--accent" aria-labelledby="rep">
      <h2 id="rep" className="byk-sub">{long ? 'Reprise en douceur' : 'Petit point'}</h2>
      <p>{days} jour{days > 1 ? 's' : ''} sans engagement essentiel accompli ou renseigné. Les retards sont conservés tels quels ; rien n'est replanifié sans ton accord.</p>
      {!open ? <button className="byk-btn byk-btn--primary" onClick={() => setOpen(true)}>Choisir mon prochain pas</button> : (
        <form onSubmit={(e) => { e.preventDefault(); void (async () => {
          let actionId: string | null = null;
          if (step.trim()) actionId = await repo.create('action', { title: step.trim(), status: 'todo', estimateMin: 5, minDurationMin: 5, origin: 'recovery', history: [{ at: new Date().toISOString(), note: 'Créée en mode reprise', changes: [] }] });
          await repo.create('journal', { kind: 'recovery', date: today, days, obstacle: obstacle.trim() || null, nextStep: step.trim() || null, actionId });
          setDone(actionId ? 'Noté. Ton action de 5 minutes est dans FOCUS.' : 'Noté.');
        })(); }}>
          {long && <p className="byk-small">Programme allégé : réaffirmer l'objectif, nommer l'obstacle, faire une action de 5 minutes. Les retards restent visibles ; tu décides ensuite de ce qui est réorganisé.</p>}
          <label className="byk-field"><span>Qu'est-ce qui a bloqué ? (facultatif)</span><textarea className="byk-input" rows={2} value={obstacle} onChange={(e) => setObstacle(e.target.value)} /></label>
          <label className="byk-field"><span>Une action de 5 minutes pour reprendre (facultative)</span><input className="byk-input" value={step} onChange={(e) => setStep(e.target.value)} /></label>
          <button className="byk-btn byk-btn--primary" type="submit">Enregistrer</button>
        </form>
      )}
    </section>
  );
}

const DEFAULT_CADENCE: Record<Cadence['kind'], Cadence> = {
  daily: { kind: 'daily' }, weekdays: { kind: 'weekdays', days: [1, 2, 3, 4, 5] }, multi: { kind: 'multi', perDay: 2 },
  quota: { kind: 'quota', perWeek: 3, distinctDays: true }, weekly: { kind: 'weekly', day: 7 }, monthly: { kind: 'monthly', day: 1, overflow: 'last' },
  yearly: { kind: 'yearly', month: 12, day: 31, overflow: 'last' }, every: { kind: 'every', n: 2, unit: 'day', anchor: '' }, once: { kind: 'once', date: '' }, conditional: { kind: 'conditional' },
};

function CadenceFields({ c, onChange }: { c: Cadence; onChange: (c: Cadence) => void }) {
  const num = (v: string, min = 1) => Math.max(min, Math.round(Number(v) || min));
  return (
    <div className="byk-stack byk-stack--tight">
      <label className="byk-field"><span>Cadence</span>
        <select className="byk-input" value={c.kind} onChange={(e) => onChange({ ...DEFAULT_CADENCE[e.target.value as Cadence['kind']] })}>
          {Object.entries(CADENCE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      {c.kind === 'weekdays' && <fieldset className="byk-fieldset"><legend>Jours</legend>{WEEKDAYS.map((d, i) => <label key={d} className="byk-radio"><input type="checkbox" checked={c.days.includes(i + 1)} onChange={(e) => onChange({ ...c, days: e.target.checked ? [...c.days, i + 1].sort() : c.days.filter((x) => x !== i + 1) })} /> {d}</label>)}</fieldset>}
      {c.kind === 'multi' && <label className="byk-field"><span>Fois par jour</span><input className="byk-input" type="number" min={2} value={c.perDay} onChange={(e) => onChange({ ...c, perDay: num(e.target.value, 2) })} /></label>}
      {c.kind === 'quota' && <><label className="byk-field"><span>Fois par semaine</span><input className="byk-input" type="number" min={1} value={c.perWeek} onChange={(e) => onChange({ ...c, perWeek: num(e.target.value) })} /></label>
        <label className="byk-radio"><input type="checkbox" checked={c.distinctDays} onChange={(e) => onChange({ ...c, distinctDays: e.target.checked })} /> Jours distincts exigés</label></>}
      {c.kind === 'weekly' && <label className="byk-field"><span>Jour</span><select className="byk-input" value={c.day} onChange={(e) => onChange({ ...c, day: Number(e.target.value) })}>{WEEKDAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></label>}
      {(c.kind === 'monthly' || c.kind === 'yearly') && <>
        {c.kind === 'yearly' && <label className="byk-field"><span>Mois (1–12)</span><input className="byk-input" type="number" min={1} max={12} value={c.month} onChange={(e) => onChange({ ...c, month: Math.min(12, num(e.target.value)) })} /></label>}
        <label className="byk-field"><span>Jour du mois</span><input className="byk-input" type="number" min={1} max={31} value={c.day} onChange={(e) => onChange({ ...c, day: Math.min(31, num(e.target.value)) })} /></label>
        <label className="byk-field"><span>Si ce jour n'existe pas (ex. 31 février, 29 février)</span><select className="byk-input" value={c.overflow} onChange={(e) => onChange({ ...c, overflow: e.target.value as 'last' | 'skip' })}><option value="last">Dernier jour du mois</option><option value="skip">Sauter</option></select></label></>}
      {c.kind === 'every' && <div className="byk-row"><label className="byk-field byk-field--inline"><span>Tous les</span><input className="byk-input" type="number" min={1} value={c.n} onChange={(e) => onChange({ ...c, n: num(e.target.value) })} /></label>
        <label className="byk-field byk-field--inline"><span>Unité</span><select className="byk-input" value={c.unit} onChange={(e) => onChange({ ...c, unit: e.target.value as 'day' | 'week' })}><option value="day">jours</option><option value="week">semaines</option></select></label>
        <label className="byk-field byk-field--inline"><span>À partir du (ancre)</span><input className="byk-input" type="date" value={c.anchor} onChange={(e) => onChange({ ...c, anchor: e.target.value })} /></label></div>}
      {c.kind === 'once' && <label className="byk-field"><span>Date</span><input className="byk-input" type="date" value={c.date} onChange={(e) => onChange({ ...c, date: e.target.value })} /></label>}
      {c.kind === 'conditional' && <p className="byk-muted byk-small">Aucune occurrence générée, aucune pénalité si l'événement n'arrive pas.</p>}
    </div>
  );
}

const cadenceError = (c: Cadence) => (c.kind === 'weekdays' && c.days.length === 0 ? 'Choisis au moins un jour.' : c.kind === 'every' && !c.anchor ? 'Indique la date d’ancrage.' : c.kind === 'once' && !c.date ? 'Indique la date.' : null);

function RoutineEditor({ o, onDone }: { o?: LocalObject; onDone: (id: string | null) => void }) {
  const { repo } = useApp();
  const today = useToday();
  const goals = useObjects('goal');
  const init = o ? toRule(o) : null;
  const [f, setF] = useState({
    title: String(o?.data.title ?? ''), expectedResult: String(o?.data.expectedResult ?? ''), trigger: String(o?.data.trigger ?? ''), timeWindow: String(o?.data.timeWindow ?? ''),
    pillar: String(o?.data.pillar ?? ''), goalId: String(o?.data.goalId ?? ''), start: init?.start ?? today, end: init?.end ?? '',
    essential: init?.essential ?? true, countsMinimal: init?.countsMinimal ?? false, allowProtection: o?.data.allowProtection === true, reminder: hhmm(o?.data.reminder),
  });
  const [cad, setCad] = useState<Cadence>(init?.versions[0]?.cadence ?? { kind: 'daily' });
  const [lv, setLv] = useState({ binary: init?.levels.binary ?? true, unit: init?.levels.unit ?? '', min: init?.levels.min?.toString() ?? '', std: init?.levels.std?.toString() ?? '', adv: init?.levels.adv?.toString() ?? '' });
  const [err, setErr] = useState<string | null>(null);
  const isDraft = !o || o.data.status === 'draft';
  const n = (v: string) => (v.trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const levels: Levels = { binary: lv.binary, unit: lv.unit.trim() || null, min: lv.binary ? null : n(lv.min), std: lv.binary ? null : n(lv.std), adv: lv.binary ? null : n(lv.adv) };
  const preview = !cadenceError(cad) ? slotsInRange({ id: 'p', start: f.start, end: f.end || null, versions: [{ from: f.start, cadence: cad }], levels, countsMinimal: false, pauses: [], status: 'active', essential: true }, f.start > today ? f.start : today, addDays(f.start > today ? f.start : today, 20)).slice(0, 8) : [];
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value });

  async function save(activate: boolean) {
    setErr(null);
    if (!f.title.trim()) return setErr('Le titre est obligatoire.');
    const ce = isDraft ? cadenceError(cad) : null;
    if (ce) return setErr(ce);
    if (f.end && f.end < f.start) return setErr('La date de fin doit suivre la date de début.');
    const blockers = activate ? activationBlockers(f.title, levels, isDraft ? { from: f.start, cadence: cad } : init!.versions[0]) : [];
    if (blockers.length) return setErr(`Pour activer : ${blockers.join(' · ')}.`);
    const data: Data = {
      title: f.title.trim(), expectedResult: f.expectedResult.trim() || null, trigger: f.trigger.trim() || null, timeWindow: f.timeWindow.trim() || null,
      pillar: f.pillar || null, goalId: f.goalId || null, end: f.end || null, essential: f.essential, countsMinimal: f.countsMinimal, allowProtection: f.allowProtection,
      reminder: f.reminder.trim() || null, levels: levels as unknown as Data,
      ...(isDraft ? { start: f.start, versions: [{ from: f.start, cadence: cad }] as unknown as Data[] } : {}),
      ...(activate ? { status: 'active', activatedAt: today } : {}),
    };
    try {
      if (o) { await repo.updateWithHistory(o.id, data, activate ? 'Activée' : 'Modifiée'); onDone(o.id); }
      else onDone(await repo.create('routine', { ...data, status: activate ? 'active' : 'draft', pauses: [], history: [] }));
    } catch (x) { setErr(`Non enregistré : ${(x as Error).message}. Ta saisie est conservée.`); }
  }

  return (
    <aside className="byk-card byk-detail" aria-label={o ? 'Modifier la routine' : 'Nouvelle routine'}>
      <h2 className="byk-heading byk-heading--sm">{o ? 'Modifier la routine' : 'Nouvelle routine'}</h2>
      <label className="byk-field"><span>Titre (obligatoire)</span><input className="byk-input" value={f.title} onChange={set('title')} /></label>
      <label className="byk-field"><span>Résultat attendu</span><input className="byk-input" value={f.expectedResult} onChange={set('expectedResult')} /></label>
      {isDraft ? <CadenceFields c={cad} onChange={setCad} /> : <p className="byk-muted byk-small">Cadence actuelle : {cadenceText(init?.versions.at(-1)?.cadence)}. Pour la changer, utilise « Changer la règle » (effet futur uniquement).</p>}
      <div className="byk-row">
        <label className="byk-field byk-field--inline"><span>Début</span><input className="byk-input" type="date" value={f.start} onChange={set('start')} disabled={!isDraft} /></label>
        <label className="byk-field byk-field--inline"><span>Fin (incluse, facultative)</span><input className="byk-input" type="date" value={f.end} onChange={set('end')} /></label>
      </div>
      <fieldset className="byk-fieldset byk-fieldset--col"><legend>Règle d'accomplissement</legend>
        <label className="byk-radio"><input type="radio" name="bin" checked={lv.binary} onChange={() => setLv({ ...lv, binary: true })} /> Oui / non</label>
        <label className="byk-radio"><input type="radio" name="bin" checked={!lv.binary} onChange={() => setLv({ ...lv, binary: false })} /> Quantité ou durée avec niveaux</label>
      </fieldset>
      {!lv.binary && <div className="byk-row">
        <label className="byk-field byk-field--inline"><span>Unité</span><input className="byk-input" value={lv.unit} onChange={(e) => setLv({ ...lv, unit: e.target.value })} placeholder="min, pages…" /></label>
        <label className="byk-field byk-field--inline"><span>Minimum</span><input className="byk-input" inputMode="decimal" value={lv.min} onChange={(e) => setLv({ ...lv, min: e.target.value })} /></label>
        <label className="byk-field byk-field--inline"><span>Standard</span><input className="byk-input" inputMode="decimal" value={lv.std} onChange={(e) => setLv({ ...lv, std: e.target.value })} /></label>
        <label className="byk-field byk-field--inline"><span>Avancé</span><input className="byk-input" inputMode="decimal" value={lv.adv} onChange={(e) => setLv({ ...lv, adv: e.target.value })} /></label>
      </div>}
      {!lv.binary && <label className="byk-radio"><input type="checkbox" checked={f.countsMinimal} onChange={set('countsMinimal')} /> Le minimum compte dans ma série</label>}
      <label className="byk-radio"><input type="checkbox" checked={f.essential} onChange={set('essential')} /> Engagement essentiel (série générale, reprise)</label>
      <label className="byk-radio"><input type="checkbox" checked={f.allowProtection} onChange={set('allowProtection')} /> Autoriser les pauses exceptionnelles (protection)</label>
      <details className="byk-more"><summary>Plus de champs</summary>
        <label className="byk-field"><span>Déclencheur</span><input className="byk-input" value={f.trigger} onChange={set('trigger')} placeholder="Après le café…" /></label>
        <label className="byk-field"><span>Plage horaire</span><input className="byk-input" value={f.timeWindow} onChange={set('timeWindow')} placeholder="ex. 7 h – 8 h" /></label>
        <label className="byk-field"><span>Pilier</span><select className="byk-input" value={f.pillar} onChange={set('pillar')}><option value="">Non précisé</option>{PILLARS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
        <label className="byk-field"><span>Objectif lié</span><select className="byk-input" value={f.goalId} onChange={set('goalId')}><option value="">Aucun</option>{(goals ?? []).map((g) => <option key={g.id} value={g.id}>{String(g.data.title)}</option>)}</select></label>
        <label className="byk-field"><span>Rappel souhaité</span><input className="byk-input" type="time" value={f.reminder} onChange={set('reminder')} />
          <span className="byk-muted byk-small">Notification envoyée dans la demi-heure qui suit, si la routine est encore due et si les rappels sont activés (Réglages → Rappels). Heure non garantie.</span></label>
      </details>
      {preview.length > 0 && <p className="byk-small">Aperçu : {preview.map((s) => s.week ? `semaine du ${fmtDay(s.date)}` : fmtDay(s.date)).join(' · ')}…</p>}
      <p className="byk-error" role={err ? 'alert' : undefined}>{err}</p>
      <div className="byk-toolbar">
        {isDraft && <button className="byk-btn byk-btn--primary" onClick={() => void save(true)}>Activer la routine</button>}
        <button className={`byk-btn ${isDraft ? '' : 'byk-btn--primary'}`} onClick={() => void save(false)}>{isDraft ? 'Enregistrer le brouillon' : 'Enregistrer'}</button>
        <button className="byk-btn" onClick={() => onDone(o?.id ?? null)}>Annuler</button>
      </div>
    </aside>
  );
}

function RoutinePanel({ o, view, today, onClose }: { o: LocalObject; view: RoutineView | null; today: string; onClose: () => void }) {
  const { repo } = useApp();
  const [mode, setMode] = useState<'view' | 'edit' | 'rule'>('view');
  const [cad, setCad] = useState<Cadence>(toRule(o).versions.at(-1)?.cadence ?? { kind: 'daily' });
  const [from, setFrom] = useState(addDays(today, 1));
  const [err, setErr] = useState<string | null>(null);
  if (!o) return null;
  if (mode === 'edit') return <RoutineEditor o={o} onDone={() => setMode('view')} />;
  const rule = toRule(o);
  const d = o.data;
  const pause = async () => repo.updateWithHistory(o.id, { status: 'paused', pauses: [...rule.pauses, { from: today, to: null }] as unknown as Data[] }, 'Mise en pause');
  const resume = async () => repo.updateWithHistory(o.id, { status: 'active', pauses: rule.pauses.map((p) => (p.to == null ? { ...p, to: addDays(today, -1) } : p)) as unknown as Data[] }, 'Reprise');
  return (
    <aside className="byk-card byk-detail" aria-label="Routine">
      <div className="byk-toolbar byk-toolbar--between"><span className="byk-badge">{ROUTINE_STATUS[String(d.status)]}</span><button className="byk-btn" onClick={onClose} aria-label="Fermer"><Icon name="close" /></button></div>
      <h2 className="byk-title">{String(d.title)}</h2>
      <dl className="byk-dl">
        <dt>Cadence</dt><dd>{cadenceText(rule.versions.at(-1)?.cadence)}</dd>
        {rule.versions.length > 1 && (<><dt>Règles</dt><dd>{rule.versions.map((v) => `dès le ${fmtDay(v.from)} : ${cadenceText(v.cadence)}`).join(' ; ')}</dd></>)}
        <dt>Accomplissement</dt><dd>{rule.levels.binary ? 'Oui / non' : `min ${rule.levels.min ?? '—'} · std ${rule.levels.std ?? '—'} · avancé ${rule.levels.adv ?? '—'} ${rule.levels.unit ?? ''}`}</dd>
        <dt>Période</dt><dd>du {fmtDay(rule.start)}{rule.end ? ` au ${fmtDay(rule.end)}` : ''}</dd>
        {d.trigger ? (<><dt>Déclencheur</dt><dd>{String(d.trigger)}</dd></>) : null}
      </dl>
      {view && d.status !== 'draft' && (
        <section aria-label="Statistiques">
          <p><strong>Série : {view.streak.current}</strong>{view.streak.unconfirmed ? ' · non confirmée (données inconnues)' : ''} · record {view.streak.best}{view.streak.protections ? ` · ${view.streak.protections} protection(s)` : ''}</p>
          {view.rates.real == null ? <p className="byk-muted">Taux : non applicable (aucune occurrence échue).</p> : (
            <p className="byk-small">Réalisation réelle {view.rates.real} % · standard {view.rates.standard} % · inconnues {view.rates.unknownShare} % · sur données connues {view.rates.knownOnly ?? '—'} % ({view.rates.denominator} occurrence(s) échue(s))</p>
          )}
        </section>
      )}
      {d.status === 'draft' && <button className="byk-btn byk-btn--primary" onClick={() => setMode('edit')}>Compléter et activer</button>}
      <div className="byk-toolbar">
        <button className="byk-btn" onClick={() => setMode('edit')}>Modifier</button>
        {d.status === 'active' && <button className="byk-btn" onClick={() => setMode(mode === 'rule' ? 'view' : 'rule')}>Changer la règle</button>}
        {d.status === 'active' && <button className="byk-btn" onClick={() => void pause()}>Mettre en pause</button>}
        {d.status === 'paused' && <button className="byk-btn" onClick={() => void resume()}>Reprendre</button>}
        {['active', 'paused'].includes(String(d.status)) && <button className="byk-btn" onClick={() => void repo.updateWithHistory(o.id, { status: 'ended', end: (d.end as string) ?? today }, 'Terminée')}>Terminer</button>}
        {d.status !== 'archived' && <button className="byk-btn" onClick={() => void repo.updateWithHistory(o.id, { status: 'archived' }, 'Archivée')}>Archiver</button>}
      </div>
      {mode === 'rule' && (
        <form className="byk-card" noValidate onSubmit={(e) => { e.preventDefault(); const ce = cadenceError(cad) ?? canAddVersion(rule, from, today); if (ce) return setErr(ce);
          void repo.updateWithHistory(o.id, { versions: [...rule.versions, { from, cadence: cad }] as unknown as Data[] }, `Nouvelle règle à partir du ${from}`).then(() => { setMode('view'); setErr(null); }); }}>
          <CadenceFields c={cad} onChange={setCad} />
          <label className="byk-field"><span>Effective à partir du</span><input className="byk-input" type="date" min={addDays(today, 1)} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <p className="byk-muted byk-small">Les occurrences passées et celles d'aujourd'hui restent inchangées.</p>
          <p className="byk-error" role={err ? 'alert' : undefined}>{err}</p>
          <button className="byk-btn byk-btn--primary" type="submit">Appliquer la nouvelle règle</button>
        </form>
      )}
      <LinksPanel obj={o} defaultKind="CONTRIBUE_A" />
      <details className="byk-more"><summary>Historique</summary><History data={d} /></details>
    </aside>
  );
}

export { RoutineEditor };
export type { SlotState, Slot };

/** Heure de rappel normalisée pour un champ time (« 7 h 30 » → 07:30). */
function hhmm(v: unknown): string {
  const m = parseTime(v);
  return m == null ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
