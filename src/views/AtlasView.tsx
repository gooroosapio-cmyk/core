import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTasks, useToday } from '../data/hooks';
import { useKnowledge } from '../data/useAtlas';
import type { AtlasDomain, Knowledge, Mastery } from '../data/types';
import { categoriesFor, DOMAIN_ICON, DOMAIN_LABEL, DOMAINS, EMPTY_FILTER, filterKnowledge, type KnowledgeFilter, type KnowledgeSort } from '../domain/atlas';
import { relDay } from '../domain/dates';
import { dueState, isDue, MASTERY_LABEL, STEP_LABEL } from '../domain/review';
import { KnowledgeDialog } from '../ui/KnowledgeDialog';
import { EmptyState, Icon } from '../ui/primitives';

const SORTS: Record<KnowledgeSort, string> = { learned: "Date d'apprentissage", next: 'Prochaine révision', title: 'Titre', updated: 'Dernière modification' };

export function ReviewBadge({ k, today }: { k: Knowledge; today: string }) {
  const s = dueState(k.review, today);
  if (s === 'off') return <span className="byk-rbadge is-off">Révision désactivée</span>;
  if (s === 'done') return <span className="byk-rbadge is-done">Cycle terminé</span>;
  return <span className={`byk-rbadge is-${s}`}>{STEP_LABEL[Math.min(k.review.step, 4)]}{k.review.retry ? ' (nouvelle tentative)' : ''} · {s === 'overdue' ? 'en retard, ' : ''}{relDay(k.review.next!, today).toLowerCase()}</span>;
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
            {k.tags.slice(0, 3).map((t) => <span key={t} className="byk-hash">#{t}</span>)}
          </span>
        </span>
      </button>
    </li>
  );
}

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
  const filtered = f.category || f.tag || f.mastery || f.taskId || f.due || f.q || f.archived;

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
        <div className="byk-tabs" role="tablist" aria-label="Domaine">
          {(['all', ...DOMAINS.map((d) => d.key), ''] as (AtlasDomain | 'all')[]).map((d) => (
            <button key={d || 'none'} type="button" role="tab" aria-selected={f.domain === d} className={`byk-tabbtn ${f.domain === d ? 'is-on' : ''}`} onClick={() => set({ domain: d, category: '' })}>
              {d !== 'all' && <Icon name={DOMAIN_ICON[d]} size={15} />}{d === 'all' ? 'Tout' : DOMAIN_LABEL[d]} <span className="byk-count">{count(d)}</span>
            </button>
          ))}
        </div>
        {f.domain !== 'all' && f.domain && <p className="byk-hint">{DOMAINS.find((d) => d.key === f.domain)!.hint}</p>}
        <div className="byk-families" role="group" aria-label="Familles">
          {categoriesFor(f.domain === 'all' ? '' : f.domain, items).map((c) => {
            const dom = DOMAINS.find((d) => d.categories.includes(c))?.key ?? items.find((k) => k.category === c)?.domain ?? '';
            const n = items.filter((k) => !k.archived && k.category === c && (f.domain === 'all' || k.domain === f.domain)).length;
            return (
              <button key={c} type="button" aria-pressed={f.category === c} className={`byk-family byk-ktag--${dom || 'none'} ${f.category === c ? 'is-on' : ''}`} onClick={() => set({ category: f.category === c ? '' : c })}>
                <Icon name={DOMAIN_ICON[dom]} size={13} />{c}{n > 0 && <span className="byk-count">{n}</span>}
              </button>
            );
          })}
        </div>
        <div className="byk-searchbox"><Icon name="search" size={20} />
          <input type="search" className="byk-input" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Chercher dans les savoirs" aria-label="Chercher dans les savoirs" /></div>
        <div className="byk-filters">
          <select className="byk-input" aria-label="Catégorie" value={f.category} onChange={(e) => set({ category: e.target.value })}>
            <option value="">Toutes catégories</option>{categoriesFor(f.domain === 'all' ? '' : f.domain, items).map((c) => <option key={c}>{c}</option>)}</select>
          <select className="byk-input" aria-label="Tag" value={f.tag} onChange={(e) => set({ tag: e.target.value })}>
            <option value="">Tous les tags</option>{tags.map((t) => <option key={t} value={t}>#{t}</option>)}</select>
          <select className="byk-input" aria-label="Niveau de maîtrise" value={f.mastery} onChange={(e) => set({ mastery: e.target.value as Mastery | '' })}>
            <option value="">Toute maîtrise</option>{Object.entries(MASTERY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select className="byk-input" aria-label="Révision" value={f.due} onChange={(e) => set({ due: e.target.value as KnowledgeFilter['due'] })}>
            <option value="">Toute échéance</option><option value="overdue">En retard</option><option value="today">Aujourd'hui</option><option value="upcoming">À venir</option><option value="done">Cycle terminé</option><option value="off">Sans révision</option></select>
          <select className="byk-input" aria-label="Tâche d'origine" value={f.taskId} onChange={(e) => set({ taskId: e.target.value })}>
            <option value="">Toutes les tâches</option>{originTasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
          <select className="byk-input" aria-label="Trier" value={sort} onChange={(e) => setSort(e.target.value as KnowledgeSort)}>
            {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>Tri : {v}</option>)}</select>
        </div>
        <div className="byk-set__row">
          <label className="byk-switch"><input type="checkbox" checked={f.archived} onChange={(e) => set({ archived: e.target.checked })} /> Archives</label>
          {filtered && <button type="button" className="byk-link" onClick={() => set({ ...EMPTY_FILTER, domain: f.domain })}>Effacer les filtres</button>}
        </div>
        {!shown.length && (
          <EmptyState title={items.length ? 'Aucune fiche ne correspond' : 'Bibliothèque vide'}>
            {items.length ? 'Modifie les filtres.' : 'Crée une fiche ci-dessous, ou transforme une note utile depuis la fiche d’une tâche.'}
          </EmptyState>
        )}
        <ul className="byk-plain">{shown.map((k) => <KnowledgeRow key={k.id} k={k} today={today} onOpen={() => nav(`/savoirs/${k.id}`)} />)}</ul>
      </div>
      <div className="byk-dock"><button type="button" className="byk-btn byk-btn--accent byk-wide" onClick={() => setCreating(true)}><Icon name="plus" size={20} />Nouvelle connaissance</button></div>
      {creating && <KnowledgeDialog heading="Nouvelle connaissance" initial={{ title: '', domain: f.domain === 'all' ? '' : f.domain, category: f.category }} onClose={() => setCreating(false)} onCreated={(k) => nav(`/savoirs/${k.id}`)} />}
    </div>
  );
}
