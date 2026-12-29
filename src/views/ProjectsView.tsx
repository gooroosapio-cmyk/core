import { useEffect, useRef, useState, type DragEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { updateSettings } from '../data/actions';
import { useSettings } from '../data/hooks';
import { setProjectStatus } from '../data/projects';
import type { Project, ProjectLayout, ProjectStatus } from '../data/types';
import { longDay, relDay } from '../domain/dates';
import { convertibleLists, isLiveProject, isWorked, nextAction, PROJECT_STATUSES, projectAttention, projectBudget, projectProgress, PSTATUS_LABEL, reviewDue, sortProjects, timeline } from '../domain/projects';
import { fmtMoney } from '../domain/resources';
import { EmptyState, Icon, MainAction, Menu, toast, type IconName } from '../ui/primitives';
import { ConvertDialog, fail, PeopleDialog, ProjectDialog, ReviewDialog } from '../ui/ProjectDialogs';
import { Progress, progressText, ProjectCard, ProjectIcon, PSTATUS_ICON, StatusPill, useProjectData, type ProjectData } from '../ui/ProjectParts';

const VIEWS: { key: ProjectLayout; label: string; icon: IconName }[] = [
  { key: 'cards', label: 'Cartes', icon: 'layers' }, { key: 'board', label: 'Colonnes', icon: 'bars' }, { key: 'table', label: 'Tableau', icon: 'table' }, { key: 'timeline', label: 'Frise', icon: 'calendar' },
];
type Scope = 'live' | 'done' | 'archived';
const SCOPE: Record<Scope, string> = { live: 'Actifs', done: 'Terminés', archived: 'Archivés' };
const inScope = (p: Project, s: Scope) => (s === 'archived' ? p.archived : !p.archived && (s === 'done' ? p.status === 'done' : p.status !== 'done'));

/** Projets : tous mes projets, en cartes, en colonnes, en tableau ou sur une frise. */
export function ProjectsView() {
  const d = useProjectData();
  const settings = useSettings();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const layout = settings.projectView ?? 'cards';
  const [scope, setScope] = useState<Scope>('live');
  const [creating, setCreating] = useState(false);
  const [convert, setConvert] = useState(false);
  const [people, setPeople] = useState(false);
  const [review, setReview] = useState<null | 'due' | 'all'>(params.has('revue') ? 'due' : null);
  const [hideConvert, setHideConvert] = useState(() => sessionStorage.getItem('byk-pj-conv') === '1');
  const live = d.projects.filter(isLiveProject);
  // Les colonnes montrent tous les états, y compris « Terminé ».
  const shown = sortProjects(d.projects.filter((p) => (layout === 'board' && scope !== 'archived' ? !p.archived : inScope(p, scope))));
  const watch = live.filter((p) => projectAttention(p, d.tasks, d.people, d.moves, d.today).some((a) => a.severe)).length;
  const due = live.filter((p) => reviewDue(p, d.today)).length;
  const candidates = convertibleLists(d.lists, d.projects, settings.projectSkip).length;
  const count = (s: Scope) => d.projects.filter((p) => inScope(p, s)).length;

  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <div>
            <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Projets</span></h1>
            <p className="byk-viewhead__date">{live.length ? `${live.filter((p) => p.status === 'active').length} en cours · ${live.length} au total${watch ? ` · ${watch} à surveiller` : ''}` : 'Tout ce que tu mènes, au même endroit'}</p>
          </div>
          <div className="byk-viewhead__tools">
            <Menu label="Options des projets" items={[
              { label: 'Faire la revue', icon: 'check-double', onSelect: () => setReview('all') },
              { label: 'Carnet de personnes', icon: 'user', onSelect: () => setPeople(true) },
              candidates > 0 && { label: 'Transformer mes listes en projets', icon: 'list', onSelect: () => setConvert(true) },
            ]} />
          </div>
        </div>
      </header>
      <div className="byk-page">
        {due > 0 && (
          <div className="byk-pjbanner"><Icon name="check-double" size={20} /><span><strong>Revue de la semaine</strong><small>{due} projet{due > 1 ? 's' : ''} à passer en revue</small></span>
            <button type="button" className="byk-btn byk-btn--accent" onClick={() => setReview('due')}>Commencer</button></div>
        )}
        {candidates > 0 && !hideConvert && (
          <div className="byk-pjbanner is-soft"><Icon name="list" size={20} /><span><strong>{candidates} liste{candidates > 1 ? 's' : ''} à examiner</strong><small>Choisis, une par une, lesquelles sont des projets. Leurs tâches ne bougent pas.</small></span>
            <button type="button" className="byk-btn" onClick={() => setConvert(true)}>Voir</button>
            <button type="button" className="byk-iconbtn" aria-label="Masquer cette proposition" onClick={() => { sessionStorage.setItem('byk-pj-conv', '1'); setHideConvert(true); }}><Icon name="close" size={18} /></button></div>
        )}
        {d.projects.length > 0 && <>
          <div className="byk-segtabs byk-pjviews" role="tablist" aria-label="Affichage des projets">
            {VIEWS.map((v) => <button key={v.key} type="button" role="tab" aria-selected={layout === v.key} className={`byk-segtabs__btn ${layout === v.key ? 'is-on' : ''}`} onClick={() => void updateSettings({ projectView: v.key }).catch(fail)}><Icon name={v.icon} size={16} />{v.label}</button>)}
          </div>
          {(count('done') > 0 || count('archived') > 0 || scope !== 'live') && (
            <div className="byk-chips" role="group" aria-label="Projets affichés">
              {(Object.keys(SCOPE) as Scope[]).filter((s) => s === 'live' || s === scope || count(s)).map((s) => <button key={s} type="button" className={`byk-tabbtn ${scope === s ? 'is-on' : ''}`} aria-pressed={scope === s} onClick={() => setScope(s)}>{SCOPE[s]} <span className="byk-count">{count(s)}</span></button>)}
            </div>
          )}
        </>}
        {!d.projects.length ? <EmptyState title="Aucun projet">Crée ton premier projet avec le bouton +{candidates ? ', ou pars d’une de tes listes' : ''}.</EmptyState>
          : !shown.length ? <EmptyState title={scope === 'live' ? 'Aucun projet actif' : 'Rien ici'} />
          : layout === 'cards' ? <div className="byk-pjgrid">{shown.map((p) => <ProjectCard key={p.id} p={p} d={d} />)}</div>
          : layout === 'board' ? <Board ps={shown} d={d} />
          : layout === 'table' ? <Compare ps={shown} d={d} />
          : <Timeline ps={shown} d={d} />}
      </div>
      <MainAction label="Nouveau projet" onClick={() => setCreating(true)} />
      {creating && <ProjectDialog onClose={() => setCreating(false)} onCreated={(p) => nav(`/projets/${p.id}`)} />}
      {convert && <ConvertDialog onClose={() => setConvert(false)} />}
      {people && <PeopleDialog onClose={() => setPeople(false)} />}
      {review && <ReviewDialog all={review === 'all'} onClose={() => { setReview(null); if (params.has('revue')) setParams({}, { replace: true }); }} />}
    </div>
  );
}

