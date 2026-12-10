import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useActions, useActiveSession, useNow } from '../core/hooks';
import { FUNCTIONS } from '../core/labels';
import { closeSession, pauseSession, resumeSession, segmentsOf, startSession, type Outcome } from '../core/sessions';
import type { LocalObject } from '../core/types';
import { effectiveSeconds, fmtDuration, needsConfirmation } from '../domain/session';
import { Icon } from '../ui/Icon';

/** PLONGÉE (S05) — minuteur reprenable : l'état vit dans IndexedDB, pas dans l'écran. */
export function SessionPage() {
  const active = useActiveSession();
  const [closing, setClosing] = useState(false);
  const [lastClosed, setLastClosed] = useState<string | null>(null);
  if (active === undefined) return <p className="byk-muted">Chargement…</p>;
  if (lastClosed && !active) return <AfterSession sessionId={lastClosed} />;
  if (!active) return <NoSession />;
  return closing
    ? <Closure s={active} onCancel={() => setClosing(false)} onDone={() => { setLastClosed(active.id); setClosing(false); }} />
    : <Running s={active} onFinish={() => setClosing(true)} />;
}

function Running({ s, onFinish }: { s: LocalObject; onFinish: () => void }) {
  const { repo } = useApp();
  const now = useNow(1000);
  const segs = segmentsOf(s);
  const sec = effectiveSeconds(segs, now);
  const planned = s.data.plannedMin as number | null;
  const running = s.data.state === 'running';
  const doubt = needsConfirmation(segs, planned, now);
  const remaining = planned ? planned * 60 - sec : null;
  return (
    <div className="byk-stack byk-session">
      <p className="byk-crumb"><Link to="/">FOCUS</Link> › {FUNCTIONS.session.name}</p>
      <section className="byk-card byk-card--accent byk-timer" aria-labelledby="sess-title">
        <p className="byk-muted">{running ? 'En cours' : 'En pause'}{planned ? ` · prévu ${planned} min` : ''}</p>
        <h1 id="sess-title" className="byk-title">{String(s.data.label || 'Session libre')}</h1>
        <p className="byk-clock" role="timer" aria-live="off">{fmtDuration(sec)}</p>
        {remaining !== null && <p className="byk-muted">{remaining > 0 ? `${fmtDuration(remaining)} restantes` : 'Durée prévue atteinte : tu peux continuer ou terminer.'}</p>}
        {doubt && <p className="byk-warning" role="alert">La session tourne depuis longtemps (application fermée ou mise en veille ?). Tu pourras corriger la durée à la clôture.</p>}
        <div className="byk-toolbar byk-toolbar--center">
          {running
            ? <button className="byk-btn" onClick={() => void pauseSession(repo, s)}><Icon name="pause" /> Pause</button>
            : <button className="byk-btn" onClick={() => void resumeSession(repo, s)}><Icon name="play" /> Reprendre</button>}
          <button className="byk-btn byk-btn--primary" onClick={onFinish}><Icon name="check" /> Terminer</button>
        </div>
        <p className="byk-muted byk-small">Une idée en tête ? ÉCLAIR (⚡ ou touche N) la garde pour plus tard sans arrêter le minuteur.</p>
      </section>
    </div>
  );
}

