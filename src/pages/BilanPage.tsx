import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useNatural, useToday } from '../core/hooks';
import { fmtDay } from '../domain/dates';
import type { LocalObject } from '../core/types';

const FIELDS = [
  ['result', 'Résultat principal de la journée'],
  ['gaps', 'Écarts entre le prévu et le réalisé'],
  ['difficulty', 'Difficulté rencontrée'],
  ['learning', 'Apprentissage'],
  ['nextAction', 'Prochaine action pour demain'],
] as const;

/** Bilan quotidien (S07). Les faits sont calculés depuis les données ; le reste est déclaratif et facultatif. */
export function BilanPage() {
  const today = useToday();
  const journal = useNatural('journal', `daily:${today}`);
  if (journal === undefined) return <p className="byk-muted">Chargement…</p>;
  return <BilanForm key={today} today={today} journal={journal} />;
}

function BilanForm({ today, journal }: { today: string; journal: LocalObject | null }) {
  const { repo } = useApp();
  const facts = useLiveQuery(async () => {
    const sessions = (await repo.list('session')).filter((s) => (s.data.effectiveDate ?? String(s.data.startedAt ?? '').slice(0, 10)) === today && s.data.state !== 'running' && s.data.state !== 'paused');
    const done = (await repo.list('action')).filter((a) => String(a.data.completedAt ?? '').slice(0, 10) === today);
    const captured = (await repo.list('thought')).filter((t) => t.createdAt.slice(0, 10) === today).length;
    const min = Math.round(sessions.reduce((n, s) => n + (typeof s.data.effectiveSec === 'number' ? (s.data.effectiveSec as number) : 0), 0) / 60);
    return { sessions: sessions.length, min, done: done.map((a) => String(a.data.title)), captured };
  }, [repo, today]);
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(FIELDS.map(([k]) => [k, String(journal?.data[k] ?? '')])));
  const [msg, setMsg] = useState<string | null>(null);
  const validated = Boolean(journal?.data.validatedAt);

  async function save(validate: boolean) {
    const patch: Record<string, string | null> = {};
    for (const [k] of FIELDS) patch[k] = vals[k].trim() || null;
    try {
      await repo.upsertNatural('journal', `daily:${today}`, { kind: 'daily', date: today, ...patch, ...(validate ? { validatedAt: new Date().toISOString() } : {}) });
      setMsg(validate ? 'Bilan validé et enregistré localement.' : 'Brouillon enregistré localement.');
    } catch (x) { setMsg(`Non enregistré : ${(x as Error).message}. Ta saisie est conservée.`); }
  }

  return (
    <form className="byk-stack" onSubmit={(e) => { e.preventDefault(); void save(true); }}>
      <header>
        <p className="byk-crumb"><Link to="/">FOCUS</Link> › Bilan</p>
        <h1 className="byk-heading">Bilan · {fmtDay(today)}</h1>
        {validated && <p className="byk-muted">Validé. Tu peux encore le compléter.</p>}
      </header>
      <section className="byk-card">
        <h2 className="byk-sub">Faits du jour</h2>
        {!facts ? <p className="byk-muted">Calcul…</p> : (
          <ul className="byk-list">
            <li>{facts.sessions} session(s) terminée(s) · {facts.min} min effectives</li>
            <li>Actions terminées : {facts.done.length ? facts.done.join(' · ') : 'aucune'}</li>
            <li>Pensées capturées : {facts.captured}</li>
          </ul>
        )}
      </section>
      <section className="byk-card">
        {FIELDS.map(([k, label]) => (
          <label key={k} className="byk-field"><span>{label} (facultatif)</span>
            <textarea className="byk-input" rows={2} value={vals[k]} onChange={(e) => setVals((v) => ({ ...v, [k]: e.target.value }))} /></label>
        ))}
        <p className="byk-muted byk-small">La prochaine action écrite ici n'est pas créée automatiquement : crée-la dans Actions si tu t'y engages.</p>
        <p aria-live="polite">{msg}</p>
        <div className="byk-toolbar">
          <button className="byk-btn byk-btn--primary" type="submit">Valider le bilan</button>
          <button className="byk-btn" type="button" onClick={() => void save(false)}>Enregistrer sans valider</button>
        </div>
      </section>
    </form>
  );
}
