import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useNatural, usePrismeCtx, useToday } from '../core/hooks';
import { ORGANS } from '../core/labels';
import type { Data, LocalObject } from '../core/types';
import { activateVariable, addMeasure, defOf, financeMonths, financeViews, monthOf, reviewFacts, sameFacts, savePeriodReview, seriesOf, type PeriodFacts, type PrismeCtx } from '../core/prisme';
import { countWorkoutForRoutine, evaluate } from '../core/pulse';
import { addDays, fmtDay } from '../domain/dates';
import { BUS04_KINDS, CATALOG, GROUP_LABEL, PILLAR_CODES, RECOMMENDED, aggregate, exerciseProgress, financeDerived, fmtNum, previousWindow, type Pillar, type SetEntry, type VarDef } from '../domain/metrics';
import { PILLARS } from '../domain/pillars';
import { weekStart } from '../domain/rhythm';
import { Chart } from '../ui/Chart';
import { FinanceLedger } from '../ui/FinanceLedger';
import { CorrelationLab, Experiments } from '../ui/Lab';
import { Icon } from '../ui/Icon';

const TABS = [['observatoire', 'Observatoire'], ['variables', 'Variables'], ['finance', 'Finance'], ['body', 'Body'], ['correlations', 'Corrélations'], ['experiences', 'Expériences'], ['bilans', 'Bilans']] as const;
const PERIODS = [7, 30, 90, 365];
const pillarLabel = (p: string) => PILLARS.find((x) => x.id === p)?.label ?? p;

/** PRISME (S27–S32) — observatoire des six piliers, variables, finance, body, bilans. */
export function PrismePage() {
  const today = useToday();
  const ctx = usePrismeCtx(today);
  const [p, setP] = useSearchParams();
  const tab = p.get('onglet') ?? 'observatoire';
  const days = Number(p.get('periode') ?? 30);
  if (!ctx) return <p className="byk-muted">Chargement…</p>;
  const from = addDays(today, -(days - 1));
  const vId = p.get('v');
  const sel = vId ? ctx.variables.find((v) => v.id === vId) : null;
  return (
    <div className="byk-stack">
      <header>
        <h1 className="byk-heading">{ORGANS.evolution.name}</h1>
        <p className="byk-muted">{ORGANS.evolution.tagline} · aucune note globale ; chaque valeur montre sa méthode, sa période et sa couverture.</p>
        <div className="byk-tabs" role="group" aria-label="Sections">
          {TABS.map(([id, l]) => <button key={id} className="byk-btn" aria-pressed={tab === id} onClick={() => setP(id === 'observatoire' ? {} : { onglet: id })}>{l}</button>)}
        </div>
      </header>
      {tab === 'observatoire' && (
        <>
          <div className="byk-tabs" role="group" aria-label="Période">
            {PERIODS.map((d) => <button key={d} className="byk-btn byk-btn--sm" aria-pressed={days === d} onClick={() => setP({ ...(sel ? { v: sel.id } : {}), periode: String(d) })}>{d} j</button>)}
            <span className="byk-muted byk-small">du {fmtDay(from)} au {fmtDay(today)}</span>
          </div>
          {sel ? <VariableDetail key={sel.id} ctx={ctx} v={sel} from={from} to={today} onBack={() => setP(days !== 30 ? { periode: String(days) } : {})} />
            : <Observatory ctx={ctx} from={from} to={today} onOpen={(id) => setP({ v: id, ...(days !== 30 ? { periode: String(days) } : {}) })} />}
        </>
      )}
      {tab === 'variables' && <Variables ctx={ctx} />}
      {tab === 'finance' && <Finance ctx={ctx} today={today} />}
      {tab === 'body' && <Body ctx={ctx} today={today} />}
      {tab === 'correlations' && <CorrelationLab ctx={ctx} today={today} />}
      {tab === 'experiences' && <Experiments ctx={ctx} today={today} />}
      {tab === 'bilans' && <Bilans ctx={ctx} today={today} />}
    </div>
  );
}

const activeVars = (ctx: PrismeCtx) => ctx.variables.filter((v) => v.data.active === true && !v.data.trashedAt);

