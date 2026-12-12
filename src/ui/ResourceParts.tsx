import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../data/db';
import { useSettings, useToday } from '../data/hooks';
import * as R from '../data/resources';
import type { Resource, SubDecision, Task } from '../data/types';
import { longDay } from '../domain/dates';
import { parseNumber } from '../domain/goals';
import {
  CURRENCIES, currencyName, DECISION_LABEL, fmtMoney, initials, MAIN_CURRENCY, rateFor,
} from '../domain/resources';
import { isLive, normalize } from '../domain/views';
import { useObjectUrl } from './Markdown';
import { Dialog, Icon, IconButton, toast } from './primitives';

/** Logo chargé, sinon emoji, sinon initiales. Décoratif : le nom est toujours affiché à côté. */
export function ResourceLogo({ r, size = 40 }: { r: Pick<Resource, 'logoId' | 'icon' | 'name' | 'kind'>; size?: number }) {
  const f = useLiveQuery(() => (r.logoId ? db.files.get(r.logoId) : undefined), [r.logoId]);
  const url = useObjectUrl(f?.blob);
  return (
    <span className={`byk-rlogo byk-rlogo--${r.kind}`} style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {url ? <img src={url} alt="" /> : r.icon ? <span className="byk-rlogo__emoji" style={{ fontSize: size * 0.55 }}>{r.icon}</span> : initials(r.name)}
    </span>
  );
}

export function Stars({ score, label }: { score: number; label?: string }) {
  return <span className="byk-stars" role="img" aria-label={label ?? `${score} sur 5`}>{[1, 2, 3, 4, 5].map((i) => <span key={i} className={i <= score ? 'is-on' : ''}>★</span>)}</span>;
}

/** Taux saisis à la main, datés ; jamais présentés comme des taux en temps réel. */
export function RatesDialog({ onClose, currencies }: { onClose: () => void; currencies: string[] }) {
  const { rates } = useSettings();
  const today = useToday();
  const foreign = [...new Set([...currencies, ...rates.map((r) => r.currency)])].filter((c) => c !== MAIN_CURRENCY);
  const [cur, setCur] = useState(foreign[0] ?? 'EUR');
  const [val, setVal] = useState('');
  const [date, setDate] = useState(today);
  const n = parseNumber(val);
  const add = () => {
    if (n === null || n <= 0) { toast('Saisis un taux positif.'); return; }
    void R.setRate(cur, n, date).then(() => { setVal(''); toast(`Taux enregistré : 1 ${cur} = ${fmtMoney(n, MAIN_CURRENCY)}.`); });
  };
  return (
    <Dialog title="Taux de conversion" onClose={onClose} footer={<button type="button" className="byk-btn" onClick={onClose}>Fermer</button>}>
      <p className="byk-hint">La devise principale est le FCFA (XOF). Les montants restent enregistrés dans leur devise d'origine ; un taux sert seulement à calculer un total. Il n'est jamais mis à jour automatiquement : note sa date.</p>
      <div className="byk-row">
        <label className="byk-field"><span className="byk-field__label">Devise</span>
          <select className="byk-input" value={cur} onChange={(e) => setCur(e.target.value)}>
            {[...new Set([...foreign, ...CURRENCIES.map((c) => c.code).filter((c) => c !== MAIN_CURRENCY)])].map((c) => <option key={c} value={c}>{c}</option>)}
          </select></label>
        <label className="byk-field byk-grow"><span className="byk-field__label">1 {cur} = … FCFA</span>
          <input className="byk-input" inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} placeholder={cur === 'EUR' ? '655,957' : ''} /></label>
        <label className="byk-field"><span className="byk-field__label">Date du taux</span>
          <input type="date" className="byk-input" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} /></label>
      </div>
      {cur === 'EUR' && <p className="byk-muted">Repère : la parité FCFA (XOF) / euro est fixe, 1 € = 655,957 FCFA. <button type="button" className="byk-link" onClick={() => setVal('655,957')}>Utiliser cette parité</button></p>}
      <button type="button" className="byk-btn byk-btn--accent" onClick={add}>Enregistrer le taux</button>
      <h3 className="byk-field__label byk-mt">Taux enregistrés</h3>
      {!rates.length && <p className="byk-muted">Aucun taux : les totaux restent séparés par devise.</p>}
      <ul className="byk-plain">{[...rates].sort((a, b) => a.currency.localeCompare(b.currency) || b.date.localeCompare(a.date)).map((r) => {
        const current = rateFor(r.currency, rates)?.date === r.date;
        return (
          <li key={`${r.currency}${r.date}`} className="byk-history__row">
            <span className="byk-grow">1 {r.currency} = {fmtMoney(r.rate, MAIN_CURRENCY)} · saisi pour le {longDay(r.date).toLowerCase()}{current ? ' · utilisé' : ''}</span>
            <IconButton icon="trash" label={`Supprimer le taux ${r.currency} du ${r.date}`} onClick={() => void R.removeRate(r.currency, r.date)} />
          </li>
        );
      })}</ul>
    </Dialog>
  );
}

