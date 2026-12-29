import { useState } from 'react';
import { useNavigate, type NavigateFunction } from 'react-router-dom';
import * as A from '../data/actions';
import { useGroups, useTasks } from '../data/hooks';
import type { ListGroup, TaskList } from '../data/types';
import { Dialog, Icon, toast, type MenuItem } from './primitives';
import { viewPath } from './nav';
import { useGoals } from '../data/useGoals';
import { setListGoal } from '../data/goals';
import { db } from '../data/db';
import { projectFromList, useProjects } from '../data/projects';

export type ListDialog = null
  | { kind: 'edit-list'; list: TaskList }
  | { kind: 'delete-list'; list: TaskList }
  | { kind: 'new-list'; groupId: string | null }
  | { kind: 'new-group' }
  | { kind: 'edit-group'; group: ListGroup }
  | { kind: 'delete-group'; group: ListGroup };

export const COLOR_LABEL: Record<string, string> = { '': 'Aucune', lavande: 'Lavande', sauge: 'Sauge', lin: 'Lin', ciel: 'Ciel', rose: 'Rose poudré', graphite: 'Graphite' };

export function listMenu(l: TaskList, setDialog: (d: ListDialog) => void, nav: NavigateFunction): MenuItem[] {
  return [
    { label: 'Renommer et personnaliser…', icon: 'edit', onSelect: () => setDialog({ kind: 'edit-list', list: l }) },
    { label: 'Transformer en projet', icon: 'project', onSelect: async () => {
      try {
        const known = (await db.projects.toArray()).find((p) => p.listId === l.id);
        const p = known ?? await projectFromList(l.id);
        toast(known ? 'Cette liste est déjà celle d’un projet.' : `Projet « ${p.title} » créé. Les tâches restent dans leur liste.`); nav(`/projets/${p.id}`);
      } catch (e) { toast((e as Error).message); }
    } },
    { label: 'Dupliquer la liste', icon: 'copy', onSelect: async () => { const c = await A.duplicateList(l.id); if (c) { toast('Liste dupliquée : les tâches à faire ont été copiées (nouvelles tâches).'); nav(viewPath.list(c.id)); } } },
    { label: l.archived ? 'Désarchiver' : 'Archiver', icon: 'archive', onSelect: () => { void A.updateList(l.id, { archived: !l.archived }); toast(l.archived ? 'Liste restaurée.' : 'Liste archivée. Ses tâches restent consultables.'); } },
    { label: 'Supprimer la liste…', icon: 'trash', danger: true, onSelect: () => setDialog({ kind: 'delete-list', list: l }) },
  ];
}

export function ListDialogs({ dialog, setDialog, onCreated }: { dialog: ListDialog; setDialog: (d: ListDialog) => void; onCreated?: (l: TaskList) => void }) {
  if (!dialog) return null;
  const close = () => setDialog(null);
  switch (dialog.kind) {
    case 'new-list': return <EditList onClose={close} groupId={dialog.groupId} onCreated={onCreated} />;
    case 'edit-list': return <EditList onClose={close} list={dialog.list} />;
    case 'delete-list': return <DeleteList onClose={close} list={dialog.list} />;
    case 'new-group': return <EditGroup onClose={close} />;
    case 'edit-group': return <EditGroup onClose={close} group={dialog.group} />;
    case 'delete-group': return (
      <Dialog title="Supprimer le groupe" onClose={close} footer={<>
        <button type="button" className="byk-btn" onClick={close}>Annuler</button>
        <button type="button" className="byk-btn byk-btn--danger" onClick={() => { void A.deleteGroup(dialog.group.id); close(); }}>Supprimer le groupe</button>
      </>}>
        <p>Le groupe « {dialog.group.title} » sera supprimé. <strong>Ses listes sont conservées</strong> et deviennent indépendantes.</p>
      </Dialog>
    );
  }
}

const ICONS = A.LIST_ICONS;
const COLORS = A.LIST_COLORS;

