import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import * as A from '../data/actions';
import * as R from '../data/resources';
import { useDays, useLists, useNotes, useTasks, useToday } from '../data/hooks';
import { useGoals } from '../data/useGoals';
import { useResource } from '../data/useResources';
import type { Resource, Task } from '../data/types';
import { daysBetween, longDay, relDay } from '../domain/dates';

const inDays = (d: number) => (d === 0 ? "aujourd'hui" : d === 1 ? 'demain' : d > 0 ? `dans ${d} jours` : `il y a ${-d} jour${d < -1 ? 's' : ''}`);
import {
  annualCost, DECISION_LABEL, fmtMoney, fmtPrice, FREQ_LABEL, KIND_LABEL, latestEvaluation, monthlyCost, resourceGoals, safeUrl, STATUS_LABEL, SUB_STATUS_LABEL,
  upcomingRenewals, upcomingText,
} from '../domain/resources';
import { isLive, myDayEntries, sortTasks } from '../domain/views';
import { shrinkImage } from '../ui/GoalImages';
import { AutoField, Dialog, EmptyState, Icon, IconButton, Menu, toast, type MenuItem } from '../ui/primitives';
import { ProjectRefs } from '../ui/ProjectParts';
import { ResourceDialog } from '../ui/ResourceDialog';
import { EvalDialog, LinkTaskDialog, RenewDialog, ResourceLogo, Stars } from '../ui/ResourceParts';
import { TaskRow } from '../ui/TaskRow';
import { useOpenTask, viewPath } from '../ui/nav';

export function ResourceView() {
  const { id } = useParams();
  const r = useResource(id);
  const nav = useNavigate();
  if (r === undefined) return <div className="byk-view"><div className="byk-page byk-muted">Chargement…</div></div>;
  if (r === null) return <div className="byk-view"><div className="byk-page"><EmptyState title="Ressource introuvable"><button type="button" className="byk-link" onClick={() => nav('/ressources/materielles')}>Retour aux ressources</button></EmptyState></div></div>;
  return <ResourceSheet key={r.id} r={r} />;
}

type Dlg = null | 'edit' | 'delete' | 'renew' | 'eval' | 'link';

function ExtLink({ href, children }: { href: string; children: React.ReactNode }) {
  const url = safeUrl(href);
  if (!url) return <span>{href}</span>;
  return <a className="byk-btn byk-btn--ghost" href={url} target="_blank" rel="noopener noreferrer">{children}<span className="byk-sr"> (nouvel onglet)</span></a>;
}

