import { SearchToggle } from '../ui/SearchToggle';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLists, useTasks, useToday } from '../data/hooks';
import { useGoals, useMeasures } from '../data/useGoals';
import type { Goal, GoalHorizon, GoalState } from '../data/types';
import { relDay } from '../domain/dates';
import { actionProgress, goalHorizon, HORIZON_LABEL, HORIZON_SHORT, HORIZONS, isIncomplete, isOverdue, isTracked, PRIORITY_LABEL, resultProgress, smartCheck, STATE_LABEL } from '../domain/goals';
import { normalize } from '../domain/views';
import { GoalCover } from '../ui/GoalImages';
import { ActionBar, ResultBar } from '../ui/GoalProgress';
import { GoalWizard } from '../ui/GoalWizard';
import { EmptyState, Icon, MainAction } from '../ui/primitives';
import { VisionStrip } from '../ui/VisionStrip';

type Tab = 'ongoing' | 'draft' | 'achieved' | 'abandoned' | 'archived';
const TABS: { key: Tab; label: string; states: GoalState[] }[] = [
  { key: 'ongoing', label: 'En cours', states: ['active', 'paused'] },
  { key: 'draft', label: 'Brouillons', states: ['draft'] },
  { key: 'achieved', label: 'Atteints', states: ['achieved'] },
  { key: 'abandoned', label: 'Abandonnés', states: ['abandoned'] },
  { key: 'archived', label: 'Archivés', states: ['archived'] },
];
const PRIO = { high: 0, normal: 1, low: 2 } as const;
type HFilter = 'all' | GoalHorizon;

export function GoalsView() {
  const goals = useGoals();
  const measures = useMeasures();
  const lists = useLists();
  const tasks = useTasks();
  const today = useToday();
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('byk-goals-tab') as Tab) || 'ongoing');
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [hz, setHz] = useState<HFilter>(() => (sessionStorage.getItem('byk-goals-horizon') as HFilter) || 'all');
  const chooseHz = (h: HFilter) => { setHz(h); sessionStorage.setItem('byk-goals-horizon', h); };
  const choose = (t: Tab) => { setTab(t); sessionStorage.setItem('byk-goals-tab', t); };
  const inTab = (g: Goal, t: Tab) => t === 'draft' ? g.state === 'draft' || isIncomplete(g) : t === 'ongoing' ? isTracked(g) : TABS.find((x) => x.key === t)!.states.includes(g.state);
  const count = (t: Tab) => goals.filter((g) => inTab(g, t)).length;

  const inTabNow = useMemo(() => goals.filter((g) => inTab(g, tab)), [goals, tab]);
  const hzCount = (h: HFilter) => (h === 'all' ? inTabNow.length : inTabNow.filter((g) => goalHorizon(g, today) === h).length);
  const shown = useMemo(() => {
    const words = normalize(q).split(/\s+/).filter(Boolean);
    return inTabNow
      .filter((g) => (hz === 'all' || goalHorizon(g, today) === hz) && words.every((w) => normalize(`${g.title} ${g.domain} ${g.specific}`).includes(w)))
      .sort((a, b) => PRIO[a.priority] - PRIO[b.priority] || (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || a.title.localeCompare(b.title, 'fr'));
  }, [inTabNow, hz, q, today]);

  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <div>
            <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Mes objectifs</span></h1>
            <p className="byk-viewhead__date">Objectifs SMART · {count('ongoing')} en cours</p>
          </div>
        </div>
      </header>
      <div className="byk-page">
        <VisionStrip onOpen={() => nav('/objectifs/vision')} />
        <div className="byk-tabs" role="tablist" aria-label="État des objectifs">
          {/* Seuls les onglets non vides (et l'onglet choisi) : pas de rangée d'onglets à zéro coupée à droite */}
          {TABS.filter((t) => t.key === tab || count(t.key) > 0).map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`byk-tabbtn ${tab === t.key ? 'is-on' : ''}`} onClick={() => choose(t.key)}>
              {t.label} <span className="byk-count">{count(t.key)}</span>
            </button>
          ))}
        </div>
        <div className="byk-segtabs" role="tablist" aria-label="Horizon des objectifs">
          {(['all', ...HORIZONS] as HFilter[]).map((h) => (
            <button key={h} type="button" role="tab" aria-selected={hz === h} className={`byk-segtabs__btn ${hz === h ? 'is-on' : ''}`} onClick={() => chooseHz(h)}>
              {h === 'all' ? 'Tous' : HORIZON_SHORT[h]} <span className="byk-count">{hzCount(h)}</span>
            </button>
          ))}
        </div>
        {goals.length > 3 && (
          <div className="byk-toolrow"><SearchToggle value={q} onChange={setQ} label="Chercher un objectif" /></div>
        )}
        {!shown.length && (
          <EmptyState title={goals.length ? 'Aucun objectif ici' : 'Aucun objectif pour l’instant'}>
            {goals.length ? 'Change d’onglet, d’horizon ou de recherche.' : 'Crée ton premier objectif avec « + ».'}
          </EmptyState>
        )}
        <ul className="byk-plain byk-goals">
          {shown.map((g) => <GoalCard key={g.id} g={g} today={today} onOpen={() => nav(`/objectifs/${g.id}`)}
            result={resultProgress(g, measures.filter((m) => m.goalId === g.id))} actions={actionProgress(g, lists, tasks, today)} lists={lists.filter((l) => l.goalId === g.id).length} />)}
        </ul>
      </div>
      <MainAction label="Nouvel objectif" onClick={() => setCreating(true)} />
      {creating && <GoalWizard today={today} onClose={() => setCreating(false)} onSaved={(g) => nav(`/objectifs/${g.id}`)} />}
    </div>
  );
}

