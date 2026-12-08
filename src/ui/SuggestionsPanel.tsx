import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { RELATION_KINDS, hrefOf, titleOf, typeLabel, type RelationKind } from '../core/links';
import { acceptSuggestion, dismissSuggestion, loadCorpus, resetDismissed, suggestionsFor } from '../core/semantic';
import type { LocalObject } from '../core/types';
import { displayTerm } from '../domain/semantic';

/**
 * Connexions suggérées (§9.6 P2) : objets au vocabulaire proche, calculés sur l'appareil. Rien n'est relié tant que
 * tu ne valides pas ; « Écarter » ne la propose plus. Rapprochement lexical, pas une compréhension du sens.
 */
export function SuggestionsPanel({ obj }: { obj: LocalObject }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="byk-more" onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>Connexions suggérées</summary>
      {open && <Suggestions obj={obj} />}
    </details>
  );
}

function Suggestions({ obj }: { obj: LocalObject }) {
  const { repo } = useApp();
  const data = useLiveQuery(async () => { const c = await loadCorpus(repo); return { c, hits: suggestionsFor(c, obj.id) }; }, [repo, obj.id, obj.updatedAt]);
  const [kind, setKind] = useState<RelationKind>('ASSOCIE_A');
  const [msg, setMsg] = useState<string | null>(null);
  if (!data) return <p className="byk-muted byk-small">Calcul…</p>;
  const { c, hits } = data;
  return (
    <div aria-label="Connexions suggérées">
      <p className="byk-small byk-muted">Proposées d'après les mots communs (titre, texte, alias, tags), calculées sur l'appareil. À toi de juger : rien n'est relié automatiquement.</p>
      {hits.length === 0 ? <p className="byk-muted byk-small">Aucune suggestion pour l'instant.</p> : (
        <>
          <label className="byk-field byk-field--inline"><span>Type de lien si tu valides</span>
            <select className="byk-input" value={kind} onChange={(e) => setKind(e.target.value as RelationKind)}>{RELATION_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
          <ul className="byk-list byk-list--plain">{hits.map((h) => {
            const o = c.objs.get(h.id)!;
            const me = c.ix.docs.get(obj.id)!.doc, other = c.ix.docs.get(h.id)!.doc;
            const words = h.shared.slice(0, 4).map((t) => displayTerm(t, `${me.title} ${me.text}`, `${other.title} ${other.text}`));
            const href = hrefOf(o);
            return (
              <li key={h.id} className="byk-linkrow">
                <span className="byk-muted byk-small">{typeLabel(o.type)} · proximité {Math.round(h.score * 100)} % · mots communs : {words.join(', ')}</span>
                {href ? <Link to={href}>{titleOf(o)}</Link> : <span>{titleOf(o)}</span>}
                <span className="byk-toolbar">
                  <button className="byk-btn byk-btn--sm" aria-label={`Relier à ${titleOf(o)}`} onClick={() => void acceptSuggestion(repo, obj, o, kind, words).then(() => setMsg(`Lien créé vers « ${titleOf(o)} »`)).catch((x) => setMsg((x as Error).message))}>Relier</button>
                  <button className="byk-btn byk-btn--ghost byk-btn--sm" aria-label={`Écarter ${titleOf(o)}`} onClick={() => void dismissSuggestion(repo, obj.id, o.id).then(() => setMsg('Suggestion écartée'))}>Écarter</button>
                </span>
              </li>
            );
          })}</ul>
        </>
      )}
      {c.dismissed.size > 0 && (
        <p className="byk-small byk-muted">{c.dismissed.size} suggestion(s) écartée(s) au total.{' '}
          <button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => void resetDismissed(repo).then(() => setMsg('Suggestions écartées de nouveau proposées'))}>Proposer de nouveau les suggestions écartées</button></p>
      )}
      {msg && <p className="byk-small" role="status">{msg}</p>}
    </div>
  );
}
