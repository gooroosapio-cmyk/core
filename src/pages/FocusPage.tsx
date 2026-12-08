import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { position as cyclePosition } from '../domain/cycle';
import { useActions, useActiveSession, useNatural, useObjects, usePulse, useToday } from '../core/hooks';
import { recordOccurrence } from '../core/pulse';
import { decisionsDue } from '../core/forge';
import { STATE_LABEL } from '../domain/rhythm';
import { FUNCTIONS, ORGANS } from '../core/labels';
import { startSession } from '../core/sessions';
import { STATUS_LABEL, isOpen, type Action } from '../domain/action';
import { addDays, fmtDay } from '../domain/dates';
import { buildMission, rankCandidates, sessionOptions, type Ranked } from '../domain/priority';
import { fmtToday } from '../ui/format';
import { useCortex } from '../core/useCortex';
import { Icon } from '../ui/Icon';

const AVAIL = [10, 25, 45, 90] as const;

/** FOCUS — perspectives Action (que faire maintenant) et Orbite (vue des 7 prochains jours). */
export function FocusPage() {
  const [params, setParams] = useSearchParams();
  const orbit = params.get('vue') === 'orbite';
  const profile = useNatural('setting', 'profile');
  return (
    <div className="byk-stack">
      <header>
        <p className="byk-muted byk-cap">{fmtToday()}</p>
        <CycleLine />
        <h1 className="byk-heading">{ORGANS.pilot.name}{profile?.data.name ? ` · ${String(profile.data.name)}` : ''}</h1>
        <div className="byk-tabs" role="group" aria-label="Perspective">
          <button className="byk-btn" aria-pressed={!orbit} onClick={() => setParams({})}>{FUNCTIONS.act.name}</button>
          <button className="byk-btn" aria-pressed={orbit} onClick={() => setParams({ vue: 'orbite' })}>{FUNCTIONS.orbit.name}</button>
        </div>
      </header>
      {profile === null && <Welcome />}
      {orbit ? <OrbitView /> : <ActView />}
    </div>
  );
}

/** Cycle en cours (§5.1 : « présenter la date et le cycle »). Rien si aucun cycle actif. */
function CycleLine() {
  const cycles = useObjects('cycle');
  const today = useToday();
  const active = (cycles ?? []).filter((c) => c.data.status === 'active').sort((a, b) => Number(Boolean(b.data.main)) - Number(Boolean(a.data.main)));
  if (!active.length) return null;
  const c = active[0];
  const pos = cyclePosition(c.data, today);
  return (
    <p className="byk-small"><Link to={`/cycle?id=${c.id}`}>{String(c.data.title)}</Link>
      {pos.state === 'running' ? ` · jour ${pos.day}/${pos.length} · ${pos.phase?.name ?? ''}` : pos.state === 'over' ? ' · période terminée, bilan à faire' : ` · commence le ${fmtDay(String(c.data.start))}`}
      {active.length > 1 ? ` · ${active.length} cycles actifs` : ''}</p>
  );
}

/** S01 — premier démarrage : rien n'est pré-rempli, le prénom est facultatif. */
function Welcome() {
  const { repo } = useApp();
  const [name, setName] = useState('');
  const save = (n: string | null) => void repo.upsertNatural('setting', 'profile', { name: n, onboardedAt: new Date().toISOString() });
  return (
    <form className="byk-card byk-card--accent" onSubmit={(e) => { e.preventDefault(); save(name.trim() || null); }}>
      <h2 className="byk-heading byk-heading--sm">Bienvenue</h2>
      <p>BYAKUGAN démarre vide : aucune donnée personnelle n'est inventée. Commence par capturer une pensée ({FUNCTIONS.capture.name}) ou créer ta première action.</p>
      <label className="byk-field"><span>Comment t'appeler ? (facultatif)</span><input className="byk-input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" /></label>
      <div className="byk-toolbar">
        <button className="byk-btn byk-btn--primary" type="submit">Commencer</button>
        <button className="byk-btn byk-btn--ghost" type="button" onClick={() => save(null)}>Passer</button>
      </div>
    </form>
  );
}

