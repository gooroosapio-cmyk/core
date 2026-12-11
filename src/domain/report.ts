import type { Debtor, FinAccount, FinBalance, FinItem, FinMove, Goal, GoalMeasure, Journal, JournalEntry, Knowledge, Note, Task, TaskList, TrackLog } from '../data/types';
import { resultProgress, STATE_LABEL } from './goals';
import { spendBetween, wealthAt } from './finance';
import type { TrackItem } from './tracker';
import { dayState, globalStreak, seriesHealth, streak } from './tracker';

/** Rapport sur une période : structure unique pour l'affichage imprimable (PDF), le JSON pour IA et le Markdown. */
export interface ReportInput {
  from: string; to: string; today: string; tz: string;
  tasks: Task[]; lists: TaskList[]; notes: Note[]; goals: Goal[]; measures: GoalMeasure[];
  trackItems: TrackItem[]; logs: Map<string, number>; rawLogs: TrackLog[];
  journals: Journal[]; entries: JournalEntry[]; knowledge: Knowledge[];
  finance?: { accounts: FinAccount[]; balances: FinBalance[]; items: FinItem[]; debtors: Debtor[]; moves: FinMove[] };
}

const inRange = (d: string | null | undefined, from: string, to: string) => !!d && d.slice(0, 10) >= from && d.slice(0, 10) <= to;
const blockText = (e: JournalEntry) => e.blocks.map((b) => {
  switch (b.type) {
    case 'heading': return b.text;
    case 'text': case 'field': return b.text ? `${b.label ? b.label + ' : ' : ''}${b.text}` : '';
    case 'number': return b.value != null ? `${b.label} : ${b.value} ${b.unit}` : '';
    case 'checklist': return b.items.length ? `${b.label} : ${b.items.map((i) => `${i.done ? '[x]' : '[ ]'} ${i.text}`).join(' ; ')}` : '';
    case 'mood': case 'rating': return b.value != null ? `${b.label} : ${b.value}/5` : '';
    case 'quote': return b.text ? `« ${b.text} »${b.source ? ` — ${b.source}` : ''}` : '';
    default: return '';
  }
}).filter(Boolean).join('\n');

export function buildReport(i: ReportInput) {
  const { from, to } = i;
  const listName = new Map(i.lists.map((l) => [l.id, l.title]));
  const live = i.tasks.filter((t) => !t.deletedAt);
  const done = live.filter((t) => t.status === 'done' && inRange(t.completedAt, from, to)).sort((a, b) => a.completedAt!.localeCompare(b.completedAt!));
  const created = live.filter((t) => inRange(t.createdAt, from, to));
  const open = live.filter((t) => t.status === 'todo');
  const overdue = open.filter((t) => t.dueDate && t.dueDate < i.today);
  const dueInRange = open.filter((t) => inRange(t.dueDate, from, to));
  const notesOf = (id: string) => i.notes.filter((n) => n.taskId === id && !n.archived && inRange(n.updatedAt, from, to)).map((n) => ({ title: n.title, text: n.body.slice(0, 2000) }));
  const task = (t: Task) => ({ title: t.title, list: listName.get(t.listId) ?? '', status: t.status, important: t.important, due: t.dueDate, completedAt: t.completedAt?.slice(0, 10) ?? null, tags: t.tags, result: t.result || undefined, notes: notesOf(t.id) });

  const goals = i.goals.filter((g) => g.state !== 'archived' && g.state !== 'draft').map((g) => {
    const p = resultProgress(g, i.measures.filter((m) => m.goalId === g.id));
    const ms = i.measures.filter((m) => m.goalId === g.id && inRange(m.date, from, to));
    return { title: g.title, state: STATE_LABEL[g.state], deadline: g.deadline, progressPct: p.kind === 'ok' ? Math.round(p.pct) : null, indicator: g.indicator || null, measuresInPeriod: ms.length };
  });

  const days: string[] = [];
  for (let d = from; d <= to && days.length < 800; d = new Date(Date.parse(d + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10)) days.push(d);
  const habits = i.trackItems.map((t) => {
    let planned = 0, ok = 0;
    for (const d of days) {
      if (d > i.today || !t.scheduled(d) || d < t.start) continue;
      const s = dayState(t, d, i.today, i.logs);
      if (s === 'pending') continue;
      planned++; if (s === 'done' || s === 'partial') ok++;
    }
    const h = seriesHealth(t, i.today, i.logs);
    return { title: t.title, source: t.source === 'habit' ? 'habitude' : 'série de tâches', schedule: t.scheduleText, plannedDays: planned, doneDays: ok, ratePct: planned ? Math.round((ok / planned) * 100) : null, currentStreak: streak(t, i.today, i.logs), upToDate: h.status !== 'late' };
  });
  const gs = globalStreak(i.trackItems, i.today, i.logs);

  const jname = new Map(i.journals.map((j) => [j.id, j.title]));
  const journal = i.entries.filter((e) => inRange(e.date, from, to)).sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({ date: e.date, journal: jname.get(e.journalId) ?? '', title: e.title, text: blockText(e).slice(0, 4000), annotations: (e.annotations ?? []).map((a) => ({ on: a.quote, note: a.text })) }));
  const knowledge = i.knowledge.filter((k) => !k.archived && (inRange(k.createdAt, from, to) || inRange(k.updatedAt, from, to)))
    .map((k) => ({ title: k.title, category: k.category, definition: k.definition.slice(0, 600) }));

  let finance: { netWorth: { currency: string; amount: number }[]; spending: { currency: string; amount: number }[]; movesCount: number; note: string } | undefined;
  if (i.finance) {
    const w = wealthAt(to, i.finance.accounts, i.finance.balances, i.finance.items, i.finance.debtors, i.today);
    const sp = spendBetween(from, to, i.finance.accounts, i.finance.balances, i.finance.moves);
    finance = {
      netWorth: w.net.map((m) => ({ currency: m.currency, amount: m.amount })),
      spending: sp.map((m) => ({ currency: m.currency, amount: Math.round((m.deduced || m.detailed) * 100) / 100 })),
      movesCount: i.finance.moves.filter((m) => inRange(m.date, from, to)).length,
      note: 'Montants par devise, jamais additionnés entre devises. Estimation à partir des soldes saisis.',
    };
  }

  return {
    period: { from, to, days: days.length },
    summary: {
      tasksDone: done.length, tasksCreated: created.length, tasksOpen: open.length, tasksOverdue: overdue.length, tasksDueInPeriod: dueInRange.length,
      goalsActive: goals.filter((g) => g.state === STATE_LABEL.active).length, journalPages: journal.length, knowledgeCards: knowledge.length,
      streak: { current: gs.current, best: gs.best },
    },
    tasksDone: done.map(task), tasksOverdue: overdue.map(task), tasksDue: dueInRange.map(task),
    goals, habits, journal, knowledge, finance,
  };
}
export type Report = ReturnType<typeof buildReport>;

