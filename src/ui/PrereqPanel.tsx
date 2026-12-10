import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { conceptEvidence, toLog } from '../core/cortex';
import { hrefOf, titleOf, typeLabel } from '../core/links';
import type { LocalObject } from '../core/types';
import { prerequisitePath, type Edge } from '../domain/graph';
import { LEVELS } from '../domain/revision';

/**
 * Parcours et lacunes (§9.6 P1) : prérequis directs et indirects (relations « Est prérequis de »), ordre d'apprentissage
 * suggéré (du plus profond au plus proche), niveau démontré de chacun et lacunes. Rien n'est créé ni déduit.
 */
export function PrereqPanel({ target }: { target: LocalObject }) {
  const { repo } = useApp();
  const data = useLiveQuery(async () => {
    const [rels, concepts, skills, logs, proofs] = await Promise.all([repo.list('relation'), repo.list('knowledge'), repo.list('skill'), repo.list('review_log'), repo.list('proof')]);
    return { rels, objs: new Map([...concepts, ...skills].filter((o) => o.data.status !== 'merged').map((o) => [o.id, o])), logs: logs.map(toLog), proofs };
  }, [repo, target.id, target.updatedAt]);
  if (!data) return null;
  const edges: Edge[] = data.rels.filter((r) => r.data.status !== 'rejected' && !r.data.trashedAt).map((r) => ({ id: r.id, from: String(r.data.fromId), to: String(r.data.toId), kind: String(r.data.kind) }));
  const { order, cycle } = prerequisitePath(edges, target.id);
  const rows = order.map(({ id, depth }) => {
    const o = data.objs.get(id);
    if (!o) return null;
    if (o.type === 'skill') {
      const apps = data.proofs.filter((p) => p.data.kind === 'application' && p.data.status !== 'rejected' && ((p.data.targetIds as string[]) ?? []).includes(id)).length;
      return { o, depth, level: apps ? 'Appliquée' : 'Non démontrée', gap: apps ? null : 'aucune application valide' };
    }
    const ev = conceptEvidence(o, data.logs, [...data.rels], data.proofs);
    const gap = !o.data.j0 ? 'révisions non activées' : ev.demonstrated < 2 ? 'pas encore retenu (rappel sans aide à J+1 ou plus)' : null;
    return { o, depth, level: LEVELS[ev.demonstrated], gap };
  }).filter(Boolean) as { o: LocalObject; depth: number; level: string; gap: string | null }[];
  const gaps = rows.filter((r) => r.gap);
  return (
    <section aria-label="Parcours et lacunes">
      <h3 className="byk-sub">Parcours et lacunes</h3>
      {rows.length === 0 ? <p className="byk-muted byk-small">Aucun prérequis déclaré. Ajoute des liens « A pour prérequis » dans la rubrique Liens.</p> : (
        <>
          <p className="byk-small">{rows.length} prérequis · {gaps.length} lacune(s). Ordre suggéré : du plus fondamental au plus proche.</p>
          <ol className="byk-list byk-list--plain">{rows.map((r) => (
            <li key={r.o.id} className="byk-small">{hrefOf(r.o) ? <Link to={hrefOf(r.o)!}>{titleOf(r.o)}</Link> : titleOf(r.o)} <span className="byk-muted">({typeLabel(r.o.type)}, niveau {r.depth})</span> · {r.level}{r.gap ? <strong> · lacune : {r.gap}</strong> : ' · acquis'}</li>))}</ol>
        </>
      )}
      {cycle && <p className="byk-warning byk-small">Boucle de prérequis détectée : vérifie les liens (un prérequis ne peut pas dépendre de sa cible).</p>}
    </section>
  );
}
