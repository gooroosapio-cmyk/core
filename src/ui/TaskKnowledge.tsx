import { useSharedList } from '../data/live';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isReviewTask, linkTask, unlinkTask } from '../data/atlas';
import { db } from '../data/db';
import { useToday } from '../data/hooks';
import type { Task } from '../data/types';
import { useDomains } from '../data/useAtlas';
import { KnowledgeDialog } from './KnowledgeDialog';
import { Icon, IconButton } from './primitives';
import { ReviewBadge } from '../views/AtlasView';

/** Connaissances associées à une tâche (relation plusieurs-à-plusieurs, sans cartographie). */
export function TaskKnowledge({ task }: { task: Task }) {
  const today = useToday();
  const doms = useDomains();
  const nav = useNavigate();
  const linked = useLiveQuery(() => db.knowledge.where('taskIds').equals(task.id).toArray(), [task.id]) ?? [];
  const all = useSharedList('knowledge', () => db.knowledge.toArray());
  const [creating, setCreating] = useState(false);
  const linkable = all.filter((k) => !k.archived && !k.taskIds.includes(task.id)).sort((a, b) => a.title.localeCompare(b.title, 'fr'));

  return (
    <section className="byk-sheet" aria-labelledby={`kn-${task.id}`}>
      {isReviewTask(task) && (
        <button type="button" className="byk-btn byk-btn--accent byk-wide byk-mb" onClick={() => nav('/reviser')}><Icon name="brain" size={20} />Ouvrir la session de révision</button>
      )}
      <div className="byk-sheet__head">
        <h3 id={`kn-${task.id}`} className="byk-hand byk-sheet__title">Connaissances{linked.length ? ` (${linked.length})` : ''}</h3>
        <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setCreating(true)}><Icon name="plus" size={18} /> Nouvelle</button>
      </div>
      <ul className="byk-plain">{linked.map((k) => (
        <li key={k.id} className="byk-history__row">
          <button type="button" className="byk-result" onClick={() => nav(`/savoirs/${k.id}`)}>
            <Icon name="atlas" size={18} />
            <span className="byk-result__body"><span className="byk-result__title">{k.title}</span>
              <span className="byk-result__origin">{doms.label(k.domain)}{k.category ? ` · ${k.category}` : ''} · <ReviewBadge k={k} today={today} /></span></span>
          </button>
          <IconButton icon="close" label={`Retirer l'association avec « ${k.title} »`} onClick={() => void unlinkTask(k.id, task.id)} />
        </li>
      ))}</ul>
      {linkable.length > 0 && (
        <select className="byk-input" aria-label="Associer une connaissance existante" value="" onChange={(e) => e.target.value && void linkTask(e.target.value, task.id)}>
          <option value="">Associer une connaissance existante…</option>
          {linkable.map((k) => <option key={k.id} value={k.id}>{k.title}</option>)}
        </select>
      )}
      {!linked.length && !linkable.length && <p className="byk-hint">Ce que tu apprends en faisant cette tâche peut devenir une fiche de connaissance, révisable et conservée après la clôture.</p>}
      {creating && <KnowledgeDialog heading="Nouvelle connaissance" initial={{ title: '', originTaskId: task.id }} onClose={() => setCreating(false)} />}
    </section>
  );
}