function Closure({ s, onCancel, onDone }: { s: LocalObject; onCancel: () => void; onDone: () => void }) {
  const { repo } = useApp();
  const actionObj = useLiveQuery(() => (s.data.actionId ? repo.get(String(s.data.actionId)) : Promise.resolve(undefined)), [s.data.actionId]);
  const measured = effectiveSeconds(segmentsOf(s));
  const [outcome, setOutcome] = useState<Outcome | ''>('');
  const [result, setResult] = useState('');
  const [proof, setProof] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [nextStep, setNextStep] = useState('');
  const [minutes, setMinutes] = useState(String(Math.round(measured / 60)));
  const [keep, setKeep] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const proofRequired = actionObj?.data.proofRequired === true;
  const hasAction = Boolean(s.data.actionId);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!outcome) return setErr('Indique le résultat : complet, partiel ou abandonné.');
    if (outcome === 'complete' && hasAction && proofRequired && !proof.trim() && !proofFile) return setErr(`Preuve exigée pour cette action${actionObj?.data.expectedProof ? ` (${String(actionObj.data.expectedProof)})` : ''}.`);
    if (outcome === 'partial' && hasAction && !nextStep.trim()) return setErr('Note la prochaine étape pour garder l’action ouverte.');
    const m = Number(minutes);
    if (!Number.isFinite(m) || m < 0) return setErr('Durée invalide.');
    setBusy(true); setErr(null);
    try {
      await closeSession(repo, s, { outcome, result, durationSec: Math.round(m * 60), proof, proofFile, proofFileName: proofFile?.name, nextStep, keep });
      onDone();
    } catch (x) { setErr(`Non enregistré : ${(x as Error).message}. Ta saisie est conservée.`); } finally { setBusy(false); }
  }

  return (
    <form className="byk-stack" onSubmit={(e) => void save(e)}>
      <h1 className="byk-heading">Clôture</h1>
      <section className="byk-card">
        <h2 className="byk-title">{String(s.data.label || 'Session libre')}</h2>
        <fieldset className="byk-fieldset"><legend>Résultat obtenu</legend>
          {([['complete', 'Complet'], ['partial', 'Partiel'], ['abandoned', 'Abandonné']] as const).map(([k, l]) => (
            <label key={k} className="byk-radio"><input type="radio" name="outcome" checked={outcome === k} onChange={() => setOutcome(k)} /> {l}</label>
          ))}
        </fieldset>
        <label className="byk-field"><span>Ce qui a été produit (facultatif)</span>
          <textarea className="byk-input" rows={3} value={result} onChange={(e) => setResult(e.target.value)} /></label>
        {outcome === 'complete' && hasAction && (
          <label className="byk-field"><span>Preuve {proofRequired ? <strong>(obligatoire)</strong> : '(facultative)'}</span>
            <input className="byk-input" value={proof} onChange={(e) => setProof(e.target.value)} placeholder={String(actionObj?.data.expectedProof ?? 'lien, référence, description')} /></label>
        )}
        {outcome === 'complete' && hasAction && (
          <label className="byk-field"><span>Fichier de preuve (facultatif, 10 Mo max)</span>
            <input className="byk-input" type="file" onChange={(e) => setProofFile(e.target.files?.[0] ?? null)} />
            <span className="byk-muted byk-small">{proofFile ? `${proofFile.name} · gardé sur l'appareil, envoyé à la prochaine synchronisation.` : 'Une photo ou un document suffit si aucune description n’est donnée.'}</span></label>
        )}
        {outcome === 'partial' && hasAction && (
          <label className="byk-field"><span>Prochaine étape (obligatoire)</span>
            <input className="byk-input" value={nextStep} onChange={(e) => setNextStep(e.target.value)} /></label>
        )}
        {outcome === 'abandoned' && (
          <label className="byk-radio"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Conserver cette session dans l'historique</label>
        )}
        <label className="byk-field"><span>Durée effective (min)</span>
          <input className="byk-input" type="number" min={0} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          <span className="byk-muted byk-small">Mesurée : {fmtDuration(measured)}. Corrige-la si l'application est restée ouverte sans travail.</span></label>
        <p className="byk-muted byk-small">{hasAction ? 'Seul « Complet » termine l’action. La durée n’est pas une preuve.' : 'Session libre : aucune action ne sera modifiée.'}</p>
        <p className="byk-error" role={err ? 'alert' : undefined}>{err}</p>
        <div className="byk-toolbar">
          <button className="byk-btn byk-btn--primary" type="submit" disabled={busy}>Enregistrer le résultat</button>
          <button className="byk-btn" type="button" onClick={onCancel}>Revenir au minuteur</button>
        </div>
      </section>
    </form>
  );
}

/** PIL-07 — après la session, proposer le tri des pensées capturées pendant celle-ci. */
function AfterSession({ sessionId }: { sessionId: string }) {
  const { repo } = useApp();
  const captured = useLiveQuery(async () => (await repo.list('thought')).filter((t) => t.data.duringSessionId === sessionId), [sessionId]);
  return (
    <div className="byk-stack">
      <h1 className="byk-heading">Session enregistrée</h1>
      <section className="byk-card">
        <p>Résultat enregistré localement.</p>
        {captured && captured.length > 0 && <p><strong>{captured.length}</strong> pensée(s) capturée(s) pendant la session : <Link to="/sas">les trier maintenant</Link>.</p>}
        <div className="byk-toolbar"><Link className="byk-btn byk-btn--primary" to="/">Retour à FOCUS</Link><Link className="byk-btn" to="/bilan">Bilan du jour</Link></div>
      </section>
    </div>
  );
}

function NoSession() {
  const { repo } = useApp();
  const nav = useNavigate();
  const actions = useActions();
  const [label, setLabel] = useState('');
  const open = (actions ?? []).filter((a) => !a.trashed && ['todo', 'planned', 'in_progress'].includes(a.status));
  return (
    <div className="byk-stack">
      <h1 className="byk-heading">{FUNCTIONS.session.name}</h1>
      <p className="byk-muted">{FUNCTIONS.session.tagline}. Aucune session en cours.</p>
      <section className="byk-card">
        <h2 className="byk-heading byk-heading--sm">Démarrer sur une action</h2>
        {open.length === 0 ? <p>Aucune action ouverte. <Link to="/actions?nouvelle=1">Créer une action</Link></p> : (
          <ul className="byk-cards">{open.slice(0, 8).map((a) => (
            <li key={a.id}><button className="byk-card byk-item byk-item--row" onClick={() => void startSession(repo, { actionId: a.id, label: a.title, plannedMin: a.estimateMin ?? 25 })}>
              <Icon name="play" /> <span>{a.title}</span></button></li>))}</ul>
        )}
      </section>
      <form className="byk-card" onSubmit={(e) => { e.preventDefault(); void startSession(repo, { actionId: null, label: label.trim() || 'Session libre', plannedMin: 25 }).then(() => nav('/plongee')); }}>
        <h2 className="byk-heading byk-heading--sm">Session libre</h2>
        <label className="byk-field"><span>Sujet (facultatif)</span><input className="byk-input" value={label} onChange={(e) => setLabel(e.target.value)} /></label>
        <button className="byk-btn" type="submit">Démarrer · 25 min</button>
      </form>
    </div>
  );
}