function ActView() {
  const { repo } = useApp();
  const nav = useNavigate();
  const today = useToday();
  const actions = useActions();
  const missionObj = useNatural('mission', `day:${today}`);
  const active = useActiveSession();
  const inbox = useLiveQuery(() => repo.list('thought').then((l) => l.filter((t) => t.data.status === 'inbox')), [repo]);
  const [choosing, setChoosing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (actions === undefined || missionObj === undefined) return <p className="byk-muted">Chargement…</p>;
  const availability = typeof missionObj?.data.availabilityMin === 'number' ? (missionObj.data.availabilityMin as number) : null;
  const { ranked, excluded } = rankCandidates({ actions, today, availabilityMin: availability });
  const sel = missionObj ? {
    primaryId: (missionObj.data.primaryId as string) ?? null,
    secondaryIds: Array.isArray(missionObj.data.secondaryIds) ? (missionObj.data.secondaryIds as string[]) : [],
    pinned: missionObj.data.pinned === true,
  } : null;
  const mission = buildMission(ranked, sel);
  const setMission = (patch: Record<string, unknown>) => void repo.upsertNatural('mission', `day:${today}`, { date: today, ...patch } as never);
  const pin = (id: string) => { setMission({ primaryId: id, pinned: true }); setChoosing(false); };

  async function go(a: Action, minutes: number) {
    setErr(null);
    try { await startSession(repo, { actionId: a.id, label: a.title, plannedMin: minutes }); nav('/plongee'); } catch (x) { setErr((x as Error).message); }
  }

  const upcoming = actions.filter((a) => isOpen(a) && a.dueDate && a.dueDate <= addDays(today, 7)).sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1));

  return (
    <>
      {active && (
        <Link to="/plongee" className="byk-card byk-card--accent byk-item byk-item--row">
          <Icon name="timer" /> <span><strong>{FUNCTIONS.session.name} {active.data.state === 'paused' ? 'en pause' : 'en cours'}</strong> · {String(active.data.label)}</span>
        </Link>
      )}
      <section className="byk-card" aria-labelledby="dispo">
        <h2 id="dispo" className="byk-sub">Disponibilité maintenant</h2>
        <div className="byk-chips" role="group" aria-label="Disponibilité">
          {AVAIL.map((m) => <button key={m} className="byk-chip" aria-pressed={availability === m} onClick={() => setMission({ availabilityMin: m })}>{m} min</button>)}
          <button className="byk-chip" aria-pressed={availability === null} onClick={() => setMission({ availabilityMin: null })}>Non précisée</button>
        </div>
      </section>

      <div className="byk-grid">
        <section className="byk-card byk-card--accent" aria-labelledby="mission">
          <div className="byk-toolbar byk-toolbar--between">
            <h2 id="mission" className="byk-heading byk-heading--sm">Mission</h2>
            {mission.pinned && <span className="byk-muted byk-small"><Icon name="pin" size={16} /> Épinglée</span>}
          </div>
          {mission.stalePin && <p className="byk-warning">La mission épinglée n'est plus disponible (terminée, bloquée ou supprimée).{mission.primary ? ' Une nouvelle proposition est affichée.' : ''}</p>}
          {mission.tradeoff && <p className="byk-warning" role="status">{mission.tradeoff}</p>}
          {!mission.primary ? (
            <div>
              <p>Aucune action ouverte et disponible.</p>
              <Link className="byk-btn byk-btn--primary" to="/actions?nouvelle=1"><Icon name="plus" /> Créer une action</Link>
            </div>
          ) : (
            <>
              <MissionItem r={mission.primary} main />
              <div className="byk-toolbar">
                {sessionOptions(mission.primary.action, availability).map((m) => (
                  <button key={m} className="byk-btn byk-btn--primary" disabled={Boolean(active)} onClick={() => void go(mission.primary!.action, m)}><Icon name="play" /> {m} min</button>
                ))}
                {sessionOptions(mission.primary.action, availability).length === 0 && <span className="byk-muted byk-small">Aucune durée compatible avec la disponibilité et la durée minimale.</span>}
              </div>
              <div className="byk-toolbar">
                {mission.pinned
                  ? <button className="byk-btn byk-btn--ghost" onClick={() => setMission({ pinned: false })}>Désépingler</button>
                  : <button className="byk-btn byk-btn--ghost" onClick={() => pin(mission.primary!.action.id)}><Icon name="pin" /> Épingler</button>}
                <button className="byk-btn byk-btn--ghost" onClick={() => setChoosing((v) => !v)} aria-expanded={choosing}>Choisir une autre</button>
              </div>
              {err && <p className="byk-error" role="alert">{err}</p>}
              {choosing && (
                <ul className="byk-cards">{ranked.filter((r) => r !== mission.primary).map((r) => (
                  <li key={r.action.id}><button className="byk-card byk-item" onClick={() => pin(r.action.id)}><MissionItem r={r} /></button></li>
                ))}</ul>
              )}
              {mission.secondaries.length > 0 && (
                <>
                  <h3 className="byk-sub">Secondaires</h3>
                  <ul className="byk-cards">{mission.secondaries.map((r) => <li key={r.action.id}><Link className="byk-card byk-item" to={`/actions?id=${r.action.id}`}><MissionItem r={r} /></Link></li>)}</ul>
                </>
              )}
            </>
          )}
        </section>

        <div className="byk-stack">
          <section className="byk-card" aria-labelledby="ech">
            <h2 id="ech" className="byk-sub">Échéances (7 jours)</h2>
            {upcoming.length === 0 ? <p className="byk-muted">Aucune échéance renseignée.</p> : (
              <ul className="byk-list">{upcoming.map((a) => (
                <li key={a.id}><Link to={`/actions?id=${a.id}`}>{a.title}</Link> · <span className={a.dueDate! < today ? 'byk-error' : 'byk-muted'}>{a.dueDate! < today ? 'en retard · ' : ''}{fmtDay(a.dueDate!)}{a.dueIsHard ? ' · réelle' : ''}</span></li>
              ))}</ul>
            )}
          </section>
          {excluded.length > 0 && (
            <details className="byk-card">
              <summary>{excluded.length} action(s) non proposée(s)</summary>
              <ul className="byk-list">{excluded.map((e) => <li key={e.action.id}><Link to={`/actions?id=${e.action.id}`}>{e.action.title}</Link> · <span className="byk-muted">{e.reason}</span></li>)}</ul>
            </details>
          )}
          <section className="byk-card" aria-labelledby="sas">
            <h2 id="sas" className="byk-sub">{FUNCTIONS.inbox.name}</h2>
            {inbox === undefined ? <p className="byk-muted">Chargement…</p> : <p><strong>{inbox.length}</strong> pensée{inbox.length > 1 ? 's' : ''} à trier. <Link to="/sas">Trier</Link></p>}
          </section>
          <RoutinesCard today={today} />
          <ReviewsCard today={today} />
          <DecisionsCard today={today} />
          <section className="byk-card" aria-labelledby="later">
            <h2 id="later" className="byk-sub">Raccourcis</h2>
            <div className="byk-toolbar"><Link className="byk-btn" to="/actions">Toutes les actions</Link><Link className="byk-btn" to="/bilan">Bilan du jour</Link><Link className="byk-btn" to="/pulse">Semaine {ORGANS.rhythm.name}</Link></div>
          </section>
        </div>
      </div>
    </>
  );
}

