import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDays, useLists, useSettings, useTasks, useToday } from '../data/hooks';
import { useSync } from '../sync/controller';
import { greetName, greeting } from '../domain/greeting';
import { useGoals, useMeasures } from '../data/useGoals';
import { useKnowledge } from '../data/useAtlas';
import { useResources } from '../data/useResources';
import { SYSTEM_LIST_ID, type Mastery } from '../data/types';
import { addDays, dayOf, longDay, relDay } from '../domain/dates';
import { actionProgress, isTracked, resultProgress } from '../domain/goals';
import { costSummary, fmtMoney, MAIN_CURRENCY, upcomingRenewals } from '../domain/resources';
import { isDue, MASTERY_LABEL } from '../domain/review';
import { filterSmart, isLive, myDayEntries } from '../domain/views';
import { Icon, type IconName } from '../ui/primitives';
import { DashNav } from '../ui/DashNav';
import { Measure } from '../ui/Measure';
import { viewPath } from '../ui/nav';
import { useHabits, useTrackLogs } from '../data/tracker';
import { globalStreak, logMap, trackItems } from '../domain/tracker';
import { useDebtors, useFinAccounts, useFinBalances, useFinItems } from '../data/finance';
import { wealthAt } from '../domain/finance';
import { useProjects } from '../data/projects';
import { isLiveProject, isWorked, projectProgress, sortProjects } from '../domain/projects';
import { Progress, ProjectIcon } from '../ui/ProjectParts';
import { expiring, useVault } from '../data/vault';

const pct = (n: number) => `${Math.round(n)} %`;
const SHORT_DAY = new Intl.DateTimeFormat('fr-FR', { weekday: 'narrow', timeZone: 'UTC' });
const DAY_NUM = (d: string) => String(Number(d.slice(8, 10)));

/**
 * Tableau de bord : une page de carnet qui résume la situation.
 * Toutes les valeurs sont calculées sur l'appareil, à partir des données locales.
 */
