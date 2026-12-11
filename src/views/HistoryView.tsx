import { useMemo, useState } from 'react';
import * as A from '../data/actions';
import { useLists, useTasks, useToday } from '../data/hooks';
import type { Task } from '../data/types';
import { relDay } from '../domain/dates';
import { EmptyState } from '../ui/primitives';
import { useOpenTask } from '../ui/nav';
import { useNavigate } from 'react-router-dom';
import { useGoals, useMeasures } from '../data/useGoals';
import { fmtValue } from '../domain/goals';

type Tab = 'done' | 'cancelled' | 'reported' | 'archived' | 'g-achieved' | 'g-abandoned' | 'measures';
const TABS: { key: Tab; label: string }[] = [
  { key: 'done', label: 'Terminées' }, { key: 'cancelled', label: 'Annulées' }, { key: 'reported', label: 'Reportées' }, { key: 'archived', label: 'Archivées' },
  { key: 'g-achieved', label: 'Objectifs atteints' }, { key: 'g-abandoned', label: 'Objectifs abandonnés' }, { key: 'measures', label: 'Mesures' },
];

export function HistoryView() {
  const tasks = useTasks();
  const lists = useLists();
  const today = useToday();
  const { open } = useOpenTask();
  const [tab, setTab] = useState<Tab>('done');
  const goals = useGoals();
  const measures = useMeasures();
  const nav = useNavigate();
  const goalById = new Map(goals.map((g) => [g.id, g]));
  const goalRows = tab === 'g-achieved' || tab === 'g-abandoned'
    ? goals.filter((g) => g.state === (tab === 'g-achieved' ? 'achieved' : 'abandoned') || (g.state === 'archived' && g.archivedFrom === (tab === 'g-achieved' ? 'achieved' : 'abandoned'))).sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
    : [];
  const measureRows = tab === 'measures' ? [...measures].sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at)).slice(0, 300) : [];
  const goalTab = tab === 'g-achieved' || tab === 'g-abandoned' || tab === 'measures';
  const listName = new Map(lists.map((l) => [l.id, l.title]));
  const rows = useMemo(() => {
    const live = tasks.filter((t) => !t.deletedAt);
    const by = (k: (t: Task) => string) => (a: Task, b: Task) => k(b).localeCompare(k(a));
    if (tab === 'done') return live.filter((t) => t.status === 'done').sort(by((t) => t.completedAt ?? t.updatedAt));
    if (tab === 'cancelled') return live.filter((t) => t.status === 'cancelled').sort(by((t) => t.updatedAt));
    if (tab === 'g-achieved' || tab === 'g-abandoned' || tab === 'measures') return [];
    if (tab === 'archived') return live.filter((t) => t.status === 'archived').sort(by((t) => t.updatedAt));
    return live.filter((t) => t.postpones.length > 0).sort(by((t) => t.postpones[t.postpones.length - 1].at));
  }, [tasks, tab]);

  return (
    <div className="byk-view">
      <header className="byk-viewhead"><h1 className="byk-hand byk-viewhead__title">Historique</h1></header>
      <div className="byk-page">
        <div className="byk-tabs" role="tablist" aria-label="Type d'historique">
          {TABS.map((t) => <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`byk-tabbtn ${tab === t.key ? 'is-on' : ''}`} onClick={() => setTab(t.key)}>{t.label}</button>)}
        </div>
        {(goalTab ? !goalRows.length && !measureRows.length : !rows.length) && <EmptyState title="Page vierge">Rien dans cette rubrique pour l'instant.</EmptyState>}
        {goalTab && (
          <ul className="byk-plain byk-history">
            {goalRows.map((g) => (
              <li key={g.id} className="byk-history__row">
                <button type="button" className="byk-result" onClick={() => nav(`/objectifs/${g.id}`)}>
                  <span className="byk-result__body"><span className="byk-result__title">{g.title}{g.state === 'archived' && <span className="byk-tag">archivé</span>}</span>
                    <span className="byk-result__origin">{g.closedAt ? `clôturé ${relDay(g.closedAt, today).toLowerCase()}` : 'clôturé'}{g.review?.result ? ` · ${g.review.result.slice(0, 80)}` : ''}</span></span>
                </button>
              </li>
            ))}
            {measureRows.map((m) => { const g = goalById.get(m.goalId); return (
              <li key={m.id} className="byk-history__row">
                <button type="button" className="byk-result" onClick={() => g && nav(`/objectifs/${g.id}`)}>
                  <span className="byk-result__body"><span className="byk-result__title">{g ? fmtValue(m.value, g) : m.value} · {g?.title ?? 'Objectif supprimé'}</span>
                    <span className="byk-result__origin">{relDay(m.date, today)}{m.comment ? ` · ${m.comment.slice(0, 80)}` : ''}{m.editedAt ? ' · corrigée' : ''}</span></span>
                </button>
              </li>
            ); })}
          </ul>
        )}
        <ul className="byk-plain byk-history" hidden={goalTab}>
          {rows.map((t) => {
            const last = t.postpones[t.postpones.length - 1];
            return (
              <li key={t.id} className="byk-history__row">
                <button type="button" className="byk-result" onClick={() => open(t.id)}>
                  <span className="byk-result__body">
                    <span className="byk-result__title">{t.title}</span>
                    <span className="byk-result__origin">
                      {listName.get(t.listId) ?? 'Liste supprimée'}
                      {tab === 'done' && t.completedAt && ` · terminée ${relDay(t.completedAt.slice(0, 10), today).toLowerCase()}`}
                      {tab === 'reported' && last && ` · reportée ${t.postpones.length} fois, dernière vers ${relDay(last.to, today).toLowerCase()}`}
                      {t.result && ` · résultat : ${t.result.slice(0, 80)}`}
                    </span>
                  </span>
                </button>
                {tab === 'archived' && <button type="button" className="byk-btn" onClick={() => void A.setStatus(t.id, 'todo')}>Désarchiver</button>}
                {tab === 'cancelled' && <button type="button" className="byk-btn" onClick={() => void A.setStatus(t.id, 'todo')}>Rétablir</button>}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
