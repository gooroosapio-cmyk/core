import { useRef, useState, type ReactNode } from 'react';
import { addDays, daysBetween } from '../domain/dates';
import type { Bucket } from '../domain/evolutions';
import { BarChart, LineChart, type LinePoint } from './Charts';
import { Icon, MenuPanel, type IconName } from './primitives';

export type Period = '7j' | '30j' | '3m' | '6m' | '12m' | 'all';
export type ChartView = 'line' | 'bars' | 'table';
export const PERIODS: { key: Period; label: string; long: string; days: number | null }[] = [
  { key: '7j', label: '7 j', long: '7 derniers jours', days: 7 }, { key: '30j', label: '30 j', long: '30 derniers jours', days: 30 },
  { key: '3m', label: '3 m', long: '3 derniers mois', days: 91 }, { key: '6m', label: '6 m', long: '6 derniers mois', days: 182 },
  { key: '12m', label: '12 m', long: '12 derniers mois', days: 365 }, { key: 'all', label: 'Tout', long: 'Depuis le début', days: null },
];
export const VIEWS: { key: ChartView; label: string; icon: IconName }[] = [
  { key: 'line', label: 'Courbe', icon: 'chart' }, { key: 'bars', label: 'Barres', icon: 'bars' }, { key: 'table', label: 'Tableau', icon: 'table' },
];

/** Date de début de la période (null = depuis le début). */
export const periodFrom = (p: Period, today: string) => { const d = PERIODS.find((x) => x.key === p)?.days; return d ? addDays(today, -(d - 1)) : null; };

/** Nombre de semaines / mois à afficher pour une période ; « Tout » part de la plus ancienne donnée (plafonné). */
export function bucketCount(p: Period, unit: 'week' | 'month', today: string, earliest?: string | null): number {
  const days = PERIODS.find((x) => x.key === p)?.days ?? (earliest ? daysBetween(earliest, today) + 1 : 365);
  return unit === 'week' ? Math.min(104, Math.max(1, Math.ceil(days / 7))) : Math.min(36, Math.max(1, Math.ceil(days / 30.4)));
}

const KEY = 'byk-chart:';
function load(id: string): { p?: Period; v?: ChartView } {
  try { return JSON.parse(localStorage.getItem(KEY + id) ?? '{}'); } catch { return {}; }
}

/** Préférences d'un graphique (période, vue), mémorisées sur l'appareil. */
export function useChartPrefs(id: string, defPeriod: Period, defView: ChartView, views: ChartView[]) {
  const [s, setS] = useState(() => { const x = load(id); return { p: x.p && PERIODS.some((y) => y.key === x.p) ? x.p : defPeriod, v: x.v && views.includes(x.v) ? x.v : defView }; });
  const save = (n: { p: Period; v: ChartView }) => { setS(n); try { localStorage.setItem(KEY + id, JSON.stringify(n)); } catch { /* stockage indisponible */ } };
  return { period: s.p, view: s.v, setPeriod: (p: Period) => save({ ...s, p }), setView: (v: ChartView) => save({ ...s, v }) };
}

type At = { x: number; y: number; bottom: number; right: number };

/**
 * Carte de graphique avec deux petites icônes : période (7 j · 30 j · 3 m · 6 m · 12 m · Tout)
 * et vue (courbe · barres · tableau). Les choix sont retenus par graphique.
 */
