import { useLiveQuery } from 'dexie-react-hooks';
import { db, nowIso, uid } from './db';
import { saving } from './save';
import type { Metric, MetricKey } from './types';
import { METRIC, validateMetric } from '../domain/perso';

export const useMetrics = () => useLiveQuery(() => db.metrics.toArray(), []) ?? [];

export const addMetric = (key: MetricKey, date: string, value: number, unit: string, note = '') => saving(async () => {
  const err = validateMetric(key, value);
  if (err) throw new Error(err);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Date invalide.');
  const m: Metric = { id: uid(), key, date, value, unit: METRIC[key].money ? unit || 'XOF' : METRIC[key].unit, note: note.trim().slice(0, 200), at: nowIso() };
  await db.metrics.add(m);
  return m;
});

export const updateMetric = (id: string, patch: Partial<Pick<Metric, 'date' | 'value' | 'note' | 'unit'>>) => saving(async () => {
  const m = await db.metrics.get(id);
  if (!m) throw new Error('Valeur introuvable.');
  if (patch.value !== undefined) { const err = validateMetric(m.key, patch.value); if (err) throw new Error(err); }
  await db.metrics.update(id, { ...patch, at: nowIso() });
});

export const deleteMetric = (id: string) => saving(() => db.metrics.delete(id));
