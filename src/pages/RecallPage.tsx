import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useToday } from '../core/hooks';
import { ORGANS } from '../core/labels';
import { recordAttempt } from '../core/cortex';
import { useCortex, type ConceptView } from '../core/useCortex';
import { addDays, fmtDay } from '../domain/dates';
import { RESULT_LABEL, isSuccess, type RecallResult } from '../domain/revision';

/** S15/S16 — rappel actif : question, réponse libre, correction masquée, aide tracée, autoévaluation. */
export function RecallPage() {
  const today = useToday();
  const data = useCortex(today);
  const [p] = useSearchParams();
  const asked = p.get('c');
  const [done, setDone] = useState<{ title: string; result: RecallResult; next: string | null } | null>(null);
  if (!data) return <p className="byk-muted">Chargement…</p>;
  const v = asked ? data.views.find((x) => x.c.id === asked) : data.queue[0];
  const remaining = data.queue.filter((x) => x.c.id !== v?.c.id).length;
  return (
    <div className="byk-stack byk-session">
      <p className="byk-crumb"><Link to="/cortex?onglet=revisions">{ORGANS.atlas.name} › Révisions</Link> › Rappel</p>
      {done && <AfterAttempt done={done} remaining={data.queue.length} today={today} onNext={() => setDone(null)} />}
      {!done && (!v ? (
        <section className="byk-card"><p>Aucune révision due pour l'instant.</p><Link className="byk-btn" to="/cortex">Retour à la bibliothèque</Link></section>
      ) : !v.sched?.due ? (
        <section className="byk-card"><p>« {String(v.c.data.title)} » n'a pas de révision due aujourd'hui. Un rappel hors échéance ne serait pas compté.</p><Link className="byk-btn" to={`/cortex?c=${v.c.id}`}>Voir la fiche</Link></section>
      ) : v.questions.filter((q) => !q.data.trashedAt).length === 0 ? (
        <section className="byk-card"><p>Ce concept n'a pas de question de rappel.</p><Link className="byk-btn byk-btn--primary" to={`/cortex?c=${v.c.id}`}>Créer une question</Link></section>
      ) : <Attempt key={v.c.id} v={v} today={today} remaining={remaining} onSaved={(r, next) => setDone({ title: String(v.c.data.title), result: r, next })} />)}
    </div>
  );
}

