import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useNatural, useObjects, useToday } from '../core/hooks';
import { FUNCTIONS } from '../core/labels';
import type { LocalObject } from '../core/types';
import { R10_PROPOSALS, REFS, addEntry, confirmProposal, dismissProposal, reviseEntry } from '../core/codex';
import { useCortex } from '../core/useCortex';
import { usedValues } from '../core/cortex';
import { fmtDay } from '../domain/dates';
import { LEVELS } from '../domain/revision';

/** CODEX (S35) — R01–R10 : vues de la mémoire avec origine et date ; inconnu = « À renseigner ». */
export function CodexPage() {
  const today = useToday();
  const entries = useObjects('profile_entry');
  const principles = useObjects('principle');
  const goals = useObjects('goal');
  const decisions = useObjects('decision');
  const milestones = useObjects('milestone');
  const cortex = useCortex(today);
  const setting = useNatural('setting', 'codex');
  if (!entries || !principles || !goals || !decisions || !milestones || !cortex || setting === undefined) return <p className="byk-muted">Chargement…</p>;
  const dismissed = (setting?.data.dismissedR10 as number[] | undefined) ?? [];
  const derived: Record<string, JSX.Element> = {
    R03: cortex.skills.length === 0 ? <Unknown /> : <ul className="byk-list">{cortex.skills.map((s) => <li key={s.id}><Link to={`/cortex?onglet=competences&k=${s.id}`}>{String(s.data.title)}</Link> · déclaré : {s.data.declaredLevel != null ? LEVELS[Number(s.data.declaredLevel)] : 'non précisé'}</li>)}</ul>,
    R06: goals.length === 0 ? <Unknown /> : <ul className="byk-list">{(['active', 'suspended', 'achieved', 'draft'] as const).map((st) => { const g = goals.filter((x) => x.data.status === st); return g.length ? <li key={st}>{({ active: 'Actifs', suspended: 'Suspendus', achieved: 'Atteints', draft: 'Brouillons' })[st]} : {g.map((x) => <Link key={x.id} to={`/horizon?sel=goal:${x.id}`} style={{ marginRight: 8 }}>{String(x.data.title)}</Link>)}</li> : null; })}</ul>,
    R07: cortex.views.length === 0 ? <Unknown /> : <p>{cortex.views.filter((v) => v.c.data.status === 'active').length} concept(s) actif(s), {cortex.views.filter((v) => v.c.data.status === 'captured').length} capturé(s) · domaines : {usedValues(cortex.views.map((v) => v.c), 'domain').join(', ') || 'non précisés'} · <Link to="/cortex">CORTEX</Link></p>,
    R08: decisions.length === 0 ? <Unknown /> : <ul className="byk-list">{decisions.filter((d) => d.data.status === 'decided').slice(0, 8).map((d) => <li key={d.id}><Link to={`/forge?onglet=decisions&d=${d.id}`}>{String(d.data.title)}</Link> · {fmtDay(String(d.data.decidedAt))}</li>)}{decisions.filter((d) => d.data.status === 'decided').length === 0 && <li className="byk-muted">Aucune décision consignée.</li>}</ul>,
    R09: (() => { const ms = milestones.filter((m) => m.data.status === 'done'); const ach = goals.filter((g) => g.data.status === 'achieved'); return ms.length + ach.length + cortex.proofs.length === 0 ? <Unknown /> : <p>{ach.length} objectif(s) atteint(s) · {ms.length} jalon(s) validé(s) · {cortex.proofs.filter((p) => p.data.status !== 'rejected').length} preuve(s) déclarée(s)</p>; })(),
  };
  return (
    <div className="byk-stack">
      <header>
        <h1 className="byk-heading">{FUNCTIONS.profile.name}</h1>
        <p className="byk-muted">{FUNCTIONS.profile.tagline} · dix vues de ta mémoire, pas dix bases. Rien n'est déduit d'un seul événement ; ce qui est inconnu reste « À renseigner ».</p>
      </header>
      <div className="byk-codex">
        {REFS.map((r) => (
          <section key={r.id} className="byk-card" aria-labelledby={`ref-${r.id}`}>
            <h2 id={`ref-${r.id}`} className="byk-sub">{r.id} · {r.title}</h2>
            <p className="byk-muted byk-small">{r.hint}{r.kind === 'derived' ? ' · calculé à partir de tes données' : ''}</p>
            {r.kind === 'derived' ? derived[r.id] : r.id === 'R10'
              ? <Principles items={principles} dismissed={dismissed} today={today} />
              : <Declared refId={r.id} items={entries.filter((e) => e.data.ref === r.id)} today={today} />}
            {r.id === 'R05' && <p className="byk-small">Totaux mensuels : <Link to="/prisme?onglet=finance">PRISME · Finance</Link>.</p>}
          </section>
        ))}
      </div>
    </div>
  );
}