function EditList({ list, groupId, onClose, onCreated }: { list?: TaskList; groupId?: string | null; onClose: () => void; onCreated?: (l: TaskList) => void }) {
  const groups = useGroups().filter((g) => !g.archived);
  const [title, setTitle] = useState(list?.title ?? '');
  const [description, setDescription] = useState(list?.description ?? '');
  const [icon, setIcon] = useState(list?.icon ?? '');
  const [color, setColor] = useState(list?.color ?? 'lavande');
  const [group, setGroup] = useState<string>(list?.groupId ?? groupId ?? '');
  const goals = useGoals().filter((g) => g.state !== 'archived' || g.id === list?.goalId);
  const [goal, setGoal] = useState<string>(list?.goalId ?? '');
  const save = async () => {
    const patch = { title: title.trim() || 'Liste sans titre', description, icon, color, groupId: group || null };
    let id = list?.id;
    if (list) await A.updateList(list.id, patch);
    else { const l = await A.createList(patch.title, patch.groupId); await A.updateList(l.id, patch); id = l.id; onCreated?.({ ...l, ...patch }); }
    if (id && (goal || null) !== (list?.goalId ?? null)) {
      const r = await setListGoal(id, goal || null);
      const to = goals.find((g) => g.id === goal);
      toast(to ? `Liste associée à l'objectif « ${to.title} »${r.previous ? ` (retirée de « ${r.previous.title} »)` : ''}. Ses tâches comptent dans sa progression.` : "Liste retirée de l'objectif. Ses tâches sont conservées.");
    }
    onClose();
  };
  return (
    <Dialog title={list ? 'Liste' : 'Nouvelle liste'} onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={() => void save()}>{list ? 'Enregistrer' : 'Créer la liste'}</button>
    </>}>
      <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label className="byk-field"><span className="byk-field__label">Titre</span><input className="byk-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex. Formation au trading" maxLength={80} /></label>
        <label className="byk-field"><span className="byk-field__label">Description (facultative)</span><textarea className="byk-input" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        <fieldset className="byk-field"><legend className="byk-field__label">Icône</legend>
          <div className="byk-choices">{ICONS.map((i) => (
            <button key={i || 'none'} type="button" className={`byk-choice ${icon === i ? 'is-on' : ''}`} aria-pressed={icon === i} aria-label={i ? `Icône ${i}` : 'Sans icône'} onClick={() => setIcon(i)}>{i || '—'}</button>
          ))}</div>
        </fieldset>
        <fieldset className="byk-field"><legend className="byk-field__label">Couleur d'onglet</legend>
          <div className="byk-choices">{COLORS.map((c) => (
            <button key={c || 'none'} type="button" className={`byk-choice byk-swatch byk-accent--${c || 'none'} ${color === c ? 'is-on' : ''}`} aria-pressed={color === c} aria-label={COLOR_LABEL[c]} title={COLOR_LABEL[c]} onClick={() => setColor(c)} />
          ))}</div>
        </fieldset>
        <label className="byk-field"><span className="byk-field__label">Groupe</span>
          <select className="byk-input" value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">Aucun groupe</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select></label>
        {!list?.system && (
          <label className="byk-field"><span className="byk-field__label">Objectif (un seul par liste)</span>
            <select className="byk-input" value={goal} onChange={(e) => setGoal(e.target.value)}>
              <option value="">Aucun objectif (liste indépendante)</option>
              {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select></label>
        )}
      </form>
    </Dialog>
  );
}

function DeleteList({ list, onClose }: { list: TaskList; onClose: () => void }) {
  const count = useTasks().filter((t) => t.listId === list.id && !t.deletedAt).length;
  const project = useProjects().find((p) => p.listId === list.id);
  const nav = useNavigate();
  return (
    <Dialog title="Supprimer la liste" onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--danger" onClick={() => { void A.deleteList(list.id); onClose(); nav('/', { replace: true }); }}>Supprimer</button>
    </>}>
      <p>La liste « {list.title} » sera supprimée.</p>
      <p>{count ? <>Ses <strong>{count} tâche{count > 1 ? 's' : ''}</strong> iront dans la corbeille : tu pourras les restaurer (elles rejoindront la liste Tâches).</> : 'Elle ne contient aucune tâche.'}</p>
      {project && <p className="byk-hint--warn"><Icon name="warning" size={18} />C'est la liste du projet « {project.title} » : le projet reste, mais sans tâches.</p>}
      <p className="byk-hint">Pour la mettre de côté sans rien supprimer, préfère « Archiver ».</p>
    </Dialog>
  );
}

function EditGroup({ group, onClose }: { group?: ListGroup; onClose: () => void }) {
  const [title, setTitle] = useState(group?.title ?? '');
  const save = async () => { if (group) await A.updateGroup(group.id, { title: title.trim() || group.title }); else await A.createGroup(title); onClose(); };
  return (
    <Dialog title={group ? 'Renommer le groupe' : 'Nouveau groupe'} onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={() => void save()}>{group ? 'Enregistrer' : 'Créer le groupe'}</button>
    </>}>
      <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label className="byk-field"><span className="byk-field__label">Nom du groupe</span><input className="byk-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex. Développement intellectuel" maxLength={60} /></label>
      </form>
    </Dialog>
  );
}
