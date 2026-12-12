import { useEffect, useId, useRef, useState } from 'react';
import { daysBetween } from '../domain/dates';

const fmtDay = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' });

function useWidth(min = 240) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(520);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(min, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [min]);
  return [ref, w] as const;
}

/**
 * Tracé arrondi (interpolation cubique monotone, Fritsch–Carlson) : la courbe passe par chaque point
 * et ne dépasse jamais les valeurs réelles entre deux points (pas de bosse inventée).
 */
export function smoothPath(pts: [number, number][]): string {
  const n = pts.length;
  if (!n) return '';
  const f = (v: number) => v.toFixed(1);
  if (n < 3) return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)},${f(y)}`).join(' ');
  const dx: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = dx[i] ? (pts[i + 1][1] - pts[i][1]) / dx[i] : 0; }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  t[n - 1] = m[n - 2];
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = dx[i] / 3;
    d += ` C${f(x0 + h)},${f(y0 + t[i] * h)} ${f(x1 - h)},${f(y1 - t[i + 1] * h)} ${f(x1)},${f(y1)}`;
  }
  return d;
}

/** Graduations entières (2 à 4) entre lo et hi. */
export function intTicks(lo: number, hi: number): number[] {
  const a = Math.ceil(lo), b = Math.floor(hi);
  if (b <= a) return [Math.round((lo + hi) / 2)];
  const step = Math.max(1, Math.ceil((b - a) / 3));
  const out: number[] = [];
  for (let v = a; v <= b; v += step) out.push(v);
  return out;
}

export interface LinePoint { date: string; value: number; note?: string }

/**
 * Courbe d'une série dans le temps (2 px, points de 8 px), ligne de référence facultative,
 * réticule et infobulle au survol ou au clavier (← →), tableau pour lecteur d'écran.
 */
export function LineChart({ points, fmt, title, refLine, height = 170 }: { points: LinePoint[]; fmt: (v: number) => string; title: string; refLine?: { value: number; label: string }; height?: number }) {
  const [wrap, w] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const gid = `byk-area-${useId().replace(/:/g, '')}`;
  if (points.length < 2) return <div ref={wrap} className="byk-mchart"><p className="byk-muted">{points.length ? 'Une seule valeur : la courbe apparaît dès la deuxième.' : 'Aucune donnée pour l’instant.'}</p></div>;
  const H = height, padR = 8, padT = 22, padB = 26;
  const vals = [...points.map((p) => p.value), ...(refLine ? [refLine.value] : [])];
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (lo === hi) { lo -= 1; hi += 1; }
  const span = hi - lo; lo -= span * 0.1; hi += span * 0.1;
  // Comptages (livres, séances…) : graduations entières, jamais « 11,78 livres ».
  const ints = vals.every((v) => Number.isInteger(v));
  const ticks = ints ? intTicks(lo, hi) : [lo + (hi - lo) * 0.1, (lo + hi) / 2, hi - (hi - lo) * 0.1];
  const padL = Math.min(72, 10 + Math.max(...ticks.map((t) => fmt(t).length)) * 6.4);
  const d0 = points[0].date, total = Math.max(1, daysBetween(d0, points[points.length - 1].date));
  const same = daysBetween(d0, points[points.length - 1].date) === 0;
  const x = (i: number) => padL + (same ? i / (points.length - 1) : daysBetween(d0, points[i].date) / total) * (w - padL - padR);
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const path = smoothPath(points.map((p, i) => [x(i), y(p.value)]));
  const area = `${path} L${x(points.length - 1).toFixed(1)},${H - padB} L${x(0).toFixed(1)},${H - padB} Z`;
  const nearest = (px: number) => points.reduce((b, _p, i) => (Math.abs(x(i) - px) < Math.abs(x(b) - px) ? i : b), 0);
  const h = hover === null ? null : points[hover];
  const last = points[points.length - 1];
  return (
    <div ref={wrap} className="byk-mchart">
      <svg width="100%" height={H} viewBox={`0 0 ${w} ${H}`} role="img" tabIndex={0}
        aria-label={`${title} : ${points.length} valeurs, dernière ${fmt(last.value)} le ${fmtDay(last.date)}. Flèches gauche et droite pour parcourir.`}
        onPointerMove={(e) => setHover(nearest(e.clientX - e.currentTarget.getBoundingClientRect().left))}
        onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); setHover((c) => Math.max(0, Math.min(points.length - 1, (c ?? (e.key === 'ArrowRight' ? -1 : points.length)) + (e.key === 'ArrowRight' ? 1 : -1)))); }
          if (e.key === 'Escape') setHover(null);
        }}>
        <defs><linearGradient id={gid} x1="0" x2="0" y1="0" y2="1"><stop offset="0" className="byk-mchart__stop0" /><stop offset="1" className="byk-mchart__stop1" /></linearGradient></defs>
        {ticks.map((t, i) => <g key={i}><line className="byk-mchart__grid" x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} /><text className="byk-mchart__tick" x={padL - 8} y={y(t) + 4} textAnchor="end">{fmt(t)}</text></g>)}
        <line className="byk-mchart__axis" x1={padL} x2={w - padR} y1={H - padB} y2={H - padB} />
        <text className="byk-mchart__tick" x={padL} y={H - 8}>{fmtDay(d0)}</text>
        <text className="byk-mchart__tick" x={w - padR} y={H - 8} textAnchor="end">{fmtDay(last.date)}</text>
        {refLine && <>
          <line className="byk-mchart__ref" x1={padL} x2={w - padR} y1={y(refLine.value)} y2={y(refLine.value)} />
          <text className="byk-mchart__reflabel" x={padL + 4} y={y(refLine.value) - 6}>{refLine.label}</text>
        </>}
        {hover !== null && <line className="byk-mchart__cross" x1={x(hover)} x2={x(hover)} y1={padT - 6} y2={H - padB} />}
        <path className="byk-mchart__area" d={area} fill={`url(#${gid})`} />
        <path className="byk-mchart__line byk-draw" d={path} pathLength={1} />
        {points.map((p, i) => <circle key={i} className={`byk-mchart__pt ${hover === i ? 'is-on' : ''}`} cx={x(i)} cy={y(p.value)} r={hover === i ? 5.5 : 4} />)}
        <text className="byk-mchart__last" x={Math.min(x(points.length - 1), w - padR)} y={y(last.value) - 10} textAnchor="end">{fmt(last.value)}</text>
      </svg>
      {h && hover !== null && (
        <div className="byk-mchart__tip" role="status" style={{ left: Math.min(Math.max(x(hover), 70), w - 70) }}>
          <strong>{fmt(h.value)}</strong><span>{fmtDay(h.date)}</span>
          {h.note && <span className="byk-mchart__tipnote">{h.note.slice(0, 80)}</span>}
        </div>
      )}
      <table className="byk-sr"><caption>{title}</caption><tbody>{points.map((p, i) => <tr key={i}><th scope="row">{p.date}</th><td>{fmt(p.value)}</td></tr>)}</tbody></table>
    </div>
  );
}

