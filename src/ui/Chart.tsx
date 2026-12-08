import { useState } from 'react';
import { fmtDay } from '../domain/dates';
import { daysIn, fmtNum, type Point } from '../domain/metrics';

/**
 * Graphique daté à une série (couleur d'accent), sans interpolation : un jour sans donnée
 * est un vide visible. Barres pour les sommes quotidiennes, points pour les autres lectures.
 * Lecture au survol (ligne de repère) ; toutes les valeurs restent dans le tableau source.
 */
export function Chart({ points, from, to, unit, kind, target, label }: { points: Point[]; from: string; to: string; unit: string; kind: 'bar' | 'dot'; target?: number | null; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const days = daysIn(from, to);
  const W = 640, H = 180, L = 40, R = 8, T = 22, B = 22;
  const byDate = new Map(points.filter((p) => p.value != null).map((p) => [p.date, p]));
  const valueOf = (p: Point) => (p.n != null && unit === '%' ? (p.n > 0 ? (p.value! / p.n) * 100 : null) : p.value);
  const vals = [...byDate.values()].map(valueOf).filter((v): v is number => v != null);
  const max = Math.max(1, ...vals, target ?? 0);
  const min = Math.min(0, ...vals);
  const x = (i: number) => L + ((i + 0.5) / days.length) * (W - L - R);
  const y = (v: number) => T + (1 - (v - min) / (max - min || 1)) * (H - T - B);
  const bw = Math.max(2, Math.min(18, ((W - L - R) / days.length) - 2));
  const hp = hover != null ? byDate.get(days[hover]) : undefined;
  const hv = hp ? valueOf(hp) : null;
  const ticks = [min, (min + max) / 2, max];
  return (
    <figure className="byk-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label} du ${fmtDay(from)} au ${fmtDay(to)} ; valeurs détaillées dans le tableau`}
        onPointerMove={(e) => { const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W; const i = Math.round(((px - L) / (W - L - R)) * days.length - 0.5); setHover(i >= 0 && i < days.length ? i : null); }}
        onPointerLeave={() => setHover(null)}>
        {ticks.map((t, i) => <g key={i}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="byk-chart__grid" /><text x={L - 6} y={y(t) + 4} textAnchor="end" className="byk-chart__axis">{fmtNum(Math.round(t * 10) / 10)}</text></g>)}
        {target != null && <g><line x1={L} x2={W - R} y1={y(target)} y2={y(target)} className="byk-chart__target" /><text x={W - R} y={y(target) - 4} textAnchor="end" className="byk-chart__axis">cible {fmtNum(target)}</text></g>}
        {days.map((d, i) => {
          const p = byDate.get(d);
          const v = p ? valueOf(p) : null;
          if (v == null) return null;
          return kind === 'bar'
            ? <rect key={d} x={x(i) - bw / 2} y={Math.min(y(v), y(0))} width={bw} height={Math.max(1, Math.abs(y(0) - y(v)))} rx={Math.min(4, bw / 2)} className="byk-chart__mark" />
            : <circle key={d} cx={x(i)} cy={y(v)} r={4} className="byk-chart__mark" />;
        })}
        {kind === 'dot' && days.map((d, i) => {
          const a = byDate.get(d), b = byDate.get(days[i + 1]);
          const va = a ? valueOf(a) : null, vb = b ? valueOf(b) : null;
          return va != null && vb != null ? <line key={`l${d}`} x1={x(i)} y1={y(va)} x2={x(i + 1)} y2={y(vb)} className="byk-chart__line" /> : null;
        })}
        <text x={L} y={H - 6} className="byk-chart__axis">{fmtDay(from)}</text>
        <text x={W - R} y={H - 6} textAnchor="end" className="byk-chart__axis">{fmtDay(to)}</text>
        {hover != null && <g pointerEvents="none"><line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} className="byk-chart__cross" />
          <text x={Math.min(Math.max(x(hover), L + 70), W - R - 70)} y={14} textAnchor="middle" className="byk-chart__readout">{fmtDay(days[hover])} · {hv == null ? 'aucune donnée' : fmtNum(Math.round(hv * 10) / 10, unit)}</text></g>}
      </svg>
      <figcaption className="byk-muted byk-small">{label} · un vide = aucune donnée (jamais compté comme zéro).</figcaption>
    </figure>
  );
}
