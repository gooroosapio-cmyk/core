import { useState, type ReactNode } from 'react';
import type { Data } from '../core/types';

export interface FieldSpec {
  k: string; label: string; type?: 'text' | 'textarea' | 'date' | 'number' | 'select' | 'checkbox';
  options?: readonly { id: string; label: string }[]; required?: boolean; hint?: string; advanced?: boolean; placeholder?: string;
  /** Texte libre avec suggestions (datalist) : valeurs déjà utilisées, jamais une liste imposée. */
  suggestions?: readonly string[];
}

const toStr = (v: unknown) => (v === null || v === undefined ? '' : String(v));

/** Formulaire générique : champs vides = inconnus (null), jamais 0 ; champs avancés au second niveau. */
export function FieldsForm({ fields, initial, submitLabel, onSubmit, onCancel, extra }: {
  fields: FieldSpec[]; initial?: Data | null; submitLabel: string; onSubmit: (d: Data) => Promise<void>; onCancel?: () => void; extra?: ReactNode;
}) {
  const [v, setV] = useState<Record<string, string | boolean>>(() => Object.fromEntries(fields.map((f) => [f.k, f.type === 'checkbox' ? initial?.[f.k] === true : toStr(initial?.[f.k])])));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hasAdvanced = fields.some((f) => f.advanced);
  const [more, setMore] = useState(Boolean(initial) && fields.some((f) => f.advanced && toStr(initial?.[f.k]) !== ''));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const missing = fields.filter((f) => f.required && !String(v[f.k]).trim());
    if (missing.length) return setErr(`Champ obligatoire : ${missing.map((f) => f.label).join(', ')}.`);
    const out: Data = {};
    for (const f of fields) {
      const raw = v[f.k];
      if (f.type === 'checkbox') out[f.k] = raw === true;
      else if (f.type === 'number') out[f.k] = String(raw).trim() === '' || !Number.isFinite(Number(raw)) ? null : Number(raw);
      else out[f.k] = String(raw).trim() === '' ? null : String(raw).trim();
    }
    setBusy(true); setErr(null);
    try { await onSubmit(out); } catch (x) { setErr(`Non enregistré : ${(x as Error).message}. Ta saisie est conservée.`); } finally { setBusy(false); }
  }
  const render = (f: FieldSpec) => {
    const id = `ff-${f.k}`;
    const set = (x: string | boolean) => setV((s) => ({ ...s, [f.k]: x }));
    if (f.type === 'checkbox') return <label key={f.k} className="byk-radio"><input type="checkbox" checked={v[f.k] === true} onChange={(e) => set(e.target.checked)} /> {f.label}</label>;
    const input = f.type === 'textarea' ? <textarea id={id} className="byk-input" rows={3} value={String(v[f.k])} onChange={(e) => set(e.target.value)} placeholder={f.placeholder} />
      : f.type === 'select' ? <select id={id} className="byk-input" value={String(v[f.k])} onChange={(e) => set(e.target.value)}><option value="">Non précisé</option>{f.options!.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
      : <input id={id} className="byk-input" type={f.type ?? 'text'} list={f.suggestions?.length ? `${id}-dl` : undefined} inputMode={f.type === 'number' ? 'decimal' : undefined} step={f.type === 'number' ? 'any' : undefined} value={String(v[f.k])} onChange={(e) => set(e.target.value)} placeholder={f.placeholder} />;
    return (
      <label key={f.k} className="byk-field" htmlFor={id}>
        <span>{f.label}{f.required ? <span className="byk-muted"> (obligatoire)</span> : ''}</span>{input}
        {f.suggestions?.length ? <datalist id={`${id}-dl`}>{f.suggestions.map((x) => <option key={x} value={x} />)}</datalist> : null}
        {f.hint && <span className="byk-muted byk-small">{f.hint}</span>}
      </label>
    );
  };
  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      {fields.filter((f) => !f.advanced).map(render)}
      {hasAdvanced && <button type="button" className="byk-btn byk-btn--ghost" aria-expanded={more} onClick={() => setMore((m) => !m)}>{more ? 'Moins de champs' : 'Plus de champs'}</button>}
      {more && fields.filter((f) => f.advanced).map(render)}
      {extra}
      <p className="byk-error" role={err ? 'alert' : undefined}>{err}</p>
      <div className="byk-toolbar">
        <button className="byk-btn byk-btn--primary" type="submit" disabled={busy}>{submitLabel}</button>
        {onCancel && <button className="byk-btn" type="button" onClick={onCancel}>Annuler</button>}
      </div>
    </form>
  );
}
