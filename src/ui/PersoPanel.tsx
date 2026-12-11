import { Measure } from './Measure';
import { useState } from 'react';
import { useSettings, useToday } from '../data/hooks';
import * as P from '../data/perso';
import type { Metric, MetricKey } from '../data/types';
import { relDay } from '../domain/dates';
import { parseNumber } from '../domain/goals';
import { bmiBand, KPI_LABEL, kpis, METRIC, METRICS, seriesOf, type KpiKey, type KpiValue } from '../domain/perso';
import { CURRENCIES, currencyName, fmtMoney } from '../domain/resources';
import { LineChart, Sparkline } from './Charts';
import { Dialog, Icon, IconButton, toast } from './primitives';

const KPI_ICON: Record<KpiKey, string> = { weight: '⚖️', bmi: '🧍', sleep: '🌙', expenses: '💸', savings: '🐷', activity: '🏃' };
/** Données saisies dont dépend chaque KPI (IMC : poids + taille ; épargne : revenus + dépenses). */
const SOURCES: Record<KpiKey, MetricKey[]> = { weight: ['weight'], bmi: ['weight', 'height'], sleep: ['sleep'], expenses: ['expenses'], savings: ['income', 'expenses'], activity: ['activity'] };

const nf = (v: number, d = 1) => v.toLocaleString('fr-FR', { maximumFractionDigits: d });
export function fmtKpi(k: Pick<KpiValue, 'key' | 'unit'>, v: number): string {
  if (k.key === 'expenses') return fmtMoney(v, k.unit || 'XOF');
  if (k.key === 'bmi') return nf(v);
  if (k.key === 'savings') return `${nf(v)} %`;
  if (k.key === 'sleep') return `${nf(v, 2)} h`;
  return `${nf(v)} ${k.unit}`;
}
export const fmtMetric = (m: Pick<Metric, 'key' | 'value' | 'unit'>) => (METRIC[m.key].money ? fmtMoney(m.value, m.unit) : `${nf(m.value, 2)} ${m.unit}`);