function Attempt({ v, today, remaining, onSaved }: { v: ConceptView; today: string; remaining: number; onSaved: (r: RecallResult, next: string | null) => void }) {
  const { repo, db } = useApp();
  const questions = v.questions.filter((q) => !q.data.trashedAt);
  const q = questions[v.logs.length % questions.length];
  const key = `recall:${v.c.id}`;
  const [answer, setAnswer] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [help, setHelp] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [result, setResult] = useState<RecallResult | ''>('');
  const [conf, setConf] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [startedAt] = useState(Date.now());
  useEffect(() => { void db.drafts.get(key).then((d) => { if (d && typeof d.value === 'string') setAnswer(d.value); setLoaded(true); }); }, [db, key]);
  useEffect(() => { if (!loaded) return; const t = setTimeout(() => void db.drafts.put({ key, value: answer, updatedAt: new Date().toISOString() }), 300); return () => clearTimeout(t); }, [answer, loaded, db, key]);
  const s = v.sched!;
  const what = s.current ? `Jalon J+${s.current.offset}${s.current.lateDays ? ` (${s.current.lateDays} j de retard)` : ''}` : 'Consolidation';

  async function save() {
    if (!result) return setErr('Choisis une évaluation.');
    setErr(null);
    try {
      await recordAttempt(repo, v.c, v.logs, today, { questionId: q.id, answer, result, helpUsed: help, confidence: conf, durationSec: Math.round((Date.now() - startedAt) / 1000) });
      await db.drafts.delete(key);
      const next = result === 'partial' || result === 'incorrect' ? addDays(today, 1) : s.milestones.find((m) => m.date > today && m.state === 'upcoming')?.date ?? null;
      onSaved(result, next);
    } catch (x) { setErr(`Non enregistré : ${(x as Error).message}. Ta réponse est conservée.`); }
  }

  return (
    <section className="byk-card" aria-labelledby="rq">
      <p className="byk-muted byk-small">{String(v.c.data.title)} · {what}{s.toCatchUp.length ? ` · regroupe J+${s.toCatchUp.join(', J+')} (rattrapés, non comptés comme réussites)` : ''}{remaining ? ` · encore ${remaining} après celle-ci` : ''}</p>
      <h1 id="rq" className="byk-title">{String(q.data.prompt)}</h1>
      <label className="byk-field"><span>Ta réponse (de mémoire)</span>
        <textarea className="byk-input" rows={5} value={answer} onChange={(e) => setAnswer(e.target.value)} readOnly={reveal} /></label>
      {!reveal ? (<>
        <fieldset className="byk-fieldset"><legend>Confiance avant correction (facultatif, sert au calibrage COG05)</legend>
          {[25, 50, 75, 100].map((c) => <label key={c} className="byk-radio"><input type="radio" name="conf" checked={conf === c} onChange={() => setConf(c)} /> {c} %</label>)}
          {conf != null && <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setConf(null)}>Effacer</button>}
        </fieldset>
        <div className="byk-toolbar">
          <button className="byk-btn byk-btn--primary" onClick={() => setReveal(true)}>Voir la correction</button>
          {(q.data.hint || q.data.criteria) && !help && <button className="byk-btn" onClick={() => setHelp(true)}>Afficher une aide</button>}
        </div></>
      ) : null}
      {help && <p className="byk-warning">Aide : {String(q.data.hint ?? q.data.criteria)} <span className="byk-small">(la réponse sera notée « avec aide »)</span></p>}
      {reveal && (
        <>
          <div className="byk-compare">
            <div><h2 className="byk-sub">Ta réponse</h2><p className="byk-quote">{answer || <span className="byk-muted">(vide)</span>}</p></div>
            <div><h2 className="byk-sub">Correction</h2><p className="byk-quote">{String(q.data.answer)}</p>{q.data.criteria ? <p className="byk-small">Critères : {String(q.data.criteria)}</p> : null}</div>
          </div>
          <fieldset className="byk-fieldset"><legend>Évaluation</legend>
            {(Object.keys(RESULT_LABEL) as RecallResult[]).map((r) => <label key={r} className="byk-radio"><input type="radio" name="res" checked={result === r} onChange={() => setResult(r)} /> {RESULT_LABEL[r]}</label>)}
          </fieldset>
          {(result === 'partial' || result === 'incorrect') && <p className="byk-muted byk-small">Consolidation demain ({fmtDay(addDays(today, 1))}) ; les jalons suivants restent ancrés à J0.</p>}
          {result === 'unrated' && <p className="byk-muted byk-small">« Non évalué » n'est pas une réussite : le jalon restera dû.</p>}
          <p className="byk-error" role={err ? 'alert' : undefined}>{err}</p>
          <div className="byk-toolbar"><button className="byk-btn byk-btn--primary" onClick={() => void save()}>Enregistrer l'évaluation</button>
            </div>
          <p className="byk-muted byk-small">Ta réponse est verrouillée une fois la correction affichée.</p>
        </>
      )}
    </section>
  );
}

function AfterAttempt({ done, remaining, onNext }: { done: { title: string; result: RecallResult; next: string | null }; remaining: number; today: string; onNext: () => void }) {
  const nav = useNavigate();
  return (
    <section className="byk-card" role="status">
      <h1 className="byk-title">{RESULT_LABEL[done.result]}</h1>
      <p>{done.title} · {isSuccess(done.result) ? 'jalon validé.' : done.result === 'unrated' ? 'jalon toujours dû.' : 'consolidation prévue.'}{done.next ? ` Prochaine révision : ${fmtDay(done.next)}.` : ''}</p>
      <div className="byk-toolbar">
        {remaining > 0 ? <button className="byk-btn byk-btn--primary" onClick={() => { nav('/cortex/rappel'); onNext(); }}>Révision suivante ({remaining})</button> : <p>File terminée pour aujourd'hui.</p>}
        <Link className="byk-btn" to="/cortex?onglet=revisions">Retour à la file</Link>
      </div>
    </section>
  );
}
