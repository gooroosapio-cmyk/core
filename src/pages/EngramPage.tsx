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
import { STATE_LABEL, type SlotState } from '../domain/rhythm';

interface Ev { at: string; date: string; kind: string; label: string; href: string | null; pillar: string | null; id: string }
const KINDS: Record<string, string> = { session: 'Session', action: 'Action terminée', decision: 'Décision', thought: 'Pensée', measure: 'Mesure', occurrence: 'Occurrence', proof: 'Preuve', review_log: 'Rappel', journal: 'Bilan / séance / finance', milestone: 'Jalon' };

/** Événements datés passés, dérivés des objets (aucune copie) ; aucune occurrence future. */
export function toEvents(objs: LocalObject[], today: string): Ev[] {
  const by = new Map(objs.map((o) => [o.id, o]));
  const out: Ev[] = [];
  const push = (o: LocalObject, at: string, kind: string, label: string, href?: string | null) => { const date = at.slice(0, 10); if (date <= today) out.push({ at, date, kind, label, href: href === undefined ? hrefOf(o) : href, pillar: (o.data.pillar as string) ?? null, id: o.id }); };
  for (const o of objs) {
    if (o.data.trashedAt) continue;
    const d = o.data;
    switch (o.type) {
      case 'session': if (d.state !== 'running' && d.state !== 'paused') push(o, String(d.effectiveDate ?? d.startedAt ?? o.createdAt), 'session', `${Math.round(Number(d.effectiveSec ?? 0) / 60)} min · ${String(d.label ?? (by.get(String(d.actionId)) ? titleOf(by.get(String(d.actionId))!) : 'session'))}${d.outcome ? ` · ${String(d.outcome)}` : ''}`, d.actionId ? `/actions?id=${String(d.actionId)}` : null); break;
      case 'action': if (d.completedAt) push(o, String(d.completedAt), 'action', titleOf(o)); break;
      case 'decision': if (d.decidedAt) push(o, String(d.decidedAt), 'decision', `Consignée : ${titleOf(o)}`); break;
      case 'thought': push(o, o.createdAt, 'thought', titleOf(o)); break;
      case 'proof': push(o, String(d.date ?? o.createdAt), 'proof', `${String(d.description ?? 'Preuve')}${d.status === 'rejected' ? ' (rejetée)' : ' (déclarée)'}`); break;
      case 'review_log': { const c = by.get(String(d.conceptId)); push(o, String(d.date), 'review_log', `${c ? titleOf(c) : 'Concept'} · ${String(d.result)}`, c ? hrefOf(c) : null); break; }
      case 'measure': push(o, String(d.date), 'measure', `${String(d.code ?? 'Mesure')} : ${String(d.value)} ${String(d.unit ?? '')}`, d.goalId ? `/horizon?sel=goal:${String(d.goalId)}` : d.variableId ? `/prisme?v=${String(d.variableId)}` : null); break;
      case 'occurrence': { const r = by.get(String(d.routineId)); if (d.status) push(o, String(d.date), 'occurrence', `${r ? titleOf(r) : 'Routine'} · ${d.event ? 'séance' : STATE_LABEL[d.status as SlotState] ?? String(d.status)}`, `/pulse?onglet=routines&r=${String(d.routineId)}`); break; }
      case 'journal': push(o, String(d.date ?? d.from ?? (d.month ? `${String(d.month)}-01` : o.createdAt)), 'journal', ({ daily: 'Bilan du jour', weekly: 'Bilan de la semaine', monthly: 'Bilan du mois', recovery: 'Point de reprise', workout: `Séance ${String(d.type ?? '')}`, finance_month: `Finance ${String(d.month)} (${d.status === 'forecast' ? 'prévision' : 'réel'})` } as Record<string, string>)[String(d.kind)] ?? 'Journal',
        d.kind === 'daily' ? '/bilan' : d.kind === 'workout' ? '/prisme?onglet=body' : d.kind === 'finance_month' ? '/prisme?onglet=finance' : d.kind === 'weekly' || d.kind === 'monthly' ? '/prisme?onglet=bilans' : null); break;
      case 'milestone': if (d.doneAt) push(o, String(d.doneAt), 'milestone', `Jalon validé : ${titleOf(o)}`); break;
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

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
    const types: ObjectType[] = ['session', 'action', 'decision', 'thought', 'proof', 'review_log', 'measure', 'occurrence', 'journal', 'milestone', 'routine', 'knowledge'];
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
