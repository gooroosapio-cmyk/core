import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../data/db';
import { useLists, useSettings, useTasks, useToday } from '../data/hooks';
import { useMetrics } from '../data/perso';
import { useHabits, useTrackLogs } from '../data/tracker';
import { useKnowledge } from '../data/useAtlas';
import { useGoals, useMeasures } from '../data/useGoals';
import { useResources } from '../data/useResources';
import { addDays } from '../domain/dates';
import { doneByWeek, knowledgeByMonth, paymentsByMonth, trackerByWeek } from '../domain/evolutions';
import { fmtValue, isOngoing, sortMeasures } from '../domain/goals';
import { KPI_LABEL, kpis } from '../domain/perso';
import { costSummary, fmtMoney, currencyName } from '../domain/resources';
import { logMap, trackItems } from '../domain/tracker';
import { BarChart, LineChart } from '../ui/Charts';
import { fmtKpi } from '../ui/PersoPanel';
import { IconButton } from '../ui/primitives';

const RANGES = [{ key: 3, label: '3 mois' }, { key: 6, label: '6 mois' }, { key: 12, label: '12 mois' }] as const;

/** Historique › Évolutions : vues graphiques des tâches, du tracker, des KPI perso, des objectifs, des savoirs et des ressources. */
export function EvolutionsView() {
  const nav = useNavigate();
  const today = useToday();
  const settings = useSettings();
  const tasks = useTasks();
  const lists = useLists();
  const habits = useHabits();
  const logs = useTrackLogs();
  const metrics = useMetrics();
  const goals = useGoals();
  const measures = useMeasures();
  const knowledge = useKnowledge();
  const reviews = useLiveQuery(() => db.reviews.toArray(), []) ?? [];
  const resources = useResources();
  const [months, setMonths] = useState<3 | 6 | 12>(() => (Number(sessionStorage.getItem('byk-evo')) as 3 | 6 | 12) || 3);
  const choose = (m: 3 | 6 | 12) => { setMonths(m); sessionStorage.setItem('byk-evo', String(m)); };
  const weeks = Math.round((months * 52) / 12);
  const from = addDays(today, -Math.round(months * 30.4));

  const done = useMemo(() => doneByWeek(tasks, today, weeks), [tasks, today, weeks]);
  const track = useMemo(() => {
    const live = new Set(lists.filter((l) => !l.archived).map((l) => l.id));
    return trackerByWeek(trackItems(habits, tasks, live, addDays(today, 400)), logMap(logs), today, weeks);
  }, [habits, tasks, lists, logs, today, weeks]);
  const ks = useMemo(() => kpis(metrics, today).map((k) => ({ ...k, points: k.points.filter((p) => p.date >= from) })), [metrics, today, from]);
  const goalSeries = goals.filter((g) => isOngoing(g) || g.state === 'achieved').map((g) => ({ g, ms: sortMeasures(measures.filter((m) => m.goalId === g.id && m.date >= from)) })).filter((x) => x.ms.length >= 1).slice(0, 8);
  const kn = useMemo(() => knowledgeByMonth(knowledge, reviews, today, months), [knowledge, reviews, today, months]);
  const pays = useMemo(() => paymentsByMonth(resources, today, months), [resources, today, months]);
  const cost = costSummary(resources, settings.rates);

  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <IconButton icon="arrow-left" label="Retour à l'historique" onClick={() => nav('/historique')} />
          <div>
            <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Évolutions</span></h1>
            <p className="byk-viewhead__date">Calculées sur cet appareil à partir de tes données</p>
          </div>
        </div>
        <div className="byk-seg byk-seg--sm" role="radiogroup" aria-label="Période">
          {RANGES.map((r) => <label key={r.key} className={`byk-seg__opt ${months === r.key ? 'is-on' : ''}`}><input type="radio" name="evo" checked={months === r.key} onChange={() => choose(r.key)} />{r.label}</label>)}
        </div>
      </header>
      <div className="byk-page byk-evo">
        <Card title="Tâches terminées par semaine" note={`${done.reduce((a, b) => a + b.value, 0)} sur la période`}>
          <BarChart data={done.map((b) => ({ label: b.label, value: b.value }))} fmt={(v) => String(v)} title="Tâches terminées par semaine" />
        </Card>
        <Card title="Tracker : pointage par semaine" note="Jours programmés seulement ; un jour non programmé ne compte jamais comme manqué.">
          {track.some((t) => t.scheduled) ? <BarChart data={track.map((b) => ({ label: b.label, value: b.value, hint: `${b.scheduled} jour${b.scheduled > 1 ? 's' : ''} programmé${b.scheduled > 1 ? 's' : ''}` }))} fmt={(v) => `${v} %`} max={100} title="Taux de pointage du tracker par semaine" />
            : <p className="byk-muted">Aucun jour programmé sur la période.</p>}
        </Card>
        <h2 className="byk-hand byk-section__title">Moi (Ressources › Perso)</h2>
        <div className="byk-evo__grid">
          {ks.map((k) => (
            <Card key={k.key} title={KPI_LABEL[k.key]} note={k.value === null ? 'Aucune donnée' : `Actuel : ${fmtKpi(k, k.value)}`}>
              <LineChart points={k.points} fmt={(v) => fmtKpi(k, v)} title={`Évolution : ${KPI_LABEL[k.key]}`} height={140} refLine={k.key === 'bmi' ? { value: 25, label: 'Repère 25' } : undefined} />
            </Card>
          ))}
        </div>
        <button type="button" className="byk-link" onClick={() => { sessionStorage.setItem('byk-res-tab', 'perso'); nav('/ressources'); }}>Saisir mes données dans Ressources › Perso</button>
        {goalSeries.length > 0 && <>
          <h2 className="byk-hand byk-section__title">Objectifs</h2>
          <div className="byk-evo__grid">
            {goalSeries.map(({ g, ms }) => (
              <Card key={g.id} title={g.title} note={g.target !== null ? `Cible ${fmtValue(g.target, g)}` : ''}>
                <LineChart points={ms.map((m) => ({ date: m.date, value: m.value, note: m.comment }))} fmt={(v) => fmtValue(v, g)} title={`Mesures : ${g.title}`} height={140}
                  refLine={g.target !== null ? { value: g.target, label: `Cible ${fmtValue(g.target, g)}` } : undefined} />
              </Card>
            ))}
          </div>
        </>}
        <h2 className="byk-hand byk-section__title">Savoirs</h2>
        <div className="byk-evo__grid">
          <Card title="Fiches créées par mois"><BarChart data={kn.created} fmt={(v) => String(v)} title="Fiches créées par mois" /></Card>
          <Card title="Révisions faites par mois"><BarChart data={kn.reviewed} fmt={(v) => String(v)} title="Révisions faites par mois" /></Card>
        </div>
        <h2 className="byk-hand byk-section__title">Ressources</h2>
        <Card title="Abonnements actifs" note="Coût mensuel par devise d'origine, jamais additionné entre devises.">
          {cost.monthlyByCurrency.length ? (
            <ul className="byk-plain byk-evo__money">{cost.monthlyByCurrency.map((m) => <li key={m.currency}><strong>{fmtMoney(m.amount, m.currency)}</strong> / mois</li>)}</ul>
          ) : <p className="byk-muted">Aucun abonnement actif.</p>}
          {cost.converted && <p className="byk-muted">Total converti : {fmtMoney(cost.converted.monthly, 'XOF')} / mois, avec tes taux saisis (pas en temps réel).</p>}
        </Card>
        {pays.length ? pays.map((p) => (
          <Card key={p.currency} title={`Prélèvements confirmés (${currencyName(p.currency)})`}>
            <BarChart data={p.buckets} fmt={(v) => fmtMoney(v, p.currency)} title={`Prélèvements confirmés par mois en ${currencyName(p.currency)}`} />
          </Card>
        )) : <Card title="Prélèvements confirmés"><p className="byk-muted">Aucun prélèvement confirmé pour l'instant.</p></Card>}
      </div>
    </div>
  );
}

function Card({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="byk-evo__card" aria-label={title}>
      <header><h3>{title}</h3>{note && <p className="byk-muted">{note}</p>}</header>
      {children}
    </section>
  );
}
