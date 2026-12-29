import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLists, useTasks, useToday } from '../data/hooks';
import { blankHabit, clearDay, createHabit, deleteHabit, markDay, setFavorite, setTrackKind, updateHabit, updateSeries, useHabits, useTrackLogs } from '../data/tracker';
import { SYSTEM_LIST_ID, type Habit, type HabitSchedule } from '../data/types';
import { longDay, relDay } from '../domain/dates';
import { describeRecurrence } from '../domain/recurrence';
import { dayState, dayValue, globalStreak, logMap, openTask, scheduleText, seriesHealth, streak, toSchedule, weekRuns, type DayRun, successRate, TONES, trackGroups, trackItems, weekGrid, WEEKDAY_SHORT, type DayState, type TrackItem, type TrackSort } from '../domain/tracker';
import { Dialog, EmptyState, Icon, Menu, StarFilled, toast, MainAction } from '../ui/primitives';
import { ProjectRefs } from '../ui/ProjectParts';
import { viewPath } from '../ui/nav';
import { BucketChart, bucketCount, ChartCard } from '../ui/ChartCard';
import { doneByWeek } from '../domain/evolutions';

const MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' });
const STATE_LABEL: Record<DayState, string> = {
  off: 'non programmé', future: 'à venir', pending: 'à faire', done: 'fait', partial: 'en partie', missed: 'non fait', extra: 'fait (jour libre)',
};

/** Affichage de la liste, retenu sur l'appareil. */
interface Look { compact: boolean; grouped: boolean; sort: TrackSort }
const LOOK_KEY = 'byk-track-look';
const readLook = (): Look => {
  const d: Look = { compact: false, grouped: true, sort: 'rank' };
  try { const s = JSON.parse(localStorage.getItem(LOOK_KEY) ?? '{}') as Partial<Look>; return { compact: s.compact === true, grouped: s.grouped !== false, sort: s.sort === 'tone' ? 'tone' : 'rank' }; } catch { return d; }
};