export function DashboardView() {
  const nav = useNavigate();
  const today = useToday();
  const settings = useSettings();
  const account = useSync();
  const tasks = useTasks();
  const lists = useLists();
  const days = useDays();
  const goals = useGoals();
  const measures = useMeasures();
  const knowledge = useKnowledge();
  const resources = useResources();
  const projects = useProjects();
  const habits = useHabits(), trackLogs = useTrackLogs();
  const finAccounts = useFinAccounts(), finBalances = useFinBalances(), finItems = useFinItems(), debtors = useDebtors();
  const vault = useVault();
  const extra = useMemo(() => {
    const live = new Set(lists.filter((l) => !l.archived).map((l) => l.id));
    const items = trackItems(habits, tasks, live, today);
    const gs = globalStreak(items, today, logMap(trackLogs));
    const w = wealthAt(today, finAccounts, finBalances, finItems, debtors, today);
    const net = [...w.net].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
    return { gs, habits: items.length, net, soon: expiring(vault, today) };
  }, [habits, tasks, lists, today, trackLogs, finAccounts, finBalances, finItems, debtors, vault]);

  const d = useMemo(() => {
    const liveIds = new Set(lists.filter((l) => !l.archived).map((l) => l.id));
    const live = tasks.filter(isLive);
    const open = live.filter((t) => t.status === 'todo' && liveIds.has(t.listId));
    const myDay = myDayEntries(days, today).map((e) => tasks.find((t) => t.id === e.taskId)).filter((t) => t && isLive(t) && t.status !== 'cancelled');
    const myDone = myDay.filter((t) => t!.status === 'done').length;
    const overdue = filterSmart('overdue', tasks, SYSTEM_LIST_ID, liveIds, today);
    const week = addDays(today, 7);
    const soon = open.filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= week);
    const doneDay = new Map<string, number>();
    for (const t of tasks) if (!t.deletedAt && t.completedAt && (t.status === 'done' || t.status === 'archived')) {
      const k = dayOf(t.completedAt, settings.timeZone); doneDay.set(k, (doneDay.get(k) ?? 0) + 1);
    }
    const series = Array.from({ length: 14 }, (_, i) => { const day = addDays(today, i - 13); return { day, n: doneDay.get(day) ?? 0 }; });
    const last7 = series.slice(7).reduce((a, x) => a + x.n, 0);
    const prev7 = series.slice(0, 7).reduce((a, x) => a + x.n, 0);

    const byList = [...lists.filter((l) => !l.archived).map((l) => ({ id: l.id, label: l.id === SYSTEM_LIST_ID ? 'Tâches' : `${l.icon ? l.icon + ' ' : ''}${l.title}`, n: open.filter((t) => t.listId === l.id).length }))]
      .filter((x) => x.n > 0).sort((a, b) => b.n - a.n);

    const ongoing = goals.filter(isTracked);
    const goalRows = ongoing.map((g) => {
      const r = resultProgress(g, measures);
      const a = actionProgress(g, lists, tasks, today);
      return { id: g.id, title: g.title, result: r.kind === 'ok' ? r.bar : null, resultPct: r.kind === 'ok' ? r.pct : null, actions: a.kind === 'ok' ? a.pct : null, deadline: g.deadline };
    }).sort((a, b) => (a.deadline ?? '9').localeCompare(b.deadline ?? '9')).slice(0, 6);
    const measured = goalRows.filter((g) => g.resultPct !== null);
    const avgResult = measured.length ? measured.reduce((a, g) => a + Math.max(0, Math.min(100, g.resultPct!)), 0) / measured.length : null;

    const kn = knowledge.filter((k) => !k.archived);
    const mastery = (['new', 'learning', 'partial', 'forgotten', 'mastered'] as Mastery[]).map((m) => ({ id: m, label: MASTERY_LABEL[m], n: kn.filter((k) => k.mastery === m).length }));
    const mastered = kn.length ? (kn.filter((k) => k.mastery === 'mastered').length / kn.length) * 100 : null;
    const reviewDue = kn.filter((k) => isDue(k.review, today)).length;

    const cost = costSummary(resources, settings.rates ?? []);
    const renewals = upcomingRenewals(resources, today, 7).filter((u) => u.kind !== 'end');

    type Ev = { date: string; label: string; icon: IconName; go: () => void; late?: boolean };
    const events: Ev[] = [
      ...open.filter((t) => t.dueDate && t.dueDate <= week).map((t) => ({ date: t.dueDate!, label: t.title, icon: 'calendar' as IconName, late: t.dueDate! < today, go: () => nav(`${t.listId === SYSTEM_LIST_ID ? viewPath.tasks : viewPath.list(t.listId)}?t=${t.id}`) })),
      ...ongoing.filter((g) => g.deadline && g.deadline >= today && g.deadline <= week).map((g) => ({ date: g.deadline!, label: `Échéance de l'objectif « ${g.title} »`, icon: 'target' as IconName, go: () => nav(`/objectifs/${g.id}`) })),
      ...projects.filter((p) => isLiveProject(p) && p.deadline && p.deadline <= week).map((p) => ({ date: p.deadline!, label: `Échéance du projet « ${p.title} »`, icon: 'project' as IconName, late: p.deadline! < today, go: () => nav(`/projets/${p.id}`) })),
      ...renewals.map((u) => ({ date: u.date, label: `${u.kind === 'trial-end' ? "Fin d'essai" : 'Renouvellement'} : ${u.resource.name}`, icon: 'wallet' as IconName, late: u.date < today, go: () => nav(`/ressources/${u.resource.id}`) })),
    ].sort((a, b) => a.date.localeCompare(b.date));

    return { open, myDay: myDay.length, myDone, overdue, soon, series, last7, prev7, byList, ongoing, goalRows, avgResult, kn, mastery, mastered, reviewDue, cost, renewals, events };
  }, [tasks, lists, days, goals, measures, knowledge, resources, projects, settings.timeZone, settings.rates, today, nav]);

  const money = (() => {
    const c = d.cost;
    // Un total converti n'est affiché que si toutes les devises ont un taux ; sinon chaque devise reste séparée (jamais additionnée).
    if (c.converted && !c.converted.missing.length) return { main: fmtMoney(c.converted.monthly, MAIN_CURRENCY), note: 'converti avec tes taux saisis' };
    if (!c.monthlyByCurrency.length) return { main: '—', note: c.activeCount ? 'prix à compléter' : 'aucun abonnement actif' };
    return { main: c.monthlyByCurrency.map((m) => fmtMoney(m.amount, m.currency)).join(' · '), note: c.converted?.missing.length ? `devises non additionnées (taux manquant : ${c.converted.missing.join(', ')})` : `${c.activeCount} actif${c.activeCount > 1 ? 's' : ''}` };
  })();
  const trend = d.last7 - d.prev7;
  const maxDay = Math.max(1, ...d.series.map((x) => x.n));
  const hour = Number(new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', hour12: false, timeZone: settings.timeZone }).format(new Date()));
  const hello = greeting(hour, greetName(settings, account.user));

  return (
    <div className="byk-view">
      <header className="byk-viewhead byk-dash__head">
        <Sun className="byk-sun byk-dash__sun" />
        <p className="byk-dash__date">{longDay(today)}</p>
        <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Tableau de bord</span></h1>
        <p className="byk-dash__hello">{hello} <span className="byk-doodle" aria-hidden>✶</span><span className="byk-dash__hint"> voici ta page du jour, en un coup d'œil.</span></p>
        <DashNav />
      </header>

      <div className="byk-page byk-dash">
        <section aria-labelledby="dash-kpi" className="byk-dash__sec">
          <h2 id="dash-kpi" className="byk-dash__label">Indicateurs</h2>
          <ul className="byk-kpis">
            <Kpi icon="sun" tone="lin" label="Ma journée" value={d.myDay ? `${d.myDone}/${d.myDay}` : '0'} sub={d.myDay ? `${pct((d.myDone / d.myDay) * 100)} accompli` : 'rien de prévu'} meter={d.myDay ? d.myDone / d.myDay : undefined} onClick={() => nav('/')} />
            <Kpi icon="overdue" tone="late" label="En retard" value={String(d.overdue.length)} sub={d.overdue.length ? 'à replanifier' : 'aucun retard'} alert={d.overdue.length > 0} onClick={() => nav(viewPath.overdue)} />
            <Kpi icon="calendar" tone="ciel" label="7 prochains jours" value={String(d.soon.length)} sub={`${d.open.length} tâche${d.open.length > 1 ? 's' : ''} ouverte${d.open.length > 1 ? 's' : ''} au total`} onClick={() => nav(viewPath.planned)} />
            <Kpi icon="check-double" tone="sauge" label="Terminées (7 j)" value={String(d.last7)} sub={trend === 0 ? 'comme la semaine passée' : `${trend > 0 ? '+' : '−'}${Math.abs(trend)} vs 7 j précédents`} trend={trend} onClick={() => nav(viewPath.completed)} />
            <Kpi icon="target" tone="lavande" label="Objectifs en cours" value={String(d.ongoing.length)} sub={d.avgResult === null ? 'résultat non mesuré' : `résultat moyen ${pct(d.avgResult)}`} meter={d.avgResult === null ? undefined : d.avgResult / 100} onClick={() => nav('/objectifs')} />
            <Kpi icon="brain" tone="rose" label="Révisions dues" value={String(d.reviewDue)} sub={d.kn.length ? `${d.kn.length} connaissance${d.kn.length > 1 ? 's' : ''}` : 'aucune connaissance'} alert={d.reviewDue > 0} onClick={() => nav('/reviser')} />
            <Kpi icon="flame" tone="lin" label="Série" value={`${extra.gs.current} j`} sub={extra.habits ? `record ${extra.gs.best} j · ${extra.gs.keptToday ? 'journée tenue' : 'à entretenir aujourd’hui'}` : 'aucune habitude suivie'} alert={!!extra.habits && !extra.gs.keptToday && extra.gs.current > 0} onClick={() => nav('/tracker')} />
            <Kpi icon="savoirs" tone="sauge" label="Maîtrise" value={d.mastered === null ? '—' : pct(d.mastered)} sub={d.kn.length ? 'connaissances maîtrisées' : 'ajoute une connaissance'} meter={d.mastered === null ? undefined : d.mastered / 100} onClick={() => nav('/savoirs')} />
          </ul>
        </section>

        <div className="byk-dash__row2">
          <section aria-labelledby="dash-money" className="byk-dash__sec">
            <h2 id="dash-money" className="byk-dash__label">Argent</h2>
            <ul className="byk-kpis byk-kpis--two">
              <Kpi icon="wallet" tone="lin" label="Abonnements" value={money.main} sub={`par mois · ${d.renewals.length ? `${d.renewals.length} échéance${d.renewals.length > 1 ? 's' : ''} sous 7 j` : money.note}`} small onClick={() => { sessionStorage.setItem('byk-res-tab', 'subscription'); nav('/ressources/materielles'); }} />
              <Kpi icon="bank" tone="ciel" label="Patrimoine estimé" value={extra.net[0] ? fmtMoney(extra.net[0].amount, extra.net[0].currency) : '—'} sub={extra.net.length > 1 ? `+ ${extra.net.length - 1} autre${extra.net.length > 2 ? 's' : ''} devise${extra.net.length > 2 ? 's' : ''} (non additionnées)` : extra.net.length ? 'comptes, biens, créances − dettes' : 'ajoute tes comptes'} small onClick={() => nav('/ressources/finances')} />
            </ul>
          </section>
          <section aria-labelledby="dash-short" className="byk-dash__sec">
            <h2 id="dash-short" className="byk-dash__label">Raccourcis</h2>
            <ul className="byk-shortcuts">
              <li><button type="button" className="byk-shortcut" onClick={() => nav('/rapport')}><Icon name="report" size={18} /><span><strong>Rapport PDF</strong><small>bilan par période, JSON pour IA</small></span></button></li>
              <li><button type="button" className={`byk-shortcut ${extra.soon.length ? 'is-alert' : ''}`} onClick={() => nav('/coffre')}><Icon name="vault" size={18} /><span><strong>Coffre{vault.length ? ` · ${vault.length}` : ''}</strong><small>{extra.soon.length ? `${extra.soon.length} document${extra.soon.length > 1 ? 's' : ''} à renouveler` : vault.length ? 'documents à jour' : 'pièces et papiers importants'}</small></span></button></li>
            </ul>
          </section>
        </div>

        <Flourish />

        <div className="byk-dash__grid">
          <Card title="Tâches terminées" brush="lavande" hint="14 derniers jours" wide>
            <DayBars series={d.series} max={maxDay} today={today} />
          </Card>

          <Card title="À venir" brush="sauge" hint="7 prochains jours, retards inclus">
            {d.events.length ? (
              <ol className="byk-agenda">
                {d.events.slice(0, 8).map((e, i) => (
                  <li key={i}>
                    <button type="button" className={`byk-agenda__row ${e.late ? 'is-late' : ''}`} onClick={e.go}>
                      <span className="byk-agenda__day">{e.late ? 'Retard' : relDay(e.date, today)}</span>
                      <Icon name={e.icon} size={16} />
                      <span className="byk-agenda__label">{e.label}</span>
                    </button>
                  </li>
                ))}
                {d.events.length > 8 && <li className="byk-muted byk-agenda__more">+ {d.events.length - 8} autre{d.events.length - 8 > 1 ? 's' : ''}</li>}
              </ol>
            ) : <Empty>Rien d'urgent cette semaine. <span className="byk-doodle" aria-hidden>♡</span></Empty>}
          </Card>

          <Card title="Objectifs" brush="lavande" hint="résultat mesuré et actions terminées">
            {d.goalRows.length ? <GoalBars rows={d.goalRows} onOpen={(id) => nav(`/objectifs/${id}`)} /> : <Empty>Aucun objectif en cours.</Empty>}
          </Card>

          {projects.some(isWorked) && (
            <Card title="Projets" brush="lin" hint="tâches terminées">
              <ul className="byk-plain byk-pjdash">{sortProjects(projects.filter(isWorked)).slice(0, 6).map((p) => (
                <li key={p.id}><button type="button" onClick={() => nav(`/projets/${p.id}`)}><ProjectIcon p={p} size={32} /><span><strong>{p.title}</strong><Progress p={projectProgress(p, tasks, today)} label={`Avancement de ${p.title}`} /></span></button></li>
              ))}</ul>
            </Card>
          )}

          <Card title="Charge par liste" brush="lin" hint="tâches à faire">
            {d.byList.length ? <HBars rows={d.byList.slice(0, 6)} unit="tâche" onOpen={(id) => nav(id === SYSTEM_LIST_ID ? viewPath.tasks : viewPath.list(id))} rest={d.byList.length - 6} /> : <Empty>Toutes les listes sont à jour.</Empty>}
          </Card>

          <Card title="Savoirs" brush="sauge" hint="niveau de maîtrise">
            {d.kn.length ? <HBars rows={d.mastery} unit="fiche" onOpen={() => nav('/savoirs')} /> : <Empty>Aucune connaissance enregistrée pour l'instant.</Empty>}
          </Card>

          <Card title="Abonnements" brush="lin" hint="par catégorie, en FCFA / mois">
            {d.cost.byCategory.length ? (
              <HBars rows={d.cost.byCategory.slice(0, 6).map((c) => ({ id: c.category, label: c.category, n: c.monthly }))} money onOpen={() => { sessionStorage.setItem('byk-res-tab', 'subscription'); nav('/ressources/materielles'); }} />
            ) : <Empty>{d.cost.activeCount ? 'Ajoute un taux de change pour convertir les autres devises.' : 'Aucun abonnement actif.'}</Empty>}
            {d.cost.converted && d.cost.converted.missing.length > 0 && <p className="byk-hint">Non convertis faute de taux : {d.cost.converted.missing.join(', ')}.</p>}
          </Card>
        </div>
        <p className="byk-dash__foot byk-muted"><Icon name="lock" size={14} /> Calculé à partir de tes données, visibles de toi seul.</p>
      </div>
    </div>
  );
}

function Kpi({ icon, tone, label, value, sub, onClick, meter, alert, trend, small }: {
  icon: IconName; tone: string; label: string; value: string; sub: string; onClick: () => void; meter?: number; alert?: boolean; trend?: number; small?: boolean;
}) {
  return (
    <li>
      <button type="button" className={`byk-kpi byk-tone--${tone} ${alert ? 'is-alert' : ''}`} onClick={onClick}>
        <span className="byk-kpi__top"><span className="byk-kpi__ico" aria-hidden><Icon name={icon} size={18} /></span><span className="byk-kpi__label">{label}</span></span>
        <span className={`byk-kpi__value ${small ? 'is-small' : ''}`}><Measure text={value} /></span>
        <span className="byk-kpi__sub">
          {trend !== undefined && trend !== 0 && <span className={`byk-kpi__trend ${trend > 0 ? 'is-up' : 'is-down'}`} aria-hidden>{trend > 0 ? '▲' : '▼'}</span>}
          {sub}
        </span>
        {meter !== undefined && <span className="byk-kpi__meter" aria-hidden><i style={{ width: `${Math.max(0, Math.min(1, meter)) * 100}%` }} /></span>}
      </button>
    </li>
  );
}

function Card({ title, hint, brush, wide, children }: { title: string; hint?: string; brush: 'lavande' | 'sauge' | 'lin'; wide?: boolean; children: ReactNode }) {
  return (
    <section className={`byk-dcard byk-washi ${wide ? 'is-wide' : ''}`}>
      <h2 className="byk-dcard__title"><span className={`byk-brush byk-brush--${brush}`}>{title}</span></h2>
      {hint && <p className="byk-dcard__hint">{hint}</p>}
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="byk-dcard__empty">{children}</p>;

/** Barres verticales, une teinte, info-bulle au survol ou au focus, tableau pour les lecteurs d'écran. */
function DayBars({ series, max, today }: { series: { day: string; n: number }[]; max: number; today: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 560, H = 150, pad = { l: 24, r: 6, t: 14, b: 26 };
  const bw = (W - pad.l - pad.r) / series.length;
  const y = (n: number) => pad.t + (H - pad.t - pad.b) * (1 - n / max);
  const ticks = max <= 4 ? Array.from({ length: max + 1 }, (_, i) => i) : [0, Math.round(max / 2), max];
  const total = series.reduce((a, x) => a + x.n, 0);
  return (
    <div className="byk-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Tâches terminées par jour sur 14 jours : ${total} au total`} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="byk-chart__grid" />
            <text x={pad.l - 6} y={y(t) + 4} className="byk-chart__axis" textAnchor="end">{t}</text>
          </g>
        ))}
        {series.map((x, i) => {
          const h = (H - pad.t - pad.b) * (x.n / max);
          const cx = pad.l + i * bw + bw / 2;
          const isToday = x.day === today;
          return (
            <g key={x.day} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`${relDay(x.day, today)} : ${x.n}`}>
              <rect x={pad.l + i * bw} y={pad.t} width={bw} height={H - pad.t - pad.b} fill="transparent" />
              {x.n > 0 && <path className={`byk-chart__bar ${hover === i ? 'is-hover' : ''}`} d={roundTop(cx - Math.min(14, bw * 0.3), H - pad.b, Math.min(28, bw * 0.6), h)} />}
              <text x={cx} y={H - 9} textAnchor="middle" className={`byk-chart__axis ${isToday ? 'is-today' : ''}`}>{isToday ? 'auj.' : `${SHORT_DAY.format(new Date(x.day + 'T00:00:00Z'))}${DAY_NUM(x.day)}`}</text>
            </g>
          );
        })}
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} className="byk-chart__base" />
        {hover !== null && (() => {
          const x = series[hover]; const cx = pad.l + hover * bw + bw / 2; const tx = Math.max(60, Math.min(W - 60, cx));
          return (
            <g className="byk-chart__tip" pointerEvents="none">
              <rect x={tx - 56} y={Math.max(0, y(x.n) - 34)} width={112} height={26} rx={6} />
              <text x={tx} y={Math.max(0, y(x.n) - 34) + 17} textAnchor="middle">{relDay(x.day, today)} · {x.n}</text>
            </g>
          );
        })()}
      </svg>
      <table className="byk-sr"><caption>Tâches terminées par jour</caption><tbody>{series.map((x) => <tr key={x.day}><th scope="row">{x.day}</th><td>{x.n}</td></tr>)}</tbody></table>
    </div>
  );
}