/** Ressources › Perso : six KPI calculés à partir de données horodatées, gardées sur l'appareil. */
export function PersoPanel() {
  const metrics = P.useMetrics();
  const today = useToday();
  const [open, setOpen] = useState<KpiKey | null>(null);
  const [adding, setAdding] = useState<MetricKey | null>(null);
  const ks = kpis(metrics, today);
  const height = seriesOf(metrics, 'height').at(-1);
  const income = seriesOf(metrics, 'income').at(-1);
  return (
    <section className="byk-perso" aria-label="Données personnelles">
      <p className="byk-perso__note"><Icon name="lock" size={16} /> Données personnelles, gardées sur cet appareil et jamais transmises. Elles sont incluses dans tes sauvegardes JSON.</p>
      <ul className="byk-plain byk-pkpis">
        {ks.map((k, i) => (
          <li key={k.key} style={{ ['--i' as string]: i }}>
            <button type="button" className="byk-pkpi" onClick={() => setOpen(k.key)} aria-label={`${KPI_LABEL[k.key]} : ${k.value === null ? 'aucune donnée' : fmtKpi(k, k.value)}. ${k.sub}. Ouvrir le détail`}>
              <span className="byk-pkpi__head"><span aria-hidden>{KPI_ICON[k.key]}</span>{KPI_LABEL[k.key]}</span>
              <span className="byk-pkpi__value">{k.value === null ? '—' : <Measure text={fmtKpi(k, k.value)} />}</span>
              <span className="byk-pkpi__sub">{k.sub}</span>
              <span className="byk-pkpi__foot">
                {k.delta !== null && k.delta !== 0 && <span className="byk-pkpi__delta">{k.delta > 0 ? '▲' : '▼'} {k.key === 'expenses' ? fmtMoney(Math.abs(k.delta), k.unit || 'XOF') : nf(Math.abs(k.delta), 2)}{k.key === 'savings' ? ' pt' : ''}</span>}
                <Sparkline values={k.points.slice(-12).map((p) => p.value)} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="byk-perso__base">
        <span>Données de base : taille {height ? `${nf(height.value)} cm` : 'non saisie'} · revenus {income ? `${fmtMoney(income.value, income.unit)} (${relDay(income.date, today).toLowerCase()})` : 'non saisis'}</span>
      </div>
      <div className="byk-row byk-perso__add">
        {METRICS.map((m) => <button key={m.key} type="button" className="byk-chip" onClick={() => setAdding(m.key)}><span aria-hidden>{m.icon}</span> {m.label}</button>)}
      </div>
      {open && <KpiDialog k={ks.find((x) => x.key === open)!} metrics={metrics} onAdd={setAdding} onClose={() => setOpen(null)} />}
      {adding && <MetricDialog metricKey={adding} onClose={() => setAdding(null)} />}
    </section>
  );
}

function KpiDialog({ k, metrics, onAdd, onClose }: { k: KpiValue; metrics: Metric[]; onAdd: (m: MetricKey) => void; onClose: () => void }) {
  const today = useToday();
  const rows = SOURCES[k.key].flatMap((key) => seriesOf(metrics, key)).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
  const [edit, setEdit] = useState<Metric | null>(null);
  const ref = k.key === 'bmi' ? { value: 25, label: 'Repère 25 (OMS)' } : undefined;
  return (
    <Dialog title={KPI_LABEL[k.key]} onClose={onClose} wide>
      <p className="byk-pkpi__big">{k.value === null ? 'Aucune donnée' : <Measure text={fmtKpi(k, k.value)} />} <small>{k.key === 'bmi' && k.value !== null ? bmiBand(k.value) : k.sub}</small></p>
      {k.key === 'bmi' && <p className="byk-muted">IMC = poids (kg) ÷ taille (m)². Indication générale pour l'adulte, pas un avis médical.</p>}
      {k.key === 'savings' && <p className="byk-muted">Taux d'épargne = (revenus − dépenses) ÷ revenus, mois par mois, seulement quand les deux montants sont dans la même devise.</p>}
      <LineChart points={k.points} fmt={(v) => fmtKpi(k, v)} title={`Évolution : ${KPI_LABEL[k.key]}`} refLine={ref} />
      <div className="byk-row">{SOURCES[k.key].map((m) => <button key={m} type="button" className="byk-btn" onClick={() => onAdd(m)}><Icon name="plus" size={18} />Saisir : {METRIC[m].label.toLowerCase()}</button>)}</div>
      <h3 className="byk-field__label">Valeurs saisies ({rows.length})</h3>
      <ul className="byk-plain byk-mlist">
        {rows.map((m) => (
          <li key={m.id}>
            <span><strong>{fmtMetric(m)}</strong> · {METRIC[m.key].label} · {relDay(m.date, today)}{m.note && <em> · {m.note}</em>}</span>
            <IconButton icon="edit" size={18} label={`Corriger ${METRIC[m.key].label} du ${m.date}`} onClick={() => setEdit(m)} />
            <IconButton icon="trash" size={18} label={`Supprimer ${METRIC[m.key].label} du ${m.date}`} onClick={() => { if (confirm('Supprimer cette valeur ?')) void P.deleteMetric(m.id); }} />
          </li>
        ))}
      </ul>
      {edit && <MetricDialog metricKey={edit.key} existing={edit} onClose={() => setEdit(null)} />}
    </Dialog>
  );
}

export function MetricDialog({ metricKey, existing, onClose }: { metricKey: MetricKey; existing?: Metric; onClose: () => void }) {
  const today = useToday();
  const settings = useSettings();
  const def = METRIC[metricKey];
  const [date, setDate] = useState(existing?.date ?? today);
  const [raw, setRaw] = useState(existing ? String(existing.value).replace('.', ',') : '');
  const [unit, setUnit] = useState(existing?.unit ?? settings.persoCurrency ?? 'XOF');
  const [note, setNote] = useState(existing?.note ?? '');
  const save = async () => {
    const v = parseNumber(raw);
    if (v === null) { toast('Saisis un nombre.'); return; }
    try {
      if (existing) await P.updateMetric(existing.id, { date, value: v, note, unit: def.money ? unit : existing.unit });
      else await P.addMetric(metricKey, date, v, unit, note);
      toast(`Valeur enregistrée : ${def.label.toLowerCase()}.`);
      onClose();
    } catch (e) { toast((e as Error).message); }
  };
  return (
    <Dialog title={`${existing ? 'Corriger' : 'Saisir'} : ${def.label}`} onClose={onClose}
      footer={<><button type="button" className="byk-btn" onClick={onClose}>Annuler</button><button type="button" className="byk-btn byk-btn--accent" onClick={() => void save()}>Enregistrer</button></>}>
      <div className="byk-row">
        <label className="byk-field byk-grow"><span>{def.label}{def.period ? ` (${def.period})` : ''}{!def.money ? ` en ${def.unit}` : ''}</span>
          <input className="byk-input" inputMode="decimal" value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={def.money ? 'montant' : def.unit} onKeyDown={(e) => { if (e.key === 'Enter') void save(); }} /></label>
        {def.money && (
          <label className="byk-field"><span>Devise</span>
            <select className="byk-input" value={unit} onChange={(e) => setUnit(e.target.value)}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{currencyName(c.code)}</option>)}</select></label>
        )}
      </div>
      <label className="byk-field"><span>{def.money ? 'Mois concerné (n’importe quel jour du mois)' : def.key === 'activity' ? 'Semaine concernée (un jour de la semaine)' : 'Date'}</span>
        <input type="date" className="byk-input" value={date} max={today} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="byk-field"><span>Note (facultative)</span><input className="byk-input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></label>
      {def.money && <p className="byk-muted">Les montants ne sont jamais additionnés entre devises différentes.</p>}
    </Dialog>
  );
}