/** Tracker d'habitudes : habitudes dédiées + tâches récurrentes. Les jours non programmés restent neutres. */
export function TrackerView() {
  const today = useToday();
  const tasks = useTasks();
  const lists = useLists();
  const habits = useHabits();
  const rawLogs = useTrackLogs();
  const nav = useNavigate();
  const [editing, setEditing] = useState<TrackItem | 'new' | null>(null);
  const [measure, setMeasure] = useState<{ item: TrackItem; date: string } | null>(null);
  const [narrow] = useState(() => window.innerWidth < 600);
  const weeks = narrow ? 13 : 20;
  const [look, setLookState] = useState(readLook);
  const setLook = (p: Partial<Look>) => { const n = { ...look, ...p }; setLookState(n); try { localStorage.setItem(LOOK_KEY, JSON.stringify(n)); } catch { /* stockage indisponible */ } };

  const liveIds = useMemo(() => new Set(lists.filter((l) => !l.archived).map((l) => l.id)), [lists]);
  const items = useMemo(() => trackItems(habits, tasks, liveIds, today), [habits, tasks, liveIds, today]);
  const logs = useMemo(() => logMap(rawLogs), [rawLogs]);
  const todayItems = items.filter((i) => i.scheduled(today));
  const doneToday = todayItems.filter((i) => ['done', 'partial'].includes(dayState(i, today, today, logs))).length;

  const check = (item: TrackItem, date = today) => {
    const s = dayState(item, date, today, logs);
    if (s === 'done' || s === 'partial') void clearDay(item, date);
    else if (item.kind === 'measure') setMeasure({ item, date });
    else void markDay(item, date, 100, today).catch((e: Error) => toast(e.message));
  };
  const openSeries = (item: TrackItem) => {
    const t = item.occurrences.find((x) => x.status === 'todo') ?? item.occurrences[0];
    if (t) nav(`${t.listId === SYSTEM_LIST_ID ? viewPath.tasks : viewPath.list(t.listId)}?t=${t.id}`);
  };

  // Les premières cartes tout de suite, les autres dès que l'écran est affiché : la page s'ouvre sans attendre tout l'historique.
  const [ready, setReady] = useState(3);
  useEffect(() => {
    if (ready >= items.length) return;
    const t = setTimeout(() => setReady((n) => n + 2), 30);
    return () => clearTimeout(t);
  }, [ready, items.length]);

  const groups = useMemo(() => {
    const g = trackGroups(items, today, look.sort);
    return look.grouped ? g : [{ key: 'all', label: '', items: g.flatMap((x) => x.items) }];
  }, [items, today, look.sort, look.grouped]);
  const toggleToday = (i: TrackItem) => { const s = dayState(i, today, today, logs); if (i.kind === 'measure' && s !== 'done' && s !== 'partial') void markDay(i, today, 100, today); else check(i); };
  const menuOf = (i: TrackItem): Parameters<typeof Menu>[0]['items'] => [
    { label: "Modifier l'habitude…", icon: 'edit', onSelect: () => setEditing(i) },
    { label: i.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris', icon: 'star', onSelect: () => void setFavorite(i, !i.favorite).then(() => { if (i.source === 'series') toast(i.favorite ? "La tâche n'est plus importante." : 'La tâche est aussi marquée importante.'); }, (e: Error) => toast(e.message)) },
    { label: i.kind === 'check' ? 'Pointer en % (mesure)' : 'Pointer en oui / non', icon: 'sync', onSelect: () => void setTrackKind(i, i.kind === 'check' ? 'measure' : 'check') },
    i.kind === 'measure' && { label: "Saisir le % d'aujourd'hui…", icon: 'edit', onSelect: () => setMeasure({ item: i, date: today }) },
    i.source === 'series' && { label: 'Ouvrir la tâche', icon: 'inbox', onSelect: () => openSeries(i) },
    !!i.habit && { label: 'Archiver', icon: 'archive', onSelect: () => { void updateHabit(i.key, { archived: true }); toast('Habitude archivée.', [{ label: 'Annuler', run: () => void updateHabit(i.key, { archived: false }) }]); } },
    !!i.habit && { label: "Supprimer l'habitude…", icon: 'trash', danger: true, onSelect: () => { if (confirm(`Supprimer « ${i.title} » et son historique de pointage ?`)) void deleteHabit(i.key); } },
  ];
  let shown = 0; // cartes déjà affichées, tous groupes confondus

  const firstDone = useMemo(() => tasks.reduce<string | null>((m, t) => (t.completedAt && (!m || t.completedAt.slice(0, 10) < m) ? t.completedAt.slice(0, 10) : m), null), [tasks]);

  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <div>
            <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Habitudes</span></h1>
            <p className="byk-viewhead__date">{longDay(today)} · {todayItems.length ? `${doneToday}/${todayItems.length} pointé${doneToday > 1 ? 's' : ''} aujourd'hui` : "rien de programmé aujourd'hui"}</p>
          </div>
        </div>
        {todayItems.length > 0 && <div className="byk-trk__progress" aria-hidden><i style={{ width: `${(doneToday / todayItems.length) * 100}%` }} /></div>}
      </header>

      <div className="byk-page">
        {items.length === 0 ? (
          <EmptyState title="Aucune habitude suivie">Crée une habitude, ou donne une répétition à une tâche : elle apparaîtra ici automatiquement.</EmptyState>
        ) : (
          <>
            <div className="byk-trk__tools" role="group" aria-label="Affichage des habitudes">
              <button type="button" className="byk-btn" onClick={() => setLook({ compact: !look.compact })}><Icon name={look.compact ? 'unfold' : 'fold'} size={18} />{look.compact ? 'Étendre' : 'Réduire'}</button>
              <button type="button" className="byk-btn" onClick={() => setLook({ grouped: !look.grouped })}><Icon name="layers" size={18} />{look.grouped ? 'Dégrouper' : 'Grouper'}</button>
              <label className="byk-trk__sort"><Icon name="sort" size={18} />
                <select className="byk-input" aria-label="Trier les habitudes" value={look.sort} onChange={(e) => setLook({ sort: e.target.value as TrackSort })}>
                  <option value="rank">Favoris</option><option value="tone">Couleur</option>
                </select></label>
            </div>
            {!look.compact && <StreakHero items={items} today={today} logs={logs} />}
            {groups.map((g) => {
              const list = look.compact ? g.items : g.items.slice(0, Math.max(0, ready - shown));
              shown += g.items.length;
              return list.length > 0 && (
                <section key={g.key} className="byk-trk__group" aria-label={g.label || 'Habitudes'}>
                  {g.label && <h2 className={`byk-trk__gtitle ${g.tone ? `byk-tone--${g.tone}` : ''}`}>{g.key === 'fav' ? <StarFilled size={16} /> : g.tone ? <i aria-hidden /> : null}{g.label}<span className="byk-count">{g.items.length}</span></h2>}
                  <ul className={look.compact ? 'byk-trk__list' : 'byk-trk__cards'}>
                    {list.map((i) => look.compact
                      ? <TrackRow key={i.key} item={i} today={today} logs={logs} onToday={() => toggleToday(i)} menu={menuOf(i)} />
                      : <TrackCard key={i.key} item={i} today={today} logs={logs} weeks={weeks} onCell={(d) => check(i, d)} onToday={() => toggleToday(i)} onMeasure={() => setMeasure({ item: i, date: today })} menu={menuOf(i)} />)}
                  </ul>
                </section>
              );
            })}
            {!look.compact && <p className="byk-trk__legend" aria-hidden>
              <span><i className="is-done" />fait</span><span><i className="is-partial" />en partie</span><span><i className="is-missed">×</i>non fait</span><span><i className="is-off" />non programmé</span>
            </p>}
          </>
        )}
        <div className="byk-trk__done">
          <ChartCard id="trk-done" title="Tâches terminées par semaine" defaultView="bars" defaultPeriod="3m">
            {({ period, view }) => <BucketChart view={view} data={doneByWeek(tasks, today, bucketCount(period, 'week', today, firstDone))} fmt={(v) => String(v)} title="Tâches terminées par semaine" />}
          </ChartCard>
        </div>
      </div>
      <MainAction label="Nouvelle habitude" onClick={() => setEditing('new')} />
      {editing && <HabitDialog item={editing === 'new' ? null : editing} today={today} onClose={() => setEditing(null)} />}
      {measure && <MeasureDialog item={measure.item} date={measure.date} today={today} initial={dayValue(measure.item, measure.date, logs) ?? 50} onClose={() => setMeasure(null)} />}
    </div>
  );
}

