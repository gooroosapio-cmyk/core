import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import * as A from '../data/actions';
import { db } from '../data/db';
import * as P from '../data/projects';
import { useSettings } from '../data/hooks';
import { useGoals } from '../data/useGoals';
import type { Person, Project, ProjectPerson, ProjectStatus } from '../data/types';
import { addDays, longDay, relDay } from '../domain/dates';
import { convertibleLists, isWorked, nextAction, PROJECT_STATUSES, projectAttention, projectProgress, PSTATUS_LABEL, reviewDue, sortProjects } from '../domain/projects';
import { isOpen } from '../domain/views';
import { Dialog, Icon, IconButton, toast } from './primitives';
import { Initials, Progress, ProjectIcon, useProjectData, type ProjectData } from './ProjectParts';
import { QuickAdd } from './QuickAdd';

const TONES = ['lavande', 'sauge', 'lin', 'ciel', 'rose', 'graphite'] as const;
const TONE_LABEL: Record<string, string> = { lavande: 'Lavande', sauge: 'Sauge', lin: 'Lin', ciel: 'Ciel', rose: 'Rose', graphite: 'Graphite' };
const ICONS = ['', '🚀', '💡', '💼', '🎬', '📈', '🎓', '🛠️', '🏠', '🌍', '🎨', '📱', '🛒', '🤝'];
export const fail = (e: unknown) => toast((e as Error).message);

export function StatusChoice({ value, onChange, name }: { value: ProjectStatus; onChange: (s: ProjectStatus) => void; name: string }) {
  return (
    <div className="byk-seg" role="radiogroup" aria-label="État du projet">
      {PROJECT_STATUSES.map((s) => <label key={s} className={`byk-seg__opt ${value === s ? 'is-on' : ''}`}><input type="radio" name={name} checked={value === s} onChange={() => onChange(s)} />{PSTATUS_LABEL[s]}</label>)}
    </div>
  );
}

/** Créer un projet : un nom suffit. Modifier : nom, icône, couleur, dates. */
export function ProjectDialog({ project, onClose, onCreated }: { project?: Project; onClose: () => void; onCreated?: (p: Project) => void }) {
  const goals = useGoals().filter((g) => g.state !== 'archived');
  const [f, setF] = useState(() => ({ title: project?.title ?? '', icon: project?.icon ?? '', tone: project?.tone || 'lavande', status: project?.status ?? ('active' as ProjectStatus), purpose: project?.purpose ?? '', start: project?.start ?? '', deadline: project?.deadline ?? '' }));
  const [goal, setGoal] = useState('');
  const [err, setErr] = useState('');
  const set = (p: Partial<typeof f>) => { setErr(''); setF((x) => ({ ...x, ...p })); };
  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!f.title.trim()) { setErr('Donne un nom au projet.'); return; }
    if (f.start && f.deadline && f.deadline < f.start) { setErr('L’échéance est avant le début.'); return; }
    const rest = { purpose: f.purpose, start: f.start || null, deadline: f.deadline || null };
    try {
      if (project) { await P.restyleProject(project.id, { title: f.title, icon: f.icon, tone: f.tone }); await P.updateProject(project.id, rest); onClose(); toast('Projet enregistré.'); }
      else { const p = await P.createProject({ ...rest, title: f.title, icon: f.icon, tone: f.tone, status: f.status }, goal || null); onClose(); toast(`Projet « ${p.title} » créé, avec sa liste de tâches.`); onCreated?.(p); }
    } catch (x) { setErr((x as Error).message); }
  };
  return (
    <Dialog title={project ? 'Modifier le projet' : 'Nouveau projet'} onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="submit" form="pj-form" className="byk-btn byk-btn--accent">{project ? 'Enregistrer' : 'Créer le projet'}</button>
    </>}>
      <form id="pj-form" onSubmit={(e) => void save(e)}>
        <label className="byk-field"><span className="byk-field__label">Nom</span><input className="byk-input" autoFocus={!project} value={f.title} maxLength={80} placeholder="Ex. Lancer ma formation" onChange={(e) => set({ title: e.target.value })} /></label>
        <label className="byk-field"><span className="byk-field__label">But, en une phrase (facultatif)</span><textarea className="byk-input" rows={2} value={f.purpose} placeholder="Pourquoi ce projet ?" onChange={(e) => set({ purpose: e.target.value })} /></label>
        {!project && <fieldset className="byk-field"><legend className="byk-field__label">État</legend><StatusChoice name="pj-new" value={f.status} onChange={(status) => set({ status })} /></fieldset>}
        <div className="byk-row">
          <label className="byk-field byk-grow"><span className="byk-field__label">Début</span><input type="date" className="byk-input" value={f.start} onChange={(e) => set({ start: e.target.value })} /></label>
          <label className="byk-field byk-grow"><span className="byk-field__label">Échéance</span><input type="date" className="byk-input" value={f.deadline} onChange={(e) => set({ deadline: e.target.value })} /></label>
        </div>
        {!project && goals.length > 0 && <label className="byk-field"><span className="byk-field__label">Objectif servi (facultatif)</span><select className="byk-input" value={goal} onChange={(e) => setGoal(e.target.value)}><option value="">Aucun</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}</select></label>}
        <fieldset className="byk-field"><legend className="byk-field__label">Icône</legend><div className="byk-choices">{ICONS.map((i) => <button key={i || 'none'} type="button" className={`byk-choice ${f.icon === i ? 'is-on' : ''}`} aria-pressed={f.icon === i} aria-label={i ? `Icône ${i}` : 'Icône par défaut'} onClick={() => set({ icon: i })}>{i || <Icon name="project" size={20} />}</button>)}</div></fieldset>
        <fieldset className="byk-field"><legend className="byk-field__label">Couleur</legend><div className="byk-tones">{TONES.map((t) => <button key={t} type="button" className={`byk-toneSw byk-tone--${t} ${f.tone === t ? 'is-on' : ''}`} aria-pressed={f.tone === t} aria-label={`Couleur ${TONE_LABEL[t]}`} onClick={() => set({ tone: t })} />)}</div></fieldset>
        {err && <p className="byk-field__error" role="alert">{err}</p>}
      </form>
    </Dialog>
  );
}