export function CategoriesDialog({ onClose, resources }: { onClose: () => void; resources: Resource[] }) {
  const { resourceCategories } = useSettings();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ from: string; to: string } | null>(null);
  const count = (c: string) => resources.filter((r) => r.category === c).length;
  return (
    <Dialog title="Catégories de ressources" onClose={onClose} footer={<button type="button" className="byk-btn" onClick={onClose}>Fermer</button>}>
      <form className="byk-inline" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void R.addCategory(name).then(() => setName('')); }}>
        <input className="byk-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nouvelle catégorie" aria-label="Nouvelle catégorie" />
        <button type="submit" className="byk-btn byk-btn--accent">Ajouter</button>
      </form>
      <ul className="byk-plain byk-mt">{resourceCategories.map((c) => (
        <li key={c} className="byk-history__row">
          {editing?.from === c ? (
            <form className="byk-inline byk-grow" onSubmit={(e) => { e.preventDefault(); void R.renameCategory(c, editing.to).then(() => { setEditing(null); toast('Catégorie renommée sur toutes les fiches.'); }); }}>
              <input className="byk-input" autoFocus value={editing.to} onChange={(e) => setEditing({ from: c, to: e.target.value })} aria-label={`Nouveau nom pour ${c}`} />
              <button type="submit" className="byk-btn">Renommer</button>
            </form>
          ) : <span className="byk-grow">{c} <span className="byk-muted">· {count(c)} fiche{count(c) > 1 ? 's' : ''}</span></span>}
          <IconButton icon="edit" label={`Renommer ${c}`} onClick={() => setEditing({ from: c, to: c })} />
          <IconButton icon="trash" label={`Retirer la catégorie ${c}`} onClick={() => void R.removeCategory(c).then(() => toast(count(c) ? `Catégorie retirée. ${count(c)} fiche(s) passent « sans catégorie » ; rien n'est supprimé.` : 'Catégorie retirée.'))} />
        </li>
      ))}</ul>
    </Dialog>
  );
}

/** Confirmation d'un renouvellement réel : l'application n'a aucun accès aux paiements. */
export function RenewDialog({ r, onClose }: { r: Resource; onClose: () => void }) {
  const s = r.sub!;
  const today = useToday();
  const [date, setDate] = useState(s.nextRenewal && s.nextRenewal <= today ? s.nextRenewal : today);
  const [amount, setAmount] = useState(s.price === null ? '' : String(s.price).replace('.', ','));
  const [note, setNote] = useState('');
  const [complete, setComplete] = useState(true);
  const task = useLiveQuery(() => (s.renewalTaskId ? db.tasks.get(s.renewalTaskId) : undefined), [s.renewalTaskId]);
  const n = amount.trim() ? parseNumber(amount) : null;
  const bad = amount.trim() !== '' && (n === null || n < 0);
  const submit = () => {
    if (bad) return;
    void R.confirmRenewal(r.id, { date, amount: n, currency: s.currency, note, completeTask: complete && !!task && task.status === 'todo' })
      .then((ns) => { toast(`Renouvellement enregistré. Prochaine échéance : ${longDay(ns.nextRenewal!).toLowerCase()}.`); onClose(); })
      .catch((e: Error) => toast(e.message));
  };
  return (
    <Dialog title={s.status === 'trial' ? 'Fin d’essai : passer en payant' : 'Confirmer le renouvellement'} onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={submit} disabled={bad}>Confirmer</button>
    </>}>
      <p className="byk-hint">À confirmer seulement si le renouvellement a réellement eu lieu : l'application n'a aucun accès à tes paiements. La prochaine date avance d'une période.</p>
      <div className="byk-row">
        <label className="byk-field"><span className="byk-field__label">Date du prélèvement</span>
          <input type="date" className="byk-input" value={date} onChange={(e) => setDate(e.target.value || today)} /></label>
        <label className="byk-field byk-grow"><span className="byk-field__label">Montant réellement prélevé ({currencyName(s.currency)})</span>
          <input className="byk-input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={bad} placeholder="Laisser vide si inconnu" />
          {bad && <span className="byk-field__error" role="alert">Montant invalide.</span>}</label>
      </div>
      <label className="byk-field"><span className="byk-field__label">Note (facultative)</span>
        <input className="byk-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. hausse de prix" /></label>
      {task && task.status === 'todo' && !task.deletedAt && <label className="byk-switch"><input type="checkbox" checked={complete} onChange={(e) => setComplete(e.target.checked)} /> Terminer la tâche « {task.title} »</label>}
    </Dialog>
  );
}

