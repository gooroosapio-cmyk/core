import { useMemo, useState } from 'react';
import { FilterBar } from '../ui/FilterBar';
import { SearchToggle } from '../ui/SearchToggle';
import { useNavigate } from 'react-router-dom';
import { useTasks, useToday } from '../data/hooks';
import { useKnowledge } from '../data/useAtlas';
import type { AtlasDomain, Knowledge, Mastery } from '../data/types';
import { categoriesFor, DOMAIN_ICON, DOMAIN_LABEL, DOMAINS, EMPTY_FILTER, filterKnowledge, type KnowledgeFilter, type KnowledgeSort } from '../domain/atlas';
import { relDay } from '../domain/dates';
import { dueState, isDue, MASTERY_LABEL, STEP_LABEL } from '../domain/review';
import { KnowledgeDialog } from '../ui/KnowledgeDialog';
import { tagTone } from '../ui/tagTone';
import { EmptyState, Icon, MainAction } from '../ui/primitives';

const SORTS: Record<KnowledgeSort, string> = { learned: "Date d'apprentissage", next: 'Prochaine révision', title: 'Titre', updated: 'Dernière modification' };

export function ReviewBadge({ k, today }: { k: Knowledge; today: string }) {
  const s = dueState(k.review, today);
  if (s === 'off') return <span className="byk-rbadge is-off">Révision désactivée</span>;
  if (s === 'done') return <span className="byk-rbadge is-done">Cycle terminé</span>;
  // Pastille courte : « En retard · 14 déc. » plutôt que « J+1 (nouvelle tentative) · en retard, lun. 14 déc. ».
  if (s === 'overdue') return <span className="byk-rbadge is-overdue" title={`${STEP_LABEL[Math.min(k.review.step, 4)]}${k.review.retry ? ' (nouvelle tentative)' : ''}`}>En retard · {new Date(k.review.next! + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</span>;
  return <span className={`byk-rbadge is-${s}`}>{STEP_LABEL[Math.min(k.review.step, 4)]}{k.review.retry ? ' (2ᵉ essai)' : ''} · {relDay(k.review.next!, today).toLowerCase()}</span>;
}

export function KnowledgeRow({ k, today, onOpen }: { k: Knowledge; today: string; onOpen: () => void }) {
  return (
    <li className="byk-krow">
      <button type="button" className="byk-krow__main" onClick={onOpen}>
        <span className={`byk-kdomain byk-kdomain--${k.domain || 'none'}`} aria-hidden><Icon name={DOMAIN_ICON[k.domain]} size={16} /></span>
        <span className="byk-result__body">
          <span className="byk-result__title">{k.title}</span>
          {k.definition && <span className="byk-result__excerpt">{k.definition.slice(0, 140)}</span>}
          <span className="byk-krow__meta">
            <span className={`byk-ktag byk-ktag--${k.domain || 'none'}`}><Icon name={DOMAIN_ICON[k.domain]} size={13} />{DOMAIN_LABEL[k.domain]}</span>
            {k.category && <span className="byk-ktag">{k.category}</span>}
            <span>{MASTERY_LABEL[k.mastery]}</span>
            <ReviewBadge k={k} today={today} />
            {k.tags.slice(0, 3).map((t) => <span key={t} className="byk-hash" data-tone={tagTone(t)}>#{t}</span>)}
          </span>
        </span>
      </button>
    </li>
  );
}

const MASTERY_ORDER: Mastery[] = ['new', 'learning', 'partial', 'forgotten', 'mastered'];

export function AtlasView() {
  const items = useKnowledge();
  const tasks = useTasks();
  const today = useToday();
  const nav = useNavigate();
  const [f, setF] = useState<KnowledgeFilter>(() => ({ ...EMPTY_FILTER, ...JSON.parse(sessionStorage.getItem('byk-atlas') ?? '{}') }));
  const [sort, setSort] = useState<KnowledgeSort>('learned');
  const [creating, setCreating] = useState(false);
  const set = (p: Partial<KnowledgeFilter>) => setF((x) => { const n = { ...x, ...p }; sessionStorage.setItem('byk-atlas', JSON.stringify(n)); return n; });
  const shown = useMemo(() => filterKnowledge(items, f, sort, today), [items, f, sort, today]);
  const tags = [...new Set(items.flatMap((k) => k.tags))].sort();
  const originTasks = tasks.filter((t) => items.some((k) => k.originTaskId === t.id || k.taskIds.includes(t.id)));
  const due = items.filter((k) => !k.archived && isDue(k.review, today)).length;
  const count = (d: AtlasDomain | 'all') => items.filter((k) => !k.archived && (d === 'all' || k.domain === d)).length;

  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <div>
            <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Savoirs</span></h1>
            <p className="byk-viewhead__date">Humain, Monde, Finances · {count('all')} fiche{count('all') > 1 ? 's' : ''}</p>
          </div>
          <div className="byk-viewhead__tools">
            <button type="button" className="byk-btn byk-btn--ghost" onClick={() => nav('/reviser')}><Icon name="brain" size={20} />Réviser{due > 0 && <span className="byk-badge">{due}</span>}</button>
          </div>
        </div>
      </header>
      <div className="byk-page">
        <div className="byk-toolrow">
          <FilterBar label="Filtres des savoirs" count={shown.length} onClearAll={() => set({ ...EMPTY_FILTER })} quick={[
            { label: 'À réviser', on: f.due === 'due', onSelect: () => set({ due: f.due === 'due' ? '' : 'due' }) },
            { label: 'En cours', on: f.mastery === 'learning', onSelect: () => set({ mastery: f.mastery === 'learning' ? '' : 'learning' }) },
            { label: 'Tous', on: JSON.stringify({ ...f, q: '' }) === JSON.stringify({ ...EMPTY_FILTER }), onSelect: () => set({ ...EMPTY_FILTER, q: f.q }) },
          ]} families={[
            { key: 'domain', label: 'Domaine', icon: 'savoirs', value: f.domain === 'all' ? '' : f.domain === '' ? '∅' : f.domain, onChange: (v) => set({ domain: (v === '' ? 'all' : v === '∅' ? '' : v) as AtlasDomain | 'all', category: '' }),
              options: ([...DOMAINS.map((d) => d.key), ''] as AtlasDomain[]).filter((d) => d !== '' || count('') > 0).map((d) => ({ value: d || '∅', label: DOMAIN_LABEL[d], count: count(d) })) },
            { key: 'category', label: 'Catégorie', icon: 'layers', value: f.category, onChange: (v) => set({ category: v }),
              options: categoriesFor(f.domain === 'all' ? '' : f.domain, items).map((c) => ({ value: c, label: c, count: items.filter((k) => !k.archived && k.category === c && (f.domain === 'all' || k.domain === f.domain)).length })) },
            { key: 'mastery', label: 'Maîtrise', icon: 'chart', value: f.mastery, onChange: (v) => set({ mastery: v as Mastery | '' }),
              options: MASTERY_ORDER.map((m) => ({ value: m, label: MASTERY_LABEL[m], count: items.filter((k) => !k.archived && k.mastery === m && (f.domain === 'all' || k.domain === f.domain)).length })) },
            { key: 'due', label: 'Révision', icon: 'brain', value: f.due, onChange: (v) => set({ due: v as KnowledgeFilter['due'] }),
              options: [{ value: 'due', label: 'À réviser' }, { value: 'overdue', label: 'En retard' }, { value: 'today', label: "Aujourd'hui" }, { value: 'upcoming', label: 'À venir' }, { value: 'done', label: 'Cycle terminé' }, { value: 'off', label: 'Sans révision' }] },
            { key: 'tag', label: 'Tag', icon: 'filter', value: f.tag, onChange: (v) => set({ tag: v }), options: tags.map((t) => ({ value: t, label: `#${t}` })) },
            ...(originTasks.length ? [{ key: 'task', label: 'Tâche', icon: 'check' as const, value: f.taskId, onChange: (v: string) => set({ taskId: v }), options: originTasks.map((t) => ({ value: t.id, label: t.title })) }] : []),
            { key: 'archived', label: 'Archives', icon: 'archive', value: f.archived ? 'on' : '', onChange: (v) => set({ archived: v === 'on' }), options: [{ value: 'on', label: 'Afficher les archives' }] },
            { key: 'sort', label: 'Tri', icon: 'sort', display: true, value: sort, onChange: (v) => setSort((v || 'learned') as KnowledgeSort), options: Object.entries(SORTS).map(([k, v]) => ({ value: k, label: v })) },
          ]} />
          <SearchToggle value={f.q} onChange={(q) => set({ q })} label="Chercher dans les savoirs" />
        </div>
        {!shown.length && (
          <EmptyState title={items.length ? 'Aucune fiche ne correspond' : 'Bibliothèque vide'}>
            {items.length ? 'Modifie les filtres.' : 'Crée ta première fiche avec « + ».'}
          </EmptyState>
        )}
        <ul className="byk-plain">{shown.map((k) => <KnowledgeRow key={k.id} k={k} today={today} onOpen={() => nav(`/savoirs/${k.id}`)} />)}</ul>
      </div>
      <MainAction label="Nouvelle connaissance" onClick={() => setCreating(true)} />
      {creating && <KnowledgeDialog heading="Nouvelle connaissance" initial={{ title: '', domain: f.domain === 'all' ? '' : f.domain, category: f.category }} onClose={() => setCreating(false)} onCreated={(k) => nav(`/savoirs/${k.id}`)} />}
    </div>
  );
}
