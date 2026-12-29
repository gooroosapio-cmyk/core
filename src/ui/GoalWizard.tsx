import { useState } from 'react';
import * as G from '../data/goals';
import type { Goal, GoalPriority, GoalUnit } from '../data/types';
import { parseNumber, PRIORITY_LABEL, SMART_NAMES, smartCheck, UNIT_LABEL, type SmartKey } from '../domain/goals';
import { Dialog, Icon, toast, useCompact } from './primitives';

const STEPS: SmartKey[] = ['S', 'M', 'A', 'R', 'T'];
const numText = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

/**
 * Création guidée (et modification des critères) d'un objectif SMART.
 * Un brouillon s'enregistre à tout moment ; la complétude est vérifiée, pas l'atteignabilité.
 */
export function GoalWizard({ goal, today, onClose, onSaved }: { goal?: Goal; today: string; onClose: () => void; onSaved?: (g: Goal) => void }) {
  const [d, setD] = useState<Goal>(() => goal ?? G.blankGoal({ title: '', start: today }));
  const [initialText, setInitialText] = useState(numText(goal?.initial ?? null));
  const [targetText, setTargetText] = useState(numText(goal?.target ?? null));
  const [step, setStep] = useState<SmartKey>('S');
  const [busy, setBusy] = useState(false);
  // Création : 3 informations suffisent (titre, cible chiffrée, date limite) ; le plan SMART complet reste à un toucher.
  const [full, setFull] = useState(!!goal);
  const compact = useCompact();
  const set = (p: Partial<Goal>) => setD((x) => ({ ...x, ...p }));
  const current: Goal = { ...d, initial: parseNumber(initialText), target: parseNumber(targetText) };
  const check = smartCheck(current);
  const badNumber = (t: string) => t.trim() !== '' && parseNumber(t) === null;
  const i = STEPS.indexOf(step);

  const save = async (state?: Goal['state']) => {
    if (badNumber(initialText) || badNumber(targetText)) { setStep('M'); toast('Valeur numérique invalide (exemple : 1 250,5).'); return; }
    if (!current.title.trim()) { setStep('S'); toast("Donne au moins un titre à l'objectif."); return; }
    setBusy(true);
    try {
      const out: Goal = { ...current, title: current.title.trim(), ...(state ? { state } : {}) };
      if (!full && out.initial === null && out.target !== null) out.initial = 0; // départ à 0 par défaut
      if (goal) {
        // Seuls les champs du formulaire sont enregistrés : état, listes, bilan et dates de clôture ne sont jamais écrasés.
        const { title, description, domain, priority, specific, outcome, indicator, unit, unitLabel, initial, target, means, skills, obstacles, why, coherence, constraints, start, deadline } = out;
        await G.updateGoal(goal.id, { title, description, domain, priority, specific, outcome, indicator, unit, unitLabel, initial, target, means, skills, obstacles, why, coherence, constraints, start, deadline });
        onSaved?.(out);
      }
      else { const g = await G.createGoal(out); onSaved?.(g); }
      if (!goal) toast(state === 'active' ? (check.complete ? 'Objectif SMART activé.' : full ? 'Objectif activé. Certains critères SMART restent à compléter.' : 'Objectif créé. Complète le plan SMART depuis la fiche quand tu veux.') : 'Brouillon enregistré.');
      onClose();
    } finally { setBusy(false); }
  };

  const field = (label: string, key: keyof Goal, opts: { rows?: number; hint?: string; placeholder?: string } = {}) => (
    <label className="byk-field"><span className="byk-field__label">{label}</span>
      {opts.rows ? <textarea className="byk-input" rows={opts.rows} value={String(d[key] ?? '')} placeholder={opts.placeholder} onChange={(e) => set({ [key]: e.target.value } as Partial<Goal>)} />
        : <input className="byk-input" value={String(d[key] ?? '')} placeholder={opts.placeholder} onChange={(e) => set({ [key]: e.target.value } as Partial<Goal>)} />}
      {opts.hint && <span className="byk-hint">{opts.hint}</span>}
    </label>
  );

  if (!full) {
    return (
      <Dialog title="Nouvel objectif" onClose={onClose} footer={<>
        <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setFull(true)}>Plan SMART complet</button>
        <span className="byk-dialog__sp" />
        <button type="submit" form="byk-gquick" className="byk-btn byk-btn--accent" disabled={busy || !d.title.trim()}>Créer l'objectif</button>
      </>}>
        <form id="byk-gquick" className="byk-wizard" onSubmit={(e) => { e.preventDefault(); void save('active'); }}>
          <label className="byk-field"><span className="byk-field__label">Titre de l'objectif</span>
            <input className="byk-input" autoFocus value={d.title} placeholder="Ex. Épargner 600 000 FCFA" onChange={(e) => set({ title: e.target.value })} /></label>
          <div className="byk-gquick__target">
            <label className="byk-field"><span className="byk-field__label">Valeur cible</span>
              <input className="byk-input" inputMode="decimal" value={targetText} onChange={(e) => setTargetText(e.target.value)} aria-invalid={badNumber(targetText) || undefined} />
              {badNumber(targetText) && <span className="byk-field__error">Nombre invalide.</span>}</label>
            <label className="byk-field"><span className="byk-field__label">Unité</span>
              <select className="byk-input" value={d.unit} onChange={(e) => set({ unit: e.target.value as GoalUnit })}>
                {Object.entries(UNIT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          </div>
          <label className="byk-field"><span className="byk-field__label">Date limite</span>
            <input type="date" className="byk-input" value={d.deadline ?? ''} min={d.start ?? undefined} onChange={(e) => set({ deadline: e.target.value || null })} /></label>
          <p className="byk-hint">Départ à 0, début aujourd’hui.</p>
        </form>
      </Dialog>
    );
  }

  return (
    <Dialog wide title={goal ? 'Critères SMART' : 'Nouvel objectif SMART'} onClose={onClose} footer={<>
      {!goal && <button type="button" className="byk-btn" disabled={busy} onClick={() => void save('draft')}>Enregistrer en brouillon</button>}
      <span className="byk-dialog__sp" />
      {i > 0 && <button type="button" className="byk-btn" onClick={() => setStep(STEPS[i - 1])}><Icon name="arrow-left" size={18} />Précédent</button>}
      {i < STEPS.length - 1 && <button type="button" className="byk-btn byk-btn--accent" onClick={() => setStep(STEPS[i + 1])}>Suivant<Icon name="arrow-right" size={18} /></button>}
      {i === STEPS.length - 1 && (goal
        ? <button type="button" className="byk-btn byk-btn--accent" disabled={busy} onClick={() => void save()}>Enregistrer</button>
        : <button type="button" className="byk-btn byk-btn--accent" disabled={busy} onClick={() => void save('active')}>Activer l'objectif</button>)}
      {goal && i < STEPS.length - 1 && <button type="button" className="byk-btn" disabled={busy} onClick={() => void save()}>Enregistrer</button>}
    </>}>
      {compact && (
        <div className="byk-stepper" aria-hidden>
          <p className="byk-stepper__text">Étape {i + 1} sur {STEPS.length} · {SMART_NAMES[step]}</p>
          <span className="byk-stepper__track"><span className="byk-stepper__fill" style={{ width: `${((i + 1) / STEPS.length) * 100}%` }} /></span>
        </div>
      )}
      <div className={`byk-smartsteps ${compact ? 'byk-sr' : ''}`} role="tablist" aria-label="Dimensions SMART">
        {STEPS.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={step === k} className={`byk-smartstep ${step === k ? 'is-on' : ''} ${check.ok[k] ? 'is-ok' : ''}`} onClick={() => setStep(k)}>
            <span className="byk-smartstep__letter" aria-hidden>{k}</span>
            <span className="byk-smartstep__name">{SMART_NAMES[k]}</span>
            <span className="byk-sr">{check.ok[k] ? ' : complet' : ' : à compléter'}</span>
          </button>
        ))}
      </div>

      <form className="byk-wizard" onSubmit={(e) => { e.preventDefault(); if (i < STEPS.length - 1) setStep(STEPS[i + 1]); }}>
        {step === 'S' && <>
          {field("Titre de l'objectif", 'title', { placeholder: 'Ex. Constituer une épargne de précaution' })}
          {field("Quel est l'objectif précis ?", 'specific', { rows: 2 })}
          {field('Quel résultat souhaites-tu obtenir ?', 'outcome', { rows: 2 })}
          <div className="byk-kgrid">
            {field('Domaine personnel', 'domain', { placeholder: 'Finances, santé, carrière…' })}
            <label className="byk-field"><span className="byk-field__label">Priorité</span>
              <select className="byk-input" value={d.priority} onChange={(e) => set({ priority: e.target.value as GoalPriority })}>
                {Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          </div>
          {field('Description (facultative)', 'description', { rows: 2 })}
        </>}
        {step === 'M' && <>
          {field('Quel indicateur permet de mesurer la progression ?', 'indicator', { placeholder: 'Ex. Montant épargné' })}
          <div className="byk-kgrid">
            <label className="byk-field"><span className="byk-field__label">Unité</span>
              <select className="byk-input" value={d.unit} onChange={(e) => set({ unit: e.target.value as GoalUnit })}>
                {Object.entries(UNIT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            {(d.unit === 'currency' || d.unit === 'custom') && field(d.unit === 'currency' ? 'Devise' : 'Nom de l’unité', 'unitLabel', { placeholder: d.unit === 'currency' ? 'EUR, USD…' : 'séances, livres…' })}
          </div>
          <div className="byk-kgrid">
            <label className="byk-field"><span className="byk-field__label">Valeur initiale</span>
              <input className="byk-input" inputMode="decimal" value={initialText} onChange={(e) => setInitialText(e.target.value)} aria-invalid={badNumber(initialText) || undefined} />
              {badNumber(initialText) && <span className="byk-field__error">Nombre invalide.</span>}</label>
            <label className="byk-field"><span className="byk-field__label">Valeur cible</span>
              <input className="byk-input" inputMode="decimal" value={targetText} onChange={(e) => setTargetText(e.target.value)} aria-invalid={badNumber(targetText) || undefined} />
              {badNumber(targetText) && <span className="byk-field__error">Nombre invalide.</span>}</label>
          </div>
          {current.initial !== null && current.target !== null && (
            current.initial === current.target
              ? <p className="byk-field__error" role="alert">Les valeurs initiale et cible sont identiques : la progression ne peut pas être calculée. Corrige l'une des deux.</p>
              : <p className="byk-hint">Objectif {current.target > current.initial ? 'à la hausse' : 'à la baisse'} : la progression se calcule dans ce sens.</p>
          )}
        </>}
        {step === 'A' && <>
          {field('Quels moyens sont disponibles ?', 'means', { rows: 2 })}
          {field('Quelles compétences sont nécessaires ?', 'skills', { rows: 2 })}
          {field('Quels obstacles doivent être surmontés ?', 'obstacles', { rows: 2 })}
        </>}
        {step === 'R' && <>
          {field('Pourquoi cet objectif est-il important ?', 'why', { rows: 2 })}
          {field('Est-il cohérent avec ta situation actuelle ?', 'coherence', { rows: 2 })}
          {field('Quelles contraintes faut-il prendre en compte ?', 'constraints', { rows: 2 })}
        </>}
        {step === 'T' && <>
          <div className="byk-kgrid">
            <label className="byk-field"><span className="byk-field__label">Date de début</span>
              <input type="date" className="byk-input" value={d.start ?? ''} onChange={(e) => set({ start: e.target.value || null })} /></label>
            <label className="byk-field"><span className="byk-field__label">Date limite</span>
              <input type="date" className="byk-input" value={d.deadline ?? ''} min={d.start ?? undefined} onChange={(e) => set({ deadline: e.target.value || null })} /></label>
          </div>
          <div className={`byk-smartsum ${check.complete ? 'is-ok' : ''}`} role="status">
            {check.complete
              ? <p><Icon name="check" size={18} /> Tous les critères SMART sont renseignés.</p>
              : <><p>Critères à compléter (tu peux aussi enregistrer un brouillon) :</p>
                <ul>{STEPS.filter((k) => !check.ok[k]).map((k) => <li key={k}><strong>{k}</strong> — {SMART_NAMES[k]} : {check.missing[k].join(', ')}</li>)}</ul></>}
            <p className="byk-hint">B.I.KUGAN vérifie que les champs sont remplis ; il ne peut pas garantir que l'objectif est réellement atteignable.</p>
          </div>
        </>}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Dialog>
  );
}
