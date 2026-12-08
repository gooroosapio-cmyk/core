import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { DECISIONS, EXP_STATUS, activeVariables, addObservation, compareExperiment, concludeExperiment, dailySeries, dailyVariables, phaseOf, rejectHypothesis, saveExperiment, saveHypothesis, type ExperimentInput } from '../core/lab';
import { defOf, type PrismeCtx } from '../core/prisme';
import type { Data, LocalObject } from '../core/types';
import { MIN_PAIRS, analyse, strength, type Method, type Pair } from '../domain/correlation';
import { addDays, fmtDay } from '../domain/dates';
import { fmtNum } from '../domain/metrics';

const WINDOWS = [90, 180, 365];
const LAGS = [0, 1, 2, 3, 7];
const title = (v: LocalObject | undefined) => (v ? `${defOf(v).title} (${defOf(v).unit})` : '—');

/** Laboratoire de corrélations (§12.1, T52) : exploratoire, aucune causalité, aucun coefficient sous 30 paires. */
export function CorrelationLab({ ctx, today }: { ctx: PrismeCtx; today: string }) {
  const { repo } = useApp();
  const [, setP] = useSearchParams();
  const vars = dailyVariables(ctx);
  const [win, setWin] = useState(90);
  const [method, setMethod] = useState<Method>('spearman');
  const [lag, setLag] = useState(0);
  const [x, setX] = useState(vars[0]?.id ?? '');
  const [y, setY] = useState(vars[1]?.id ?? '');
  const [statement, setStatement] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const from = addDays(today, -(win - 1));
  const series = new Map(vars.map((v) => [v.id, dailySeries(ctx, v, from, today, Math.max(...LAGS))]));
  const pairs = vars.flatMap((a, i) => vars.slice(i + 1).map((b) => [a, b] as const));
  const hyps = (ctx.hypotheses ?? []).filter((h) => !h.data.trashedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (vars.length < 2) return (
    <section className="byk-card"><h2 className="byk-sub">Laboratoire de corrélations</h2>
      <p className="byk-muted">Il faut au moins deux variables quotidiennes actives (onglet Variables) avec des données pour explorer une association. Aucune valeur n'est inventée.</p></section>
  );
  const xv = vars.find((v) => v.id === x), yv = vars.find((v) => v.id === y);
  const res = xv && yv && x !== y ? analyse(series.get(x)!, series.get(y)!, { from, to: today, lag, method, comparisons: pairs.length }) : null;
  return (
    <>
      <section className="byk-card" aria-labelledby="lab-h">
        <h2 id="lab-h" className="byk-sub">Laboratoire de corrélations</h2>
        <p className="byk-small byk-muted">Exploratoire : seuil de {MIN_PAIRS} paires avant tout coefficient (convention prudente, pas une preuve statistique). Manquants jamais remplacés par zéro. Une association n'établit pas de cause ; aucune recommandation sensible n'en découle.</p>
        <div className="byk-row">
          <label className="byk-field byk-field--inline"><span>Période</span><select className="byk-input" value={win} onChange={(e) => setWin(Number(e.target.value))}>{WINDOWS.map((w) => <option key={w} value={w}>{w} jours</option>)}</select></label>
          <label className="byk-field byk-field--inline"><span>Méthode</span><select className="byk-input" value={method} onChange={(e) => setMethod(e.target.value as Method)}><option value="spearman">Spearman (rangs, robuste)</option><option value="pearson">Pearson (linéaire)</option></select></label>
          <label className="byk-field byk-field--inline"><span>Décalage (Y mesuré n jours après X)</span><select className="byk-input" value={lag} onChange={(e) => setLag(Number(e.target.value))}>{LAGS.map((l) => <option key={l} value={l}>{l} j</option>)}</select></label>
        </div>
        <h3 className="byk-sub">Matrice</h3>
        <div className="byk-gridwrap"><table className="byk-table" aria-label="Matrice des associations"><thead><tr><th>X</th><th>Y</th><th>Paires</th><th>Coefficient</th><th><span className="byk-sr">Ouvrir</span></th></tr></thead>
          <tbody>{pairs.map(([a, b]) => { const r = analyse(series.get(a.id)!, series.get(b.id)!, { from, to: today, lag, method }); return (
            <tr key={`${a.id}-${b.id}`}><td>{defOf(a).title}</td><td>{defOf(b).title}</td><td>{r.n} / {r.days}</td><td>{r.coefficient == null ? (r.n < MIN_PAIRS ? 'non publié (N < 30)' : 'non calculé') : r.coefficient}</td>
              <td><button className="byk-btn byk-btn--ghost" onClick={() => { setX(a.id); setY(b.id); }}>Examiner</button></td></tr>); })}</tbody></table></div>
      </section>

      <section className="byk-card" aria-labelledby="lab-pair">
        <h2 id="lab-pair" className="byk-sub">Paire examinée</h2>
        <div className="byk-row">
          <label className="byk-field byk-field--inline"><span>X</span><select className="byk-input" value={x} onChange={(e) => setX(e.target.value)}>{vars.map((v) => <option key={v.id} value={v.id}>{defOf(v).title}</option>)}</select></label>
          <label className="byk-field byk-field--inline"><span>Y</span><select className="byk-input" value={y} onChange={(e) => setY(e.target.value)}>{vars.map((v) => <option key={v.id} value={v.id}>{defOf(v).title}</option>)}</select></label>
        </div>
        {x === y && <p className="byk-warning">Choisis deux variables différentes.</p>}
        {res && (
          <>
            <p>Paires : <strong>{res.n}</strong> sur {res.days} jours · données manquantes : <strong>{res.missingShare} %</strong> · méthode : {method === 'pearson' ? 'Pearson' : 'Spearman'} · décalage : {lag} j · du {fmtDay(from)} au {fmtDay(today)}</p>
            <p>Coefficient : <strong>{res.coefficient ?? 'non publié'}</strong>{res.coefficient != null ? ` — ${strength(res.coefficient)}` : ''}</p>
            {res.reason && <p className="byk-small" role="status">{res.reason}</p>}
            {res.trend && <p className="byk-small">Tendance : {res.trend}{res.slope != null ? ` (pente ${res.slope} ${defOf(yv!).unit} par ${defOf(xv!).unit})` : ''}</p>}
            <Scatter pairs={res.pairs} xl={title(xv)} yl={title(yv)} />
            <ul className="byk-small">{res.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            <form noValidate onSubmit={(e) => { e.preventDefault(); setMsg(null);
              void saveHypothesis(repo, { xVar: x, yVar: y, lag, method, from, to: today, statement, n: res.n, coefficient: res.coefficient })
                .then(() => { setStatement(''); setMsg('Hypothèse enregistrée (à tester, non conclue)'); }).catch((er) => setMsg((er as Error).message)); }}>
              <label className="byk-field"><span>Hypothèse à tester (formulée par toi)</span><input className="byk-input" value={statement} onChange={(e) => setStatement(e.target.value)} placeholder="Ex. : les jours où X est plus élevé, Y l'est aussi le lendemain" /></label>
              <button className="byk-btn" type="submit">Enregistrer l'hypothèse</button>
            </form>
          </>
        )}
        {msg && <p className="byk-small" role="status">{msg}</p>}
      </section>

      <section className="byk-card" aria-labelledby="lab-hyp"><h2 id="lab-hyp" className="byk-sub">Hypothèses</h2>
        {hyps.length === 0 ? <p className="byk-muted">Aucune hypothèse enregistrée.</p> : (
          <ul className="byk-list">{hyps.map((h) => (
            <li key={h.id} className="byk-item">
              <p><strong>{String(h.data.statement)}</strong></p>
              <p className="byk-small byk-muted">{title(ctx.variables.find((v) => v.id === h.data.xVar))} → {title(ctx.variables.find((v) => v.id === h.data.yVar))} · décalage {String(h.data.lag)} j · N = {String(h.data.n)} · coefficient {h.data.coefficient == null ? 'non publié' : String(h.data.coefficient)} · {h.data.status === 'rejected' ? 'rejetée' : h.data.status === 'tested' ? 'en test' : 'ouverte'}</p>
              {h.data.status === 'open' && <div className="byk-toolbar">
                <button className="byk-btn" onClick={() => setP({ onglet: 'experiences', hyp: h.id })}>Créer une expérience</button>
                <button className="byk-btn byk-btn--ghost" onClick={() => void rejectHypothesis(repo, h.id, '')}>Rejeter</button></div>}
            </li>))}</ul>
        )}
      </section>
    </>
  );
}

function Scatter({ pairs, xl, yl }: { pairs: Pair[]; xl: string; yl: string }) {
  if (pairs.length === 0) return <p className="byk-muted">Aucune paire sur la période.</p>;
  const W = 360, H = 240, L = 44, B = 30, T = 10, R = 10;
  const xs = pairs.map((p) => p.x), ys = pairs.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const sx = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R);
  const sy = (v: number) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);
  return (
    <figure className="byk-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Nuage de points : ${pairs.length} paires, X = ${xl}, Y = ${yl} ; détail dans le tableau`}>
        <line x1={L} x2={W - R} y1={H - B} y2={H - B} className="byk-chart__grid" /><line x1={L} x2={L} y1={T} y2={H - B} className="byk-chart__grid" />
        <text x={L} y={H - 8} className="byk-chart__axis">{fmtNum(x0)}</text><text x={W - R} y={H - 8} textAnchor="end" className="byk-chart__axis">{fmtNum(x1)}</text>
        <text x={L - 6} y={H - B} textAnchor="end" className="byk-chart__axis">{fmtNum(y0)}</text><text x={L - 6} y={T + 8} textAnchor="end" className="byk-chart__axis">{fmtNum(y1)}</text>
        {pairs.map((p) => <circle key={p.date} cx={sx(p.x)} cy={sy(p.y)} r={4} className="byk-chart__mark" opacity={0.7} />)}
      </svg>
      <figcaption className="byk-small byk-muted">X : {xl} · Y : {yl}</figcaption>
      <details><summary className="byk-small">Paires ({pairs.length})</summary>
        <table className="byk-table"><thead><tr><th>Jour de X</th><th>X</th><th>Y</th></tr></thead><tbody>{pairs.map((p) => <tr key={p.date}><td>{fmtDay(p.date)}</td><td>{fmtNum(p.x)}</td><td>{fmtNum(p.y)}</td></tr>)}</tbody></table></details>
    </figure>
  );
}

