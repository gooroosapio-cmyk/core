import { useMemo, useState } from 'react';
import { BrandLogo } from '../ui/BrandLogo';
import { download, stamp } from '../data/backup';
import { useDebtors, useFinAccounts, useFinBalances, useFinItems, useFinMoves } from '../data/finance';
import { useLists, useNotes, useSettings, useTasks, useToday } from '../data/hooks';
import { useEntries, useJournals } from '../data/journals';
import { useHabits, useTrackLogs } from '../data/tracker';
import { useKnowledge } from '../data/useAtlas';
import { useGoals, useMeasures } from '../data/useGoals';
import { addDays, longDay } from '../domain/dates';
import { buildReport, reportJson, reportMarkdown } from '../domain/report';
import { logMap, trackItems } from '../domain/tracker';
import { Icon } from '../ui/primitives';

type Preset = '7' | '30' | 'month' | 'quarter' | 'year' | 'custom';

/** Rapport sur une période : version imprimable (PDF du navigateur), JSON structuré pour IA, Markdown. */
export function ReportView() {
  const today = useToday();
  const s = useSettings();
  const [preset, setPreset] = useState<Preset>('30');
  const [custom, setCustom] = useState({ from: addDays(today, -29), to: today });
  const [withFinance, setWithFinance] = useState(false);
  const range = useMemo(() => {
    if (preset === '7') return { from: addDays(today, -6), to: today };
    if (preset === '30') return { from: addDays(today, -29), to: today };
    if (preset === 'month') return { from: today.slice(0, 8) + '01', to: today };
    if (preset === 'quarter') { const m = Number(today.slice(5, 7)); const q = String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, '0'); return { from: `${today.slice(0, 4)}-${q}-01`, to: today }; }
    if (preset === 'year') return { from: today.slice(0, 4) + '-01-01', to: today };
    return custom.from <= custom.to ? custom : { from: custom.to, to: custom.from };
  }, [preset, custom, today]);

  const tasks = useTasks(), lists = useLists(), notes = useNotes(), goals = useGoals(), measures = useMeasures();
  const habits = useHabits(), rawLogs = useTrackLogs(), journals = useJournals(), entries = useEntries(), knowledge = useKnowledge();
  const accounts = useFinAccounts(), balances = useFinBalances(), items = useFinItems(), debtors = useDebtors(), moves = useFinMoves();
  const report = useMemo(() => {
    const live = new Set(lists.filter((l) => !l.archived).map((l) => l.id));
    return buildReport({
      ...range, today, tz: s.timeZone, tasks, lists, notes, goals, measures,
      trackItems: trackItems(habits, tasks, live, today), logs: logMap(rawLogs), rawLogs, journals, entries, knowledge,
      finance: withFinance ? { accounts, balances, items, debtors, moves } : undefined,
    });
  }, [range, today, s.timeZone, tasks, lists, notes, goals, measures, habits, rawLogs, journals, entries, knowledge, withFinance, accounts, balances, items, debtors, moves]);
  const r = report, sm = r.summary;
  const name = `byakugan-rapport-${range.from}_${range.to}`;

  return (
    <div className="byk-view byk-report">
      <header className="byk-viewhead byk-noprint">
        <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Rapport</span></h1>
        <div className="byk-chips" role="radiogroup" aria-label="Période">
          {([['7', '7 jours'], ['30', '30 jours'], ['month', 'Ce mois'], ['quarter', 'Ce trimestre'], ['year', 'Cette année'], ['custom', 'Dates…']] as const).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={preset === k} className={`byk-tabbtn ${preset === k ? 'is-on' : ''}`} onClick={() => setPreset(k)}>{l}</button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="byk-row">
            <label className="byk-field byk-grow"><span className="byk-field__label">Du</span><input type="date" className="byk-input" value={custom.from} max={today} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, from: e.target.value }))} /></label>
            <label className="byk-field byk-grow"><span className="byk-field__label">Au</span><input type="date" className="byk-input" value={custom.to} max={today} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, to: e.target.value }))} /></label>
          </div>
        )}
        <label className="byk-switch"><input type="checkbox" checked={withFinance} onChange={(e) => setWithFinance(e.target.checked)} /> Inclure un résumé financier (patrimoine et dépenses estimés)</label>
        <div className="byk-set__actions">
          <button type="button" className="byk-btn byk-btn--accent" onClick={() => window.print()}><Icon name="report" size={18} />Enregistrer en PDF / imprimer</button>
          <button type="button" className="byk-btn" onClick={() => download(`${name}.json`, JSON.stringify(reportJson(r, __APP_VERSION__), null, 2))}><Icon name="download" size={18} />JSON pour IA</button>
          <button type="button" className="byk-btn" onClick={() => download(`${name}.md`, reportMarkdown(r), 'text/markdown')}><Icon name="download" size={18} />Markdown</button>
        </div>
        <p className="byk-hint">Le PDF est produit par la fonction « Enregistrer en PDF » de ton navigateur. Rien n'est envoyé : les fichiers sont créés sur cet appareil. Le coffre n'est jamais inclus.</p>
      </header>

      <div className="byk-page" tabIndex={0} role="region" aria-label="Aperçu du rapport"><article className="byk-doc">
        <header className="byk-doc__head">
          <BrandLogo height={36} />
          <div><h2>Rapport B.I.KUGAN</h2><p>{longDay(range.from)} → {longDay(range.to)} · {r.period.days} jours</p></div>
        </header>
        <section className="byk-doc__kpis" aria-label="Synthèse">
          {[['Tâches terminées', sm.tasksDone], ['Créées', sm.tasksCreated], ['Ouvertes', sm.tasksOpen], ['En retard', sm.tasksOverdue], ['Objectifs actifs', sm.goalsActive], ['Pages de journal', sm.journalPages], ['Série', `${sm.streak.current} j`], ['Record', `${sm.streak.best} j`]].map(([l, v]) => (
            <div key={l as string}><b>{v}</b><span>{l}</span></div>
          ))}
        </section>
        <Sec title="Tâches terminées" n={r.tasksDone.length}>{r.tasksDone.map((t, i) => <li key={i}><time>{t.completedAt}</time>{t.title}{t.list && <small> · {t.list}</small>}</li>)}</Sec>
        <Sec title="En retard" n={r.tasksOverdue.length}>{r.tasksOverdue.map((t, i) => <li key={i}><time>{t.due}</time>{t.title}{t.list && <small> · {t.list}</small>}</li>)}</Sec>
        <Sec title="Échéances de la période" n={r.tasksDue.length}>{r.tasksDue.map((t, i) => <li key={i}><time>{t.due}</time>{t.title}</li>)}</Sec>
        <Sec title="Objectifs" n={r.goals.length}>{r.goals.map((g, i) => <li key={i}><span className="byk-doc__bar" style={{ ['--v' as string]: `${Math.max(0, Math.min(100, g.progressPct ?? 0))}%` }} aria-hidden />{g.title}<small> · {g.state}{g.progressPct != null ? ` · ${g.progressPct} %` : ''}{g.deadline ? ` · échéance ${g.deadline}` : ''}</small></li>)}</Sec>
        <Sec title="Habitudes et séries" n={r.habits.length}>{r.habits.map((h, i) => <li key={i}>{h.title}<small> · {h.doneDays}/{h.plannedDays} j{h.ratePct != null ? ` (${h.ratePct} %)` : ''} · série {h.currentStreak}{h.upToDate ? '' : ' · en retard'}</small></li>)}</Sec>
        <Sec title="Journal" n={r.journal.length}>{r.journal.map((j, i) => <li key={i} className="byk-doc__entry"><time>{j.date}</time><strong>{j.title || j.journal}</strong>{j.text && <p>{j.text.slice(0, 600)}{j.text.length > 600 ? '…' : ''}</p>}</li>)}</Sec>
        <Sec title="Savoirs" n={r.knowledge.length}>{r.knowledge.map((k, i) => <li key={i}><strong>{k.title}</strong>{k.category && <small> · {k.category}</small>}</li>)}</Sec>
        {r.finance && <Sec title="Finances" n={1}><li>Patrimoine estimé : {r.finance.netWorth.map((m) => `${m.amount.toLocaleString('fr-FR')} ${m.currency}`).join(' · ') || '—'}</li><li>Dépenses estimées : {r.finance.spending.map((m) => `${m.amount.toLocaleString('fr-FR')} ${m.currency}`).join(' · ') || '—'}</li><li><small>{r.finance.note}</small></li></Sec>}
        <footer className="byk-doc__foot">Généré le {new Date().toLocaleString('fr-FR')} · B.I.KUGAN {__APP_VERSION__}</footer>
      </article></div>
    </div>
  );
}

function Sec({ title, n, children }: { title: string; n: number; children: React.ReactNode }) {
  return (
    <section className="byk-doc__sec">
      <h3>{title} <span>{n}</span></h3>
      {n ? <ul>{children}</ul> : <p className="byk-muted">Rien sur la période.</p>}
    </section>
  );
}