/** Une colonne par état. Glisser une carte à la souris, ou « … » au doigt et au clavier. */
function Board({ ps, d }: { ps: Project[]; d: ProjectData }) {
  const [over, setOver] = useState<ProjectStatus | null>(null);
  // Écran étroit : on arrive sur la première colonne remplie, pas sur une colonne vide.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const b = box.current, col = b?.querySelector<HTMLElement>('.byk-pjcol:has(.byk-pjcol__item)'); if (b && col) b.scrollLeft = col.offsetLeft - b.offsetLeft; }, []);
  const move = (id: string, s: ProjectStatus) => {
    const p = ps.find((x) => x.id === id);
    if (!p || p.status === s) return;
    const before = p.status;
    void setProjectStatus(id, s, d.today).then(() => toast(`« ${p.title} » : ${PSTATUS_LABEL[s].toLowerCase()}.`, [{ label: 'Annuler', run: () => void setProjectStatus(id, before, d.today) }]), fail);
  };
  const drop = (s: ProjectStatus) => (e: DragEvent) => { e.preventDefault(); setOver(null); move(e.dataTransfer.getData('text/byk-project'), s); };
  return (
    <div ref={box} className="byk-pjboard" tabIndex={0} role="group" aria-label="Projets par état">
      {PROJECT_STATUSES.map((s) => {
        const col = ps.filter((p) => p.status === s);
        return (
          <section key={s} className={`byk-pjcol ${over === s ? 'is-over' : ''}`} aria-label={PSTATUS_LABEL[s]} onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver(null)} onDrop={drop(s)}>
            <h2 className="byk-pjcol__head"><Icon name={PSTATUS_ICON[s]} size={16} />{PSTATUS_LABEL[s]}<span className="byk-count">{col.length}</span></h2>
            {col.map((p) => (
              <div key={p.id} className="byk-pjcol__item" draggable onDragStart={(e) => { e.dataTransfer.setData('text/byk-project', p.id); e.dataTransfer.effectAllowed = 'move'; }}>
                <ProjectCard p={p} d={d} compact />
                <Menu label={`Changer l'état de ${p.title}`} className="byk-pjcol__menu" items={PROJECT_STATUSES.filter((x) => x !== s).map((x) => ({ label: `Passer à « ${PSTATUS_LABEL[x]} »`, icon: PSTATUS_ICON[x], onSelect: () => move(p.id, x) }))} />
              </div>
            ))}
            {!col.length && <p className="byk-pjcol__none">Aucun projet</p>}
          </section>
        );
      })}
    </div>
  );
}