function Observatory({ ctx, from, to, onOpen }: { ctx: PrismeCtx; from: string; to: string; onOpen: (id: string) => void }) {
  const vars = activeVars(ctx);
  const [pf, pt] = previousWindow(from, to);
  if (vars.length === 0) return (
    <div className="byk-card"><p>Aucun indicateur actif. Tu choisis ceux que tu veux suivre : rien n'est activé par défaut.</p>
      <Link className="byk-btn byk-btn--primary" to="/prisme?onglet=variables">Choisir mes indicateurs</Link></div>
  );
  return (
    <div className="byk-pillars">
      {PILLARS.map((pl) => {
        const mine = vars.filter((v) => defOf(v).pillar === pl.id);
        return (
          <section key={pl.id} className="byk-card" aria-labelledby={`pl-${pl.id}`}>
            <h2 id={`pl-${pl.id}`} className="byk-sub">{pl.label} <span className="byk-muted byk-small">{PILLAR_CODES[pl.id as Pillar]}</span></h2>
            {mine.length === 0 ? <p className="byk-muted byk-small">Aucun indicateur actif pour ce pilier.</p> : (['results', 'regularity', 'capacity'] as const).map((g) => {
              const gv = mine.filter((v) => defOf(v).group === g);
              if (!gv.length) return null;
              return (
                <div key={g}>
                  <p className="byk-small byk-cap byk-muted">{GROUP_LABEL[g]}</p>
                  {gv.map((v) => {
                    const d = defOf(v);
                    const cur = aggregate(seriesOf(ctx, v, from, to).points, d.agg, from, to, d.freq === 'day');
                    const prev = aggregate(seriesOf(ctx, v, pf, pt).points, d.agg, pf, pt, d.freq === 'day');
                    return (
                      <button key={v.id} className="byk-kpi byk-btn--ghost" style={{ width: '100%', background: 'none', border: 0, cursor: 'pointer', color: 'inherit', textAlign: 'left' }} onClick={() => onOpen(v.id)}>
                        <span>{d.title}<br /><span className="byk-muted byk-small">{prev.value == null ? 'période précédente : aucune donnée' : `précédente : ${fmtNum(prev.value, d.unit)}`}{cur.coverage != null ? ` · couverture ${cur.coverage} %` : ''}</span></span>
                        <strong>{fmtNum(cur.value, d.unit)}</strong>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

function VariableDetail({ ctx, v, from, to, onBack }: { ctx: PrismeCtx; v: LocalObject; from: string; to: string; onBack: () => void }) {
  const { repo } = useApp();
  const d = defOf(v);
  const s = seriesOf(ctx, v, from, to);
  const [pf, pt] = previousWindow(from, to);
  const cur = aggregate(s.points, d.agg, from, to, d.freq === 'day');
  const prev = aggregate(seriesOf(ctx, v, pf, pt).points, d.agg, pf, pt, d.freq === 'day');
  const [form, setForm] = useState({ date: to, value: d.code === 'BUS04' ? '1' : '', method: '', note: '', kind: '' });
  const [msg, setMsg] = useState<string | null>(null);
  const manual = d.source === 'manual';
  const rows = [...s.points].sort((a, b) => b.date.localeCompare(a.date));
  const measures = ctx.measures.filter((m) => m.data.variableId === v.id && !m.data.trashedAt).sort((a, b) => String(b.data.date).localeCompare(String(a.data.date)));
  return (
    <section className="byk-card" aria-label={d.title}>
      <div className="byk-toolbar byk-toolbar--between"><button className="byk-btn" onClick={onBack}>‹ Observatoire</button><span className="byk-badge">{pillarLabel(d.pillar)} · {d.code}</span></div>
      <h2 className="byk-title">{d.title}</h2>
      <p className="byk-small"><strong>Méthode :</strong> {d.method} Unité : {d.unit}. Source : {d.source === 'manual' ? 'saisie manuelle' : d.source === 'finance' ? 'volet Finance' : d.source === 'workout' ? 'volet Body' : 'calcul à partir de tes données'}.</p>
      <p><strong>{fmtNum(cur.value, d.unit)}</strong> sur la période{d.agg === 'rate' && cur.n ? ` (N = ${cur.n})` : ''}{cur.coverage != null ? ` · couverture ${cur.coverage} %` : ''} · période précédente ({fmtDay(pf)} – {fmtDay(pt)}) : {fmtNum(prev.value, d.unit)}</p>
      {s.note && <p className="byk-muted byk-small">{s.note}</p>}
      {d.freq === 'day' ? <Chart points={s.points} from={from} to={to} unit={d.unit} kind={d.agg === 'sum' || d.agg === 'count' ? 'bar' : 'dot'} label={d.title} target={typeof v.data.target === 'number' ? (v.data.target as number) : null} /> : null}
      {manual && (
        <form className="byk-row" noValidate onSubmit={(e) => { e.preventDefault(); setMsg(null); const n = Number(form.value.replace(',', '.'));
          if (form.value.trim() === '' || !Number.isFinite(n)) return setMsg('Indique une valeur numérique.');
          void addMeasure(repo, v, { date: form.date, value: n, method: form.method, note: form.note, today: to, kind: form.kind || null }).then(() => { setMsg('Mesure enregistrée localement'); setForm({ ...form, value: d.code === 'BUS04' ? '1' : '', note: '' }); }).catch((x) => setMsg((x as Error).message)); }}>
          <label className="byk-field byk-field--inline"><span>Date</span><input className="byk-input" type="date" max={to} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
          {d.code === 'BUS04' && <label className="byk-field byk-field--inline"><span>Type</span><select className="byk-input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="">Choisir…</option>{Object.entries(BUS04_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>}
          <label className="byk-field byk-field--inline"><span>Valeur ({d.unit})</span><input className="byk-input" inputMode="decimal" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></label>
          <label className="byk-field byk-field--inline"><span>Méthode / contexte</span><input className="byk-input" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })} /></label>
          <button className="byk-btn byk-btn--primary" type="submit">Ajouter une mesure</button>
        </form>
      )}
      {msg && <p className="byk-small" role="status">{msg}</p>}
      <details className="byk-more" open={rows.length > 0 && rows.length <= 10}><summary>Tableau source ({rows.length} valeur(s))</summary>
        {rows.length === 0 ? <p className="byk-muted">Aucune donnée sur la période.</p> : (
          <table className="byk-table"><thead><tr><th>Date</th><th>Valeur</th>{d.agg === 'rate' && <th>N</th>}</tr></thead>
            <tbody>{rows.map((r) => <tr key={r.date}><td>{fmtDay(r.date)}</td><td>{d.agg === 'rate' ? `${r.value}/${r.n}` : fmtNum(r.value, d.unit)}</td>{d.agg === 'rate' && <td>{r.n}</td>}</tr>)}</tbody></table>
        )}
      </details>
      {manual && measures.length > 0 && (
        <details className="byk-more"><summary>Mesures saisies</summary>
          <ul className="byk-list">{measures.map((m) => <li key={m.id}>{fmtDay(String(m.data.date))} · {fmtNum(m.data.value as number, d.unit)}{m.data.method && m.data.method !== 'manual' ? ` · ${String(m.data.method)}` : ''}
            <button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => { if (window.confirm('Mettre cette mesure à la corbeille ? Les calculs seront mis à jour.')) void repo.trash(m.id); }}>Retirer</button></li>)}</ul>
        </details>
      )}
      <div className="byk-toolbar"><button className="byk-btn" onClick={() => void repo.update(v.id, { active: false }).then(onBack)}>Ne plus suivre cet indicateur</button></div>
      <p className="byk-muted byk-small">Pas de corrélation chiffrée ni d'interpolation des jours inconnus (P0).</p>
    </section>
  );
}

function Variables({ ctx }: { ctx: PrismeCtx }) {
  const { repo } = useApp();
  const [custom, setCustom] = useState({ title: '', pillar: 'cognition', unit: '', agg: 'avg' });
  const [err, setErr] = useState<string | null>(null);
  const isActive = (code: string) => ctx.variables.some((v) => v.data.code === code && v.data.active === true && !v.data.trashedAt);
  const toggle = async (def: VarDef) => {
    const ex = ctx.variables.find((v) => v.data.code === def.code);
    if (isActive(def.code)) await repo.update(ex!.id, { active: false });
    else await activateVariable(repo, def.code);
  };
  const customs = ctx.variables.filter((v) => !CATALOG.some((c) => c.code === v.data.code) && !v.data.trashedAt);
  return (
    <>
      <section className="byk-card">
        <p>Active uniquement les indicateurs qui te servent. La sélection initiale recommandée par le cahier des charges est signalée « recommandé » ; rien n'est activé sans ton choix.</p>
      </section>
      <div className="byk-pillars">
        {PILLARS.map((pl) => (
          <section key={pl.id} className="byk-card" aria-label={pl.label}>
            <h2 className="byk-sub">{pl.label}</h2>
            {CATALOG.filter((c) => c.pillar === pl.id).map((c) => (
              <label key={c.code} className="byk-radio" style={{ alignItems: 'flex-start' }}>
                <input type="checkbox" checked={isActive(c.code)} onChange={() => void toggle(c)} />
                <span><strong>{c.title}</strong> <span className="byk-muted byk-small">{c.code} · {c.unit}{RECOMMENDED.includes(c.code) ? ' · recommandé' : ''}</span><br /><span className="byk-muted byk-small">{c.method}</span></span>
              </label>
            ))}
            {customs.filter((v) => v.data.pillar === pl.id).map((v) => (
              <label key={v.id} className="byk-radio"><input type="checkbox" checked={v.data.active === true} onChange={() => void repo.update(v.id, { active: v.data.active !== true })} /> <span><strong>{String(v.data.title)}</strong> <span className="byk-muted byk-small">personnelle · {String(v.data.unit ?? '')}</span></span></label>
            ))}
          </section>
        ))}
      </div>
      <form className="byk-card" onSubmit={(e) => { e.preventDefault(); setErr(null);
        if (!custom.title.trim() || !custom.unit.trim()) return setErr('Titre et unité obligatoires.');
        void repo.create('variable', { code: `USR-${Date.now().toString(36)}`, title: custom.title.trim(), pillar: custom.pillar, unit: custom.unit.trim(), agg: custom.agg, freq: 'day', group: 'results', method: 'Saisie manuelle (variable personnelle).', active: true })
          .then(() => setCustom({ ...custom, title: '', unit: '' })); }}>
        <h2 className="byk-sub">Variable personnelle</h2>
        <div className="byk-row">
          <label className="byk-field byk-field--inline"><span>Titre</span><input className="byk-input" value={custom.title} onChange={(e) => setCustom({ ...custom, title: e.target.value })} /></label>
          <label className="byk-field byk-field--inline"><span>Pilier</span><select className="byk-input" value={custom.pillar} onChange={(e) => setCustom({ ...custom, pillar: e.target.value })}>{PILLARS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
          <label className="byk-field byk-field--inline"><span>Unité</span><input className="byk-input" value={custom.unit} onChange={(e) => setCustom({ ...custom, unit: e.target.value })} /></label>
          <label className="byk-field byk-field--inline"><span>Lecture</span><select className="byk-input" value={custom.agg} onChange={(e) => setCustom({ ...custom, agg: e.target.value })}><option value="avg">Moyenne</option><option value="sum">Somme</option><option value="last">Dernière valeur</option></select></label>
        </div>
        <p className="byk-error" role={err ? 'alert' : undefined}>{err}</p>
        <button className="byk-btn byk-btn--primary" type="submit">Créer la variable</button>
      </form>
    </>
  );
}

const FIN_FIELDS = [['income', 'Revenus du mois'], ['expenses', 'Dépenses du mois'], ['assets', 'Actifs (instantané)'], ['liabilities', 'Passifs (instantané)']] as const;
function Finance({ ctx, today }: { ctx: PrismeCtx; today: string }) {
  const [month, setMonth] = useState(monthOf(today));
  const [status, setStatus] = useState<'real' | 'forecast'>('real');
  const rec = useNatural('journal', `finance:${month}:${status}`);
  const views = financeViews(ctx);
  const forecasts = financeMonths(ctx).filter((j) => j.data.status === 'forecast');
  return (
    <>
      <section className="byk-card">
        <div className="byk-row">
          <label className="byk-field byk-field--inline"><span>Mois</span><input className="byk-input" type="month" max={monthOf(today)} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label>
          <fieldset className="byk-fieldset"><legend>Nature</legend>
            <label className="byk-radio"><input type="radio" name="fs" checked={status === 'real'} onChange={() => setStatus('real')} /> Réel</label>
            <label className="byk-radio"><input type="radio" name="fs" checked={status === 'forecast'} onChange={() => setStatus('forecast')} /> Prévision</label></fieldset>
        </div>
        {rec === undefined ? <p className="byk-muted">Chargement…</p> : <FinanceForm key={`${month}-${status}`} month={month} status={status} rec={rec} />}
        <p className="byk-muted byk-small">Montants en FCFA (XOF). Deux façons de suivre un mois : des totaux saisis ici, ou des transactions par compte (ci-dessous). Elles ne sont jamais additionnées. Données financières exclues par défaut des échanges NEXUS.</p>
      </section>
      {status === 'real' && <FinanceLedger ctx={ctx} today={today} month={month} />}
      <section className="byk-card"><h2 className="byk-sub">Historique</h2>
        {views.length === 0 && forecasts.length === 0 ? <p className="byk-muted">Aucune période enregistrée.</p> : (
          <div className="byk-gridwrap"><table className="byk-table"><thead><tr><th>Mois</th><th>Nature</th><th>Source</th><th>Revenus</th><th>Dépenses</th><th>Épargne nette</th><th>Taux d'épargne</th><th>Patrimoine net</th></tr></thead>
            <tbody>{[...views].reverse().map((m) => (
              <tr key={m.month}><td>{m.month}</td><td>Réel</td><td>{m.source === 'transactions' ? 'Transactions' : 'Totaux saisis'}{m.conflict ? ' (à choisir)' : ''}</td><td>{fmtNum(m.income)}</td><td>{fmtNum(m.expenses)}</td><td>{fmtNum(m.savings)}</td><td>{m.savingsRate == null ? 'N/A' : `${m.savingsRate} %`}</td><td>{fmtNum(m.netWorth)}</td></tr>))}
              {[...forecasts].reverse().map((m) => { const f = financeDerived(m.data as never); return (
              <tr key={m.id}><td>{String(m.data.month)}</td><td>Prévision</td><td>Totaux saisis</td><td>{fmtNum(m.data.income as number ?? null)}</td><td>{fmtNum(m.data.expenses as number ?? null)}</td><td>{fmtNum(f.savings)}</td><td>{f.savingsRate == null ? 'N/A' : `${f.savingsRate} %`}</td><td>{fmtNum(f.netWorth)}</td></tr>); })}</tbody></table></div>
        )}
      </section>
    </>
  );
}
function FinanceForm({ month, status, rec }: { month: string; status: string; rec: LocalObject | null }) {
  const { repo } = useApp();
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries([...FIN_FIELDS.map(([k]) => [k, rec?.data[k] == null ? '' : String(rec.data[k])]), ['scope', String(rec?.data.scope ?? '')], ['note', String(rec?.data.note ?? '')]]));
  const [msg, setMsg] = useState<string | null>(null);
  const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(/\s/g, '').replace(',', '.')));
  const vals = Object.fromEntries(FIN_FIELDS.map(([k]) => [k, num(v[k])]));
  const f = financeDerived(vals as never);
  return (
    <form onSubmit={(e) => { e.preventDefault(); setMsg(null);
      if (Object.values(vals).some((x) => x != null && !Number.isFinite(x))) return setMsg('Montant invalide.');
      if ((vals.income ?? 0) < 0 || (vals.expenses ?? 0) < 0 || (vals.assets ?? 0) < 0 || (vals.liabilities ?? 0) < 0) return setMsg('Les totaux sont positifs (les passifs sont saisis en valeur positive).');
      void repo.upsertNatural('journal', `finance:${month}:${status}`, { kind: 'finance_month', month, status, currency: 'XOF', ...vals, scope: v.scope.trim() || null, note: v.note.trim() || null, recordedAt: new Date().toISOString() } as Data)
        .then(() => setMsg('Période enregistrée localement')).catch((x) => setMsg((x as Error).message)); }}>
      <div className="byk-row">{FIN_FIELDS.map(([k, l]) => <label key={k} className="byk-field byk-field--inline"><span>{l} (FCFA)</span><input className="byk-input" inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} placeholder="À renseigner" /></label>)}</div>
      <label className="byk-field"><span>Périmètre (comptes ou poches inclus)</span><input className="byk-input" value={v.scope} onChange={(e) => setV({ ...v, scope: e.target.value })} /></label>
      <p>Épargne nette : <strong>{fmtNum(f.savings, 'FCFA')}</strong> · Patrimoine net : <strong>{fmtNum(f.netWorth, 'FCFA')}</strong> · Taux d'épargne : <strong>{f.savingsRate == null ? 'non applicable' : `${f.savingsRate} %`}</strong></p>
      <button className="byk-btn byk-btn--primary" type="submit">Enregistrer la période</button>
      {msg && <p className="byk-small" role="status">{msg}</p>}
    </form>
  );
}

const emptySet = (): SetEntry & { reps: number | null } => ({ exercise: '', reps: null, load: null, loadEstimated: false });
function Body({ ctx, today }: { ctx: PrismeCtx; today: string }) {
  const { repo } = useApp();
  const workouts = ctx.journals.filter((j) => j.data.kind === 'workout' && !j.data.trashedAt).sort((a, b) => String(b.data.date).localeCompare(String(a.data.date)));
  const [f, setF] = useState({ date: today, type: '', durationMin: '', notes: '', routineId: '' });
  const [countIt, setCountIt] = useState(true);
  const [rows, setRows] = useState<{ exercise: string; sets: string; reps: string; load: string; est: boolean }[]>([{ exercise: '', sets: '', reps: '', load: '', est: false }]);
  const [msg, setMsg] = useState<string | null>(null);
  const exercises = [...new Set(workouts.flatMap((w) => ((w.data.sets as unknown as SetEntry[]) ?? []).map((s) => s.exercise.trim())).filter(Boolean))];
  const [ex, setEx] = useState('');
  const prog = ex ? exerciseProgress(workouts.map((w) => ({ date: String(w.data.date), sets: (w.data.sets as unknown as SetEntry[]) ?? [] })), ex) : [];
  const bodyRoutines = ctx.routines.filter((r) => r.data.pillar === 'body' && r.data.status === 'active');
  const n = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));
  return (
    <>
      <form className="byk-card" noValidate onSubmit={(e) => { e.preventDefault(); setMsg(null);
        if (f.date > today) return setMsg('Une séance ne peut pas être datée dans le futur.');
        const sets: SetEntry[] = rows.filter((r) => r.exercise.trim()).flatMap((r) => Array.from({ length: Math.max(1, Math.round(n(r.sets) ?? 1)) }, () => ({ exercise: r.exercise.trim(), reps: n(r.reps), load: n(r.load), loadEstimated: r.est })));
        if (!f.type.trim() && sets.length === 0) return setMsg('Indique au moins un type de séance ou un exercice.');
        void repo.create('journal', { kind: 'workout', date: f.date, type: f.type.trim() || null, durationMin: n(f.durationMin), notes: f.notes.trim() || null, routineId: f.routineId || null, sets: sets as unknown as Data[] })
          .then(async (wid) => {
            const r = f.routineId && countIt ? ctx.routines.find((x) => x.id === f.routineId) : null;
            const linked = r ? await countWorkoutForRoutine(repo, r, f.date, n(f.durationMin), wid) : null;
            if (linked?.ok) await repo.update(wid, { countedOccurrence: true });
            setMsg(`Séance enregistrée localement${linked ? ` · ${linked.message}` : ''}`); setRows([{ exercise: '', sets: '', reps: '', load: '', est: false }]); setF({ ...f, notes: '', durationMin: '' }); }); }}>
        <h2 className="byk-sub">Nouvelle séance</h2>
        <div className="byk-row">
          <label className="byk-field byk-field--inline"><span>Date</span><input className="byk-input" type="date" max={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label className="byk-field byk-field--inline"><span>Type</span><input className="byk-input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} placeholder="Musculation, course…" /></label>
          <label className="byk-field byk-field--inline"><span>Durée (min)</span><input className="byk-input" inputMode="numeric" value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: e.target.value })} /></label>
          {bodyRoutines.length > 0 && <label className="byk-field byk-field--inline"><span>Routine liée</span><select className="byk-input" value={f.routineId} onChange={(e) => setF({ ...f, routineId: e.target.value })}><option value="">Aucune</option>{bodyRoutines.map((r) => <option key={r.id} value={r.id}>{String(r.data.title)}</option>)}</select></label>}
          {f.routineId && <label className="byk-radio"><input type="checkbox" checked={countIt} onChange={(e) => setCountIt(e.target.checked)} /> Compter cette séance comme occurrence de la routine (taux et séries PULSE)</label>}
        </div>
        {rows.map((r, i) => (
          <div key={i} className="byk-row">
            <label className="byk-field byk-field--inline"><span>Exercice</span><input className="byk-input" list="byk-ex" value={r.exercise} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, exercise: e.target.value } : x)))} /></label>
            <label className="byk-field byk-field--inline"><span>Séries</span><input className="byk-input" inputMode="numeric" value={r.sets} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, sets: e.target.value } : x)))} /></label>
            <label className="byk-field byk-field--inline"><span>Répétitions</span><input className="byk-input" inputMode="numeric" value={r.reps} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, reps: e.target.value } : x)))} /></label>
            <label className="byk-field byk-field--inline"><span>Charge (kg)</span><input className="byk-input" inputMode="decimal" value={r.load} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, load: e.target.value } : x)))} /></label>
            <label className="byk-radio"><input type="checkbox" checked={r.est} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, est: e.target.checked } : x)))} /> charge estimée</label>
          </div>
        ))}
        <datalist id="byk-ex">{exercises.map((x) => <option key={x} value={x} />)}</datalist>
        <div className="byk-toolbar"><button type="button" className="byk-btn" onClick={() => setRows([...rows, emptySet() as never])}><Icon name="plus" /> Exercice</button></div>
        <label className="byk-field"><span>Notes (facultatives)</span><input className="byk-input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
        <button className="byk-btn byk-btn--primary" type="submit">Enregistrer la séance</button>
        {msg && <p className="byk-small" role="status">{msg}</p>}
        <p className="byk-muted byk-small">Les jours de repos ne sont pas des échecs. Aucun programme ni objectif de poids n'est activé par défaut. En cas de douleur ou de maladie, rien ne t'incite à poursuivre.</p>
      </form>
      <section className="byk-card"><h2 className="byk-sub">Progression d'un exercice</h2>
        {exercises.length === 0 ? <p className="byk-muted">Aucune séance enregistrée.</p> : (
          <>
            <label className="byk-field byk-field--inline"><span>Exercice</span><select className="byk-input" value={ex} onChange={(e) => setEx(e.target.value)}><option value="">Choisir</option>{exercises.map((x) => <option key={x}>{x}</option>)}</select></label>
            {ex && <table className="byk-table"><thead><tr><th>Date</th><th>Séries</th><th>Répétitions</th><th>Charge max</th></tr></thead>
              <tbody>{prog.map((r) => <tr key={r.date}><td>{fmtDay(r.date)}</td><td>{r.sets}</td><td>{fmtNum(r.totalReps)}</td><td>{r.maxLoad == null ? '—' : `${fmtNum(r.maxLoad, 'kg')}${r.estimated ? ' (estimée)' : ''}`}</td></tr>)}</tbody></table>}
          </>
        )}
        <p className="byk-small">Poids et sommeil : active « Poids » ou « Sommeil » dans <Link to="/prisme?onglet=variables">Variables</Link> (facultatif).</p>
      </section>
      <section className="byk-card"><h2 className="byk-sub">Séances</h2>
        {workouts.length === 0 ? <p className="byk-muted">Aucune séance.</p> : <ul className="byk-list">{workouts.slice(0, 30).map((w) => <li key={w.id}>{fmtDay(String(w.data.date))} · {String(w.data.type ?? 'Séance')}{w.data.durationMin ? ` · ${String(w.data.durationMin)} min` : ''} · {((w.data.sets as unknown[]) ?? []).length} série(s)</li>)}</ul>}
      </section>
    </>
  );
}