/** Routines du jour (PULSE) : validation rapide des routines oui/non ; rien n'est validé automatiquement. */
function RoutinesCard({ today }: { today: string }) {
  const { repo } = useApp();
  const data = usePulse(today, today);
  if (!data) return null;
  const items = data.views.filter((v) => v.o.data.status === 'active').flatMap((v) => v.slots.filter((s) => s.slot.date === today || (s.slot.week && s.slot.date <= today && s.slot.end >= today)).map((s) => ({ v, s })));
  return (
    <section className="byk-card" aria-labelledby="rout">
      <h2 id="rout" className="byk-sub">Routines du jour</h2>
      {data.dropout >= 2 && <p className="byk-warning">{data.dropout} jours sans engagement essentiel renseigné. <Link to="/pulse">Faire le point en douceur</Link></p>}
      {items.length === 0 ? <p className="byk-muted">Aucune routine prévue aujourd'hui. <Link to="/pulse">{ORGANS.rhythm.name}</Link></p> : (
        <ul className="byk-list">{items.map(({ v, s }) => (
          <li key={s.slot.key + v.o.id} className="byk-row byk-row--center">
            <Link to={`/pulse?occ=${encodeURIComponent(`${v.o.id}|${s.slot.key}`)}`}>{String(v.o.data.title)}{s.slot.slot > 1 ? ` (${s.slot.slot})` : ''}</Link>
            <span className="byk-muted byk-small">{s.slot.week ? 'cette semaine' : ''} {STATE_LABEL[s.state]}</span>
            {s.state === 'due' && !s.slot.week && v.rule.levels.binary && <button className="byk-btn byk-btn--sm" onClick={() => void recordOccurrence(repo, v.o, s.slot, { status: 'done', quantity: 1 })}>Fait</button>}
          </li>))}</ul>
      )}
    </section>
  );
}

