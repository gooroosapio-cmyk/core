import { useMemo, useState } from 'react';
import { FilterBar } from '../ui/FilterBar';
import { SearchToggle } from '../ui/SearchToggle';
import { useNavigate } from 'react-router-dom';
import { useTasks, useToday } from '../data/hooks';
import { useDomains, useKnowledge, useQuestions } from '../data/useAtlas';
import { createQuestion } from '../data/questions';
import type { AtlasDomain, BigQuestion, Knowledge, Mastery } from '../data/types';
import { categoriesFor, EMPTY_FILTER, filterKnowledge, type KnowledgeFilter, type KnowledgeSort } from '../domain/atlas';
import { relDay } from '../domain/dates';
import { dueState, isDue, MASTERY_LABEL, STEP_LABEL } from '../domain/review';
import { DomainsDialog } from '../ui/DomainsDialog';
import { KnowledgeMap } from '../ui/KnowledgeMap';
import { KnowledgeDialog } from '../ui/KnowledgeDialog';
import { tagTone } from '../ui/tagTone';
import { Dialog, EmptyState, Icon, IconButton, MainAction } from '../ui/primitives';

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
  const nav = useNavigate(), doms = useDomains();
  return (
    <li className="byk-krow">
      <button type="button" className="byk-krow__main" onClick={onOpen}>
        <span className={`byk-kdomain byk-kdomain--${doms.css(k.domain)}`} aria-hidden><Icon name={doms.icon(k.domain)} size={16} /></span>
        <span className="byk-result__body">
          <span className="byk-result__title">{k.title}</span>
          {k.definition && <span className="byk-result__excerpt">{k.definition.slice(0, 140)}</span>}
          <span className="byk-krow__meta">
            <span className={`byk-ktag byk-ktag--${doms.css(k.domain)}`}><Icon name={doms.icon(k.domain)} size={13} />{doms.label(k.domain)}</span>
            {k.category && <span className="byk-ktag">{k.category}</span>}
            <span>{MASTERY_LABEL[k.mastery]}</span>
            <ReviewBadge k={k} today={today} />
            {k.tags.slice(0, 3).map((t) => <span key={t} className="byk-hash" data-tone={tagTone(t)}>#{t}</span>)}
          </span>
        </span>
      </button>
      <IconButton icon="eye" label={`Lire « ${k.title} »`} className="byk-krow__read" onClick={() => nav(`/savoirs/${k.id}?lire=1`, { state: { fromList: true } })} />
    </li>
  );
}

const MASTERY_ORDER: Mastery[] = ['new', 'learning', 'partial', 'forgotten', 'mastered'];

/** 3.14 : une grande question en liste. Les points de couleur donnent les domaines couverts, d'un coup d'œil. */
export function QuestionCard({ q, byId, today, onOpen }: { q: BigQuestion; byId: Map<string, Knowledge>; today: string; onOpen: () => void }) {
  const doms = useDomains();
  const ks = q.knowledgeIds.map((id) => byId.get(id)).filter((k): k is Knowledge => !!k && !k.archived);
  const domains = [...new Set(ks.map((k) => k.domain))];
  const due = ks.filter((k) => isDue(k.review, today)).length;
  const mastered = ks.filter((k) => k.mastery === 'mastered').length;
  return (
    <li>
      <button type="button" className="byk-qcard" onClick={onOpen}>
        <span className="byk-qcard__icon" aria-hidden><Icon name="layers" size={20} /></span>
        <span className="byk-qcard__body">
          <span className="byk-qcard__title">{q.title}</span>
          {q.context && <span className="byk-qcard__context">{q.context}</span>}
          <span className="byk-qcard__meta">
            <span>{ks.length} notion{ks.length > 1 ? 's' : ''}</span>
            {domains.length > 0 && <span className="byk-qcard__domains">{domains.map((d) => <span key={d || 'none'} className={`byk-qdot byk-kdomain--${doms.css(d)}`} title={doms.label(d)} />)}<span className="byk-sr">{domains.map((d) => doms.label(d)).join(', ')}</span></span>}
            {ks.length > 0 && <span>{mastered}/{ks.length} maîtrisée{mastered > 1 ? 's' : ''}</span>}
            {due > 0 && <span className="byk-rbadge is-today">{due} à réviser</span>}
          </span>
        </span>
        <Icon name="chevron-right" size={20} />
      </button>
    </li>
  );
}

export function QuestionDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (q: BigQuestion) => void }) {
  const [title, setTitle] = useState('');
  const [context, setContext] = useState('');
  const go = async () => { if (!title.trim()) return; const q = await createQuestion(title, context); onClose(); onCreated(q); };
  return (
    <Dialog title="Nouvelle grande question" onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" disabled={!title.trim()} onClick={() => void go()}>Créer</button>
    </>}>
      <label className="byk-field"><span className="byk-field__label">Question</span>
        <input className="byk-input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void go()} placeholder="Comment fonctionne le cerveau ?" /></label>
      <label className="byk-field"><span className="byk-field__label">Pourquoi cette question (facultatif)</span>
        <input className="byk-input" value={context} onChange={(e) => setContext(e.target.value)} /></label>
      <p className="byk-hint">Tu ajouteras ensuite des fiches de n'importe quel domaine.</p>
    </Dialog>
  );
}

