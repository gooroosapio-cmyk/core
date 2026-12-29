import { useLiveQuery } from 'dexie-react-hooks';
import { BASE_DOMAINS } from '../domain/projects';
import { sensitiveCheck } from '../domain/finance';
import { safeUrl, secretCheck } from '../domain/resources';
import { createList, deleteList, getSettings, LIST_COLORS, updateSettings } from './actions';
import { db, nowIso, uid } from './db';
import { attachList } from './goals';
import { useSharedItem, useSharedList } from './live';
import { saving } from './save';
import { SYSTEM_LIST_ID, type Attachment, type Person, type Project, type ProjectDomain, type ProjectPerson, type ProjectResource, type ProjectStatus } from './types';

/** 3.18 : projets. Un projet relie les autres modules par leurs identifiants ; il n'en copie jamais le contenu. */

const query = () => db.projects.orderBy('order').toArray();
export const useProjects = () => useSharedList('projects', query);
export const useProject = (id: string | undefined) => useSharedItem('projects', query, id);
export const usePeople = () => useSharedList('people', () => db.people.toArray());
export const useProjectFiles = (id: string) => useLiveQuery(() => db.files.where('projectId').equals(id).toArray(), [id]) ?? [];

const MAX_FILE = 20 * 1024 * 1024;

/** Ni mot de passe, ni code, ni clé, ni numéro de carte ou de compte complet. */
function guard(...texts: (string | null | undefined)[]) {
  for (const t of texts) {
    const hit = t ? sensitiveCheck(t) ?? secretCheck(t) : null;
    if (hit) throw new Error(`Ce champ semble contenir ${hit}. À garder dans un gestionnaire de mots de passe, jamais ici.`);
  }
}

export const newDomains = (): ProjectDomain[] => BASE_DOMAINS.map((d) => ({ id: d.id, label: d.label, hidden: false, state: 'todo', note: '', links: [] }));

export type ProjectDraft = Partial<Omit<Project, 'id' | 'createdAt' | 'updatedAt'>> & { title: string };
export function blankProject(d: ProjectDraft): Project {
  const now = nowIso();
  return {
    id: uid(), icon: '', tone: 'lavande', status: 'active', archived: false, purpose: '', outcome: '', risks: '', start: null, deadline: null,
    listId: null, nextTaskId: null, resources: [], people: [], domains: newDomains(), budget: [], journalIds: [], habitIds: [], vaultIds: [],
    reviewedAt: null, doneAt: null, order: Date.now(), ...d, title: d.title.trim(), createdAt: now, updatedAt: now,
  };
}

/** Crée un projet et sa liste de tâches (ou reprend une liste existante, dont les tâches ne bougent pas). */
export const createProject = (d: ProjectDraft, goalId: string | null = null) => saving(async () => {
  if (!d.title.trim()) throw new Error('Donne un nom au projet.');
  guard(d.title, d.purpose, d.outcome);
  return db.transaction('rw', [db.projects, db.lists, db.goals], async () => {
    const p = blankProject(d);
    if (!p.listId) {
      const l = await createList(p.title);
      await db.lists.update(l.id, { icon: p.icon, color: (LIST_COLORS as readonly string[]).includes(p.tone) ? p.tone : 'lavande' });
      p.listId = l.id;
    }
    if (goalId) await attachList(goalId, p.listId);
    await db.projects.add(p);
    return p;
  });
});

/** Une liste devient un projet : même nom, même icône, mêmes tâches. Rien n'est déplacé ni copié. */
export const projectFromList = (listId: string, status: ProjectStatus = 'active') => saving(async () => {
  if (listId === SYSTEM_LIST_ID) throw new Error('La liste Tâches reste indépendante.');
  const [l, used] = await Promise.all([db.lists.get(listId), db.projects.filter((p) => p.listId === listId).first()]);
  if (!l) throw new Error('Liste introuvable.');
  if (used) return used;
  return createProject({ title: l.title, icon: l.icon, tone: l.color || 'lavande', purpose: l.description, listId, status });
});

/** Mémorise qu'une liste reste une simple liste. */
export async function skipList(listId: string) {
  const s = await getSettings();
  await updateSettings({ projectSkip: [...new Set([...(s.projectSkip ?? []), listId])] });
}