const PERIOD_FIELDS = [['facts', 'Faits marquants'], ['obstacles', 'Obstacles'], ['adjust', 'Ajustements envisagés (rien n’est modifié automatiquement)']] as const;
function Bilans({ ctx, today }: { ctx: PrismeCtx; today: string }) {
  const [kind, setKind] = useState<'weekly' | 'monthly'>('weekly');
  const lastWeek = addDays(weekStart(today), -7);
  const curMonth = monthOf(today);
  const [from, to] = kind === 'weekly' ? [lastWeek, addDays(lastWeek, 6)] : [`${curMonth}-01`, today];
  const key = kind === 'weekly' ? `weekly:${lastWeek}` : `monthly:${curMonth}`;
  const rec = useNatural('journal', key);
  return (
    <>
      <div className="byk-tabs" role="group" aria-label="Bilan">
        <Link className="byk-btn" to="/bilan">Jour</Link>
        <button className="byk-btn" aria-pressed={kind === 'weekly'} onClick={() => setKind('weekly')}>Semaine</button>
        <button className="byk-btn" aria-pressed={kind === 'monthly'} onClick={() => setKind('monthly')}>Mois</button>
      </div>
      {rec === undefined ? <p className="byk-muted">Chargement…</p> : <PeriodBilan key={key} ctx={ctx} k={key} kind={kind} from={from} to={to} rec={rec} today={today} />}
      <p className="byk-muted byk-small">Bilan de cycle de 90 jours : dans <Link to="/cycle">Cycles</Link>.</p>
    </>
  );
}

