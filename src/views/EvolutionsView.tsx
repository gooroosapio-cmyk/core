import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../data/db';
import { useLists, useSettings, useTasks, useToday } from '../data/hooks';
import { useMetrics } from '../data/perso';
import { useHabits, useTrackLogs } from '../data/tracker';
import { useKnowledge } from '../data/useAtlas';
import { useGoals, useMeasures } from '../data/useGoals';
import { useResources } from '../data/useResources';
import { addDays } from '../domain/dates';
import { knowledgeByMonth, paymentsByMonth, trackerByWeek } from '../domain/evolutions';
import { fmtValue, isOngoing, sortMeasures } from '../domain/goals';
import { KPI_LABEL, kpis } from '../domain/perso';
import { costSummary, fmtMoney, currencyName } from '../domain/resources';
import { logMap, trackItems } from '../domain/tracker';
import { BucketChart, bucketCount, ChartCard, periodFrom, SeriesChart } from '../ui/ChartCard';
import { fmtKpi } from '../ui/PersoPanel';
import { DashNav } from '../ui/DashNav';
import { Icon } from '../ui/primitives';

/** Dash › Évolutions : vues graphiques des tâches, du tracker, des KPI perso, des objectifs, des savoirs et des ressources. */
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
  const items = useMemo(() => {
    const live = new Set(lists.filter((l) => !l.archived).map((l) => l.id));
    return trackItems(habits, tasks, live, addDays(today, 400));
  }, [habits, tasks, lists, today]);
  const lmap = useMemo(() => logMap(logs), [logs]);
  const ks = useMemo(() => kpis(metrics, today), [metrics, today]);
  const goalSeries = goals.filter((g) => isOngoing(g) || g.state === 'achieved').map((g) => ({ g, ms: sortMeasures(measures.filter((m) => m.goalId === g.id)) })).filter((x) => x.ms.length >= 1).slice(0, 8);
  const first = (ds: string[]) => ds.reduce<string | null>((m, d) => (!m || d < m ? d : m), null);
  const firstLog = first(logs.map((l) => l.date));
  const firstKn = first([...knowledge.map((k) => k.createdAt.slice(0, 10)), ...reviews.map((r) => r.date.slice(0, 10))]);
  const firstPay = first(resources.flatMap((r) => (r.sub?.payments ?? []).map((p) => p.date)));
  const since = <T extends { date: string }>(xs: T[], from: string | null) => (from ? xs.filter((x) => x.date >= from) : xs);
  const payCurrencies = useMemo(() => [...new Set(resources.flatMap((r) => (r.sub?.payments ?? []).map((p) => p.currency)))].sort(), [resources]);
  const cost = costSummary(resources, settings.rates);

  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <div>
            <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Évolutions</span></h1>
            <p className="byk-viewhead__date">Calculées sur cet appareil à partir de tes données</p>
          </div>
        </div>
        <DashNav />
      </header>
      <div className="byk-page byk-evo">
        <ChartCard id="evo-track" title="Habitudes : pointage par semaine" note="Jours programmés seulement ; un jour non programmé ne compte jamais comme manqué." defaultView="bars">
          {({ period, view }) => {
            const track = trackerByWeek(items, lmap, today, bucketCount(period, 'week', today, firstLog));
            return track.some((t) => t.scheduled) ? <BucketChart view={view} data={track.map((b) => ({ ...b, hint: `${b.scheduled} jour${b.scheduled > 1 ? 's' : ''} programmé${b.scheduled > 1 ? 's' : ''}` }))} fmt={(v) => `${v} %`} max={100} title="Taux de pointage des habitudes par semaine" />
              : <p className="byk-muted">Aucun jour programmé sur la période.</p>;
          }}
        </ChartCard>
        <h2 className="byk-hand byk-section__title">Moi (Profil)</h2>
        <div className="byk-evo__grid">
          {ks.map((k) => (
            <ChartCard key={k.key} id={`evo-kpi-${k.key}`} title={KPI_LABEL[k.key]} note={k.value === null ? 'Aucune donnée' : `Actuel : ${fmtKpi(k, k.value)}`} defaultView="line">
              {({ period, view }) => <SeriesChart view={view} points={since(k.points, periodFrom(period, today))} fmt={(v) => fmtKpi(k, v)} title={`Évolution : ${KPI_LABEL[k.key]}`} refLine={k.key === 'bmi' ? { value: 25, label: 'Repère 25' } : undefined} />}
            </ChartCard>
          ))}
        </div>
        <button type="button" className="byk-link" onClick={() => nav('/profil')}>Saisir mes données dans Profil</button>
        {goalSeries.length > 0 && <>
          <h2 className="byk-hand byk-section__title">Objectifs</h2>
          <div className="byk-evo__grid">
            {goalSeries.map(({ g, ms }) => (
              <ChartCard key={g.id} id={`evo-goal-${g.id}`} title={g.title} note={g.target !== null ? `Cible ${fmtValue(g.target, g)}` : ''} defaultView="line">
                {({ period, view }) => <SeriesChart view={view} points={since(ms, periodFrom(period, today)).map((m) => ({ date: m.date, value: m.value, note: m.comment }))} fmt={(v) => fmtValue(v, g)} title={`Mesures : ${g.title}`}
                  refLine={g.target !== null ? { value: g.target, label: `Cible ${fmtValue(g.target, g)}` } : undefined} />}
              </ChartCard>
            ))}
          </div>
        </>}
        <h2 className="byk-hand byk-section__title">Savoirs</h2>
        <div className="byk-evo__grid">
          <ChartCard id="evo-kn-created" title="Fiches créées par mois" defaultView="bars" defaultPeriod="6m">
            {({ period, view }) => <BucketChart view={view} data={knowledgeByMonth(knowledge, reviews, today, bucketCount(period, 'month', today, firstKn)).created} fmt={(v) => String(v)} title="Fiches créées par mois" />}
          </ChartCard>
          <ChartCard id="evo-kn-reviewed" title="Révisions faites par mois" defaultView="bars" defaultPeriod="6m">
            {({ period, view }) => <BucketChart view={view} data={knowledgeByMonth(knowledge, reviews, today, bucketCount(period, 'month', today, firstKn)).reviewed} fmt={(v) => String(v)} title="Révisions faites par mois" />}
          </ChartCard>
        </div>
        <h2 className="byk-hand byk-section__title">Ressources</h2>
        <Card title="Abonnements actifs" note="Coût mensuel par devise d'origine, jamais additionné entre devises.">
          {cost.monthlyByCurrency.length ? (
            <ul className="byk-plain byk-evo__money">{cost.monthlyByCurrency.map((m) => <li key={m.currency}><strong>{fmtMoney(m.amount, m.currency)}</strong> / mois</li>)}</ul>
          ) : <p className="byk-muted">Aucun abonnement actif.</p>}
          {cost.converted && (cost.converted.missing.length === 0
            ? <p className="byk-muted">Total converti : {fmtMoney(cost.converted.monthly, 'XOF')} / mois, avec tes taux saisis (pas en temps réel).</p>
            : <p className="byk-evo__warn" role="note"><Icon name="warning" size={16} />Conversion incomplète : {fmtMoney(cost.converted.monthly, 'XOF')} pris en compte ; {cost.monthlyByCurrency.filter((m) => cost.converted!.missing.includes(m.currency)).map((m) => fmtMoney(m.amount, m.currency)).join(' · ')} exclu{cost.converted.missing.length > 1 ? 's' : ''}, taux manquant. <button type="button" className="byk-link" onClick={() => { sessionStorage.setItem('byk-res-tab', 'subscription'); nav('/ressources/materielles'); }}>Compléter le taux</button></p>)}
        </Card>
        {payCurrencies.length ? payCurrencies.map((cur) => (
          <ChartCard key={cur} id={`evo-pay-${cur}`} title={`Prélèvements confirmés (${currencyName(cur)})`} defaultView="bars" defaultPeriod="6m">
            {({ period, view }) => <BucketChart view={view} data={paymentsByMonth(resources, today, bucketCount(period, 'month', today, firstPay)).find((p) => p.currency === cur)?.buckets ?? []} fmt={(v) => fmtMoney(v, cur)} title={`Prélèvements confirmés par mois en ${currencyName(cur)}`} />}
          </ChartCard>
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