export function ChartCard({ id, title, note, defaultPeriod = '3m', defaultView, views = ['line', 'bars', 'table'], noPeriod, children }: {
  id: string; title: string; note?: ReactNode; defaultPeriod?: Period; defaultView: ChartView; views?: ChartView[]; noPeriod?: boolean;
  children: (p: { period: Period; view: ChartView }) => ReactNode;
}) {
  const prefs = useChartPrefs(id, defaultPeriod, defaultView, views);
  const [open, setOpen] = useState<{ which: 'p' | 'v'; at: At } | null>(null);
  const pBtn = useRef<HTMLButtonElement>(null), vBtn = useRef<HTMLButtonElement>(null);
  const openAt = (which: 'p' | 'v', el: HTMLButtonElement | null) => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    setOpen((o) => (o?.which === which ? null : { which, at: { x: r.left, y: r.bottom, bottom: r.top, right: r.right } }));
  };
  const curP = PERIODS.find((x) => x.key === prefs.period)!, curV = VIEWS.find((x) => x.key === prefs.view)!;
  return (
    <section className="byk-evo__card" aria-label={title}>
      <header className="byk-evo__chead">
        <div className="byk-grow"><h3>{title}</h3>{note && <p className="byk-muted">{note}</p>}</div>
        <div className="byk-evo__ctools">
          {!noPeriod && <button ref={pBtn} type="button" className="byk-ctool" aria-haspopup="menu" aria-expanded={open?.which === 'p'}
            aria-label={`Période de « ${title} » : ${curP.long}`} title={`Période : ${curP.long}`} onClick={() => openAt('p', pBtn.current)}>
            <Icon name="calendar" size={14} /><span>{curP.label}</span></button>}
          {views.length > 1 && <button ref={vBtn} type="button" className="byk-ctool" aria-haspopup="menu" aria-expanded={open?.which === 'v'}
            aria-label={`Vue de « ${title} » : ${curV.label.toLowerCase()}`} title={`Vue : ${curV.label.toLowerCase()}`} onClick={() => openAt('v', vBtn.current)}>
            <Icon name={curV.icon} size={15} /></button>}
        </div>
      </header>
      {children({ period: prefs.period, view: prefs.view })}
      {open && <MenuPanel label={open.which === 'p' ? 'Période' : 'Vue'} at={open.at} anchor={open.which === 'p' ? pBtn.current : vBtn.current}
        onClose={(refocus) => { const w = open.which; setOpen(null); if (refocus) (w === 'p' ? pBtn : vBtn).current?.focus(); }}
        items={open.which === 'p'
          ? PERIODS.map((x) => ({ label: `${x.key === prefs.period ? '✓ ' : ''}${x.long}`, icon: 'calendar' as IconName, onSelect: () => prefs.setPeriod(x.key) }))
          : VIEWS.filter((x) => views.includes(x.key)).map((x) => ({ label: `${x.key === prefs.view ? '✓ ' : ''}${x.label}`, icon: x.icon, onSelect: () => prefs.setView(x.key) }))} />}
    </section>
  );
}

const shortDay = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Tableau visible (vue « Tableau »). */
export function ChartTable({ rows, title, head = ['Date', 'Valeur'] }: { rows: { label: string; value: string; note?: string }[]; title: string; head?: [string, string] }) {
  if (!rows.length) return <p className="byk-muted">Aucune donnée sur la période.</p>;
  return (
    <div className="byk-ctable__wrap">
      <table className="byk-ctable"><caption className="byk-sr">{title}</caption>
        <thead><tr><th scope="col">{head[0]}</th><th scope="col">{head[1]}</th></tr></thead>
        <tbody>{[...rows].reverse().map((r, i) => <tr key={i}><th scope="row">{r.label}</th><td>{r.value}{r.note ? <small className="byk-muted"> · {r.note}</small> : null}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

/** Série datée (mesures, KPI) : courbe, barres ou tableau. */
export function SeriesChart({ points, fmt, title, view, refLine, height = 140 }: { points: LinePoint[]; fmt: (v: number) => string; title: string; view: ChartView; refLine?: { value: number; label: string }; height?: number }) {
  if (view === 'table') return <ChartTable title={title} rows={points.map((p) => ({ label: shortDay(p.date), value: fmt(p.value), note: p.note?.slice(0, 60) }))} />;
  if (view === 'bars') {
    if (!points.length) return <p className="byk-muted">Aucune donnée sur la période.</p>;
    const last = points.slice(-24);
    const min = Math.min(0, ...last.map((p) => p.value));
    return <BarChart data={last.map((p) => ({ label: shortDay(p.date), value: p.value - min, hint: p.note }))} fmt={(v) => fmt(v + min)} title={title} />;
  }
  return <LineChart points={points} fmt={fmt} title={title} height={height} refLine={refLine} />;
}

/** Série par semaine ou par mois : barres, courbe ou tableau. */
export function BucketChart({ data, fmt, title, view, max }: { data: (Bucket & { hint?: string })[]; fmt: (v: number) => string; title: string; view: ChartView; max?: number }) {
  if (view === 'table') return <ChartTable title={title} head={['Période', 'Valeur']} rows={data.map((b) => ({ label: b.label, value: fmt(b.value), note: b.hint }))} />;
  if (view === 'line') return <LineChart points={data.map((b) => ({ date: b.start, value: b.value, note: b.hint }))} fmt={fmt} title={title} height={150} />;
  return <BarChart data={data} fmt={fmt} title={title} max={max} />;
}