function FactsList({ f }: { f: PeriodFacts }) {
  return (
    <ul className="byk-list">
      <li>{f.sessions} session(s) · {f.minutes} min effectives</li>
      <li>Actions terminées : {f.actionsDone.length ? f.actionsDone.join(' · ') : 'aucune'}</li>
      <li>Routines : {f.routines ? `${f.routines.ok}/${f.routines.due} occurrence(s) réussie(s)${f.routines.unknown ? ` · ${f.routines.unknown} inconnue(s)` : ''}` : 'aucune occurrence échue'}</li>
      <li>Rappels CORTEX : {f.reviews} · preuves déclarées : {f.proofs}</li>
      {f.finance !== undefined && <li>Finance du mois : {f.finance ? `revenus ${fmtNum(f.finance.income, 'FCFA')} · dépenses ${fmtNum(f.finance.expenses, 'FCFA')} · épargne nette ${fmtNum(f.finance.savings, 'FCFA')}` : 'totaux réels à renseigner (volet Finance)'}</li>}
    </ul>
  );
}

function PeriodBilan({ ctx, k, kind, from, to, rec, today }: { ctx: PrismeCtx; k: string; kind: 'weekly' | 'monthly'; from: string; to: string; rec: LocalObject | null; today: string }) {
  const { repo } = useApp();
  const f = reviewFacts(ctx, kind, from, to);
  const frozen = rec?.data.validatedAt ? (rec.data.factsSnapshot as unknown as PeriodFacts | undefined) : undefined;
  const changed = frozen ? !sameFacts(frozen, f) : false;
  const versions = (rec?.data.versions as Data[] | undefined) ?? [];
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(PERIOD_FIELDS.map(([x]) => [x, String(rec?.data[x] ?? '')])));
  const [dec, setDec] = useState<string[]>(() => { const d = (rec?.data.decisions as string[] | undefined) ?? []; return [d[0] ?? '', d[1] ?? '', d[2] ?? '']; });
  const [msg, setMsg] = useState<string | null>(null);
  const created = (rec?.data.createdActions as Record<string, string> | undefined) ?? {};
  const save = async (validate: boolean) => {
    try {
      await savePeriodReview(repo, k, { kind, from, to, fields: v, decisions: dec, validate, facts: f, today });
      setMsg(validate ? 'Bilan validé (faits figés) et enregistré localement.' : 'Brouillon enregistré localement.');
    } catch (x) { setMsg(`Non enregistré : ${(x as Error).message}`); }
  };
  return (
    <form className="byk-card" aria-label={kind === 'weekly' ? 'Bilan de la semaine' : 'Bilan du mois'} onSubmit={(e) => { e.preventDefault(); void save(true); }}>
      <h2 className="byk-sub">{kind === 'weekly' ? 'Semaine' : 'Mois'} du {fmtDay(from)} au {fmtDay(to)}{rec?.data.validatedAt ? ' · validé' : ''}</h2>
      {frozen ? (
        <>
          <p className="byk-small byk-muted">Faits figés à la validation du {fmtDay(String(rec?.data.date ?? ''))} :</p>
          <FactsList f={frozen} />
          {changed ? (
            <details className="byk-more" open><summary>Les données ont changé depuis : recalcul actuel</summary>
              <FactsList f={f} />
              <p className="byk-small byk-muted">La version validée reste telle quelle. Valide à nouveau pour figer ce recalcul ; l'ancienne version sera conservée.</p>
            </details>
          ) : <p className="byk-small byk-muted">Le recalcul actuel donne les mêmes faits.</p>}
        </>
      ) : (
        <>
          <p className="byk-small byk-muted">Faits calculés depuis tes données ; ils seront figés à la validation.</p>
          <FactsList f={f} />
        </>
      )}
      {versions.length > 0 && (
        <details className="byk-more"><summary>Versions validées précédentes ({versions.length})</summary>
          <ul className="byk-list">{versions.map((x, i) => <li key={i}><p className="byk-small">Validée le {fmtDay(String(x.date ?? String(x.validatedAt ?? '').slice(0, 10)))}</p>{x.factsSnapshot ? <FactsList f={x.factsSnapshot as unknown as PeriodFacts} /> : <p className="byk-muted byk-small">Faits non figés (version antérieure à cette règle).</p>}</li>)}</ul>
        </details>
      )}
      {PERIOD_FIELDS.map(([x, l]) => <label key={x} className="byk-field"><span>{l}</span><textarea className="byk-input" rows={2} value={v[x]} onChange={(e) => setV({ ...v, [x]: e.target.value })} /></label>)}
      <fieldset className="byk-fieldset byk-fieldset--col"><legend>Trois décisions au plus</legend>
        {dec.map((d, i) => (
          <div key={i} className="byk-row byk-row--center">
            <input className="byk-input" aria-label={`Décision ${i + 1}`} value={d} onChange={(e) => setDec(dec.map((x, j) => (j === i ? e.target.value : x)))} />
            {d.trim() && rec && !created[String(i)] && <button type="button" className="byk-btn byk-btn--sm" onClick={() => void (async () => {
              const id = await repo.create('action', { title: d.trim().slice(0, 120), status: 'draft', origin: 'bilan', history: [] });
              await repo.update(rec.id, { createdActions: { ...created, [String(i)]: id } });
            })()}>Créer l'action (brouillon)</button>}
            {created[String(i)] && <Link to={`/actions?id=${created[String(i)]}`}>action créée</Link>}
          </div>
        ))}
      </fieldset>
      <div className="byk-toolbar"><button className="byk-btn byk-btn--primary" type="submit">Valider le bilan</button><button type="button" className="byk-btn" onClick={() => void save(false)}>Enregistrer le brouillon</button></div>
      {msg && <p className="byk-small" role="status">{msg}</p>}
    </form>
  );
}
