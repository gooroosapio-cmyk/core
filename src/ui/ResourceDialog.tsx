import { useEffect, useState } from 'react';
import { useSettings, useToday } from '../data/hooks';
import * as R from '../data/resources';
import type { BillingFrequency, Resource, ResourceKind, ResourceStatus, SubStatus, Subscription } from '../data/types';
import { parseNumber } from '../domain/goals';
import {
  CURRENCIES, FREQ_LABEL, KIND_LABEL, monthlyCost, annualCost, fmtMoney, safeUrl, secretCheck, STATUS_LABEL, SUB_STATUS_LABEL, UNIT_LABEL,
} from '../domain/resources';
import { Dialog, Icon, toast } from './primitives';

type Form = Omit<Resource, 'id' | 'createdAt' | 'updatedAt' | 'order' | 'taskIds' | 'goalIds' | 'archived' | 'archivedAt' | 'logoId' | 'sub'>;
const TEXT_FIELDS = ['name', 'description', 'utility', 'website', 'appUrl', 'accountId', 'email', 'comment'] as const;

/**
 * Création ou modification d'une fiche ressource (outil, compte, abonnement).
 * Garde-fou visible : aucun mot de passe, phrase de récupération, code MFA ni clé API.
 */
export function ResourceDialog({ resource, initialKind = 'tool', onClose, onSaved, linkTaskId, linkGoalId }: {
  resource?: Resource; initialKind?: ResourceKind; onClose: () => void; onSaved?: (r: Resource) => void; linkTaskId?: string; linkGoalId?: string;
}) {
  const settings = useSettings();
  const today = useToday();
  const editing = !!resource;
  const [f, setF] = useState<Form>(() => ({
    name: resource?.name ?? '', kind: resource?.kind ?? initialKind, icon: resource?.icon ?? '', category: resource?.category ?? '',
    description: resource?.description ?? '', utility: resource?.utility ?? '', website: resource?.website ?? '', appUrl: resource?.appUrl ?? '',
    accountId: resource?.accountId ?? '', email: resource?.email ?? '', status: resource?.status ?? 'active', comment: resource?.comment ?? '',
  }));
  const [s, setS] = useState<Subscription>(() => resource?.sub ?? R.blankSub({ startDate: today }));
  const [price, setPrice] = useState(s.price === null ? '' : String(s.price).replace('.', ','));
  const [otherCur, setOtherCur] = useState(() => (CURRENCIES.some((c) => c.code === s.currency) ? '' : s.currency));
  const [newCat, setNewCat] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [f, s, price, otherCur]);
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));
  const setSub = (p: Partial<Subscription>) => setS((x) => ({ ...x, ...p }));
  const isSub = f.kind === 'subscription';

  const parsedPrice = price.trim() ? parseNumber(price) : null;
  const priceBad = price.trim() !== '' && (parsedPrice === null || parsedPrice < 0);
  const currency = otherCur ? otherCur.trim().toUpperCase() : s.currency;
  const curBad = !!otherCur && !/^[A-Z]{3}$/.test(currency);
  const secretIn = (v: string) => secretCheck(v);
  const fieldError = (k: (typeof TEXT_FIELDS)[number] | 'plan' | 'manageUrl') => {
    const v = k === 'plan' ? s.plan : k === 'manageUrl' ? s.manageUrl : f[k];
    const reason = secretIn(v);
    if (reason) return `Semble contenir ${reason} : à garder dans un gestionnaire de mots de passe, jamais ici.`;
    if ((k === 'website' || k === 'appUrl' || k === 'manageUrl') && v.trim() && !safeUrl(v)) return 'Adresse web invalide (http ou https).';
    if (k === 'email' && v.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())) return 'Adresse e-mail invalide.';
    return null;
  };
  const anyError = [...TEXT_FIELDS, ...(isSub ? (['plan', 'manageUrl'] as const) : [])].some((k) => fieldError(k)) || (isSub && (priceBad || curBad));

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    if (!f.name.trim()) { setError('Donne un nom à la ressource.'); return; }
    if (anyError) { setError('Corrige les champs signalés avant d’enregistrer.'); return; }
    const sub: Subscription | null = isSub ? { ...s, price: parsedPrice, currency, every: Math.max(1, s.every || 1) } : null;
    try {
      let r: Resource;
      const url = (v: string) => (v.trim() ? safeUrl(v) ?? '' : '');
      const clean = { ...f, name: f.name.trim(), website: url(f.website), appUrl: url(f.appUrl), email: f.email.trim(), accountId: f.accountId.trim() };
      if (sub) sub.manageUrl = url(sub.manageUrl);
      if (resource) {
        r = await R.editResource(resource.id, (cur) => ({ ...clean, sub: sub ? { ...sub, evaluations: cur.sub?.evaluations ?? [], payments: cur.sub?.payments ?? [], renewalTaskId: cur.sub?.renewalTaskId ?? null } : cur.sub }));
        toast('Ressource enregistrée.');
      } else {
        r = await R.createResource({ ...clean, sub, taskIds: linkTaskId ? [linkTaskId] : [], goalIds: linkGoalId ? [linkGoalId] : [] });
        toast(linkTaskId ? `« ${r.name} » créée et associée à la tâche.` : `« ${r.name} » ajoutée à tes ressources.`);
      }
      onSaved?.(r);
      onClose();
    } catch (err) { setError((err as Error).message); }
  };

  const m = isSub && parsedPrice !== null && !priceBad ? monthlyCost({ ...s, price: parsedPrice }) : null;
  const y = isSub && parsedPrice !== null && !priceBad ? annualCost({ ...s, price: parsedPrice }) : null;
  const Err = ({ k }: { k: Parameters<typeof fieldError>[0] }) => { const e = fieldError(k); return e ? <span className="byk-field__error" role="alert">{e}</span> : null; };

  return (
    <Dialog title={editing ? `Modifier « ${resource.name} »` : 'Nouvelle ressource'} onClose={onClose} wide footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={() => void submit()}>{editing ? 'Enregistrer' : 'Créer la ressource'}</button>
    </>}>
      <form onSubmit={(e) => void submit(e)}>
        <p className="byk-hint byk-hint--warn"><Icon name="lock" size={18} /> Jamais de mot de passe, phrase de récupération, code MFA ni clé API ici : utilise un gestionnaire de mots de passe dédié. Seul un identifiant non secret peut être noté.</p>
        <fieldset className="byk-field"><legend className="byk-field__label">Type</legend>
          <div className="byk-seg" role="radiogroup" aria-label="Type de ressource">
            {(['tool', 'account', 'subscription'] as ResourceKind[]).map((k) => (
              <label key={k} className={`byk-seg__opt ${f.kind === k ? 'is-on' : ''}`}><input type="radio" name="kind" value={k} checked={f.kind === k} onChange={() => set({ kind: k })} />{KIND_LABEL[k]}</label>
            ))}
          </div>
        </fieldset>
        <div className="byk-row">
          <label className="byk-field byk-grow"><span className="byk-field__label">Nom</span>
            <input className="byk-input" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ex. assistant IA, banque, outil de graphiques" maxLength={120} /><Err k="name" /></label>
          <label className="byk-field byk-narrow"><span className="byk-field__label">Icône (emoji)</span>
            <input className="byk-input" value={f.icon} onChange={(e) => set({ icon: [...e.target.value].slice(0, 2).join('') })} placeholder="🛠" /></label>
        </div>
        <div className="byk-row">
          <label className="byk-field byk-grow"><span className="byk-field__label">Catégorie</span>
            {newCat === null ? (
              <select className="byk-input" value={f.category} onChange={(e) => (e.target.value === '__new' ? setNewCat('') : set({ category: e.target.value }))}>
                <option value="">Sans catégorie</option>
                {[...new Set([...settings.resourceCategories, ...(f.category ? [f.category] : [])])].map((c) => <option key={c} value={c}>{c}</option>)}
                <option value="__new">Nouvelle catégorie…</option>
              </select>
            ) : (
              <span className="byk-inline">
                <input className="byk-input" autoFocus value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Nom de la catégorie" aria-label="Nom de la nouvelle catégorie" />
                <button type="button" className="byk-btn" onClick={() => { const c = newCat.trim(); if (c) { void R.addCategory(c); set({ category: c }); } setNewCat(null); }}>OK</button>
              </span>
            )}</label>
          {!isSub && (
            <label className="byk-field"><span className="byk-field__label">Statut</span>
              <select className="byk-input" value={f.status} onChange={(e) => set({ status: e.target.value as ResourceStatus })}>
                {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></label>
          )}
        </div>
        <label className="byk-field"><span className="byk-field__label">Utilité</span>
          <input className="byk-input" value={f.utility} onChange={(e) => set({ utility: e.target.value })} placeholder="À quoi elle te sert" /><Err k="utility" /></label>
        <label className="byk-field"><span className="byk-field__label">Description</span>
          <textarea className="byk-input" rows={2} value={f.description} onChange={(e) => set({ description: e.target.value })} /><Err k="description" /></label>
        <div className="byk-row">
          <label className="byk-field byk-grow"><span className="byk-field__label">Site web</span>
            <input className="byk-input" inputMode="url" value={f.website} onChange={(e) => set({ website: e.target.value })} placeholder="exemple.com" /><Err k="website" /></label>
          <label className="byk-field byk-grow"><span className="byk-field__label">Lien vers l'application</span>
            <input className="byk-input" inputMode="url" value={f.appUrl} onChange={(e) => set({ appUrl: e.target.value })} placeholder="app.exemple.com" /><Err k="appUrl" /></label>
        </div>
        <div className="byk-row">
          <label className="byk-field byk-grow"><span className="byk-field__label">Identifiant de compte (non secret)</span>
            <input className="byk-input" value={f.accountId} onChange={(e) => set({ accountId: e.target.value })} autoComplete="off" /><Err k="accountId" /></label>
          <label className="byk-field byk-grow"><span className="byk-field__label">Adresse e-mail associée</span>
            <input className="byk-input" type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} autoComplete="off" /><Err k="email" /></label>
        </div>

        {isSub && (
          <fieldset className="byk-fieldset">
            <legend className="byk-hand byk-sheet__title">Abonnement</legend>
            <div className="byk-row">
              <label className="byk-field byk-grow"><span className="byk-field__label">Nom de l'offre</span>
                <input className="byk-input" value={s.plan} onChange={(e) => setSub({ plan: e.target.value })} placeholder="Ex. Pro, Plus, Famille" /><Err k="plan" /></label>
              <label className="byk-field"><span className="byk-field__label">Statut</span>
                <select className="byk-input" value={s.status} onChange={(e) => setSub({ status: e.target.value as SubStatus })}>
                  {Object.entries(SUB_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select></label>
            </div>
            <div className="byk-row">
              <label className="byk-field"><span className="byk-field__label">Prix</span>
                <input className="byk-input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="12 000" aria-invalid={priceBad} />
                {priceBad && <span className="byk-field__error" role="alert">Montant invalide.</span>}</label>
              <label className="byk-field"><span className="byk-field__label">Devise</span>
                <select className="byk-input" value={otherCur ? '__other' : s.currency} onChange={(e) => { if (e.target.value === '__other') setOtherCur('USD'); else { setOtherCur(''); setSub({ currency: e.target.value }); } }}>
                  {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
                  <option value="__other">Autre devise…</option>
                </select></label>
              {otherCur !== '' && (
                <label className="byk-field byk-narrow"><span className="byk-field__label">Code ISO</span>
                  <input className="byk-input" value={otherCur} maxLength={3} onChange={(e) => setOtherCur(e.target.value.toUpperCase())} aria-invalid={curBad} />
                  {curBad && <span className="byk-field__error" role="alert">3 lettres (ex. JPY).</span>}</label>
              )}
              <label className="byk-field"><span className="byk-field__label">Facturation</span>
                <select className="byk-input" value={s.frequency} onChange={(e) => setSub({ frequency: e.target.value as BillingFrequency })}>
                  {Object.entries(FREQ_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select></label>
              {s.frequency === 'custom' && (
                <span className="byk-field"><span className="byk-field__label">Tous les</span>
                  <span className="byk-inline">
                    <input className="byk-input byk-num" type="number" min={1} max={365} value={s.every} onChange={(e) => setSub({ every: Math.max(1, Number(e.target.value) || 1) })} aria-label="Intervalle de facturation" />
                    <select className="byk-input" value={s.unit} onChange={(e) => setSub({ unit: e.target.value as Subscription['unit'] })} aria-label="Unité de l'intervalle">
                      {Object.entries(UNIT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </span></span>
              )}
            </div>
            {m !== null && y !== null && <p className="byk-hint">Estimation normalisée : {fmtMoney(m, currency)} par mois · {fmtMoney(y, currency)} par an.</p>}
            <div className="byk-row">
              <label className="byk-field"><span className="byk-field__label">Date de souscription</span>
                <input type="date" className="byk-input" value={s.startDate ?? ''} onChange={(e) => setSub({ startDate: e.target.value || null })} /></label>
              <label className="byk-field"><span className="byk-field__label">{s.status === 'trial' ? "Fin de l'essai" : s.status === 'cancelling' ? 'Fin de l’abonnement' : 'Prochain renouvellement'}</span>
                <input type="date" className="byk-input" value={s.nextRenewal ?? ''} onChange={(e) => setSub({ nextRenewal: e.target.value || null })} /></label>
              <label className="byk-field"><span className="byk-field__label">Date de rappel</span>
                <input type="date" className="byk-input" value={s.reminderDate ?? ''} max={s.nextRenewal ?? undefined} onChange={(e) => setSub({ reminderDate: e.target.value || null })} /></label>
            </div>
            <label className="byk-switch"><input type="checkbox" checked={s.autoRenew} onChange={(e) => setSub({ autoRenew: e.target.checked })} /> Renouvellement automatique</label>
            <label className="byk-field"><span className="byk-field__label">Lien de gestion ou de résiliation</span>
              <input className="byk-input" inputMode="url" value={s.manageUrl} onChange={(e) => setSub({ manageUrl: e.target.value })} placeholder="exemple.com/compte/abonnement" /><Err k="manageUrl" /></label>
          </fieldset>
        )}

        <label className="byk-field"><span className="byk-field__label">Commentaire libre</span>
          <textarea className="byk-input" rows={2} value={f.comment} onChange={(e) => set({ comment: e.target.value })} /><Err k="comment" /></label>
        {error && <p className="byk-field__error" role="alert">{error}</p>}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