function ResourceSheet({ r }: { r: Resource }) {
  const today = useToday();
  const nav = useNavigate();
  const tasks = useTasks();
  const lists = useLists();
  const goals = useGoals();
  const days = useDays();
  const notes = useNotes();
  const { open } = useOpenTask();
  const [dlg, setDlg] = useState<Dlg>(null);
  const [newTitle, setNewTitle] = useState('');
  const [listId, setListId] = useState(() => sessionStorage.getItem('byk-res-list') ?? '');
  const [showDone, setShowDone] = useState(false);
  const logoInput = useRef<HTMLInputElement>(null);
  const s = r.sub;

  const listName = new Map(lists.map((l) => [l.id, l.title]));
  const myDayIds = new Set(myDayEntries(days, today).map((e) => e.taskId));
  const noteCount = new Map<string, number>();
  for (const n of notes) if (!n.archived) noteCount.set(n.taskId, (noteCount.get(n.taskId) ?? 0) + 1);
  const linked = tasks.filter((t) => r.taskIds.includes(t.id) && isLive(t));
  const openTasks = sortTasks(linked.filter((t) => t.status === 'todo'), 'due');
  const closed = linked.filter((t) => t.status !== 'todo');
  const concerned = resourceGoals(r, goals, tasks, lists);
  const linkableGoals = goals.filter((g) => !r.goalIds.includes(g.id) && g.state !== 'archived').sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  const upcoming = upcomingRenewals([r], today, 30)[0];
  const ev = latestEvaluation(s);
  const renewalTask = s?.renewalTaskId ? tasks.find((t) => t.id === s.renewalTaskId && t.status === 'todo' && !t.deletedAt) : undefined;
  const liveLists = lists.filter((l) => !l.archived);

  const menu: (MenuItem | false)[] = [
    { label: 'Modifier la fiche…', icon: 'edit', onSelect: () => setDlg('edit') },
    { label: r.logoId ? 'Changer le logo…' : 'Ajouter un logo…', icon: 'upload', onSelect: () => logoInput.current?.click() },
    !!r.logoId && { label: 'Retirer le logo', icon: 'close', onSelect: () => void R.removeLogo(r.id) },
    r.archived
      ? { label: 'Désarchiver', icon: 'archive', onSelect: () => void R.archiveResource(r.id, false).then(() => toast('Ressource restaurée.')) }
      : { label: 'Archiver', icon: 'archive', onSelect: () => void R.archiveResource(r.id, true).then(() => toast('Ressource archivée. Ses tâches et associations sont conservées.', [{ label: 'Annuler', run: () => void R.archiveResource(r.id, false) }])) },
    { label: 'Supprimer…', icon: 'trash', danger: true, onSelect: () => setDlg('delete') },
  ];

  const rowMenu = (t: Task): (MenuItem | false)[] => [
    myDayIds.has(t.id)
      ? { label: 'Retirer de Ma journée', icon: 'sun', onSelect: () => void A.removeFromMyDay(t.id, today) }
      : { label: 'Ajouter à Ma journée', icon: 'sun', onSelect: () => void A.addToMyDay([t.id], today).then(() => toast('Ajoutée à Ma journée.')) },
    { label: "Ouvrir la liste d'origine", icon: 'inbox', onSelect: () => nav(viewPath.list(t.listId)) },
    { label: "Retirer l'association", icon: 'close', onSelect: () => void R.unlinkTask(r.id, t.id).then(() => toast(`« ${t.title} » n'utilise plus ${r.name}. La tâche est conservée.`, [{ label: 'Annuler', run: () => void R.linkTask(r.id, t.id) }])) },
  ];

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    setNewTitle('');
    try {
      const t = await R.createLinkedTask(r.id, title, { listId: listId || null });
      toast(`Tâche ajoutée dans « ${listName.get(t.listId) ?? 'Tâches'} » et liée à ${r.name}.`);
    } catch (err) { setNewTitle(title); toast((err as Error).message); }
  };

  const renewalButton = async (kind: 'renew' | 'review') => {
    const res = await R.createRenewalTask(r.id, kind, listId || null);
    toast(res.existing ? `Une tâche existe déjà : « ${res.task.title} ». Pas de doublon.` : `Tâche « ${res.task.title} » créée${res.task.dueDate ? ` pour ${relDay(res.task.dueDate, today).toLowerCase()}` : ''}.`, [{ label: 'Ouvrir', run: () => open(res.task.id) }]);
  };

  return (
    <div className="byk-view">
      <header className="byk-viewhead byk-rhead">
        <div className="byk-viewhead__row">
          <IconButton icon="arrow-left" label="Retour aux ressources" onClick={() => nav('/ressources/materielles')} />
          <ResourceLogo r={r} size={48} />
          <div className="byk-goalhead__main">
            <AutoField value={r.name} label="Nom de la ressource" className="byk-ktitle byk-hand" onSave={(v) => v.trim() && void R.updateResource(r.id, { name: v.trim() }).catch((e: Error) => toast(e.message))} />
            <p className="byk-viewhead__date">
              {KIND_LABEL[r.kind]}{r.category ? ` · ${r.category}` : ''} · {s ? SUB_STATUS_LABEL[s.status] : STATUS_LABEL[r.status]}{r.archived && <> · <span className="byk-tag">archivée</span></>}
            </p>
          </div>
          <div className="byk-viewhead__tools"><Menu label="Options de la ressource" items={menu} /></div>
        </div>
        <input ref={logoInput} type="file" accept="image/*" hidden onChange={(e) => {
          const f = e.target.files?.[0]; e.target.value = '';
          if (f) void shrinkImage(f).then((x) => R.setLogo(r.id, x)).then(() => toast('Logo enregistré.')).catch((err: Error) => toast(err.message));
        }} />
      </header>

      <div className="byk-page byk-ksheet">
        {upcoming && s && (
          <div className={`byk-banner ${upcoming.days < 0 ? '' : 'byk-banner--ok'}`} role="status">
            <Icon name="calendar" size={22} /><span>{upcomingText(upcoming)} ({longDay(upcoming.date).toLowerCase()}){s.price !== null && upcoming.kind !== 'end' ? ` · ${fmtMoney(s.price, s.currency)}` : ''}.</span>
            {upcoming.kind !== 'end' && <button type="button" className="byk-btn byk-btn--accent" onClick={() => setDlg('renew')}>{upcoming.kind === 'trial-end' ? 'Passer en payant…' : 'Confirmer le renouvellement…'}</button>}
          </div>
        )}

        <section className="byk-sheet" aria-labelledby="r-info">
          <div className="byk-sheet__head">
            <h2 id="r-info" className="byk-hand byk-sheet__title">Informations</h2>
            <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setDlg('edit')}><Icon name="edit" size={18} />Modifier</button>
          </div>
          {r.utility && <p className="byk-rutility">{r.utility}</p>}
          {r.description && <p className="byk-prewrap">{r.description}</p>}
          {(r.website || r.appUrl) && (
            <div className="byk-inline byk-wrap">
              {r.website && <ExtLink href={r.website}><Icon name="link" size={18} />Ouvrir le site web</ExtLink>}
              {r.appUrl && <ExtLink href={r.appUrl}><Icon name="arrow-right" size={18} />Ouvrir l'application</ExtLink>}
            </div>
          )}
          {(r.accountId || r.email) && (
            <dl className="byk-dl">
              {r.accountId && <><dt>Identifiant de compte</dt><dd>{r.accountId}</dd></>}
              {r.email && <><dt>E-mail associé</dt><dd>{r.email}</dd></>}
            </dl>
          )}
          {r.comment && <p className="byk-muted byk-prewrap">{r.comment}</p>}
          {!r.utility && !r.description && !r.website && !r.appUrl && !r.accountId && !r.email && !r.comment && <p className="byk-muted">Aucune information complémentaire. Elles restent facultatives.</p>}
          <p className="byk-hint"><Icon name="lock" size={16} /> Jamais de mot de passe, code ni clé API ici.</p>
        </section>

        {s && (
          <section className="byk-sheet" aria-labelledby="r-sub">
            <h2 id="r-sub" className="byk-hand byk-sheet__title">Abonnement{s.plan ? ` · ${s.plan}` : ''}</h2>
            <div className="byk-gvalues">
              <div><span className="byk-gvalues__label">Prix</span><span className="byk-gvalues__num byk-gvalues__num--sm">{fmtPrice(s)}</span></div>
              {s.price !== null && <div><span className="byk-gvalues__label">Estimation mensuelle</span><span className="byk-gvalues__num byk-gvalues__num--sm">{fmtMoney(monthlyCost(s)!, s.currency)}</span></div>}
              {s.price !== null && <div><span className="byk-gvalues__label">Estimation annuelle</span><span className="byk-gvalues__num byk-gvalues__num--sm">{fmtMoney(annualCost(s)!, s.currency)}</span></div>}
            </div>
            <dl className="byk-dl">
              <dt>Statut</dt><dd>{SUB_STATUS_LABEL[s.status]}{s.status === 'cancelled' || s.status === 'expired' ? ' · exclu des dépenses actives' : s.status === 'trial' ? ' · essai, non compté dans les dépenses' : ''}</dd>
              <dt>Facturation</dt><dd>{FREQ_LABEL[s.frequency]} · renouvellement {s.autoRenew ? 'automatique' : 'manuel'}</dd>
              {s.startDate && <><dt>Souscription</dt><dd>{longDay(s.startDate)}</dd></>}
              {s.nextRenewal && <><dt>{s.status === 'trial' ? "Fin de l'essai" : s.status === 'cancelling' ? 'Fin' : 'Prochain renouvellement'}</dt><dd>{longDay(s.nextRenewal)} ({inDays(daysBetween(today, s.nextRenewal))})</dd></>}
              {s.reminderDate && <><dt>Rappel</dt><dd>{longDay(s.reminderDate)}</dd></>}
            </dl>
            <div className="byk-inline byk-wrap">
              {(s.status === 'active' || s.status === 'trial') && <button type="button" className="byk-btn" onClick={() => setDlg('renew')}><Icon name="check" size={18} />{s.status === 'trial' ? 'Passer en payant…' : 'Confirmer un renouvellement…'}</button>}
              {renewalTask
                ? <button type="button" className="byk-btn" onClick={() => open(renewalTask.id)}><Icon name="arrow-right" size={18} />Ouvrir « {renewalTask.title} »</button>
                : <>
                    <button type="button" className="byk-btn" onClick={() => void renewalButton('renew')}><Icon name="plus" size={18} />Tâche de renouvellement</button>
                    <button type="button" className="byk-btn" onClick={() => void renewalButton('review')}><Icon name="plus" size={18} />Tâche de réévaluation</button>
                  </>}
              {s.manageUrl && <ExtLink href={s.manageUrl}><Icon name="link" size={18} />Gérer ou résilier</ExtLink>}
            </div>
            <p className="byk-muted">L'application ne résilie et ne paie jamais rien : la confirmation d'un renouvellement enregistre seulement ce qui s'est réellement passé.</p>
            <details className="byk-details">
              <summary className="byk-hand byk-sheet__title">Prélèvements confirmés ({s.payments.length})</summary>
              {!s.payments.length && <p className="byk-muted">Aucun prélèvement confirmé : seules les estimations sont connues.</p>}
              <ul className="byk-plain">{[...s.payments].sort((a, b) => b.date.localeCompare(a.date)).map((p) => (
                <li key={p.id} className="byk-history__row">
                  <span className="byk-grow">{longDay(p.date)} · <strong>{fmtMoney(p.amount, p.currency)}</strong>{p.note ? ` · ${p.note}` : ''}</span>
                  <IconButton icon="trash" label={`Supprimer le prélèvement du ${p.date}`} onClick={() => void R.deletePayment(r.id, p.id)} />
                </li>
              ))}</ul>
            </details>
          </section>
        )}

        {s && (
          <section className="byk-sheet" aria-labelledby="r-eval">
            <div className="byk-sheet__head">
              <h2 id="r-eval" className="byk-hand byk-sheet__title">Utilité</h2>
              <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setDlg('eval')}><Icon name="star" size={18} />Évaluer</button>
            </div>
            {ev ? (
              <div className="byk-eval">
                <Stars score={ev.score} label={`Utilité ${ev.score} sur 5`} />
                <span>{ev.score}/5 · évaluée {relDay(ev.date, today).toLowerCase()}{ev.decision ? <> · décision : <strong>{DECISION_LABEL[ev.decision]}</strong></> : ''}</span>
                {ev.comment && <p className="byk-muted byk-prewrap">{ev.comment}</p>}
                {ev.decision === 'cancel' && s.status !== 'cancelled' && s.status !== 'cancelling' && <p className="byk-hint">Décision « Résilier » notée : la résiliation se fait chez le fournisseur{s.manageUrl ? ' (lien de gestion ci-dessus)' : ''}, puis change le statut de l'abonnement.</p>}
              </div>
            ) : <p className="byk-muted">Pas encore évaluée. Une note sur 5, un commentaire et une décision facultative (conserver, réévaluer, résilier) aident à garder seulement les abonnements utiles.</p>}
            {s.evaluations.length > 1 && (
              <details className="byk-details"><summary className="byk-hand byk-sheet__title">Évaluations précédentes ({s.evaluations.length - 1})</summary>
                <ul className="byk-plain">{[...s.evaluations].sort((a, b) => b.date.localeCompare(a.date)).slice(1).map((e) => (
                  <li key={e.id} className="byk-history__row"><span className="byk-grow">{longDay(e.date)} · {e.score}/5{e.decision ? ` · ${DECISION_LABEL[e.decision]}` : ''}{e.comment ? ` · ${e.comment}` : ''}</span>
                    <IconButton icon="trash" label={`Supprimer l'évaluation du ${e.date}`} onClick={() => void R.deleteEvaluation(r.id, e.id)} /></li>
                ))}</ul>
              </details>
            )}
          </section>
        )}

        <section className="byk-sheet" aria-labelledby="r-tasks">
          <div className="byk-sheet__head">
            <h2 id="r-tasks" className="byk-hand byk-sheet__title">Tâches liées{linked.length ? ` (${linked.length})` : ''}</h2>
            <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setDlg('link')}><Icon name="link" size={18} />Associer une tâche</button>
          </div>
          {!linked.length && <p className="byk-muted">Aucune tâche liée.</p>}
          <ul className="byk-tasks">{openTasks.map((t) => (
            <TaskRow key={t.id} task={t} ctx={{ today, onOpen: (id) => open(id), notesCount: noteCount.get(t.id), listName: listName.get(t.listId), inMyDay: myDayIds.has(t.id), menu: rowMenu(t) }} />
          ))}</ul>
          {closed.length > 0 && (
            <>
              <button type="button" className="byk-link" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>{showDone ? 'Masquer' : 'Afficher'} les tâches terminées ou annulées ({closed.length})</button>
              {showDone && <ul className="byk-tasks">{closed.map((t) => <TaskRow key={t.id} task={t} ctx={{ today, onOpen: (id) => open(id), listName: listName.get(t.listId), menu: rowMenu(t) }} />)}</ul>}
            </>
          )}
          <form className="byk-rnew" onSubmit={(e) => void addTask(e)}>
            <label className="byk-field"><span className="byk-field__label">Dans la liste</span>
              <select className="byk-input" value={listId} onChange={(e) => { setListId(e.target.value); sessionStorage.setItem('byk-res-list', e.target.value); }}>
                <option value="">Tâches (par défaut)</option>
                {liveLists.filter((l) => !l.system).map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
              </select></label>
            <div className="byk-quickadd byk-grow">
              <span className="byk-quickadd__plus" aria-hidden><Icon name="plus" size={22} /></span>
              <input className="byk-quickadd__input" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder={`Nouvelle action avec ${r.name}`} aria-label={`Nouvelle tâche liée à ${r.name}`} maxLength={300} enterKeyHint="done" />
              {newTitle.trim() && <button type="submit" className="byk-btn byk-btn--accent byk-quickadd__go">Ajouter</button>}
            </div>
          </form>
        </section>

        <section className="byk-sheet" aria-labelledby="r-goals">
          <h2 id="r-goals" className="byk-hand byk-sheet__title">Objectifs concernés{concerned.length ? ` (${concerned.length})` : ''}</h2>
          {!concerned.length && <p className="byk-muted">Aucun objectif : associe-en un, ou relie la ressource à une tâche d'une liste rattachée à un objectif.</p>}
          <ul className="byk-plain">{concerned.map(({ goal, direct }) => (
            <li key={goal.id} className="byk-history__row">
              <button type="button" className="byk-result" onClick={() => nav(`/objectifs/${goal.id}`)}>
                <Icon name="target" size={18} />
                <span className="byk-result__body"><span className="byk-result__title">{goal.title}</span><span className="byk-result__origin">{direct ? 'Associé directement' : 'Par une tâche liée'}</span></span>
              </button>
              {direct && <IconButton icon="close" label={`Retirer l'objectif « ${goal.title} »`} onClick={() => void R.unlinkGoal(r.id, goal.id)} />}
            </li>
          ))}</ul>
          {linkableGoals.length > 0 && (
            <select className="byk-input" aria-label="Associer un objectif" value="" onChange={(e) => e.target.value && void R.linkGoal(r.id, e.target.value).then(() => toast('Objectif associé.'))}>
              <option value="">Associer un objectif…</option>
              {linkableGoals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
          )}
        </section>

        <ProjectRefs kind="resource" id={r.id} title="Projets qui l’utilisent" hint="Aucun projet ne l’utilise pour l’instant." />

        <details className="byk-sheet byk-details">
          <summary className="byk-hand byk-sheet__title">Prompts pour cet outil</summary>
          <p className="byk-muted">La préparation de prompts adaptés (optimiser l'usage, comparer des abonnements, évaluer leur pertinence, préparer une procédure) arrive avec la phase 6. Rien ne sera transmis automatiquement.</p>
        </details>
      </div>

      {dlg === 'edit' && <ResourceDialog resource={r} onClose={() => setDlg(null)} />}
      {dlg === 'renew' && s && <RenewDialog r={r} onClose={() => setDlg(null)} />}
      {dlg === 'eval' && <EvalDialog r={r} onClose={() => setDlg(null)} />}
      {dlg === 'link' && <LinkTaskDialog r={r} tasks={tasks} listName={listName} onClose={() => setDlg(null)} />}
      {dlg === 'delete' && (
        <Dialog title={`Supprimer « ${r.name} » ?`} onClose={() => setDlg(null)} footer={<>
          <button type="button" className="byk-btn" onClick={() => setDlg(null)}>Annuler</button>
          <button type="button" className="byk-btn byk-btn--danger" onClick={() => { setDlg(null); void R.deleteResource(r.id).then(() => { nav('/ressources/materielles'); toast(`« ${r.name} » supprimée. Ses tâches sont conservées.`); }); }}>Supprimer la ressource</button>
        </>}>
          <p>La fiche{s ? ', son historique de prélèvements et ses évaluations' : ''} {r.logoId ? 'et son logo ' : ''}seront supprimés.</p>
          <p><strong>{r.taskIds.length ? `Les ${r.taskIds.length} tâche${r.taskIds.length > 1 ? 's' : ''} associée${r.taskIds.length > 1 ? 's' : ''} sont conservées` : 'Aucune tâche n’est supprimée'}</strong>, ainsi que les objectifs. Pour la garder sans l'afficher, archive-la plutôt.</p>
        </Dialog>
      )}
    </div>
  );
}
