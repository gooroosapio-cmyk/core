import { useNavigate } from 'react-router-dom';
import { useLists, useTasks } from '../data/hooks';
import { linkGoal, unlinkGoal } from '../data/resources';
import { useGoals } from '../data/useGoals';
import { useResources } from '../data/useResources';
import type { Goal } from '../data/types';
import { KIND_LABEL, resourceGoals } from '../domain/resources';
import { IconButton, toast } from './primitives';
import { ResourceLogo } from './ResourceParts';

/** Ressources d'un objectif : associées directement, ou utilisées par les tâches de ses listes. */
export function GoalResources({ g }: { g: Goal }) {
  const nav = useNavigate();
  const resources = useResources();
  const goals = useGoals();
  const tasks = useTasks();
  const lists = useLists();
  const rows = resources.filter((r) => !r.archived).map((r) => ({ r, link: resourceGoals(r, goals, tasks, lists).find((x) => x.goal.id === g.id) })).filter((x) => x.link);
  const linkable = resources.filter((r) => !r.archived && !r.goalIds.includes(g.id)).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  return (
    <details className="byk-sheet byk-details" open={rows.length > 0 || undefined}>
      <summary className="byk-hand byk-sheet__title">Ressources ({rows.length})</summary>
      {!rows.length && <p className="byk-muted">Outils, comptes ou abonnements utiles pour atteindre cet objectif.</p>}
      <ul className="byk-plain">{rows.map(({ r, link }) => (
        <li key={r.id} className="byk-history__row">
          <button type="button" className="byk-result" onClick={() => nav(`/ressources/${r.id}`)}>
            <ResourceLogo r={r} size={28} />
            <span className="byk-result__body"><span className="byk-result__title">{r.name}</span>
              <span className="byk-result__origin">{KIND_LABEL[r.kind]} · {link!.direct ? 'associée à l’objectif' : 'utilisée par une tâche de ses listes'}</span></span>
          </button>
          {link!.direct && <IconButton icon="close" label={`Retirer la ressource « ${r.name} » de l'objectif`} onClick={() => void unlinkGoal(r.id, g.id).then(() => toast(`${r.name} retirée de l'objectif.`))} />}
        </li>
      ))}</ul>
      {linkable.length > 0 && (
        <select className="byk-input" aria-label="Associer une ressource à l'objectif" value="" onChange={(e) => e.target.value && void linkGoal(e.target.value, g.id)}>
          <option value="">Associer une ressource…</option>
          {linkable.map((r) => <option key={r.id} value={r.id}>{r.name} · {KIND_LABEL[r.kind].toLowerCase()}</option>)}
        </select>
      )}
    </details>
  );
}