function GoalCard({ g, today, onOpen, result, actions, lists }: { g: Goal; today: string; onOpen: () => void; result: ReturnType<typeof resultProgress>; actions: ReturnType<typeof actionProgress>; lists: number }) {
  const smart = smartCheck(g).complete;
  const late = isOverdue(g, today);
  const h = goalHorizon(g, today);
  return (
    <li className={`byk-gcard ${g.priority === 'high' ? 'is-high' : ''} ${g.coverId ? 'has-cover' : ''}`}>
      <GoalCover g={g} variant="card" />
      <button type="button" className="byk-gcard__main" onClick={onOpen}>
        <span className="byk-gcard__head">
          <span className="byk-gcard__title">{g.title}</span>
          {g.state === 'paused' && <span className="byk-tag">en pause</span>}
          {(g.state === 'draft' || isIncomplete(g)) && <span className="byk-tag">{g.state === 'draft' ? 'brouillon' : 'à compléter'}</span>}
        </span>
        <span className="byk-krow__meta">
          {h && <span className={`byk-hchip is-${h}`}><i aria-hidden />{HORIZON_LABEL[h]}</span>}
          {g.domain && <span>{g.domain}</span>}
          <span>Priorité {PRIORITY_LABEL[g.priority].toLowerCase()}</span>
          {g.deadline && <span className={late ? 'byk-late' : ''}>{late ? 'Échéance dépassée : ' : 'Échéance '}{relDay(g.deadline, today).toLowerCase()}</span>}
          {(g.state === 'achieved' || g.state === 'abandoned') && g.closedAt && <span>{STATE_LABEL[g.state]} {relDay(g.closedAt, today).toLowerCase()}</span>}
          <span>{lists} liste{lists > 1 ? 's' : ''}</span>
          <span className={`byk-smartbadge ${smart ? 'is-ok' : ''}`}>{smart ? 'SMART complet' : 'SMART incomplet'}</span>
        </span>
      </button>
      <div className="byk-gcard__bars">
        <ResultBar goal={g} p={result} />
        <ActionBar p={actions} />
      </div>
    </li>
  );
}
