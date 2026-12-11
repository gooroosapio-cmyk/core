import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLists, useNotes, useTasks } from '../data/hooks';
import { useKnowledge } from '../data/useAtlas';
import { useGoals } from '../data/useGoals';
import { search, type SearchHit } from '../domain/views';
import { EmptyState, Icon, type IconName } from '../ui/primitives';
import { useOpenTask, viewPath } from '../ui/nav';

const KIND: Record<SearchHit['kind'], { label: string; icon: IconName }> = {
  task: { label: 'Tâche', icon: 'check' }, step: { label: 'Étape', icon: 'chevron-right' }, note: { label: 'Note', icon: 'edit' },
  list: { label: 'Liste', icon: 'inbox' }, tag: { label: 'Tag', icon: 'link' }, knowledge: { label: 'Connaissance', icon: 'atlas' }, goal: { label: 'Objectif', icon: 'target' },
};

export function SearchView() {
  const tasks = useTasks();
  const notes = useNotes();
  const lists = useLists();
  const knowledge = useKnowledge();
  const goals = useGoals();
  const [q, setQ] = useState(() => sessionStorage.getItem('byk-q') ?? '');
  const [archived, setArchived] = useState(false);
  const { open } = useOpenTask();
  const nav = useNavigate();
  const hits = useMemo(() => search(q, { tasks, notes, lists, knowledge, goals }, archived), [q, tasks, notes, lists, knowledge, goals, archived]);
  const set = (v: string) => { setQ(v); sessionStorage.setItem('byk-q', v); };

  return (
    <div className="byk-view">
      <header className="byk-viewhead"><h1 className="byk-hand byk-viewhead__title">Recherche</h1></header>
      <div className="byk-page">
        <div className="byk-searchbox">
          <Icon name="search" size={22} />
          <input autoFocus type="search" className="byk-input" value={q} onChange={(e) => set(e.target.value)} placeholder="Tâche, note, objectif, connaissance, tag…" aria-label="Rechercher" />
        </div>
        <label className="byk-switch"><input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Inclure archives et corbeille</label>
        {q.trim() && <p className="byk-muted" role="status">{hits.length} résultat{hits.length > 1 ? 's' : ''}</p>}
        {q.trim() && !hits.length && <EmptyState title="Rien trouvé">Essaie un autre mot : la recherche ignore les accents et les majuscules.</EmptyState>}
        <ul className="byk-plain byk-results">
          {hits.map((h) => (
            <li key={`${h.kind}:${h.id}`}>
              <button type="button" className="byk-result" onClick={() => (h.kind === 'list' ? nav(viewPath.list(h.id)) : h.kind === 'knowledge' ? nav(`/atlas/${h.id}`) : h.kind === 'goal' ? nav(`/objectifs/${h.id}`) : open(h.taskId!))}>
                <Icon name={KIND[h.kind].icon} size={20} />
                <span className="byk-result__body">
                  <span className="byk-result__title">{h.title}{h.archived && <span className="byk-tag">archivé</span>}</span>
                  {h.excerpt && <span className="byk-result__excerpt">{h.excerpt}</span>}
                  <span className="byk-result__origin">{KIND[h.kind].label} · {h.origin}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