/** Suppression : les éléments reliés restent, on demande quoi faire des tâches et des fichiers déposés. */
export function DeleteProjectDialog({ p, onClose, onDone }: { p: Project; onClose: () => void; onDone: () => void }) {
  const d = useProjectData();
  const found = useLiveQuery(() => db.files.where('projectId').equals(p.id).count(), [p.id]);
  const files = found ?? 0;
  const list = d.lists.find((l) => l.id === p.listId);
  const n = d.tasks.filter((t) => t.listId === p.listId && !t.deletedAt).length;
  const [tasks, setTasks] = useState<'keep' | 'trash'>('keep');
  const [ok, setOk] = useState(false);
  return (
    <Dialog title="Supprimer le projet ?" onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--danger" disabled={found === undefined || (files > 0 && !ok)} onClick={() => void P.deleteProject(p.id, tasks).then(() => { onDone(); toast(`Projet « ${p.title} » supprimé.`); }, fail)}>Supprimer</button>
    </>}>
      <p>« {p.title} » sera supprimé. <strong>Restent en place :</strong> ressources, savoirs, journaux, habitudes, documents du Coffre, personnes, dépenses et revenus.</p>
      {list && (
        <fieldset className="byk-fieldset"><legend>Sa liste et ses {n} tâche{n > 1 ? 's' : ''}</legend>
          <label className="byk-switch"><input type="radio" name="pj-del" checked={tasks === 'keep'} onChange={() => setTasks('keep')} /> Garder la liste « {list.title} »</label>
          <label className="byk-switch"><input type="radio" name="pj-del" checked={tasks === 'trash'} onChange={() => setTasks('trash')} /> Supprimer la liste, tâches dans la corbeille</label>
        </fieldset>
      )}
      {files > 0 && <label className="byk-switch"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /> Effacer aussi les {files} fichier{files > 1 ? 's' : ''} déposé{files > 1 ? 's' : ''} dans ses domaines (définitif)</label>}
      <p className="byk-hint">Pour le mettre de côté sans rien perdre, préfère « Archiver ».</p>
    </Dialog>
  );
}

