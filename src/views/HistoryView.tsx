import { useMemo, useState } from 'react';
import * as A from '../data/actions';
import { useLists, useTasks, useToday } from '../data/hooks';
import type { Task } from '../data/types';
import { relDay } from '../domain/dates';
import { EmptyState } from '../ui/primitives';
import { useOpenTask } from '../ui/nav';

type Tab = 'done' | 'cancelled' | 'reported' | 'archived';
const TABS: { key: Tab; label: string }[] = [
  { key: 'done', label: 'Terminées' }, { key: 'cancelled', label: 'Annulées' }, { key: 'reported', label: 'Reportées' }, { key: 'archived', label: 'Archivées' },
];

export function HistoryView() {
  const tasks = useTasks();
  const lists = useLists();
  const today = useToday();
  const { open } = useOpenTask();
  const [tab, setTab] = useState<Tab>('done');
  const listName = new Map(lists.map((l) => [l.id, l.title]));
  const rows = useMemo(() => {
    const live = tasks.filter((t) => !t.deletedAt);
    const by = (k: (t: Task) => string) => (a: Task, b: Task) => k(b).localeCompare(k(a));
    if (tab === 'done') return live.filter((t) => t.status === 'done').sort(by((t) => t.completedAt ?? t.updatedAt));
    if (tab === 'cancelled') return live.filter((t) => t.status === 'cancelled').sort(by((t) => t.updatedAt));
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
        {!rows.length && <EmptyState title="Page vierge">Rien dans cette rubrique pour l'instant.</EmptyState>}
        <ul className="byk-plain byk-history">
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