/** Comparer les projets, une ligne chacun. */
function Compare({ ps, d }: { ps: Project[]; d: ProjectData }) {
  const nav = useNavigate();
  const lines = (xs: string[]) => (xs.length ? xs.map((x) => <span key={x}>{x}</span>) : '—');
  return (
    <div className="byk-pjtable" tabIndex={0} role="region" aria-label="Comparaison des projets">
      <table>
        <thead><tr><th scope="col">Projet</th><th scope="col">État</th><th scope="col">Avancement</th><th scope="col">Prochaine action</th><th scope="col">Échéance</th><th scope="col">Prévu</th><th scope="col">Investi</th><th scope="col">Revenus</th><th scope="col">Reste</th><th scope="col">Personnes</th></tr></thead>
        <tbody>{ps.map((p) => {
          const b = projectBudget(p, d.moves), n = nextAction(p, d.tasks), late = isLiveProject(p) && !!p.deadline && p.deadline < d.today;
          return (
            <tr key={p.id}>
              <th scope="row"><button type="button" className="byk-link" onClick={() => nav(`/projets/${p.id}`)}>{p.icon && `${p.icon} `}{p.title}</button></th>
              <td><StatusPill s={p.status} /></td>
              <td>{progressText(projectProgress(p, d.tasks, d.today))}</td>
              <td className="is-wide">{n?.task.title ?? (isWorked(p) ? <em>À définir</em> : '—')}</td>
              <td className={late ? 'byk-late' : ''}>{p.deadline ? relDay(p.deadline, d.today) : '—'}</td>
              <td className="is-num">{lines(b.filter((l) => l.planned !== null).map((l) => fmtMoney(l.planned!, l.currency)))}</td>
              <td className="is-num">{lines(b.filter((l) => l.spent).map((l) => fmtMoney(l.spent, l.currency)))}</td>
              <td className="is-num">{lines(b.filter((l) => l.income).map((l) => fmtMoney(l.income, l.currency)))}</td>
              <td className={`is-num ${b.some((l) => l.left !== null && l.left < 0) ? 'byk-late' : ''}`}>{lines(b.filter((l) => l.left !== null).map((l) => fmtMoney(l.left!, l.currency)))}</td>
              <td className="is-wide">{p.people.map((x) => d.people.find((y) => y.id === x.personId)?.name).filter(Boolean).join(', ') || '—'}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

const MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' });
/** Frise : du début à l'échéance, avec le jour présent. */
function Timeline({ ps, d }: { ps: Project[]; d: ProjectData }) {
  const nav = useNavigate();
  const t = timeline(ps, d.today);
  const every = Math.ceil(t.months.length / 6);
  const undated = ps.filter((p) => t.undated.includes(p.id));
  return (
    <>
      {t.bars.length > 0 && (
        <div className="byk-pjline">
          <div className="byk-pjline__months" aria-hidden>{t.months.map((m, i) => (i % every ? null : <span key={m.ym} style={{ left: `${m.left}%` }}>{MONTH.format(new Date(`${m.ym}-15T00:00:00Z`))}{m.ym.endsWith('-01') || i === 0 ? ` ${m.ym.slice(0, 4)}` : ''}</span>))}</div>
          <ul className="byk-plain">{t.bars.map((b) => {
            const p = ps.find((x) => x.id === b.id)!;
            const pr = projectProgress(p, d.tasks, d.today);
            const late = isLiveProject(p) && !!p.deadline && p.deadline < d.today;
            const dates = `${p.start ? `${longDay(p.start)} → ` : ''}${p.deadline ? longDay(p.deadline) : 'sans échéance'}`;
            return (
              <li key={b.id}>
                <button type="button" className={`byk-pjline__row byk-tone--${p.tone || 'lavande'}`} title={dates} onClick={() => nav(`/projets/${p.id}`)}>
                  <span className="byk-pjline__lbl"><strong>{p.icon && `${p.icon} `}{p.title}</strong><small className={late ? 'byk-late' : ''}>{late ? 'Échéance dépassée · ' : ''}{dates}</small></span>
                  <span className="byk-pjline__track" aria-hidden>
                    <span className={`byk-pjline__bar ${b.openStart ? 'is-open' : ''}`} style={{ left: `${b.left}%`, width: `${b.width}%` }}><i style={{ width: `${pr.kind === 'ok' ? pr.pct : 0}%` }} /></span>
                    <span className="byk-pjline__now" style={{ left: `${t.now}%` }} />
                  </span>
                </button>
              </li>
            );
          })}</ul>
          <p className="byk-pjline__key"><span><i className="is-bar" />Durée</span><span><i className="is-done" />Tâches faites</span><span><i className="is-now" />Aujourd'hui</span></p>
        </div>
      )}
      {undated.length > 0 && (
        <section className="byk-sheet"><h2 className="byk-hand byk-sheet__title">Sans date ({undated.length})</h2>
          <ul className="byk-plain">{undated.map((p) => <li key={p.id} className="byk-history__row"><button type="button" className="byk-result" onClick={() => nav(`/projets/${p.id}`)}><ProjectIcon p={p} size={32} /><span className="byk-result__body"><span className="byk-result__title">{p.title}</span><Progress p={projectProgress(p, d.tasks, d.today)} /></span></button></li>)}</ul>
        </section>
      )}
    </>
  );
}