/** Mes listes → projets, une par une, avec validation. */
export function ConvertDialog({ onClose }: { onClose: () => void }) {
  const d = useProjectData();
  const settings = useSettings();
  const [later, setLater] = useState<string[]>([]);
  const [made, setMade] = useState(0);
  const [status, setStatus] = useState<ProjectStatus>('active');
  const left = convertibleLists(d.lists, d.projects, settings.projectSkip).filter((l) => !later.includes(l.id));
  const l = left[0];
  const mine = l ? d.tasks.filter((t) => t.listId === l.id && isOpen(t)) : [];
  if (!l) return (
    <Dialog title="Mes listes en projets" onClose={onClose} footer={<button type="button" className="byk-btn byk-btn--accent" onClick={onClose}>Terminer</button>}>
      <p>{made ? `${made} liste${made > 1 ? 's sont devenues des projets' : ' est devenue un projet'}. Aucune tâche n'a bougé.` : 'Plus aucune liste à examiner.'}</p>
    </Dialog>
  );
  return (
    <Dialog title="Mes listes en projets" onClose={onClose} footer={<>
      <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setLater([...later, l.id])}>Plus tard</button>
      <button type="button" className="byk-btn" onClick={() => void P.skipList(l.id)}>Garder en liste</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={() => void P.projectFromList(l.id, status).then(() => { setMade(made + 1); setStatus('active'); }, fail)}>En faire un projet</button>
    </>}>
      <p className="byk-muted" role="status">{left.length} liste{left.length > 1 ? 's' : ''} à examiner</p>
      <h3 className="byk-pjconv">{l.icon || <Icon name="list" size={22} />} {l.title}</h3>
      {l.description && <p>{l.description}</p>}
      <p>{mine.length ? `${mine.length} tâche${mine.length > 1 ? 's' : ''} à faire : ${mine.slice(0, 3).map((t) => `« ${t.title} »`).join(', ')}${mine.length > 3 ? '…' : ''}` : 'Aucune tâche à faire.'}</p>
      <fieldset className="byk-field"><legend className="byk-field__label">Où en est-il ?</legend><StatusChoice name="pj-conv" value={status} onChange={setStatus} /></fieldset>
      <p className="byk-hint">Un projet a une fin (« Lancer ma formation »). Une liste qui ne finit jamais (« Musculation ») peut rester une liste. Les tâches ne bougent pas.</p>
    </Dialog>
  );
}

/** Revue de la semaine : un projet à la fois. */
export function ReviewDialog({ all, onClose }: { all?: boolean; onClose: () => void }) {
  const d = useProjectData();
  const [ids] = useState(() => sortProjects(d.projects.filter((p) => (all ? isWorked(p) : reviewDue(p, d.today)))).map((p) => p.id));
  const [i, setI] = useState(0);
  const p = d.projects.find((x) => x.id === ids[i]);
  const step = async (seen: boolean) => { try { if (seen && p) await P.updateProject(p.id, { reviewedAt: d.today }); setI(i + 1); } catch (e) { fail(e); } };
  if (i >= ids.length) return (
    <Dialog title="Revue des projets" onClose={onClose} footer={<button type="button" className="byk-btn byk-btn--accent" onClick={onClose}>Fermer</button>}>
      <p>{ids.length ? 'Revue terminée.' : 'Aucun projet en cours ou en préparation.'}</p>
    </Dialog>
  );
  return (
    <Dialog title={`Revue · ${i + 1} sur ${ids.length}`} onClose={onClose} wide footer={<>
      <button type="button" className="byk-btn" onClick={() => void step(false)}>Passer</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={() => void step(true)}>{i + 1 < ids.length ? 'Vu, projet suivant' : 'Vu, terminer'}</button>
    </>}>
      {p ? <ReviewStep key={p.id} p={p} d={d} /> : <p>Projet supprimé.</p>}
    </Dialog>
  );
}