/** Enveloppe JSON documentée, pensée pour être donnée à une IA ou à un autre outil. */
export function reportJson(r: Report, appVersion: string) {
  return {
    schema: 'byakugan-report/1',
    generator: `B.I.KUGAN ${appVersion}`,
    generatedAt: new Date().toISOString(),
    readme: 'Export personnel B.I.KUGAN sur une période. Dates AAAA-MM-JJ. tasksDone = tâches terminées dans la période ; habits.ratePct = jours tenus / jours programmés ; journal = pages de journal (texte brut) ; finance (facultatif) = montants par devise. Les documents du coffre ne sont jamais exportés ici.',
    ...r,
  };
}

const esc = (s: string) => s.replace(/\n+/g, ' ').trim();
export function reportMarkdown(r: Report): string {
  const L: string[] = [`# Rapport B.I.KUGAN — ${r.period.from} → ${r.period.to}`, ''];
  const s = r.summary;
  L.push('## Synthèse', `- Tâches terminées : ${s.tasksDone}`, `- Tâches créées : ${s.tasksCreated}`, `- Ouvertes : ${s.tasksOpen} (dont ${s.tasksOverdue} en retard)`, `- Objectifs actifs : ${s.goalsActive}`, `- Pages de journal : ${s.journalPages}`, `- Série en cours : ${s.streak.current} j (record ${s.streak.best} j)`, '');
  if (r.tasksDone.length) { L.push('## Tâches terminées'); for (const t of r.tasksDone) L.push(`- ${t.completedAt} · ${esc(t.title)}${t.list ? ` _(${t.list})_` : ''}`); L.push(''); }
  if (r.tasksOverdue.length) { L.push('## En retard'); for (const t of r.tasksOverdue) L.push(`- ${t.due} · ${esc(t.title)}`); L.push(''); }
  if (r.goals.length) { L.push('## Objectifs'); for (const g of r.goals) L.push(`- ${esc(g.title)} — ${g.state}${g.progressPct != null ? ` · ${g.progressPct} %` : ''}${g.deadline ? ` · échéance ${g.deadline}` : ''}`); L.push(''); }
  if (r.habits.length) { L.push('## Habitudes et séries'); for (const h of r.habits) L.push(`- ${esc(h.title)} — ${h.doneDays}/${h.plannedDays} jours${h.ratePct != null ? ` (${h.ratePct} %)` : ''} · série ${h.currentStreak}${h.upToDate ? '' : ' · en retard'}`); L.push(''); }
  if (r.journal.length) { L.push('## Journal'); for (const j of r.journal) { L.push(`### ${j.date} — ${esc(j.title || j.journal)}`, j.text || '_(vide)_'); for (const a of j.annotations) L.push(`> ${esc(a.on)} — ${esc(a.note)}`); L.push(''); } }
  if (r.knowledge.length) { L.push('## Savoirs'); for (const k of r.knowledge) L.push(`- **${esc(k.title)}**${k.category ? ` (${k.category})` : ''} : ${esc(k.definition)}`); L.push(''); }
  if (r.finance) { L.push('## Finances', `- Patrimoine estimé : ${r.finance.netWorth.map((m) => `${m.amount} ${m.currency}`).join(' · ') || '—'}`, `- Dépenses estimées : ${r.finance.spending.map((m) => `${m.amount} ${m.currency}`).join(' · ') || '—'}`, `- ${r.finance.note}`, ''); }
  return L.join('\n');
}