const roundTop = (x: number, base: number, w: number, h: number) => {
  const r = Math.min(4, h, w / 2);
  return `M${x},${base}V${base - h + r}Q${x},${base - h} ${x + r},${base - h}H${x + w - r}Q${x + w},${base - h} ${x + w},${base - h + r}V${base}Z`;
};

/** Barres horizontales à une seule teinte (magnitude). */
function HBars({ rows, unit, money, onOpen, rest = 0 }: { rows: { id: string; label: string; n: number }[]; unit?: string; money?: boolean; onOpen: (id: string) => void; rest?: number }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  const fmt = (n: number) => (money ? fmtMoney(n, MAIN_CURRENCY) : String(n));
  return (
    <ul className="byk-hbars">
      {rows.map((r) => (
        <li key={r.id}>
          <button type="button" className="byk-hbar" onClick={() => onOpen(r.id)} title={`${r.label} : ${money ? fmt(r.n) : `${r.n} ${unit}${r.n > 1 ? 's' : ''}`}`}>
            <span className="byk-hbar__label">{r.label}</span>
            <span className="byk-hbar__track" aria-hidden><i style={{ width: `${r.n ? Math.max(3, (r.n / max) * 100) : 0}%` }} /></span>
            <span className="byk-hbar__val">{fmt(r.n)}</span>
          </button>
        </li>
      ))}
      {rest > 0 && <li className="byk-muted byk-agenda__more">+ {rest} autre{rest > 1 ? 's' : ''} liste{rest > 1 ? 's' : ''}</li>}
    </ul>
  );
}

