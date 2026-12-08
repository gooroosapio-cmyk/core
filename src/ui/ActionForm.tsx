import { useState } from 'react';
import type { Data } from '../core/types';
import type { Action } from '../domain/action';
import { IMPACT_LABEL } from '../domain/action';
import { PILLARS } from '../domain/pillars';

export interface ActionDraft {
  title: string; impact: string; priority: string; dueDate: string; dueIsHard: boolean; plannedDate: string; plannedTime: string;
  estimateMin: string; minDurationMin: string; proofRequired: boolean; expectedProof: string; pillar: string; dependsOn: string[];
  projectId: string; goalId: string;
}

export const draftFrom = (a?: Action | null): ActionDraft => ({
  title: a?.title ?? '', impact: a?.impact ?? '', priority: a?.priority ? String(a.priority) : '', dueDate: a?.dueDate ?? '',
  dueIsHard: a?.dueIsHard ?? false, plannedDate: a?.plannedDate ?? '', plannedTime: a?.plannedTime ?? '', estimateMin: a?.estimateMin != null ? String(a.estimateMin) : '',
  minDurationMin: a?.minDurationMin != null ? String(a.minDurationMin) : '', proofRequired: a?.proofRequired ?? false,
  expectedProof: a?.expectedProof ?? '', pillar: a?.pillar ?? '', dependsOn: a?.dependsOn ?? [],
  projectId: a?.projectId ?? '', goalId: a?.goalId ?? '',
});

const n = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.round(Number(v))));

/** Champs vides = inconnus (null), jamais 0. */
export function draftToData(d: ActionDraft): Data {
  return {
    title: d.title.trim(), impact: d.impact || null, priority: d.priority ? Number(d.priority) : null,
    dueDate: d.dueDate || null, dueIsHard: d.dueDate ? d.dueIsHard : false, plannedDate: d.plannedDate || null, plannedTime: d.plannedDate && /^\d{2}:\d{2}$/.test(d.plannedTime) ? d.plannedTime : null,
    estimateMin: n(d.estimateMin), minDurationMin: n(d.minDurationMin), proofRequired: d.proofRequired,
    expectedProof: d.expectedProof.trim() || null, pillar: d.pillar || null, dependsOn: d.dependsOn,
    projectId: d.projectId || null, goalId: d.goalId || null,
  };
}