const Unknown = () => <p className="byk-muted">À renseigner</p>;

function Entry({ o, today }: { o: LocalObject; today: string }) {
  const { repo } = useApp();
  const [edit, setEdit] = useState<string | null>(null);
  const versions = (o.data.versions as { text: string; date: string }[] | undefined) ?? [];
  if (edit != null) return (
    <li><form className="byk-row" onSubmit={(e) => { e.preventDefault(); void reviseEntry(repo, o, edit, today).then(() => setEdit(null)); }}>
      <input className="byk-input" aria-label="Nouvelle formulation" value={edit} onChange={(e) => setEdit(e.target.value)} /><button className="byk-btn byk-btn--primary byk-btn--sm" type="submit">Enregistrer</button><button type="button" className="byk-btn byk-btn--sm" onClick={() => setEdit(null)}>Annuler</button></form></li>
  );
  return (
    <li>
      <span>{String(o.data.text)}</span><br />
      <span className="byk-muted byk-small">{String(o.data.source ?? 'Déclaration')} · {fmtDay(String(o.data.date ?? o.createdAt.slice(0, 10)))}{versions.length ? ` · ${versions.length} version(s) antérieure(s)` : ''}</span>
      <span className="byk-toolbar"><button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => setEdit(String(o.data.text))}>Reformuler</button>
        <button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => { if (window.confirm('Retirer cette information (corbeille) ?')) void repo.trash(o.id); }}>Retirer</button></span>
      {versions.length > 0 && <details className="byk-more"><summary>Versions</summary><ul className="byk-list">{versions.map((v, i) => <li key={i}>{fmtDay(v.date)} · {v.text}</li>)}</ul></details>}
    </li>
  );
}

function AddForm({ refId, today }: { refId: string; today: string }) {
  const { repo } = useApp();
  const [t, setT] = useState('');
  return (
    <form className="byk-row" onSubmit={(e) => { e.preventDefault(); if (t.trim()) void addEntry(repo, refId, t, 'Déclaration', today).then(() => setT('')); }}>
      <input className="byk-input" aria-label={`Ajouter à ${refId}`} placeholder="Ajouter une information" value={t} onChange={(e) => setT(e.target.value)} />
      <button className="byk-btn byk-btn--sm" type="submit">Ajouter</button>
    </form>
  );
}

function Declared({ refId, items, today }: { refId: string; items: LocalObject[]; today: string }) {
  return (<>{items.length === 0 ? <Unknown /> : <ul className="byk-list">{items.map((o) => <Entry key={o.id} o={o} today={today} />)}</ul>}<AddForm refId={refId} today={today} /></>);
}

function Principles({ items, dismissed, today }: { items: LocalObject[]; dismissed: number[]; today: string }) {
  const { repo } = useApp();
  const taken = new Set(items.map((p) => p.data.proposalIndex).filter((x) => typeof x === 'number'));
  const pending = R10_PROPOSALS.map((t, i) => ({ t, i })).filter(({ i }) => !taken.has(i) && !dismissed.includes(i));
  const [edit, setEdit] = useState<Record<number, string>>({});
  return (
    <>
      {items.length === 0 && pending.length === 0 ? <Unknown /> : <ul className="byk-list">{items.map((o) => <Entry key={o.id} o={o} today={today} />)}</ul>}
      {pending.length > 0 && (
        <div className="byk-card byk-card--accent">
          <p className="byk-small"><strong>À confirmer</strong> — propositions du cahier des charges. Rien n'est enregistré tant que tu ne confirmes pas.</p>
          <ul className="byk-list">{pending.map(({ t, i }) => (
            <li key={i} className="byk-row byk-row--center">
              <input className="byk-input" aria-label={`Proposition ${i + 1}`} value={edit[i] ?? t} onChange={(e) => setEdit({ ...edit, [i]: e.target.value })} />
              <button className="byk-btn byk-btn--sm byk-btn--primary" onClick={() => void confirmProposal(repo, i, edit[i] ?? t, today)}>Confirmer l'information</button>
              <button className="byk-btn byk-btn--sm" onClick={() => void dismissProposal(repo, i, dismissed)}>Écarter</button>
            </li>))}</ul>
        </div>
      )}
      <AddForm refId="R10" today={today} />
    </>
  );
}
