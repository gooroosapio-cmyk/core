import { describe, expect, it } from 'vitest';
import { smoothPath } from '../src/ui/Charts';

const nums = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe('smoothPath (courbes arrondies)', () => {
  it('passe par chaque point et utilise des courbes de Bézier', () => {
    const pts: [number, number][] = [[0, 50], [50, 10], [100, 30], [150, 30]];
    const d = smoothPath(pts);
    expect(d.startsWith('M0.0,50.0')).toBe(true);
    expect((d.match(/C/g) ?? []).length).toBe(3);
    for (const [x, y] of pts.slice(1)) expect(d).toContain(`${x.toFixed(1)},${y.toFixed(1)}`);
  });
  it('ne dépasse jamais les valeurs réelles (monotone)', () => {
    const pts: [number, number][] = [[0, 0], [10, 100], [20, 100], [30, 0], [40, 50]];
    const ys = nums(smoothPath(pts)).filter((_, i) => i % 2 === 1);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(100);
  });
  it('reste droit pour deux points et gère les abscisses égales', () => {
    expect(smoothPath([[0, 0], [10, 10]])).toBe('M0.0,0.0 L10.0,10.0');
    expect(smoothPath([[0, 0], [0, 5], [10, 10]])).not.toMatch(/NaN|Infinity/);
  });
});