function ReviewStep({ p, d }: { p: Project; d: ProjectData }) {
  const next = nextAction(p, d.tasks);
  const marks = projectAttention(p, d.tasks, d.people, d.moves, d.today).filter((a) => a.kind !== 'next');
  const open = d.tasks.filter((t) => t.listId === p.listId && isOpen(t));
  return (
    <>
      <div className="byk-pjcard__head"><ProjectIcon p={p} /><span className="byk-pjcard__titles"><strong>{p.title}</strong><small>{p.reviewedAt ? `Dernière revue : ${relDay(p.reviewedAt, d.today).toLowerCase()}` : 'Première revue'}</small></span></div>
      <Progress p={projectProgress(p, d.tasks, d.today)} />
      {marks.length > 0 && <p className="byk-pjmarks">{marks.map((a) => <span key={a.kind} className={a.severe ? 'is-severe' : ''}><Icon name={a.severe ? 'warning' : 'clock'} size={14} />{a.text}</span>)}</p>}
      <fieldset className="byk-field"><legend className="byk-field__label">1. Toujours d'actualité ?</legend><StatusChoice name={`pj-rev-${p.id}`} value={p.status} onChange={(s) => void P.setProjectStatus(p.id, s, d.today).catch(fail)} /></fieldset>
      <label className="byk-field"><span className="byk-field__label">2. Prochaine action</span>
        <select className="byk-input" value={next?.chosen ? next.task.id : ''} onChange={(e) => void P.updateProject(p.id, { nextTaskId: e.target.value || null }).catch(fail)}>
          <option value="">{next && !next.chosen ? `Proposée : ${next.task.title}` : open.length ? 'Laisser l’application proposer' : 'Aucune tâche à faire'}</option>
          {open.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select></label>
      {p.listId && <QuickAdd opts={{ listId: p.listId }} placeholder="Ajouter une tâche au projet" />}
      <label className="byk-field"><span className="byk-field__label">3. Échéance</span><input type="date" className="byk-input" value={p.deadline ?? ''} onChange={(e) => void P.updateProject(p.id, { deadline: e.target.value || null }).catch(fail)} /></label>
    </>
  );
}

// ---------- Personnes ----------

/** Ajoute une personne (du carnet ou nouvelle) au projet, ou modifie son rôle. */
export function RoleDialog({ p, x, people, today, onClose }: { p: Project; x?: ProjectPerson; people: Person[]; today: string; onClose: () => void }) {
  const known = x ? people.find((y) => y.id === x.personId) : undefined;
  const free = people.filter((y) => !p.people.some((z) => z.personId === y.id)).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const [id, setId] = useState(x?.personId ?? '');
  const [name, setName] = useState(known?.name ?? '');
  const [contact, setContact] = useState(known?.contact ?? '');
  const [f, setF] = useState({ role: x?.role ?? '', expects: x?.expects ?? '', followUp: x?.followUp ?? '' });
  const [err, setErr] = useState('');
  const fresh = !id;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    try {
      let pid = id;
      if (known) await P.updatePerson(known.id, { name, contact });
      else if (fresh) pid = (await P.createPerson({ name, contact })).id;
      await P.setRole(p.id, { personId: pid, role: f.role.trim(), expects: f.expects.trim(), followUp: f.followUp || null });
      onClose();
    } catch (x2) { setErr((x2 as Error).message); }
  };
  return (
    <Dialog title={x ? known?.name ?? 'Personne' : 'Ajouter une personne'} onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="submit" form="pj-role" className="byk-btn byk-btn--accent">Enregistrer</button>
    </>}>
      <form id="pj-role" onSubmit={(e) => void save(e)}>
        {!x && free.length > 0 && <label className="byk-field"><span className="byk-field__label">Dans ton carnet</span><select className="byk-input" value={id} onChange={(e) => setId(e.target.value)}><option value="">Nouvelle personne…</option>{free.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}</select></label>}
        {(fresh || known) && <>
          <label className="byk-field"><span className="byk-field__label">Nom</span><input className="byk-input" value={name} maxLength={80} placeholder="Personne, équipe ou entreprise" onChange={(e) => setName(e.target.value)} /></label>
          <label className="byk-field"><span className="byk-field__label">Téléphone ou e-mail (facultatif)</span><input className="byk-input" value={contact} maxLength={120} onChange={(e) => setContact(e.target.value)} /></label>
        </>}
        <label className="byk-field"><span className="byk-field__label">Rôle dans ce projet</span><input className="byk-input" value={f.role} maxLength={80} placeholder="Ex. Associé, graphiste, client" onChange={(e) => setF({ ...f, role: e.target.value })} /></label>
        <label className="byk-field"><span className="byk-field__label">Ce que j'attends</span><input className="byk-input" value={f.expects} maxLength={200} placeholder="Ex. Trois propositions de logo" onChange={(e) => setF({ ...f, expects: e.target.value })} /></label>
        <label className="byk-field"><span className="byk-field__label">Relancer le</span><input type="date" className="byk-input" min={x?.followUp && x.followUp < today ? undefined : today} value={f.followUp} onChange={(e) => setF({ ...f, followUp: e.target.value })} /></label>
        {err && <p className="byk-field__error" role="alert">{err}</p>}
      </form>
    </Dialog>
  );
}