type AtlasTab = 'cards' | 'questions' | 'map';

export function AtlasView() {
  const items = useKnowledge();
  const tasks = useTasks();
  const today = useToday();
  const nav = useNavigate();
  const doms = useDomains();
  const [manage, setManage] = useState(false);
  const [f0, setF] = useState<KnowledgeFilter>(() => ({ ...EMPTY_FILTER, ...JSON.parse(sessionStorage.getItem('byk-atlas') ?? '{}') }));
  // Domaine retiré depuis : le filtre ne doit pas vider la liste sans explication.
  const f = useMemo(() => (f0.domain === 'all' || doms.has(f0.domain) ? f0 : { ...f0, domain: 'all' }), [f0, doms]);
  const [sort, setSort] = useState<KnowledgeSort>('learned');
  const [creating, setCreating] = useState(false);
  const questions = useQuestions();
  const [tab, setTab] = useState<AtlasTab>(() => (['questions', 'map'].includes(sessionStorage.getItem('byk-atlas-tab') ?? '') ? sessionStorage.getItem('byk-atlas-tab') as AtlasTab : 'cards'));
  const chooseTab = (t: AtlasTab) => { setTab(t); sessionStorage.setItem('byk-atlas-tab', t); };
  const [newQ, setNewQ] = useState(false);
  const byId = useMemo(() => new Map(items.map((k) => [k.id, k])), [items]);
  const liveQ = questions.filter((q) => !q.archived);
  const set = (p: Partial<KnowledgeFilter>) => setF((x) => { const n = { ...x, ...p }; sessionStorage.setItem('byk-atlas', JSON.stringify(n)); return n; });
  const shown = useMemo(() => filterKnowledge(items, f, sort, today), [items, f, sort, today]);
  const tags = [...new Set(items.flatMap((k) => k.tags))].sort();
  const originTasks = tasks.filter((t) => items.some((k) => k.originTaskId === t.id || k.taskIds.includes(t.id)));
  const due = items.filter((k) => !k.archived && isDue(k.review, today)).length;
  const count = (d: AtlasDomain | 'all') => items.filter((k) => !k.archived && (d === 'all' || k.domain === d)).length;

  return (
    <div className="byk-view">
      <header className="byk-viewhead byk-atlashead">
        <div className="byk-viewhead__row">
          <div>
            <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Savoirs</span></h1>
            <p className="byk-viewhead__date">{count('all')} fiche{count('all') > 1 ? 's' : ''}</p>
          </div>
          <div className="byk-viewhead__tools">
            <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setManage(true)}><Icon name="layers" size={20} />Domaines</button>
            <button type="button" className="byk-btn byk-btn--ghost" onClick={() => nav('/reviser')}><Icon name="brain" size={20} />Réviser{due > 0 && <span className="byk-badge">{due}</span>}</button>
          </div>
        </div>
      </header>
      <div className="byk-page">
        <div className="byk-segtabs" role="tablist" aria-label="Affichage des savoirs">
          <button type="button" role="tab" aria-selected={tab === 'cards'} className={`byk-segtabs__btn${tab === 'cards' ? ' is-on' : ''}`} onClick={() => chooseTab('cards')}>Fiches <span className="byk-count">{count('all')}</span></button>
          <button type="button" role="tab" aria-selected={tab === 'questions'} className={`byk-segtabs__btn${tab === 'questions' ? ' is-on' : ''}`} onClick={() => chooseTab('questions')}>Grandes questions <span className="byk-count">{liveQ.length}</span></button>
          <button type="button" role="tab" aria-selected={tab === 'map'} className={`byk-segtabs__btn${tab === 'map' ? ' is-on' : ''}`} onClick={() => chooseTab('map')}>Carte</button>
        </div>
        {tab === 'map' ? <KnowledgeMap items={items} questions={questions} today={today} /> : tab === 'questions' ? (<>
          {!liveQ.length && (
            <EmptyState title="Aucune grande question">
              Une grande question regroupe des fiches de plusieurs domaines, par exemple « Comment fonctionne le cerveau ? ».
            </EmptyState>
          )}
          <ul className="byk-plain byk-qlist">{liveQ.map((q) => <QuestionCard key={q.id} q={q} byId={byId} today={today} onOpen={() => nav(`/savoirs/questions/${q.id}`)} />)}</ul>
        </>) : (<>
        <div className="byk-toolrow">
          <FilterBar label="Filtres des savoirs" count={shown.length} onClearAll={() => set({ ...EMPTY_FILTER })} quick={[
            { label: 'À réviser', on: f.due === 'due', onSelect: () => set({ due: f.due === 'due' ? '' : 'due' }) },
            { label: 'En cours', on: f.mastery === 'learning', onSelect: () => set({ mastery: f.mastery === 'learning' ? '' : 'learning' }) },
            { label: 'Tous', on: JSON.stringify({ ...f, q: '' }) === JSON.stringify({ ...EMPTY_FILTER }), onSelect: () => set({ ...EMPTY_FILTER, q: f.q }) },
          ]} families={[
            { key: 'domain', label: 'Domaine', icon: 'savoirs', value: f.domain === 'all' ? '' : f.domain === '' ? '∅' : f.domain, onChange: (v) => set({ domain: (v === '' ? 'all' : v === '∅' ? '' : v) as AtlasDomain | 'all', category: '' }),
              options: ([...doms.list.map((d) => d.key), ''] as AtlasDomain[]).filter((d) => d !== '' || count('') > 0).map((d) => ({ value: d || '∅', label: doms.label(d), count: count(d) })) },
            { key: 'category', label: 'Sous-domaine', icon: 'layers', value: f.category, onChange: (v) => set({ category: v }),
              options: categoriesFor(f.domain === 'all' ? '' : f.domain, items, doms).map((c) => ({ value: c, label: c, count: items.filter((k) => !k.archived && k.category === c && (f.domain === 'all' || k.domain === f.domain)).length })) },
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
        </>)}
      </div>
      {tab === 'questions'
        ? <MainAction label="Nouvelle grande question" onClick={() => setNewQ(true)} />
        : <MainAction label="Nouvelle connaissance" onClick={() => setCreating(true)} />}
      {newQ && <QuestionDialog onClose={() => setNewQ(false)} onCreated={(q) => nav(`/savoirs/questions/${q.id}`)} />}
      {manage && <DomainsDialog items={items} onClose={() => setManage(false)} />}
      {creating && <KnowledgeDialog heading="Nouvelle connaissance" initial={{ title: '', domain: f.domain === 'all' ? '' : f.domain, category: f.category }} onClose={() => setCreating(false)} onCreated={(k) => nav(`/savoirs/${k.id}`)} />}
    </div>
  );
}
