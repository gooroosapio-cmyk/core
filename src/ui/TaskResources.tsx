import { useSharedList } from '../data/live';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../data/db';
import { linkTask, unlinkTask } from '../data/resources';
import type { Task } from '../data/types';
import { KIND_LABEL } from '../domain/resources';
import { Icon, IconButton, toast } from './primitives';
import { ResourceDialog } from './ResourceDialog';
import { ResourceLogo } from './ResourceParts';

/** Ressources utilisées par une tâche (plusieurs-à-plusieurs, sans copie). */
export function TaskResources({ task }: { task: Task }) {
  const nav = useNavigate();
  const linked = useLiveQuery(() => db.resources.where('taskIds').equals(task.id).toArray(), [task.id]) ?? [];
  const all = useSharedList('resources', () => db.resources.toArray());
  const [creating, setCreating] = useState(false);
  const linkable = all.filter((r) => !r.archived && !r.taskIds.includes(task.id)).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  return (
    <section className="byk-sheet" aria-labelledby={`res-${task.id}`}>
      <div className="byk-sheet__head">
        <h3 id={`res-${task.id}`} className="byk-hand byk-sheet__title">Ressources{linked.length ? ` (${linked.length})` : ''}</h3>
        <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setCreating(true)}><Icon name="plus" size={18} /> Nouvelle</button>
      </div>
      <ul className="byk-plain">{linked.map((r) => (
        <li key={r.id} className="byk-history__row">
          <button type="button" className="byk-result" onClick={() => nav(`/ressources/${r.id}`)}>
            <ResourceLogo r={r} size={28} />
            <span className="byk-result__body"><span className="byk-result__title">{r.name}</span>
              <span className="byk-result__origin">{KIND_LABEL[r.kind]}{r.category ? ` · ${r.category}` : ''}{r.archived ? ' · archivée' : ''}</span></span>
          </button>
          <IconButton icon="close" label={`Retirer la ressource « ${r.name} »`} onClick={() => void unlinkTask(r.id, task.id).then(() => toast(`${r.name} retirée de la tâche. La ressource est conservée.`, [{ label: 'Annuler', run: () => void linkTask(r.id, task.id) }]))} />
        </li>
      ))}</ul>
      {linkable.length > 0 && (
        <select className="byk-input" aria-label="Associer une ressource" value="" onChange={(e) => e.target.value && void linkTask(e.target.value, task.id)}>
          <option value="">Associer une ressource…</option>
          {linkable.map((r) => <option key={r.id} value={r.id}>{r.name} · {KIND_LABEL[r.kind].toLowerCase()}</option>)}
        </select>
      )}
      {!linked.length && !linkable.length && <p className="byk-hint">Outils, comptes ou abonnements utiles pour cette tâche.</p>}
      {creating && <ResourceDialog linkTaskId={task.id} onClose={() => setCreating(false)} />}
    </section>
  );
}
