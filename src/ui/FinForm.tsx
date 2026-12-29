import { useState, type FormEvent, type ReactNode } from 'react';
import * as F from '../data/finance';
import { useToday } from '../data/hooks';
import { useProjects } from '../data/projects';
import type { FinMove, FinMoveKind } from '../data/types';
import { INCOME_CATEGORIES, MOVE_CATEGORIES } from '../domain/finance';
import { CURRENCIES, MAIN_CURRENCY } from '../domain/resources';
import { Dialog, toast } from './primitives';

export const num = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));
export const useSubmit = <T,>(fn: () => Promise<T>, onDone: (r: T) => void) => {
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); fn().then(onDone, (x: Error) => setErr(x.message)).finally(() => setBusy(false)); };
  return { err, busy, submit };
};
export function Footer({ onClose, busy, label, extra }: { onClose: () => void; busy: boolean; label: string; extra?: ReactNode }) {
  return <>{extra}<span className="byk-grow" /><button type="button" className="byk-btn" onClick={onClose}>Annuler</button><button type="submit" form="fin-form" className="byk-btn byk-btn--accent" disabled={busy}>{label}</button></>;
}
export function CurrencySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <select className="byk-input" value={value} onChange={(e) => onChange(e.target.value)}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</select>;
}

/** Dépense ou revenu : la même fenêtre sert dans Finances et dans un projet. */
export function MoveDialog({ m, kind: k0, projectId: p0, onClose }: { m: FinMove | null; kind: FinMoveKind; projectId?: string; onClose: () => void }) {
  const accounts = F.useFinAccounts();
  const projects = useProjects();
  const today = useToday();
  const [kind, setKind] = useState<FinMoveKind>(k0);
  const [date, setDate] = useState(m?.date ?? today);
  const [amount, setAmount] = useState(m ? String(m.amount) : '');
  const [currency, setCur] = useState(m?.currency ?? MAIN_CURRENCY);
  const [category, setCat] = useState(m?.category ?? '');
  const [label, setLabel] = useState(m?.label ?? '');
  const [accountId, setAcc] = useState(m?.accountId ?? '');
  const [projectId, setProject] = useState(m ? m.projectId ?? '' : p0 ?? '');
  const cats = kind === 'income' ? INCOME_CATEGORIES : MOVE_CATEGORIES;
  const { err, busy, submit } = useSubmit(async () => {
    const n = num(amount);
    if (!Number.isFinite(n) || n <= 0) throw new Error('Montant invalide.');
    const patch = { kind, date, amount: n, currency, category, label, accountId: accountId || null, projectId: projectId || null };
    if (m) await F.updateMove(m.id, patch); else { await F.createMove(patch); toast(kind === 'income' ? 'Revenu enregistré.' : 'Dépense enregistrée.'); }
  }, onClose);
  return (
    <Dialog title={m ? 'Opération' : kind === 'income' ? 'Nouveau revenu' : 'Nouvelle dépense'} onClose={onClose} footer={<Footer onClose={onClose} busy={busy} label="Enregistrer" extra={m && <button type="button" className="byk-btn byk-btn--danger" onClick={() => void F.deleteMove(m.id).then(() => { toast('Opération supprimée.'); onClose(); })}>Supprimer</button>} />}>
      <form id="fin-form" onSubmit={submit}>
        <div className="byk-seg byk-seg--sm" role="radiogroup" aria-label="Type d’opération">
          {([['expense', 'Dépense'], ['income', 'Revenu']] as const).map(([v, l]) => <label key={v} className={`byk-seg__opt ${kind === v ? 'is-on' : ''}`}><input type="radio" name="mk" checked={kind === v} onChange={() => setKind(v)} />{l}</label>)}
        </div>
        <div className="byk-row byk-fin-2">
          <label className="byk-field byk-grow"><span>Montant</span><input className="byk-input" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></label>
          <label className="byk-field"><span>Devise</span><CurrencySelect value={currency} onChange={setCur} /></label>
        </div>
        <label className="byk-field"><span>Date</span><input type="date" className="byk-input" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
        <label className="byk-field"><span>Catégorie</span><select className="byk-input" value={category} onChange={(e) => setCat(e.target.value)}><option value="">—</option>{cats.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
        <label className="byk-field"><span>Libellé</span><input className="byk-input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Marché, carburant, loyer…" /></label>
        {accounts.length > 0 && <label className="byk-field"><span>Compte (facultatif)</span><select className="byk-input" value={accountId} onChange={(e) => setAcc(e.target.value)}><option value="">—</option>{accounts.filter((a) => !a.archived || a.id === accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
        {projects.some((p) => !p.archived || p.id === projectId) && <label className="byk-field"><span>Projet (facultatif)</span><select className="byk-input" value={projectId} onChange={(e) => setProject(e.target.value)}><option value="">Aucun projet</option>{projects.filter((p) => !p.archived || p.id === projectId).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>}
        {err && <p className="byk-field__error" role="alert">{err}</p>}
      </form>
    </Dialog>
  );
}