/** Expériences personnelles (O34, §12.2, E58). */
export function Experiments({ ctx, today }: { ctx: PrismeCtx; today: string }) {
  const [p, setP] = useSearchParams();
  const exps = (ctx.experiments ?? []).filter((e) => !e.data.trashedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const hyp = (ctx.hypotheses ?? []).find((h) => h.id === p.get('hyp'));
  const sel = exps.find((e) => e.id === p.get('exp'));
  const [creating, setCreating] = useState(Boolean(hyp));
  if (sel) return <ExperimentDetail ctx={ctx} exp={sel} today={today} onBack={() => setP({ onglet: 'experiences' })} />;
  return (
    <>
      <section className="byk-card" aria-labelledby="exp-h"><h2 id="exp-h" className="byk-sub">Expériences personnelles</h2>
        <p className="byk-small byk-muted">Observer une période de référence, puis tester une intervention choisie et comparer. Un avant/après ne prouve pas la cause ; des périodes alternées et comparables améliorent l'observation. Aucune expérimentation physique, financière ou de santé risquée n'est proposée ; toute règle issue d'une expérience reste une proposition à valider.</p>
        {exps.length === 0 ? <p className="byk-muted">Aucune expérience.</p> : (
          <ul className="byk-list">{exps.map((e) => (
            <li key={e.id}><button className="byk-card byk-item byk-item--row" onClick={() => setP({ onglet: 'experiences', exp: e.id })}>
              <span><strong>{String(e.data.question)}</strong><br /><span className="byk-small byk-muted">{EXP_STATUS[phaseOf(e.data, today)]} · référence {fmtDay(String(e.data.baselineFrom))} – {fmtDay(String(e.data.baselineTo))} · intervention {fmtDay(String(e.data.from))} – {fmtDay(String(e.data.to))}</span></span></button></li>))}</ul>
        )}
        {!creating && <button className="byk-btn byk-btn--primary" onClick={() => setCreating(true)}>Nouvelle expérience</button>}
      </section>
      {creating && <ExperimentForm ctx={ctx} today={today} hyp={hyp ?? null} onDone={(id) => { setCreating(false); setP(id ? { onglet: 'experiences', exp: id } : { onglet: 'experiences' }); }} />}
    </>
  );
}

function ExperimentForm({ ctx, today, hyp, onDone }: { ctx: PrismeCtx; today: string; hyp: LocalObject | null; onDone: (id: string | null) => void }) {
  const { repo } = useApp();
  const vars = activeVariables(ctx);
  const [f, setF] = useState<ExperimentInput>(() => ({
    question: '', hypothesis: hyp ? String(hyp.data.statement) : '', baselineFrom: today, baselineTo: addDays(today, 6), intervention: '', from: addDays(today, 7), to: addDays(today, 20),
    mainVar: hyp ? String(hyp.data.yVar) : vars[0]?.id ?? '', direction: 'none', secondaryVars: hyp ? [String(hyp.data.xVar)] : [], conditions: '', stopRule: '', hypothesisId: hyp?.id ?? null,
  }));
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof ExperimentInput>(k: K, v: ExperimentInput[K]) => setF((x) => ({ ...x, [k]: v }));
  const risky = vars.filter((v) => [f.mainVar, ...f.secondaryVars].includes(v.id)).some((v) => ['body', 'finance'].includes(defOf(v).pillar));
  if (vars.length === 0) return <section className="byk-card"><p className="byk-muted">Active au moins une variable (onglet Variables) pour servir de critère principal.</p><button className="byk-btn" onClick={() => onDone(null)}>Fermer</button></section>;
  return (
    <section className="byk-card" aria-labelledby="expf"><h2 id="expf" className="byk-sub">Protocole</h2>
      <form noValidate onSubmit={(e) => { e.preventDefault(); setErr(null); void saveExperiment(repo, f).then(onDone).catch((x) => setErr((x as Error).message)); }}>
        <label className="byk-field"><span>Question</span><input className="byk-input" value={f.question} onChange={(e) => set('question', e.target.value)} /></label>
        <label className="byk-field"><span>Hypothèse</span><textarea className="byk-input" rows={2} value={f.hypothesis} onChange={(e) => set('hypothesis', e.target.value)} /></label>
        <div className="byk-row">
          <label className="byk-field byk-field--inline"><span>Référence : début</span><input className="byk-input" type="date" value={f.baselineFrom} onChange={(e) => set('baselineFrom', e.target.value)} /></label>
          <label className="byk-field byk-field--inline"><span>Référence : fin</span><input className="byk-input" type="date" value={f.baselineTo} onChange={(e) => set('baselineTo', e.target.value)} /></label>
        </div>
        <label className="byk-field"><span>Intervention choisie</span><input className="byk-input" value={f.intervention} onChange={(e) => set('intervention', e.target.value)} /></label>
        <div className="byk-row">
          <label className="byk-field byk-field--inline"><span>Intervention : début</span><input className="byk-input" type="date" value={f.from} onChange={(e) => set('from', e.target.value)} /></label>
          <label className="byk-field byk-field--inline"><span>Intervention : fin</span><input className="byk-input" type="date" value={f.to} onChange={(e) => set('to', e.target.value)} /></label>
        </div>
        <div className="byk-row">
          <label className="byk-field byk-field--inline"><span>Critère principal</span><select className="byk-input" value={f.mainVar} onChange={(e) => set('mainVar', e.target.value)}>{vars.map((v) => <option key={v.id} value={v.id}>{defOf(v).title}</option>)}</select></label>
          <label className="byk-field byk-field--inline"><span>Sens attendu</span><select className="byk-input" value={f.direction} onChange={(e) => set('direction', e.target.value as ExperimentInput['direction'])}><option value="none">Non précisé</option><option value="up">Hausse</option><option value="down">Baisse</option></select></label>
        </div>
        <fieldset className="byk-fieldset"><legend>Mesures secondaires</legend>
          {vars.filter((v) => v.id !== f.mainVar).map((v) => <label key={v.id} className="byk-radio"><input type="checkbox" checked={f.secondaryVars.includes(v.id)} onChange={(e) => set('secondaryVars', e.target.checked ? [...f.secondaryVars, v.id] : f.secondaryVars.filter((x) => x !== v.id))} /> {defOf(v).title}</label>)}
        </fieldset>
        <label className="byk-field"><span>Conditions à noter (disponibilité, jours atypiques…)</span><input className="byk-input" value={f.conditions} onChange={(e) => set('conditions', e.target.value)} /></label>
        <label className="byk-field"><span>Règle d'arrêt</span><input className="byk-input" value={f.stopRule} onChange={(e) => set('stopRule', e.target.value)} placeholder="Ex. : arrêter si l'intervention gêne une obligation" /></label>
        {risky && <p className="byk-warning">Critère Body ou Finance : n'expérimente rien de risqué pour ta santé ou ton argent ; demande un avis professionnel si nécessaire.</p>}
        <p className="byk-error" role={err ? 'alert' : undefined}>{err}</p>
        <div className="byk-toolbar"><button className="byk-btn byk-btn--primary" type="submit">Enregistrer le protocole</button><button type="button" className="byk-btn byk-btn--ghost" onClick={() => onDone(null)}>Annuler</button></div>
      </form>
    </section>
  );
}

function ExperimentDetail({ ctx, exp, today, onBack }: { ctx: PrismeCtx; exp: LocalObject; today: string; onBack: () => void }) {
  const { repo } = useApp();
  const d = exp.data;
  const phase = phaseOf(d, today);
  const [obs, setObs] = useState({ date: today, text: '', atypical: false });
  const [concl, setConcl] = useState({ conclusion: '', decision: 'inconclusive' as keyof typeof DECISIONS, stopped: false });
  const [msg, setMsg] = useState<string | null>(null);
  const rows = [String(d.mainVar), ...((d.secondaryVars as string[]) ?? [])].map((id, i) => ({ id, main: i === 0, cmp: compareExperiment(ctx, d, id) }));
  const ended = phase === 'stopped' || phase === 'concluded';
  return (
    <section className="byk-card" aria-label={String(d.question)}>
      <div className="byk-toolbar byk-toolbar--between"><button className="byk-btn" onClick={onBack}>‹ Expériences</button><span className="byk-badge">{EXP_STATUS[phase]}</span></div>
      <h2 className="byk-title">{String(d.question)}</h2>
      <dl className="byk-dl">
        <dt>Hypothèse</dt><dd>{String(d.hypothesis)}</dd>
        <dt>Référence</dt><dd>{fmtDay(String(d.baselineFrom))} – {fmtDay(String(d.baselineTo))}</dd>
        <dt>Intervention</dt><dd>{String(d.intervention)} · {fmtDay(String(d.from))} – {fmtDay(String(d.to))}</dd>
        <dt>Sens attendu</dt><dd>{d.direction === 'up' ? 'Hausse' : d.direction === 'down' ? 'Baisse' : 'Non précisé'}</dd>
        {d.conditions ? <><dt>Conditions</dt><dd>{String(d.conditions)}</dd></> : null}
        <dt>Règle d'arrêt</dt><dd>{String(d.stopRule)}</dd>
      </dl>
      <h3 className="byk-sub">Comparaison (jours atypiques exclus)</h3>
      <table className="byk-table"><thead><tr><th>Mesure</th><th>Référence</th><th>Intervention</th><th>Écart</th></tr></thead>
        <tbody>{rows.map((r) => r.cmp && (
          <tr key={r.id}><td>{r.main ? 'Principal : ' : ''}{r.cmp.def.title}</td>
            <td>{fmtNum(r.cmp.base.value, r.cmp.def.unit)}{r.cmp.base.coverage != null ? ` · couv. ${r.cmp.base.coverage} %` : ''} · N {r.cmp.base.n}</td>
            <td>{r.cmp.inter ? `${fmtNum(r.cmp.inter.value, r.cmp.def.unit)}${r.cmp.inter.coverage != null ? ` · couv. ${r.cmp.inter.coverage} %` : ''} · N ${r.cmp.inter.n}` : 'pas commencée'}</td>
            <td>{r.cmp.delta == null ? '—' : `${r.cmp.delta > 0 ? '+' : ''}${fmtNum(r.cmp.delta)}`}</td></tr>))}</tbody></table>
      <p className="byk-small byk-muted">Avant/après descriptif : ne prouve pas la causalité (saison, charge, motivation peuvent varier).</p>
      <h3 className="byk-sub">Observations</h3>
      {((d.observations as Data[]) ?? []).length === 0 ? <p className="byk-muted">Aucune observation.</p> : <ul className="byk-small">{((d.observations as Data[]) ?? []).map((o, i) => <li key={i}>{fmtDay(String(o.date))} : {String(o.text)}{o.atypical ? ' (jour atypique)' : ''}</li>)}</ul>}
      {!ended && (
        <form className="byk-row" noValidate onSubmit={(e) => { e.preventDefault(); setMsg(null); void addObservation(repo, exp, obs, today).then(() => setObs({ ...obs, text: '', atypical: false })).catch((x) => setMsg((x as Error).message)); }}>
          <label className="byk-field byk-field--inline"><span>Date</span><input className="byk-input" type="date" max={today} value={obs.date} onChange={(e) => setObs({ ...obs, date: e.target.value })} /></label>
          <label className="byk-field byk-field--inline"><span>Observation</span><input className="byk-input" value={obs.text} onChange={(e) => setObs({ ...obs, text: e.target.value })} /></label>
          <label className="byk-radio"><input type="checkbox" checked={obs.atypical} onChange={(e) => setObs({ ...obs, atypical: e.target.checked })} /> Jour atypique</label>
          <button className="byk-btn" type="submit">Ajouter</button>
        </form>
      )}
      {ended ? (
        <><h3 className="byk-sub">Conclusion</h3><p>{String(d.conclusion)}</p><p className="byk-small">Décision : {DECISIONS[d.decision as keyof typeof DECISIONS] ?? '—'}{d.proposalId ? ' · action brouillon créée, à valider dans FOCUS' : ''}</p></>
      ) : (
        <form noValidate onSubmit={(e) => { e.preventDefault(); setMsg(null); void concludeExperiment(repo, exp, concl).then(() => setMsg('Expérience close')).catch((x) => setMsg((x as Error).message)); }}>
          <h3 className="byk-sub">Conclure ou arrêter</h3>
          <label className="byk-field"><span>Conclusion (observé, limites)</span><textarea className="byk-input" rows={3} value={concl.conclusion} onChange={(e) => setConcl({ ...concl, conclusion: e.target.value })} /></label>
          <div className="byk-row">
            <label className="byk-field byk-field--inline"><span>Décision</span><select className="byk-input" value={concl.decision} onChange={(e) => setConcl({ ...concl, decision: e.target.value as keyof typeof DECISIONS })}>{Object.entries(DECISIONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="byk-radio"><input type="checkbox" checked={concl.stopped} onChange={(e) => setConcl({ ...concl, stopped: e.target.checked })} /> Arrêt anticipé (règle d'arrêt)</label>
          </div>
          <button className="byk-btn byk-btn--primary" type="submit">Enregistrer la conclusion</button>
        </form>
      )}
      {msg && <p className="byk-small" role="status">{msg}</p>}
    </section>
  );
}
