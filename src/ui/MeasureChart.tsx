import { useEffect, useRef, useState } from 'react';
import type { Goal, GoalMeasure } from '../data/types';
import { daysBetween } from '../domain/dates';
import { fmtValue, sortMeasures } from '../domain/goals';

const fmtDay = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/**
 * Évolution de l'indicateur : une série (2 px), points de 8 px, cible en ligne de référence pointillée
 * nommée et chiffrée. Réticule et infobulle au survol et au clavier (← →). La liste des mesures,
 * sous le graphique, en est la vue tableau.
 */
export function MeasureChart({ goal, measures }: { goal: Goal; measures: GoalMeasure[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(560);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const ms = sortMeasures(measures);
  const pts: { date: string; value: number; label: string; comment: string }[] = [];
  if (goal.initial !== null) pts.push({ date: goal.start && (!ms.length || goal.start <= ms[0].date) ? goal.start : ms[0]?.date ?? goal.start ?? '', value: goal.initial, label: 'Valeur initiale', comment: '' });
  for (const m of ms) pts.push({ date: m.date, value: m.value, label: 'Mesure', comment: m.comment });
  if (pts.length < 2 || !pts[0].date) return <div ref={wrap} className="byk-mchart"><p className="byk-muted">Le graphique apparaît dès la première mesure saisie.</p></div>;

  const H = 180, padL = 8, padR = 8, padT = 22, padB = 26;
  const values = [...pts.map((p) => p.value), ...(goal.target !== null ? [goal.target] : [])];
  let lo = Math.min(...values), hi = Math.max(...values);
  if (lo === hi) { lo -= 1; hi += 1; }
  const span = hi - lo; lo -= span * 0.08; hi += span * 0.08;
  const d0 = pts[0].date, total = Math.max(1, daysBetween(d0, pts[pts.length - 1].date));
  // Abscisse temporelle ; si toutes les mesures tombent le même jour, on les répartit par ordre de saisie.
  const sameDay = daysBetween(d0, pts[pts.length - 1].date) === 0;
  const xAt = (i: number) => padL + (sameDay ? i / (pts.length - 1) : daysBetween(d0, pts[i].date) / total) * (w - padL - padR);
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${xAt(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const h = hover === null ? null : pts[hover];
  const nearest = (px: number) => pts.reduce((best, _p, i) => (Math.abs(xAt(i) - px) < Math.abs(xAt(best) - px) ? i : best), 0);
  const targetLabel = goal.target !== null ? `Cible ${fmtValue(goal.target, goal)}` : '';

  return (
    <div ref={wrap} className="byk-mchart">
      <svg width="100%" height={H} viewBox={`0 0 ${w} ${H}`} role="img" tabIndex={0}
        aria-label={`Évolution de l'indicateur : ${pts.length - 1} mesure${pts.length > 2 ? 's' : ''}, dernière valeur ${fmtValue(pts[pts.length - 1].value, goal)}${targetLabel ? `, ${targetLabel.toLowerCase()}` : ''}. Flèches gauche et droite pour parcourir.`}
        onPointerMove={(e) => setHover(nearest(e.clientX - e.currentTarget.getBoundingClientRect().left))}
        onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); setHover((cur) => Math.max(0, Math.min(pts.length - 1, (cur ?? (e.key === 'ArrowRight' ? -1 : pts.length)) + (e.key === 'ArrowRight' ? 1 : -1)))); }
          if (e.key === 'Escape') setHover(null);
        }}>
        <line className="byk-mchart__axis" x1={padL} x2={w - padR} y1={H - padB} y2={H - padB} />
        <text className="byk-mchart__tick" x={padL} y={H - 8}>{fmtDay(pts[0].date)}</text>
        <text className="byk-mchart__tick" x={w - padR} y={H - 8} textAnchor="end">{fmtDay(pts[pts.length - 1].date)}</text>
        {goal.target !== null && <>
          <line className="byk-mchart__ref" x1={padL} x2={w - padR} y1={y(goal.target)} y2={y(goal.target)} />
          <text className="byk-mchart__reflabel" x={w - padR} y={y(goal.target) - 6} textAnchor="end">{targetLabel}</text>
        </>}
        {h && hover !== null && <line className="byk-mchart__cross" x1={xAt(hover)} x2={xAt(hover)} y1={padT - 6} y2={H - padB} />}
        <path className="byk-mchart__line" d={path} />
        {pts.map((p, i) => <circle key={i} className={`byk-mchart__pt ${i === 0 ? 'is-initial' : ''} ${hover === i ? 'is-on' : ''}`} cx={xAt(i)} cy={y(p.value)} r={hover === i ? 5.5 : 4} />)}
      </svg>
      {h && hover !== null && (
        <div className="byk-mchart__tip" role="status" style={{ left: Math.min(Math.max(xAt(hover), 70), w - 70) }}>
          <strong>{fmtValue(h.value, goal)}</strong>
          <span>{h.label} · {fmtDay(h.date)}</span>
          {h.comment && <span className="byk-mchart__tipnote">{h.comment.slice(0, 80)}</span>}
          {goal.target !== null && <span>{targetLabel}</span>}
        </div>
      )}
    </div>
  );
}
