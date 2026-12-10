import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useToday } from '../core/hooks';
import { FUNCTIONS, ORGANS } from '../core/labels';
import type { LocalObject, ObjectType } from '../core/types';
import { hrefOf, titleOf } from '../core/links';
import { addDays, fmtDay } from '../domain/dates';
import { PILLARS } from '../domain/pillars';
import { KINDS, toEvents, type Ev } from '../core/engram';

/** ENGRAM — mémoire personnelle : chronologie et portes d'accès (recherche, bibliothèque, relations, profil). */
export function EngramPage() {
  const { repo } = useApp();
  const today = useToday();
  const [p, setP] = useSearchParams();
  const day = p.get('jour');
  const [kind, setKind] = useState('');
  const [pillar, setPillar] = useState('');
  const [days, setDays] = useState(7);
  const events = useLiveQuery(async () => {
    const types: ObjectType[] = ['session', 'action', 'decision', 'thought', 'proof', 'review_log', 'measure', 'occurrence', 'journal', 'milestone', 'routine', 'knowledge', 'cycle'];
    const all = (await Promise.all(types.map((t) => repo.list(t)))).flat();
    return toEvents(all, today);
  }, [repo, today]);
  if (!events) return <p className="byk-muted">Chargement…</p>;
  const from = day ?? addDays(today, -(days - 1));
  const to = day ?? today;
  const list = events.filter((e) => e.date >= from && e.date <= to && (!kind || e.kind === kind) && (!pillar || e.pillar === pillar));
  const grouped = list.reduce<Record<string, Ev[]>>((m, e) => { (m[e.date] ??= []).push(e); return m; }, {});
  return (
    <div className="byk-stack">
      <header>
        <h1 className="byk-heading">{FUNCTIONS.memory.name}</h1>
        <p className="byk-muted">{FUNCTIONS.memory.tagline} · chronologie de ce qui s'est réellement passé ; une modification d'objet se reflète ici sans double saisie.</p>
        <div className="byk-toolbar">
          <Link className="byk-btn" to="/scan">{FUNCTIONS.search.name}</Link>
          <Link className="byk-btn" to="/cortex">Bibliothèque {ORGANS.atlas.name}</Link>
          <Link className="byk-btn" to="/forge">Collections {ORGANS.ideas.name}</Link>
          <Link className="byk-btn" to="/codex">{FUNCTIONS.profile.name}</Link>
          <Link className="byk-btn" to="/prisme">Comparaisons {ORGANS.evolution.name}</Link>
        </div>
      </header>
      <div className="byk-row">
        {day ? <p>Journée du <strong>{fmtDay(day)}</strong> · <button className="byk-btn byk-btn--sm" onClick={() => setP({})}>Voir la période</button></p> : (
          <label className="byk-field byk-field--inline"><span>Période</span><select className="byk-input" value={days} onChange={(e) => setDays(Number(e.target.value))}>{[1, 7, 30, 90, 365].map((d) => <option key={d} value={d}>{d === 1 ? 'Aujourd’hui' : `${d} jours`}</option>)}</select></label>
        )}
        <label className="byk-field byk-field--inline"><span>Type</span><select className="byk-input" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Tous</option>{Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="byk-field byk-field--inline"><span>Pilier</span><select className="byk-input" value={pillar} onChange={(e) => setPillar(e.target.value)}><option value="">Tous</option>{PILLARS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
        <label className="byk-field byk-field--inline"><span>Aller au jour</span><input className="byk-input" type="date" max={today} value={day ?? ''} onChange={(e) => setP(e.target.value ? { jour: e.target.value } : {})} /></label>
      </div>
      {list.length === 0 ? <div className="byk-card"><p>Aucun événement sur cette période{kind || pillar ? ' avec ces filtres' : ''}.</p></div> : Object.entries(grouped).map(([d, evs]) => (
        <section key={d} className="byk-card" aria-label={fmtDay(d)}>
          <h2 className="byk-sub"><button className="byk-btn byk-btn--ghost" onClick={() => setP({ jour: d })}>{fmtDay(d)}</button> <span className="byk-muted byk-small">{evs.length} événement(s)</span></h2>
          <ul className="byk-timeline">{evs.map((e) => (
            <li key={`${e.kind}-${e.id}`}><span className="byk-muted byk-small">{e.at.length > 10 ? e.at.slice(11, 16) : '—'} · {KINDS[e.kind]}</span><br />{e.href ? <Link to={e.href}>{e.label}</Link> : e.label}</li>))}</ul>
        </section>
      ))}
    </div>
  );
}
