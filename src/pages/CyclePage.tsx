import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useNatural, useObjects, usePrismeCtx, useToday } from '../core/hooks';
import { ORGANS } from '../core/labels';
import type { Data, LocalObject } from '../core/types';
import {
  activateCycle, closeCycle, createCycle, cycleWindow, editCycle, goalSnapshots, reviewKey, saveCycleReview, setGoalCycle, type GoalSnapshot,
} from '../core/cycle';
import { CYCLE_GOAL_DECISIONS, CYCLE_STATUS_LABEL, activationErrors, phaseErrors, phasesOf, position, type CycleStatus, type Phase } from '../domain/cycle';
import { fmtDay } from '../domain/dates';
import { periodFacts } from '../core/prisme';
import { History } from '../ui/LinksPanel';
import { Icon } from '../ui/Icon';

const ORDER: Record<string, number> = { active: 0, draft: 1, closed: 2, abandoned: 3 };
const statusLabel = (s: unknown) => CYCLE_STATUS_LABEL[s as CycleStatus] ?? String(s ?? '');

/** Cycles personnels (§3.3, O40, VIS-08) — date de départ choisie, phases modifiables, objectifs associés, bilan. */
export function CyclePage() {
  const [p, setP] = useSearchParams();
  const cycles = useObjects('cycle');
  const today = useToday();
  if (!cycles) return <p className="byk-muted">Chargement…</p>;
  const sel = cycles.find((c) => c.id === p.get('id')) ?? null;
  const sorted = [...cycles].sort((a, b) => (ORDER[String(a.data.status)] ?? 9) - (ORDER[String(b.data.status)] ?? 9) || String(b.data.start ?? '').localeCompare(String(a.data.start ?? '')));
  const actives = cycles.filter((c) => c.data.status === 'active');
  return (
    <div className="byk-stack">
      <header>
        <p className="byk-crumb"><Link to="/horizon">{ORGANS.vision.name}</Link> › Cycles</p>
        <h1 className="byk-heading">Cycles de 90 jours</h1>
        <p className="byk-muted">Une date de départ que tu choisis, des phases indicatives et modifiables. Une phase ne bloque rien et ne présume aucun progrès : le progrès réel se constate au bilan.</p>
        {actives.length > 1 && <p className="byk-warning" role="status">{actives.length} cycles actifs. Un seul cycle principal actif est recommandé.</p>}
      </header>
      {sel ? <CycleDetail key={sel.id} c={sel} today={today} onBack={() => setP({})} /> : (
        <>
          <NewCycle onCreated={(id) => setP({ id })} />
          {sorted.length === 0 ? <p className="byk-muted">Aucun cycle. Un cycle est facultatif : tu peux utiliser HORIZON sans cycle.</p> : (
            <ul className="byk-cards">
              {sorted.map((c) => {
                const pos = position(c.data, today);
                return (
                  <li key={c.id}><button className="byk-card byk-item" onClick={() => setP({ id: c.id })}>
                    <strong>{String(c.data.title)}</strong> <span className="byk-badge">{statusLabel(c.data.status)}</span>
                    <span className="byk-muted byk-small"><br />{c.data.start ? `${fmtDay(String(c.data.start))} → ${fmtDay(String(c.data.end))}` : 'Date de départ à choisir'}
                      {c.data.status === 'active' && pos.state === 'running' ? ` · jour ${pos.day}/${pos.length} · ${pos.phase?.name ?? ''}` : ''}
                      {c.data.status === 'active' && pos.state === 'not_started' ? ' · commence plus tard' : ''}
                      {c.data.status === 'active' && pos.state === 'over' ? ' · période terminée : bilan à faire' : ''}</span>
                  </button></li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function NewCycle({ onCreated }: { onCreated: (id: string) => void }) {
  const { repo } = useApp();
  const [v, setV] = useState({ title: '', intention: '', start: '' });
  const [err, setErr] = useState<string | null>(null);
  return (
    <form className="byk-card byk-stack" noValidate onSubmit={(e) => { e.preventDefault(); setErr(null);
      createCycle(repo, v).then(onCreated, (x: Error) => setErr(x.message)); }}>
      <h2 className="byk-sub">Nouveau cycle</h2>
      <label className="byk-field"><span>Nom</span><input className="byk-input" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder="ex. Cycle 1" /></label>
      <label className="byk-field"><span>Intention (facultative pour un brouillon)</span><textarea className="byk-input" rows={2} value={v.intention} onChange={(e) => setV({ ...v, intention: e.target.value })} /></label>
      <label className="byk-field"><span>Date de départ (à choisir, facultative pour un brouillon)</span><input className="byk-input" type="date" value={v.start} onChange={(e) => setV({ ...v, start: e.target.value })} /></label>
      <p className="byk-error" role={err ? 'alert' : undefined}>{err}</p>
      <div className="byk-toolbar"><button className="byk-btn byk-btn--primary" type="submit"><Icon name="plus" /> Créer en brouillon</button></div>
    </form>
  );
}

function CycleDetail({ c, today, onBack }: { c: LocalObject; today: string; onBack: () => void }) {
  const { repo } = useApp();
  const goals = useObjects('goal');
  const [mode, setMode] = useState<'view' | 'edit' | 'close'>('view');
  const [msg, setMsg] = useState<string | null>(null);
  const [keepOther, setKeepOther] = useState(false);
  const [pick, setPick] = useState('');
  const pos = position(c.data, today);
  const status = String(c.data.status);
  const errs = activationErrors(c.data);
  if (!goals) return <p className="byk-muted">Chargement…</p>;
  const mine = goals.filter((g) => g.data.cycleId === c.id);
  const free = goals.filter((g) => !g.data.cycleId && !['achieved', 'abandoned', 'archived'].includes(String(g.data.status)));
  const run = (f: () => Promise<unknown>, ok: string) => { setMsg(null); f().then(() => setMsg(`${ok} · enregistré localement`), (x: Error) => setMsg(x.message)); };

  if (mode === 'edit') return <CycleEditor c={c} onClose={() => setMode('view')} />;
  if (mode === 'close') return <CloseForm c={c} today={today} onClose={() => setMode('view')} />;
  return (
    <>
      <section className="byk-card byk-stack" aria-label="Cycle">
        <div className="byk-toolbar byk-toolbar--between">
          <span className="byk-badge">Cycle · {statusLabel(status)}{c.data.main ? ' · principal' : ''}</span>
          <button className="byk-btn" onClick={onBack} aria-label="Retour à la liste"><Icon name="close" /></button>
        </div>
        <h2 className="byk-title">{String(c.data.title)}</h2>
        <dl className="byk-dl">
          <dt>Intention</dt><dd>{c.data.intention ? String(c.data.intention) : <span className="byk-muted">À écrire</span>}</dd>
          <dt>Période</dt><dd>{c.data.start ? `${fmtDay(String(c.data.start))} → ${fmtDay(String(c.data.end))}` : <span className="byk-muted">Date de départ à choisir</span>}</dd>
          <dt>Position</dt><dd>{pos.state === 'running' ? `Jour ${pos.day} sur ${pos.length} · ${pos.remaining} jour(s) restant(s)` : pos.state === 'over' ? 'Période terminée' : c.data.start ? 'Pas encore commencé' : '—'}</dd>
        </dl>
        <ol className="byk-list" aria-label="Phases">
          {phasesOf(c.data).map((ph, i) => (
            <li key={i} aria-current={i === pos.phaseIndex ? 'step' : undefined}>
              {i === pos.phaseIndex ? <strong>{ph.name} (en cours)</strong> : ph.name} · <span className="byk-muted">J{ph.fromDay}–J{ph.toDay}</span>{ph.focus ? ` · ${ph.focus}` : ''}
            </li>
          ))}
        </ol>
        <div className="byk-toolbar">
          {(status === 'draft' || status === 'active') && <button className="byk-btn" onClick={() => setMode('edit')}>Modifier</button>}
          {status === 'draft' && <button className="byk-btn byk-btn--primary" disabled={errs.length > 0} onClick={() => run(() => activateCycle(repo, c, { keepOtherActive: keepOther, today }), 'Cycle démarré')}>Démarrer le cycle</button>}
          {status === 'active' && <button className="byk-btn" onClick={() => setMode('close')}>Clôturer ou abandonner</button>}
        </div>
        {status === 'draft' && errs.length > 0 && <ul className="byk-small byk-muted">{errs.map((e) => <li key={e}>{e}</li>)}</ul>}
        {status === 'draft' && <label className="byk-radio"><input type="checkbox" checked={keepOther} onChange={(e) => setKeepOther(e.target.checked)} /> Si un autre cycle est actif, je garde les deux</label>}
        {msg && <p className="byk-small" role="status">{msg}</p>}
      </section>

      <section className="byk-card byk-stack" aria-label="Objectifs du cycle">
        <h2 className="byk-sub">Objectifs du cycle</h2>
        {mine.length === 0 ? <p className="byk-muted">Aucun objectif associé.</p> : (
          <ul className="byk-list">{mine.map((g) => (
            <li key={g.id} className="byk-row byk-row--center"><Link to={`/horizon?sel=goal:${g.id}`}>{String(g.data.title)}</Link>
              {status !== 'closed' && status !== 'abandoned' && <button className="byk-btn byk-btn--sm" onClick={() => run(() => setGoalCycle(repo, g, null), 'Objectif détaché')}>Détacher</button>}</li>
          ))}</ul>
        )}
        {(status === 'draft' || status === 'active') && free.length > 0 && (
          <div className="byk-row byk-row--center">
            <label className="byk-field"><span>Associer un objectif</span>
              <select className="byk-input" value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">Choisir…</option>
                {free.map((g) => <option key={g.id} value={g.id}>{String(g.data.title)}</option>)}
              </select></label>
            <button className="byk-btn" disabled={!pick} onClick={() => { const g = free.find((x) => x.id === pick); if (g) run(() => setGoalCycle(repo, g, c.id).then(() => setPick('')), 'Objectif associé'); }}>Associer</button>
          </div>
        )}
        <p className="byk-muted byk-small">Un objectif appartient à un cycle au plus. L'associer ne change ni sa cible ni son échéance.</p>
      </section>

      {status !== 'draft' && <CycleReview c={c} goals={goals} today={today} />}
      <History data={c.data} />
    </>
  );
}

function CycleEditor({ c, onClose }: { c: LocalObject; onClose: () => void }) {
  const { repo } = useApp();
  const length = Number(c.data.length) || 90;
  const [v, setV] = useState({ title: String(c.data.title ?? ''), intention: String(c.data.intention ?? ''), start: String(c.data.start ?? '') });
  const [phases, setPhases] = useState<Phase[]>(() => phasesOf(c.data).map((x) => ({ ...x, focus: x.focus ?? '' })));
  const [err, setErr] = useState<string | null>(null);
  const started = c.data.status === 'active';
  // Les bornes se modifient par la fin de chaque phase ; le début suit la phase précédente.
  const setEnd = (i: number, toDay: number) => setPhases((ps) => ps.map((x, j) => (j === i ? { ...x, toDay } : j === i + 1 ? { ...x, fromDay: toDay + 1 } : x)));
  const remove = (i: number) => setPhases((ps) => { const n = ps.filter((_, j) => j !== i); return n.map((x, j) => ({ ...x, fromDay: j === 0 ? 1 : n[j - 1].toDay + 1, toDay: j === n.length - 1 ? length : x.toDay })); });
  const split = (i: number) => setPhases((ps) => {
    const p = ps[i]; if (p.toDay - p.fromDay < 1) return ps;
    const mid = Math.floor((p.fromDay + p.toDay) / 2);
    return [...ps.slice(0, i), { ...p, toDay: mid }, { name: 'Nouvelle phase', fromDay: mid + 1, toDay: p.toDay, focus: '' }, ...ps.slice(i + 1)];
  });
  return (
    <form className="byk-card byk-stack" noValidate onSubmit={(e) => { e.preventDefault();
      const pe = phaseErrors(phases, length);
      if (pe.length) return setErr(pe.join(' '));
      if (!v.title.trim()) return setErr('Donne un nom au cycle.');
      editCycle(repo, c, { title: v.title, intention: v.intention, start: started ? undefined : v.start || null, phases }).then(onClose, (x: Error) => setErr(x.message));
    }}>
      <h2 className="byk-title">Modifier le cycle</h2>
      <label className="byk-field"><span>Nom</span><input className="byk-input" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></label>
      <label className="byk-field"><span>Intention</span><textarea className="byk-input" rows={2} value={v.intention} onChange={(e) => setV({ ...v, intention: e.target.value })} /></label>
      <label className="byk-field"><span>Date de départ{started ? ' (fixée au démarrage)' : ''}</span><input className="byk-input" type="date" value={v.start} disabled={started} onChange={(e) => setV({ ...v, start: e.target.value })} /></label>
      <fieldset className="byk-fieldset byk-fieldset--col"><legend>Phases (jours 1 à {length})</legend>
        {phases.map((ph, i) => (
          <div key={i} className="byk-stack byk-sep">
            <label className="byk-field"><span>Phase {i + 1} · nom</span><input className="byk-input" value={ph.name} onChange={(e) => setPhases(phases.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /></label>
            <div className="byk-row byk-row--center">
              <span className="byk-small">Du jour {ph.fromDay} au jour</span>
              {i < phases.length - 1
                ? <input className="byk-input byk-input--num" type="number" min={ph.fromDay} max={length - 1} aria-label={`Dernier jour de la phase ${i + 1}`} value={ph.toDay} onChange={(e) => setEnd(i, Number(e.target.value))} />
                : <span className="byk-small">{length}</span>}
            </div>
            <label className="byk-field"><span>Accent (facultatif)</span><input className="byk-input" value={ph.focus ?? ''} onChange={(e) => setPhases(phases.map((x, j) => (j === i ? { ...x, focus: e.target.value } : x)))} /></label>
            <div className="byk-toolbar">
              <button type="button" className="byk-btn byk-btn--sm" onClick={() => split(i)}>Diviser</button>
              {phases.length > 1 && <button type="button" className="byk-btn byk-btn--sm" onClick={() => remove(i)}>Retirer</button>}
            </div>
          </div>
        ))}
      </fieldset>
      <p className="byk-error" role={err ? 'alert' : undefined}>{err}</p>
      <div className="byk-toolbar"><button className="byk-btn byk-btn--primary" type="submit">Enregistrer</button><button className="byk-btn" type="button" onClick={onClose}>Annuler</button></div>
    </form>
  );
}

function CloseForm({ c, today, onClose }: { c: LocalObject; today: string; onClose: () => void }) {
  const { repo } = useApp();
  const review = useNatural('journal', reviewKey(c.id));
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const submit = (s: 'closed' | 'abandoned') => closeCycle(repo, c, s, today, reason).then(onClose, (x: Error) => setErr(x.message));
  return (
    <section className="byk-card byk-stack">
      <h2 className="byk-title">Clôturer « {String(c.data.title)} »</h2>
      {!review?.data.validatedAt && <p className="byk-warning" role="status">Le bilan de cycle n'est pas validé. Tu peux clôturer quand même ; le bilan restera modifiable.</p>}
      <p className="byk-small">Clôturer ne change aucun objectif : leurs statuts, cibles et échéances restent tels quels.</p>
      <label className="byk-field"><span>Note (facultative)</span><textarea className="byk-input" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      <p className="byk-error" role={err ? 'alert' : undefined}>{err}</p>
      <div className="byk-toolbar">
        <button className="byk-btn byk-btn--primary" onClick={() => void submit('closed')}>Clôturer</button>
        <button className="byk-btn" onClick={() => void submit('abandoned')}>Abandonner le cycle</button>
        <button className="byk-btn" onClick={onClose}>Annuler</button>
      </div>
    </section>
  );
}

const REVIEW_FIELDS = [
  ['progress', 'Progrès constatés'], ['resources', 'Ressources (temps, argent, énergie)'], ['relevance', 'Pertinence des objectifs'],
  ['obstacles', 'Obstacles'], ['next', 'Intention pour la suite'],
] as const;

/** Bilan de cycle (S32, VIS-08). Faits calculés ; décisions de poursuite consignées, appliquées seulement dans la revue de chaque objectif. */
function CycleReview({ c, goals, today }: { c: LocalObject; goals: LocalObject[]; today: string }) {
  const { repo } = useApp();
  const ctx = usePrismeCtx(today);
  const rec = useNatural('journal', reviewKey(c.id));
  const support = useLiveQuery(async () => ({ measures: await repo.list('measure'), proofs: await repo.list('proof'), milestones: await repo.list('milestone') }), [repo]);
  if (!ctx || rec === undefined || !support) return <p className="byk-muted">Calcul du bilan…</p>;
  const win = cycleWindow(c.data, today);
  const facts = win ? periodFacts(ctx, win.from, win.to) : null;
  const snaps = goalSnapshots(c.id, goals, support);
  return <ReviewForm key={c.id} c={c} rec={rec} facts={facts} win={win} snaps={snaps} today={today} save={saveCycleReview.bind(null, repo)} />;
}

function ReviewForm({ c, rec, facts, win, snaps, today, save }: {
  c: LocalObject; rec: LocalObject | null; facts: ReturnType<typeof periodFacts> | null; win: { from: string; to: string } | null; snaps: GoalSnapshot[]; today: string;
  save: (c: LocalObject, input: Parameters<typeof saveCycleReview>[2]) => Promise<string>;
}) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(REVIEW_FIELDS.map(([k]) => [k, String(rec?.data[k] ?? '')])));
  const [dec, setDec] = useState<Record<string, string>>(() => ({ ...((rec?.data.goalDecisions as Record<string, string> | undefined) ?? {}) }));
  const [msg, setMsg] = useState<string | null>(null);
  const frozen = rec?.data.factsSnapshot as Data | undefined;
  const submit = (validate: boolean) => save(c, {
    progress: v.progress, resources: v.resources, relevance: v.relevance, obstacles: v.obstacles, next: v.next, goalDecisions: dec,
    validate, facts: (facts ?? {}) as unknown as Data, goals: snaps, today,
  }).then(() => setMsg(validate ? 'Bilan de cycle validé (faits figés) et enregistré localement.' : 'Brouillon enregistré localement.'), (x: Error) => setMsg(`Non enregistré : ${x.message}`));
  return (
    <form className="byk-card byk-stack" aria-label="Bilan de cycle" onSubmit={(e) => { e.preventDefault(); void submit(true); }}>
      <h2 className="byk-sub">Bilan de cycle{rec?.data.validatedAt ? ' · validé' : ''}</h2>
      {!win || !facts ? <p className="byk-muted">Le cycle n'a pas encore commencé : aucun fait à présenter.</p> : (
        <>
          <p className="byk-small byk-muted">Faits du {fmtDay(win.from)} au {fmtDay(win.to)}, calculés depuis tes données.</p>
          <ul className="byk-list">
            <li>{facts.sessions} session(s) · {facts.minutes} min effectives</li>
            <li>Actions terminées : {facts.actionsDone.length}</li>
            <li>Routines : {facts.routines ? `${facts.routines.ok}/${facts.routines.due} occurrence(s) réussie(s)${facts.routines.unknown ? ` · ${facts.routines.unknown} inconnue(s)` : ''}` : 'aucune occurrence échue'}</li>
            <li>Rappels CORTEX : {facts.reviews} · preuves : {facts.proofs}</li>
          </ul>
        </>
      )}
      {frozen && <p className="byk-small byk-muted">Version validée le {fmtDay(String(rec?.data.date ?? ''))} conservée : une correction ultérieure de mesure change les calculs ci-dessus, pas cette version.</p>}
      <h3 className="byk-sub">Objectifs</h3>
      {snaps.length === 0 ? <p className="byk-muted">Aucun objectif associé.</p> : snaps.map((g) => (
        <fieldset key={g.id} className="byk-fieldset byk-fieldset--col">
          <legend><Link to={`/horizon?sel=goal:${g.id}`}>{g.title}</Link> · {g.statusLabel} · {g.progress}</legend>
          <label className="byk-field"><span>Décision proposée</span>
            <select className="byk-input" value={dec[g.id] ?? ''} onChange={(e) => setDec({ ...dec, [g.id]: e.target.value })}>
              <option value="">À décider</option>
              {CYCLE_GOAL_DECISIONS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
            </select></label>
        </fieldset>
      ))}
      {snaps.length > 0 && <p className="byk-muted byk-small">Ces décisions sont consignées ici, pas appliquées : ouvre l'objectif et fais sa revue pour changer cible, échéance ou statut (l'historique est conservé). Un objectif suspendu n'est pas un échec.</p>}
      {REVIEW_FIELDS.map(([k, l]) => <label key={k} className="byk-field"><span>{l}</span><textarea className="byk-input" rows={2} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>)}
      <div className="byk-toolbar"><button className="byk-btn byk-btn--primary" type="submit">Valider le bilan</button><button type="button" className="byk-btn" onClick={() => void submit(false)}>Enregistrer le brouillon</button></div>
      {msg && <p className="byk-small" role="status">{msg}</p>}
    </form>
  );
}