/** Formulaire d'action : seul le libellé est obligatoire ; les champs avancés restent au second niveau. */
export interface Ref { id: string; title: string }
export function ActionForm({ initial, others, submitLabel, onSubmit, onCancel, prefill, projects = [], goals = [] }: {
  initial?: Action | null; others: Action[]; submitLabel: string; prefill?: Partial<ActionDraft>; projects?: Ref[]; goals?: Ref[];
  onSubmit: (data: Data) => Promise<void>; onCancel?: () => void;
}) {
  const [d, setD] = useState<ActionDraft>(() => ({ ...draftFrom(initial), ...prefill }));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(Boolean(initial));
  const set = <K extends keyof ActionDraft>(k: K, v: ActionDraft[K]) => setD((x) => ({ ...x, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!d.title.trim()) { setErr('Décris l’action par un verbe et un résultat (ex. « Envoyer le devis à Awa »).'); return; }
    setBusy(true); setErr(null);
    try { await onSubmit(draftToData(d)); } catch (x) { setErr(`Non enregistré : ${(x as Error).message}. Ta saisie est conservée.`); } finally { setBusy(false); }
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      <label className="byk-field"><span>Action <span className="byk-muted">(obligatoire)</span></span>
        <input className="byk-input" value={d.title} onChange={(e) => set('title', e.target.value)} placeholder="Verbe + résultat"
          aria-invalid={Boolean(err) && !d.title.trim()} aria-describedby="af-err" autoFocus={!initial} /></label>
      <div className="byk-row">
        <label className="byk-field byk-field--inline"><span>Impact</span>
          <select className="byk-input" value={d.impact} onChange={(e) => set('impact', e.target.value)}>
            <option value="">Non précisé</option>{Object.entries(IMPACT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></label>
        <label className="byk-field byk-field--inline"><span>Échéance</span>
          <input className="byk-input" type="date" value={d.dueDate} onChange={(e) => set('dueDate', e.target.value)} /></label>
      </div>
      {d.dueDate && (
        <label className="byk-radio"><input type="checkbox" checked={d.dueIsHard} onChange={(e) => set('dueIsHard', e.target.checked)} /> Échéance réelle (engagement, conséquence si dépassée)</label>
      )}
      {(projects.length > 0 || goals.length > 0) && (
        <div className="byk-row">
          {projects.length > 0 && <label className="byk-field byk-field--inline"><span>Projet</span>
            <select className="byk-input" value={d.projectId} onChange={(e) => set('projectId', e.target.value)}>
              <option value="">Aucun</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>}
          {goals.length > 0 && <label className="byk-field byk-field--inline"><span>Objectif</span>
            <select className="byk-input" value={d.goalId} onChange={(e) => set('goalId', e.target.value)}>
              <option value="">Aucun</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}</select></label>}
        </div>
      )}
      <button type="button" className="byk-btn byk-btn--ghost" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Masquer les détails' : 'Plus de détails (facultatif)'}</button>
      {more && (
        <div>
          <div className="byk-row">
            <label className="byk-field byk-field--inline"><span>Priorité</span>
              <select className="byk-input" value={d.priority} onChange={(e) => set('priority', e.target.value)}>
                <option value="">Non précisée</option><option value="1">1 — haute</option><option value="2">2</option><option value="3">3 — basse</option>
              </select></label>
            <label className="byk-field byk-field--inline"><span>Date planifiée</span>
              <input className="byk-input" type="date" value={d.plannedDate} onChange={(e) => set('plannedDate', e.target.value)} /></label>
            {d.plannedDate && <label className="byk-field byk-field--inline"><span>Heure de démarrage prévue</span>
              <input className="byk-input" type="time" value={d.plannedTime} onChange={(e) => set('plannedTime', e.target.value)} /></label>}
          </div>
          <div className="byk-row">
            <label className="byk-field byk-field--inline"><span>Durée estimée (min)</span>
              <input className="byk-input" type="number" inputMode="numeric" min={0} value={d.estimateMin} onChange={(e) => set('estimateMin', e.target.value)} /></label>
            <label className="byk-field byk-field--inline"><span>Durée minimale utile (min)</span>
              <input className="byk-input" type="number" inputMode="numeric" min={0} value={d.minDurationMin} onChange={(e) => set('minDurationMin', e.target.value)} /></label>
          </div>
          <label className="byk-field"><span>Pilier</span>
            <select className="byk-input" value={d.pillar} onChange={(e) => set('pillar', e.target.value)}>
              <option value="">Non précisé</option>{PILLARS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select></label>
          <label className="byk-radio"><input type="checkbox" checked={d.proofRequired} onChange={(e) => set('proofRequired', e.target.checked)} /> Preuve exigée pour la considérer terminée</label>
          {d.proofRequired && (
            <label className="byk-field"><span>Preuve attendue</span>
              <input className="byk-input" value={d.expectedProof} onChange={(e) => set('expectedProof', e.target.value)} placeholder="ex. lien du document envoyé" /></label>
          )}
          {others.length > 0 && (
            <fieldset className="byk-fieldset byk-fieldset--col"><legend>Dépend de (prérequis)</legend>
              {others.slice(0, 30).map((o) => (
                <label key={o.id} className="byk-radio"><input type="checkbox" checked={d.dependsOn.includes(o.id)}
                  onChange={(e) => set('dependsOn', e.target.checked ? [...d.dependsOn, o.id] : d.dependsOn.filter((x) => x !== o.id))} /> {o.title}</label>
              ))}
            </fieldset>
          )}
        </div>
      )}
      <p id="af-err" className="byk-error" role={err ? 'alert' : undefined}>{err}</p>
      <div className="byk-toolbar">
        <button className="byk-btn byk-btn--primary" disabled={busy} type="submit">{submitLabel}</button>
        {onCancel && <button className="byk-btn" type="button" onClick={onCancel}>Annuler</button>}
      </div>
    </form>
  );
}