function StreakHero({ items, today, logs }: { items: TrackItem[]; today: string; logs: Map<string, number> }) {
  const g = globalStreak(items, today, logs);
  const week = weekRuns(items, today, logs);
  const late = items.filter((i) => seriesHealth(i, today, logs).status === 'late').length;
  return (
    <section className={`byk-streak ${g.keptToday ? 'is-kept' : ''}`} aria-labelledby="trk-streak">
      <div className="byk-streak__flame" aria-hidden><Icon name="flame" size={34} /><b>{g.current}</b></div>
      <div className="byk-streak__body">
        <h2 id="trk-streak" className="byk-streak__title">{g.current ? `${g.current} jour${g.current > 1 ? 's' : ''} de série` : 'Lance ta série'}</h2>
        <p className="byk-streak__sub">{g.keptToday ? "Journée tenue : la flamme est entretenue." : "Pointe tout aujourd’hui pour garder la flamme."} · Record : {g.best} j{g.freezes ? ` · ${g.freezes} jour${g.freezes > 1 ? 's' : ''} libre${g.freezes > 1 ? 's' : ''} sans perte` : ''}</p>
        <ol className="byk-streak__week" aria-label="Sept derniers jours">
          {week.map((w) => (
            <li key={w.date} className={`is-${w.run}`} title={`${relDay(w.date, today)} : ${RUN_LABEL[w.run]}`}>
              <span>{WEEKDAY_SHORT[new Date(w.date + 'T00:00:00Z').getUTCDay()]}</span>
              <i role="img" aria-label={`${relDay(w.date, today)} : ${RUN_LABEL[w.run]}`}>{w.run === 'kept' ? <Icon name="check" size={14} /> : w.run === 'missed' ? '×' : ''}</i>
            </li>
          ))}
        </ol>
      </div>
      <p className={`byk-streak__late ${late ? 'is-late' : ''}`}>{late ? `${late} série${late > 1 ? 's' : ''} en retard` : 'Toutes les séries sont à jour'}</p>
    </section>
  );
}

const RUN_LABEL: Record<DayRun, string> = { kept: 'journée tenue', missed: 'journée manquée', free: 'rien de programmé', pending: 'en cours', future: 'à venir' };

const FavMark = () => <span className="byk-trk__fav" role="img" aria-label="Favori" title="Favori"><StarFilled size={16} /></span>;