/** Deux séries (résultat, actions) : légende + valeurs écrites, jamais la couleur seule. */
function GoalBars({ rows, onOpen }: { rows: { id: string; title: string; result: number | null; resultPct: number | null; actions: number | null; deadline: string | null }[]; onOpen: (id: string) => void }) {
  return (
    <>
      <p className="byk-legend"><span><i className="is-s1" />Résultat</span><span><i className="is-s2" />Actions</span></p>
      <ul className="byk-gbars">
        {rows.map((g) => (
          <li key={g.id}>
            <button type="button" className="byk-gbar" onClick={() => onOpen(g.id)}>
              <span className="byk-gbar__title">{g.title}</span>
              <span className="byk-gbar__row"><span className="byk-gbar__track" aria-hidden><i className="is-s1" style={{ width: `${g.result ?? 0}%` }} /></span><span className="byk-gbar__val">{g.resultPct === null ? 'non mesuré' : pct(g.resultPct)}</span></span>
              <span className="byk-gbar__row"><span className="byk-gbar__track" aria-hidden><i className="is-s2" style={{ width: `${g.actions ?? 0}%` }} /></span><span className="byk-gbar__val">{g.actions === null ? 'sans tâche' : pct(g.actions)}</span></span>
              <span className="byk-sr">Résultat {g.resultPct === null ? 'non mesuré' : pct(g.resultPct)}, actions {g.actions === null ? 'sans tâche' : pct(g.actions)}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Séparateur à fioriture, dessiné à la main. */
export function Flourish() {
  return (
    <svg className="byk-flourish" viewBox="0 0 220 18" aria-hidden focusable="false">
      <path d="M4 9h78M138 9h78" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
      <path d="M86 9c6-8 14-8 16 0s-10 8-10 0 14-10 18 0 12 8 14 0-6-8-10-2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** Soleil décoratif : cœur en dégradé, anneaux, rayons longs et courts qui tournent lentement, halo qui respire. */
export function Sun({ className }: { className?: string }) {
  const rays = Array.from({ length: 16 }, (_, i) => i);
  return (
    <svg className={className} width="92" height="92" viewBox="0 0 100 100" aria-hidden focusable="false">
      <defs>
        <radialGradient id="byk-sun-core" cx="42%" cy="38%" r="65%">
          <stop offset="0" className="byk-sun__c0" />
          <stop offset=".65" className="byk-sun__c1" />
          <stop offset="1" className="byk-sun__c2" />
        </radialGradient>
        <radialGradient id="byk-sun-glow" cx="50%" cy="50%" r="50%">
          <stop offset=".45" className="byk-sun__g0" />
          <stop offset="1" className="byk-sun__g1" />
        </radialGradient>
      </defs>
      <circle className="byk-sun__glow" cx="50" cy="50" r="48" fill="url(#byk-sun-glow)" />
      <g className="byk-sun__rays">
        {rays.map((i) => {
          const long = i % 2 === 0;
          return <path key={i} className={long ? 'byk-sun__ray' : 'byk-sun__ray is-short'} d={long ? 'M50 4 L53 17 Q50 19 47 17 Z' : 'M50 10 L52 19 Q50 20.5 48 19 Z'} transform={`rotate(${i * 22.5} 50 50)`} />;
        })}
      </g>
      <circle className="byk-sun__ring" cx="50" cy="50" r="27" />
      <circle cx="50" cy="50" r="23" fill="url(#byk-sun-core)" className="byk-sun__core" />
      <circle className="byk-sun__ring is-in" cx="50" cy="50" r="17" />
      <path className="byk-sun__shine" d="M38 42 A14 14 0 0 1 48 34" />
      <g className="byk-sun__dots">
        <circle cx="58" cy="44" r="1.4" /><circle cx="44" cy="58" r="1.1" /><circle cx="60" cy="58" r="0.9" />
      </g>
    </svg>
  );
}