export interface BarDatum { label: string; value: number; hint?: string }

/** Barres verticales d'une seule série (couleur unique), extrémités arrondies, infobulle, tableau caché. */
export function BarChart({ data, fmt, title, max: forcedMax, highlightLast, axisFmt }: { data: BarDatum[]; fmt: (v: number) => string; title: string; max?: number; highlightLast?: boolean; axisFmt?: (v: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 560, H = 160, pad = { l: 30, r: 6, t: 16, b: 26 };
  const max = forcedMax ?? Math.max(1, ...data.map((d) => d.value));
  const bw = (W - pad.l - pad.r) / data.length;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const ticks = max <= 4 && Number.isInteger(max) ? Array.from({ length: max + 1 }, (_, i) => i) : [0, max / 2, max];
  const every = Math.ceil(data.length / 8);
  return (
    <div className="byk-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title} : ${data.map((d) => `${d.label} ${fmt(d.value)}`).join(', ')}`} onMouseLeave={() => setHover(null)}>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="byk-chart__grid" />
            <text x={pad.l - 6} y={y(t) + 4} className="byk-chart__axis" textAnchor="end">{(axisFmt ?? fmt)(Math.round(t))}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const h = (H - pad.t - pad.b) * (d.value / max);
          const cx = pad.l + i * bw + bw / 2, bwid = Math.min(28, bw * 0.6);
          return (
            <g key={i} role="img" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`${d.label} : ${fmt(d.value)}${d.hint ? `, ${d.hint}` : ''}`} style={{ ['--i' as string]: i }}>
              <rect x={pad.l + i * bw} y={pad.t} width={bw} height={H - pad.t - pad.b} fill="transparent" />
              {d.value > 0 && <path className={`byk-chart__bar ${hover === i ? 'is-hover' : ''} ${highlightLast && i === data.length - 1 ? 'is-last' : ''}`} d={roundTop(cx - bwid / 2, H - pad.b, bwid, h)} />}
              {((i % every === 0 && data.length - 1 - i >= Math.max(1, every * 0.6)) || i === data.length - 1) && <text x={cx} y={H - 9} textAnchor="middle" className="byk-chart__axis">{d.label}</text>}
            </g>
          );
        })}
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} className="byk-chart__base" />
        {hover !== null && (() => {
          const d = data[hover]; const cx = pad.l + hover * bw + bw / 2; const tx = Math.max(70, Math.min(W - 70, cx));
          const text = `${d.label} · ${fmt(d.value)}`;
          const tw = Math.max(90, text.length * 7 + 16);
          return (
            <g className="byk-chart__tip" pointerEvents="none">
              <rect x={tx - tw / 2} y={Math.max(0, y(d.value) - 34)} width={tw} height={26} rx={6} />
              <text x={tx} y={Math.max(0, y(d.value) - 34) + 17} textAnchor="middle">{text}</text>
            </g>
          );
        })()}
      </svg>
      <table className="byk-sr"><caption>{title}</caption><tbody>{data.map((d, i) => <tr key={i}><th scope="row">{d.label}</th><td>{fmt(d.value)}{d.hint ? ` (${d.hint})` : ''}</td></tr>)}</tbody></table>
    </div>
  );
}

function roundTop(x: number, base: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${base} V${base - h + r} Q${x},${base - h} ${x + r},${base - h} H${x + w - r} Q${x + w},${base - h} ${x + w},${base - h + r} V${base} Z`;
}

/** Mini-courbe décorative d'une carte KPI (la valeur chiffrée est affichée à côté). */
export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const W = 96, H = 28;
  let lo = Math.min(...values), hi = Math.max(...values);
  if (lo === hi) { lo -= 1; hi += 1; }
  const d = smoothPath(values.map((v, i) => [(i / (values.length - 1)) * (W - 4) + 2, 2 + (1 - (v - lo) / (hi - lo)) * (H - 4)]));
  return <svg className="byk-spark" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden><path d={d} className="byk-draw" pathLength={1} /></svg>;
}