/** Case du jour, commune à la carte et à la liste réduite. */
function TodayCheck({ item, today, logs, onToday }: { item: TrackItem; today: string; logs: Map<string, number>; onToday: () => void }) {
  const ts = dayState(item, today, today, logs);
  const on = ts === 'done' || ts === 'partial';
  return (
    <button type="button" className={`byk-trk__check ${on ? 'is-on' : ''}`} aria-pressed={on} aria-label={on ? `Annuler le pointage de « ${item.title} »` : `Marquer « ${item.title} » comme fait`} onClick={onToday}>
      {ts === 'partial' ? <small>{dayValue(item, today, logs)} %</small> : <Icon name="check" size={20} />}
    </button>
  );
}

/** Vue réduite : une ligne par habitude, sans l'historique. */
function TrackRow({ item, today, logs, onToday, menu }: { item: TrackItem; today: string; logs: Map<string, number>; onToday: () => void; menu: Parameters<typeof Menu>[0]['items'] }) {
  return (
    <li className={`byk-trk__row byk-tone--${item.tone} is-${dayState(item, today, today, logs)}`}>
      <span className="byk-trk__ico" aria-hidden>{item.icon || <Icon name={item.source === 'series' ? 'repeat' : 'tracker'} size={18} />}</span>
      <span className="byk-trk__name">{item.title}</span>
      {item.favorite && <FavMark />}
      {item.scheduled(today) ? <TodayCheck item={item} today={today} logs={logs} onToday={onToday} /> : <span className="byk-trk__free" title="Rien de programmé aujourd'hui">libre</span>}
      <Menu label={`Options de « ${item.title} »`} items={menu} />
    </li>
  );
}

function TrackCard({ item, today, logs, weeks, onCell, onToday, onMeasure, menu }: { item: TrackItem; today: string; logs: Map<string, number>; weeks: number; onCell: (d: string) => void; onToday: () => void; onMeasure: () => void; menu: Parameters<typeof Menu>[0]['items'] }) {
  const grid = weekGrid(today, weeks);
  const st = streak(item, today, logs);
  const rate = successRate(item, today, logs);
  const health = seriesHealth(item, today, logs);
  const due = item.scheduled(today);
  const ts = dayState(item, today, today, logs);
  const on = ts === 'done' || ts === 'partial';
  const months = grid.map((w, i) => (i === 0 || w[0].slice(5, 7) !== grid[i - 1][0].slice(5, 7) ? MONTH.format(new Date(w[0] + 'T00:00:00Z')).replace('.', '') : ''));
  return (
    <li className={`byk-trk__card byk-tone--${item.tone}`}>
      <div className="byk-trk__head">
        <span className="byk-trk__badge" aria-hidden>{item.icon || <Icon name={item.source === 'series' ? 'repeat' : 'tracker'} size={20} />}</span>
        <strong className="byk-trk__title">{item.title}</strong>
        {item.favorite && <FavMark />}
        {due ? <>
          {item.kind === 'measure' && !on && <button type="button" className="byk-trk__pct" onClick={onMeasure} aria-label={`Mesurer « ${item.title} »`}>%</button>}
          <TodayCheck item={item} today={today} logs={logs} onToday={onToday} />
        </> : <span className="byk-trk__free" title="Rien de programmé aujourd'hui">libre</span>}
        <Menu label={`Options de « ${item.title} »`} items={menu} />
      </div>
      {/* Deuxième étage : infos sur une ligne, sous le titre (le titre garde toute la largeur). */}
      <p className="byk-trk__sub">
        <span><Icon name="flame" size={13} /> Série {st} · {rate === null ? 'nouvelle' : `${Math.round(rate)} % (30 j)`} · {item.scheduleText}{item.kind === 'measure' ? ' · en %' : ''}</span>
        <span className={`byk-trk__health is-${health.status}`}>{health.status === 'new' ? 'Nouvelle série' : `${health.done}/${health.planned} (4 sem.)`}{health.status === 'late' ? ` · ${health.late} en retard` : health.status === 'ok' ? ' · à jour' : ''}</span>
      </p>
      <div className="byk-trk__gridwrap">
        <div className="byk-trk__days" aria-hidden>{[1, 2, 3, 4, 5, 6, 0].map((d, i) => <span key={i} style={{ gridRow: i + 2 }}>{i % 2 === 0 ? WEEKDAY_SHORT[d] : ''}</span>)}</div>
        <div className="byk-trk__grid" style={{ gridTemplateColumns: `repeat(${weeks}, 1fr)` }} role="group" aria-label={`Historique de « ${item.title} »`}>
          {months.map((m, i) => <span key={`m${i}`} className="byk-trk__month" style={{ gridColumn: i + 1, gridRow: 1 }} aria-hidden>{m}</span>)}
          {grid.map((w, wi) => w.map((d, di) => {
            const s = dayState(item, d, today, logs);
            const v = dayValue(item, d, logs);
            const actionable = d <= today && item.scheduled(d);
            return (
              <button key={d} type="button" className={`byk-cell is-${s} ${d === today ? 'is-today' : ''}`} style={{ gridColumn: wi + 1, gridRow: di + 2, ['--v' as string]: s === 'partial' ? (v ?? 0) / 100 : undefined }}
                disabled={!actionable} onClick={() => onCell(d)} title={`${relDay(d, today)} : ${s === 'partial' ? `${v} %` : STATE_LABEL[s]}`} aria-label={`${d} : ${s === 'partial' ? `${v} %` : STATE_LABEL[s]}`}>
                {s === 'missed' && <span aria-hidden>×</span>}
              </button>
            );
          }))}
        </div>
      </div>
    </li>
  );
}