/** Modification atomique à partir de l'état enregistré (deux gestes rapides ne s'écrasent pas). */
export const editProject = (id: string, fn: (p: Project) => Partial<Project>) => saving(() => db.transaction('rw', db.projects, async () => {
  const p = await db.projects.get(id);
  if (!p) throw new Error('Projet introuvable.');
  const patch = fn(p);
  guard(patch.title, patch.purpose, patch.outcome, patch.risks);
  await db.projects.update(id, { ...patch, updatedAt: nowIso() });
}));
export const updateProject = (id: string, patch: Partial<Project>) => editProject(id, () => patch);

/** Nom, icône et couleur : la liste de tâches suit tant qu'elle porte le même nom que le projet. */
export const restyleProject = (id: string, patch: Partial<Pick<Project, 'title' | 'icon' | 'tone'>>) => saving(async () => {
  const p = await db.projects.get(id);
  if (!p) return;
  const title = patch.title?.trim() || p.title;
  await updateProject(id, { ...patch, title });
  const l = p.listId ? await db.lists.get(p.listId) : undefined;
  if (l && l.title === p.title) await db.lists.update(l.id, { title, ...(patch.icon !== undefined ? { icon: patch.icon } : {}), ...(patch.tone !== undefined ? { color: patch.tone } : {}), updatedAt: nowIso() });
});

export const setProjectStatus = (id: string, status: ProjectStatus, today: string) => editProject(id, (p) => ({ status, doneAt: status === 'done' ? p.doneAt ?? today : null }));

/** Archiver range aussi sa liste ; restaurer la ramène. Rien n'est supprimé. */
export const archiveProject = (id: string, archived: boolean) => saving(async () => {
  const p = await db.projects.get(id);
  if (!p) return;
  await updateProject(id, { archived });
  if (p.listId && (await db.lists.get(p.listId))) await db.lists.update(p.listId, { archived, updatedAt: nowIso() });
});

/** Nouvelle liste quand la précédente a été supprimée. */
export const giveList = (id: string) => saving(async () => {
  const p = await db.projects.get(id);
  if (!p) return;
  const l = await createList(p.title);
  await updateProject(id, { listId: l.id });
});

/**
 * Supprime un projet. Ressources, savoirs, journaux, habitudes, documents du Coffre, personnes et dépenses restent : seul leur lien disparaît.
 * Les fichiers déposés dans ses domaines sont effacés (l'interface le fait accepter). `tasks` : garder la liste ou l'envoyer à la corbeille.
 */
export const deleteProject = (id: string, tasks: 'keep' | 'trash') => saving(async () => {
  const p = await db.projects.get(id);
  if (!p) return;
  const now = nowIso();
  await db.transaction('rw', [db.projects, db.files, db.knowledge, db.finMoves], async () => {
    await db.files.where('projectId').equals(id).delete();
    await db.knowledge.filter((k) => !!k.links?.some((l) => l.kind === 'project' && l.id === id)).modify((k) => { k.links = k.links!.filter((l) => !(l.kind === 'project' && l.id === id)); k.updatedAt = now; });
    await db.finMoves.filter((m) => m.projectId === id).modify((m) => { m.projectId = null; m.updatedAt = now; });
    await db.projects.delete(id);
  });
  if (tasks === 'trash' && p.listId && (await db.lists.get(p.listId))) await deleteList(p.listId);
});

// ---------- Liens ----------

export const addProjectResource = (id: string, resourceId: string) => editProject(id, (p) => ({ resources: p.resources.some((r) => r.id === resourceId) ? p.resources : [...p.resources, { id: resourceId, share: null }] }));
export const removeProjectResource = (id: string, resourceId: string) => editProject(id, (p) => ({ resources: p.resources.filter((r) => r.id !== resourceId) }));
export const setShare = (id: string, resourceId: string, share: ProjectResource['share']) => {
  if (share !== null && !(share >= 0 && share <= 100)) return Promise.reject(new Error('La part va de 0 à 100 %.'));
  return editProject(id, (p) => ({ resources: p.resources.map((r) => (r.id === resourceId ? { ...r, share } : r)) }));
};

