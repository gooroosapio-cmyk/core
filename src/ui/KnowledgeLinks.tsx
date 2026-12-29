import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as K from '../data/atlas';
import { useLists, useTasks } from '../data/hooks';
import { useJournals } from '../data/journals';
import type { KLink, KLinkKind, Knowledge } from '../data/types';
import { useGoals } from '../data/useGoals';
import { useProjects } from '../data/projects';
import { useResources } from '../data/useResources';
import { Icon, IconButton, type IconName } from './primitives';
import { viewPath } from './nav';

export type LinkTarget = KLinkKind | 'task';
const KINDS: { kind: LinkTarget; label: string; icon: IconName }[] = [
  { kind: 'task', label: 'Tâche', icon: 'check' }, { kind: 'list', label: 'Liste', icon: 'list' }, { kind: 'goal', label: 'Objectif', icon: 'target' },
  { kind: 'resource', label: 'Ressource', icon: 'box' }, { kind: 'journal', label: 'Journal', icon: 'journal' }, { kind: 'project', label: 'Projet', icon: 'project' },
];
export const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.kind, k.label])) as Record<LinkTarget, string>;
const KIND_ICON = Object.fromEntries(KINDS.map((k) => [k.kind, k.icon])) as Record<LinkTarget, IconName>;

/** Éléments rattachables, par type : identifiant et libellé. */
export function useLinkables(): Record<LinkTarget, { id: string; label: string }[]> {
  const tasks = useTasks(), lists = useLists(), goals = useGoals(), resources = useResources(), journals = useJournals(), projects = useProjects();
  const by = <T,>(xs: T[], id: (x: T) => string, label: (x: T) => string) => xs.map((x) => ({ id: id(x), label: label(x) })).sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  return {
    task: by(tasks.filter((t) => !t.deletedAt && !K.isReviewTask(t)), (t) => t.id, (t) => t.title),
    list: by(lists.filter((l) => !l.archived), (l) => l.id, (l) => `${l.icon ? l.icon + ' ' : ''}${l.title}`),
    goal: by(goals.filter((g) => g.state !== 'archived'), (g) => g.id, (g) => g.title),
    resource: by(resources.filter((r) => !r.archived), (r) => r.id, (r) => r.name),
    journal: by(journals.filter((j) => !j.archived), (j) => j.id, (j) => j.title),
    project: by(projects.filter((p) => !p.archived), (p) => p.id, (p) => p.title),
  };
}

/** Choix d'un type puis d'un élément à rattacher. */
export function LinkPicker({ onPick, exclude = [] }: { onPick: (kind: LinkTarget, id: string) => void; exclude?: string[] }) {
  const all = useLinkables();
  const [kind, setKind] = useState<LinkTarget>('list');
  const options = all[kind].filter((o) => !exclude.includes(`${kind}:${o.id}`));
  return (
    <div className="byk-row byk-linkpick">
      <select className="byk-input" aria-label="Type d'élément" value={kind} onChange={(e) => setKind(e.target.value as LinkTarget)}>
        {KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
      </select>
      <select className="byk-input byk-grow" aria-label={`${KIND_LABEL[kind]} à rattacher`} value="" onChange={(e) => e.target.value && onPick(kind, e.target.value)}>
        <option value="">{options.length ? `Choisir ${KIND_LABEL[kind].toLowerCase() === 'tâche' ? 'une tâche' : KIND_LABEL[kind].toLowerCase()}…` : 'Aucun élément disponible'}</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </div>
  );
}

/** Rattachements d'une fiche (hors tâches, gérées dans « Origine et tâches associées »). */
export function KnowledgeLinks({ k }: { k: Knowledge }) {
  const nav = useNavigate();
  const all = useLinkables();
  const links = k.links ?? [];
  const label = (l: KLink) => all[l.kind].find((o) => o.id === l.id)?.label;
  const path = (l: KLink) => (l.kind === 'list' ? viewPath.list(l.id) : l.kind === 'goal' ? `/objectifs/${l.id}` : l.kind === 'resource' ? `/ressources/${l.id}` : l.kind === 'project' ? `/projets/${l.id}` : `/journaux/${l.id}`);
  return (
    <section className="byk-sheet" aria-labelledby="klinks-title">
      <h2 id="klinks-title" className="byk-hand byk-sheet__title">Rattachée à</h2>
      {links.length > 0 && (
        <ul className="byk-plain byk-klinks">{links.map((l) => (
          <li key={`${l.kind}:${l.id}`} className="byk-kline">
            <Icon name={KIND_ICON[l.kind]} size={18} /><span className="byk-muted">{KIND_LABEL[l.kind]} :</span>
            {label(l) ? <button type="button" className="byk-link" onClick={() => nav(path(l))}>{label(l)}</button> : <span className="byk-muted">élément supprimé</span>}
            <IconButton icon="close" size={16} label={`Détacher ${label(l) ?? 'cet élément'}`} onClick={() => void K.removeKLink(k.id, l)} />
          </li>
        ))}</ul>
      )}
      <LinkPicker exclude={[...links.map((l) => `${l.kind}:${l.id}`), ...k.taskIds.map((t) => `task:${t}`)]}
        onPick={(kind, id) => void (kind === 'task' ? K.linkTask(k.id, id) : K.addKLink(k.id, { kind, id }))} />
    </section>
  );
}