function MeasureDialog({ item, date, today, initial, onClose }: { item: TrackItem; date: string; today: string; initial: number; onClose: () => void }) {
  const [v, setV] = useState(initial);
  const save = (x: number) => void markDay(item, date, x, today).then(onClose, (e: Error) => toast(e.message));
  return (
    <Dialog title={`« ${item.title} » — ${relDay(date, today).toLowerCase()}`} onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={() => save(0)}>Non fait</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={() => save(v)}>Enregistrer {v} %</button>
    </>}>
      <p className="byk-hint">Part de l'action réellement accomplie. 100 % = fait complètement.</p>
      <div className="byk-trk__gauge" style={{ ['--v' as string]: v / 100 }}><span>{v} %</span></div>
      <label className="byk-field"><span className="byk-field__label">Accomplissement</span>
        <input type="range" min={0} max={100} step={5} value={v} onChange={(e) => setV(Number(e.target.value))} aria-valuetext={`${v} %`} /></label>
      <div className="byk-chips">{[25, 50, 75, 100].map((x) => <button key={x} type="button" className={`byk-tabbtn ${v === x ? 'is-on' : ''}`} onClick={() => setV(x)}>{x} %</button>)}</div>
    </Dialog>
  );
}

const ICONS = ['💧', '🏃', '💪', '🧘', '📖', '✍️', '🙏', '🛏️', '🥗', '💊', '🧹', '💰', '🎯', '🎵', '🌱', '📵'];
/** Un seul caractère visible (le dernier saisi) : les émojis composés ne sont jamais coupés. */
const oneIcon = (s: string) => [...new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(s.trim())].pop()?.segment ?? '';

type HabitForm = Omit<Habit, 'id' | 'order' | 'createdAt' | 'updatedAt' | 'schedule'> & { schedule: HabitSchedule | null };