export type LinkField = 'journalIds' | 'habitIds' | 'vaultIds';
export const linkItem = (id: string, field: LinkField, itemId: string) => editProject(id, (p) => ({ [field]: [...new Set([...p[field], itemId])] }));
export const unlinkItem = (id: string, field: LinkField, itemId: string) => editProject(id, (p) => ({ [field]: p[field].filter((x) => x !== itemId) }));

/** Montant prévu dans une devise ; null le retire. */
export const setBudget = (id: string, currency: string, amount: number | null) => {
  if (amount !== null && !(Number.isFinite(amount) && amount >= 0)) return Promise.reject(new Error('Montant invalide.'));
  return editProject(id, (p) => ({ budget: [...p.budget.filter((b) => b.currency !== currency), ...(amount === null ? [] : [{ currency, amount: Math.round(amount * 100) / 100 }])] }));
};

// ---------- Domaines ----------

export const editDomain = (id: string, domainId: string, fn: (d: ProjectDomain) => Partial<ProjectDomain>) => editProject(id, (p) => ({
  domains: p.domains.map((d) => { if (d.id !== domainId) return d; const patch = fn(d); guard(patch.note, patch.label); return { ...d, ...patch }; }),
}));
export const addDomain = (id: string, label: string) => {
  if (!label.trim()) return Promise.reject(new Error('Donne un nom au domaine.'));
  return editProject(id, (p) => ({ domains: [...p.domains, { id: uid(), label: label.trim(), hidden: false, state: 'todo', note: '', links: [] }] }));
};
export const addDomainLink = (id: string, domainId: string, title: string, rawUrl: string) => {
  const url = safeUrl(rawUrl);
  if (!url) return Promise.reject(new Error('Adresse web invalide (http ou https).'));
  try { guard(title); } catch (e) { return Promise.reject(e as Error); }
  return editDomain(id, domainId, (d) => ({ links: [...d.links, { id: uid(), title: title.trim() || new URL(url).hostname, url }] }));
};
export const addDomainFile = (projectId: string, domainId: string, file: File) => saving(async () => {
  if (file.size > MAX_FILE) throw new Error(`« ${file.name} » dépasse 20 Mo. Dépose-le sur Drive et ajoute son lien.`);
  const a: Attachment = { id: uid(), noteId: '', taskId: '', projectId, domainId, name: file.name || 'fichier', type: file.type || 'application/octet-stream', size: file.size, blob: file, createdAt: nowIso() };
  await db.files.add(a);
  return a;
});

// ---------- Personnes ----------

export const createPerson = (d: Pick<Person, 'name'> & Partial<Person>) => saving(async () => {
  if (!d.name.trim()) throw new Error('Donne un nom à la personne.');
  guard(d.name, d.note);
  const now = nowIso();
  const p: Person = { contact: '', note: '', ...d, name: d.name.trim(), id: uid(), createdAt: now, updatedAt: now };
  await db.people.add(p);
  return p;
});
export const updatePerson = (id: string, patch: Partial<Person>) => saving(async () => {
  if (patch.name !== undefined && !patch.name.trim()) throw new Error('Donne un nom à la personne.');
  guard(patch.name, patch.note);
  await db.people.update(id, { ...patch, updatedAt: nowIso() });
});
/** Retire la personne du carnet et de ses projets. */
export const deletePerson = (id: string) => saving(() => db.transaction('rw', db.people, db.projects, async () => {
  await db.projects.filter((p) => p.people.some((x) => x.personId === id)).modify((p) => { p.people = p.people.filter((x) => x.personId !== id); p.updatedAt = nowIso(); });
  await db.people.delete(id);
}));
/** Ajoute ou modifie le rôle d'une personne dans un projet. */
export const setRole = (id: string, x: ProjectPerson) => editProject(id, (p) => { guard(x.role, x.expects); return { people: p.people.some((y) => y.personId === x.personId) ? p.people.map((y) => (y.personId === x.personId ? x : y)) : [...p.people, x] }; });
export const removeRole = (id: string, personId: string) => editProject(id, (p) => ({ people: p.people.filter((x) => x.personId !== personId) }));