export function EvalDialog({ r, onClose }: { r: Resource; onClose: () => void }) {
  const today = useToday();
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const [date, setDate] = useState(today);
  const [decision, setDecision] = useState<SubDecision | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const submit = async () => {
    if (!score) { setErr('Choisis une note de 1 à 5.'); return; }
    try {
      await R.addEvaluation(r.id, { score, comment: comment.trim(), date, decision });
      toast(decision === 'cancel' ? 'Évaluation enregistrée. Rien n’est résilié automatiquement : utilise le lien de gestion de l’abonnement.' : 'Évaluation enregistrée.');
      onClose();
    } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Dialog title={`Évaluer l'utilité de ${r.name}`} onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={() => void submit()}>Enregistrer l'évaluation</button>
    </>}>
      <fieldset className="byk-field"><legend className="byk-field__label">Note sur 5</legend>
        <div className="byk-seg" role="radiogroup" aria-label="Note sur 5">
          {[1, 2, 3, 4, 5].map((i) => <label key={i} className={`byk-seg__opt ${score === i ? 'is-on' : ''}`}><input type="radio" name="score" checked={score === i} onChange={() => setScore(i)} />{i} ★</label>)}
        </div></fieldset>
      <label className="byk-field"><span className="byk-field__label">Commentaire (facultatif)</span>
        <textarea className="byk-input" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Usage réel, valeur apportée, alternatives…" /></label>
      <label className="byk-field"><span className="byk-field__label">Date de l'évaluation</span>
        <input type="date" className="byk-input" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} /></label>
      <fieldset className="byk-field"><legend className="byk-field__label">Décision (facultative)</legend>
        <div className="byk-seg" role="radiogroup" aria-label="Décision">
          <label className={`byk-seg__opt ${decision === null ? 'is-on' : ''}`}><input type="radio" name="dec" checked={decision === null} onChange={() => setDecision(null)} />Aucune</label>
          {(Object.keys(DECISION_LABEL) as SubDecision[]).map((d) => <label key={d} className={`byk-seg__opt ${decision === d ? 'is-on' : ''}`}><input type="radio" name="dec" checked={decision === d} onChange={() => setDecision(d)} />{DECISION_LABEL[d]}</label>)}
        </div></fieldset>
      {decision === 'cancel' && <p className="byk-hint">La décision est notée ; l'application ne résilie jamais rien d'elle-même.</p>}
      {err && <p className="byk-field__error" role="alert">{err}</p>}
    </Dialog>
  );
}

/** Associer une tâche existante (recherche sans accents parmi les tâches à faire, puis les autres). */
export function LinkTaskDialog({ r, tasks, listName, onClose }: { r: Resource; tasks: Task[]; listName: Map<string, string>; onClose: () => void }) {
  const [q, setQ] = useState('');
  const linked = new Set(r.taskIds);
  const words = normalize(q).split(/\s+/).filter(Boolean);
  const pool = tasks.filter((t) => isLive(t) && !linked.has(t.id) && words.every((w) => normalize(`${t.title} ${t.tags.join(' ')}`).includes(w)))
    .sort((a, b) => (a.status === 'todo' ? 0 : 1) - (b.status === 'todo' ? 0 : 1) || b.updatedAt.localeCompare(a.updatedAt)).slice(0, 40);
  return (
    <Dialog title="Associer une tâche existante" onClose={onClose} footer={<button type="button" className="byk-btn" onClick={onClose}>Fermer</button>}>
      <input type="search" className="byk-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher une tâche" aria-label="Rechercher une tâche à associer" />
      <ul className="byk-plain byk-mt">{pool.map((t) => (
        <li key={t.id}>
          <button type="button" className="byk-result" onClick={() => void R.linkTask(r.id, t.id).then(() => toast(`« ${t.title} » utilise maintenant ${r.name}. La tâche n'est pas copiée.`))}>
            <Icon name={t.status === 'done' ? 'check' : 'plus'} size={18} />
            <span className="byk-result__body"><span className="byk-result__title">{t.title}</span><span className="byk-result__origin">{listName.get(t.listId) ?? 'Tâches'}{t.status === 'done' ? ' · terminée' : ''}</span></span>
          </button>
        </li>
      ))}</ul>
      {!pool.length && <p className="byk-muted">Aucune tâche ne correspond.</p>}
    </Dialog>
  );
}