function DecisionsCard({ today }: { today: string }) {
  const decisions = useObjects('decision');
  const due = decisions ? decisionsDue(decisions, today) : [];
  if (due.length === 0) return null;
  return (
    <section className="byk-card" aria-labelledby="dec">
      <h2 id="dec" className="byk-sub">Décisions à réexaminer</h2>
      <ul className="byk-list">{due.map((d) => <li key={d.id}><Link to={`/forge?onglet=decisions&d=${d.id}`}>{String(d.data.title)}</Link></li>)}</ul>
    </section>
  );
}

/** Révisions CORTEX dues : affichées dans FOCUS sans jamais être validées automatiquement. */
function ReviewsCard({ today }: { today: string }) {
  const data = useCortex(today);
  if (!data) return null;
  const n = data.queue.length;
  return (
    <section className="byk-card" aria-labelledby="rev">
      <h2 id="rev" className="byk-sub">Révisions {ORGANS.atlas.name}</h2>
      {n === 0 ? <p className="byk-muted">Aucune révision due.</p> : (
        <><p><strong>{n}</strong> révision{n > 1 ? 's' : ''} due{n > 1 ? 's' : ''}{data.queue.some((v) => v.sched?.consolidationDue && v.sched.consolidationDue <= today) ? ', dont des consolidations' : ''}.</p>
          <Link className="byk-btn byk-btn--primary" to="/cortex/rappel">Commencer le rappel</Link></>
      )}
    </section>
  );
}

function MissionItem({ r, main = false }: { r: Ranked; main?: boolean }) {
  const a = r.action;
  return (
    <div className="byk-mission">
      {main ? <h3 className="byk-title"><Link to={`/actions?id=${a.id}`}>{a.title}</Link></h3> : <strong>{a.title}</strong>}
      <p className="byk-muted byk-small">{STATUS_LABEL[a.status]}{r.reasons.length ? ` · ${r.reasons.join(' · ')}` : ' · aucun critère renseigné'}</p>
      {main && a.nextStep && <p>Prochaine étape : {a.nextStep}</p>}
    </div>
  );
}

/** Orbite — agenda des 7 prochains jours (échéances et dates planifiées) et activité du jour. */
function OrbitView() {
  const { repo } = useApp();
  const today = useToday();
  const actions = useActions();
  const sessions = useLiveQuery(() => repo.list('session'), [repo]);
  if (!actions || !sessions) return <p className="byk-muted">Chargement…</p>;
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const open = actions.filter((a) => !a.trashed && a.status !== 'done' && a.status !== 'cancelled');
  const overdue = open.filter((a) => a.dueDate && a.dueDate < today);
  const unscheduled = open.filter((a) => !a.dueDate && !a.plannedDate).length;
  const todaySec = sessions.filter((s) => (s.data.effectiveDate ?? String(s.data.startedAt ?? '').slice(0, 10)) === today)
    .reduce((n, s) => n + (typeof s.data.effectiveSec === 'number' ? (s.data.effectiveSec as number) : 0), 0);
  return (
    <>
      <section className="byk-card">
        <p>Sessions terminées aujourd'hui : <strong>{Math.round(todaySec / 60)} min</strong>. Actions ouvertes sans date : <strong>{unscheduled}</strong>.</p>
        {overdue.length > 0 && <p className="byk-warning">En retard : {overdue.map((a) => a.title).join(' · ')}</p>}
      </section>
      <ol className="byk-agenda">
        {days.map((d) => {
          const items = open.filter((a) => a.dueDate === d || a.plannedDate === d);
          return (
            <li key={d} className="byk-card">
              <h2 className="byk-sub">{d === today ? "Aujourd'hui" : fmtDay(d)}</h2>
              {items.length === 0 ? <p className="byk-muted byk-small">—</p> : (
                <ul className="byk-list">{items.map((a) => (
                  <li key={a.id}><Link to={`/actions?id=${a.id}`}>{a.title}</Link> <span className="byk-muted byk-small">{a.dueDate === d ? (a.dueIsHard ? 'échéance réelle' : 'échéance') : 'planifiée'}</span></li>
                ))}</ul>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