/** Carnet commun à tous les projets. */
export function PeopleDialog({ onClose }: { onClose: () => void }) {
  const d = useProjectData();
  const nav = useNavigate();
  const [edit, setEdit] = useState<string | null>(null);
  const [name, setName] = useState('');
  const sorted = [...d.people].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  return (
    <Dialog title="Carnet de personnes" onClose={onClose} wide>
      {!sorted.length && <p className="byk-muted">Associés, prestataires, clients… Une personne peut participer à plusieurs projets.</p>}
      <ul className="byk-plain">{sorted.map((x) => {
        const roles = d.projects.flatMap((p) => p.people.filter((y) => y.personId === x.id).map((y) => ({ p, y })));
        return (
          <li key={x.id} className="byk-pjperson">
            <Initials name={x.name} size={40} />
            <div className="byk-pjperson__body">
              {edit === x.id ? <PersonFields x={x} onDone={() => setEdit(null)} /> : <>
                <strong>{x.name}</strong>{x.contact && <small>{x.contact}</small>}{x.note && <small>{x.note}</small>}
                <span className="byk-pjperson__in">{roles.length ? roles.map(({ p, y }) => <button key={p.id} type="button" className="byk-link" onClick={() => { onClose(); nav(`/projets/${p.id}?onglet=personnes`); }}>{p.title}{y.role ? ` (${y.role})` : ''}</button>) : <small>Aucun projet</small>}</span>
              </>}
            </div>
            {edit !== x.id && <>
              <IconButton icon="edit" label={`Modifier ${x.name}`} onClick={() => setEdit(x.id)} />
              <IconButton icon="trash" label={`Supprimer ${x.name}`} onClick={() => { if (confirm(`Retirer ${x.name} du carnet${roles.length ? ` et de ${roles.length} projet${roles.length > 1 ? 's' : ''}` : ''} ?`)) void P.deletePerson(x.id).catch(fail); }} />
            </>}
          </li>
        );
      })}</ul>
      <form className="byk-inline" onSubmit={(e) => { e.preventDefault(); void P.createPerson({ name }).then(() => setName(''), fail); }}>
        <input className="byk-input" value={name} maxLength={80} aria-label="Nouvelle personne" placeholder="Ajouter une personne" onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="byk-btn" disabled={!name.trim()}><Icon name="plus" size={18} />Ajouter</button>
      </form>
    </Dialog>
  );
}
function PersonFields({ x, onDone }: { x: Person; onDone: () => void }) {
  const [f, setF] = useState({ name: x.name, contact: x.contact, note: x.note });
  return (
    <form onSubmit={(e) => { e.preventDefault(); void P.updatePerson(x.id, f).then(onDone, fail); }}>
      <label className="byk-field"><span className="byk-field__label">Nom</span><input className="byk-input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="byk-field"><span className="byk-field__label">Téléphone ou e-mail</span><input className="byk-input" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></label>
      <label className="byk-field"><span className="byk-field__label">Note</span><input className="byk-input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
      <button type="submit" className="byk-btn byk-btn--accent">Enregistrer</button>
    </form>
  );
}

/** Relance faite : on repousse d'une semaine, avec la possibilité d'arrêter. */
export async function followedUp(p: Project, x: ProjectPerson, today: string) {
  const next = addDays(today, 7);
  try {
    await P.setRole(p.id, { ...x, followUp: next });
    toast(`Prochaine relance : ${longDay(next).toLowerCase()}.`, [{ label: 'Ne plus relancer', run: () => void P.setRole(p.id, { ...x, followUp: null }) }]);
  } catch (e) { fail(e); }
}
export async function followTask(p: Project, name: string, x: ProjectPerson) {
  try { await A.createTask(`Relancer ${name}${x.expects ? ` : ${x.expects}` : ''}`, { listId: p.listId ?? undefined, dueDate: x.followUp }); toast('Tâche ajoutée au projet.'); } catch (e) { fail(e); }
}
