/** O15 Session — calcul de durée effective à partir de segments horodatés (robuste à la fermeture de l'app). */
export interface Segment { start: string; end: string | null }
export type SessionState = 'running' | 'paused' | 'finished' | 'abandoned';

export function effectiveSeconds(segments: Segment[], now: Date = new Date()): number {
  let total = 0;
  for (const s of segments) {
    const a = Date.parse(s.start);
    const b = s.end ? Date.parse(s.end) : now.getTime();
    if (Number.isFinite(a) && Number.isFinite(b) && b > a) total += (b - a) / 1000;
  }
  return Math.floor(total);
}

export function pause(segments: Segment[], at: Date = new Date()): Segment[] {
  return segments.map((s) => (s.end === null ? { ...s, end: at.toISOString() } : s));
}

export function resume(segments: Segment[], at: Date = new Date()): Segment[] {
  if (segments.some((s) => s.end === null)) return segments;
  return [...segments, { start: at.toISOString(), end: null }];
}

/**
 * T12 — après fermeture ou veille, la durée continue est reconstituée depuis l'heure de départ ;
 * si l'écart est inhabituel, une confirmation est demandée avant toute clôture.
 */
export function needsConfirmation(segments: Segment[], plannedMin: number | null, now: Date = new Date()): boolean {
  const open = segments.find((s) => s.end === null);
  if (!open) return false;
  const runningMin = (now.getTime() - Date.parse(open.start)) / 60000;
  const limit = Math.max(90, (plannedMin ?? 25) * 3);
  return runningMin > limit;
}

export function fmtDuration(sec: number) {
  const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60); const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