/** Même formulaire pour une habitude dédiée et pour une habitude née d'une tâche répétée (item.source === 'series'). */
function HabitDialog({ item, today, onClose }: { item: TrackItem | null; today: string; onClose: () => void }) {
  const habit = item?.habit ?? null;
  const rec = item?.source === 'series' ? openTask(item)?.recurrence ?? null : null;
  const [f, setF] = useState<HabitForm>(() => habit ? { ...habit } : item
    ? { title: item.title, icon: item.icon, tone: item.tone, kind: item.kind, start: item.start, archived: false, schedule: rec && toSchedule(rec) } : { ...blankHabit(today) });
  const [first] = useState(f.schedule);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const sched = f.schedule;
  const setSched = (s: HabitSchedule) => set({ schedule: s });
  const days = sched?.kind === 'days' ? sched.days : [];
  const save = async () => {
    try {
      if (item && !habit) await updateSeries(item, { title: f.title, icon: f.icon, tone: f.tone, kind: f.kind, schedule: sched && sched !== first ? sched : undefined }, today);
      else if (habit) await updateHabit(habit.id, { title: f.title.trim(), icon: f.icon, tone: f.tone, kind: f.kind, schedule: sched!, start: f.start });
      else await createHabit({ ...f, schedule: sched! });
      onClose();
    } catch (e) { toast((e as Error).message); }
  };
  return (
    <Dialog title={item ? "Modifier l'habitude" : 'Nouvelle habitude'} onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={() => void save()}>{item ? 'Enregistrer' : "Créer l'habitude"}</button>
    </>}>
      <div className="byk-row">
        <label className="byk-field" style={{ width: 84 }}><span className="byk-field__label">Icône</span>
          <input className="byk-input" value={f.icon} placeholder="—" onChange={(e) => set({ icon: oneIcon(e.target.value) })} /></label>
        <label className="byk-field byk-grow"><span className="byk-field__label">Nom</span>
          <input className="byk-input" value={f.title} placeholder="Ex. Boire 2 L d'eau" onChange={(e) => set({ title: e.target.value })} /></label>
      </div>
      <div className="byk-icopick" role="group" aria-label="Icônes proposées">
        {ICONS.map((x) => <button key={x} type="button" aria-pressed={f.icon === x} aria-label={`Icône ${x}`} className={f.icon === x ? 'is-on' : ''} onClick={() => set({ icon: f.icon === x ? '' : x })}>{x}</button>)}
      </div>
      <fieldset className="byk-fieldset"><legend>Couleur</legend>
        <div className="byk-tones byk-tones--lg">{TONES.map((t) => <button key={t} type="button" className={`byk-toneSw byk-tone--${t} ${f.tone === t ? 'is-on' : ''}`} aria-pressed={f.tone === t} aria-label={`Couleur ${t}`} onClick={() => set({ tone: t })} />)}</div>
      </fieldset>
      <fieldset className="byk-fieldset"><legend>Pointage</legend>
        <div className="byk-seg" role="radiogroup" aria-label="Pointage">
          {([['check', 'Oui / non'], ['measure', 'Mesure en %']] as const).map(([k, l]) => (
            <label key={k} className={`byk-seg__opt ${f.kind === k ? 'is-on' : ''}`}><input type="radio" name="hkind" checked={f.kind === k} onChange={() => set({ kind: k })} />{l}</label>
          ))}
        </div>
      </fieldset>
      <fieldset className="byk-fieldset"><legend>Jours où agir</legend>
        <div className="byk-seg" role="radiogroup" aria-label="Fréquence">
          {([['daily', 'Tous les jours'], ['days', 'Certains jours'], ['every', 'Tous les N jours']] as const).map(([k, l]) => (
            <label key={k} className={`byk-seg__opt ${sched?.kind === k ? 'is-on' : ''}`}><input type="radio" name="hsched" checked={sched?.kind === k}
              onChange={() => setSched(first?.kind === k ? first : k === 'daily' ? { kind: 'daily' } : k === 'days' ? { kind: 'days', days: [1, 3, 5] } : { kind: 'every', n: 2 })} />{l}</label>
          ))}
          {rec && !first && <label className={`byk-seg__opt ${!sched ? 'is-on' : ''}`}><input type="radio" name="hsched" checked={!sched} onChange={() => set({ schedule: null })} />Rythme actuel</label>}
        </div>
        {sched?.kind === 'days' && (
          <div className="byk-weekdays" role="group" aria-label="Jours de la semaine">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button key={d} type="button" aria-pressed={days.includes(d)} className={`byk-wday ${days.includes(d) ? 'is-on' : ''}`} onClick={() => setSched({ kind: 'days', days: days.includes(d) ? days.filter((x) => x !== d) : [...days, d] })}>
                {['Di', 'Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa'][d]}
              </button>
            ))}
          </div>
        )}
        {sched?.kind === 'every' && (
          <label className="byk-field"><span className="byk-field__label">Tous les … jours</span>
            <input type="number" className="byk-input" min={2} max={60} value={sched.n} onChange={(e) => setSched({ kind: 'every', n: Math.max(1, Number(e.target.value) || 1) })} /></label>
        )}
        <p className="byk-hint">{sched ? scheduleText(sched) : describeRecurrence(rec!)}. Les autres jours restent neutres : jamais comptés comme « non faits ».</p>
      </fieldset>
      {item && !habit
        ? <p className="byk-hint">Cette habitude vient d'une tâche qui se répète : la tâche en cours et les suivantes prennent ces réglages. Tes jours déjà pointés sont gardés.{sched !== first ? " Avec un nouveau rythme, l'échéance peut avancer au prochain jour prévu et les anciens jours sans pointage sont relus avec ce rythme." : ''}</p>
        : <label className="byk-field"><span className="byk-field__label">À partir du</span>
          <input type="date" className="byk-input" value={f.start} onChange={(e) => e.target.value && set({ start: e.target.value })} /></label>}
      {habit && <ProjectRefs kind="habit" id={habit.id} plain />}
    </Dialog>
  );
}
