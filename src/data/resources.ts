import { db, nowIso, uid } from './db';
import { saving } from './save';
import { getSettings, putDay, updateSettings } from './actions';
import { parseTags } from '../domain/views';
import { addPeriod, findSecret, KIND_LABEL, secretCheck } from '../domain/resources';
import { SYSTEM_LIST_ID, type Attachment, type Resource, type SubEvaluation, type SubPayment, type Subscription, type Task } from './types';

export type ResourceDraft = Partial<Omit<Resource, 'id' | 'createdAt' | 'updatedAt' | 'sub'>> & { name: string; sub?: Partial<Subscription> | null };

export function blankSub(d: Partial<Subscription> = {}): Subscription {
  return {
    plan: '', price: null, currency: 'XOF', frequency: 'monthly', every: 1, unit: 'month', startDate: null, nextRenewal: null,
    autoRenew: true, status: 'active', reminderDate: null, manageUrl: '', evaluations: [], payments: [], renewalTaskId: null, ...d,
  };
}

/** Refuse toute donnée qui ressemble à un secret (mot de passe, phrase de récupération, code MFA, clé API). */
function guard(r: Partial<Omit<Resource, 'sub'>> & { sub?: Partial<Subscription> | null }) {
  const hit = findSecret({ ...r, plan: r.sub?.plan, manageUrl: r.sub?.manageUrl });
  if (hit) throw new Error(`Ce champ semble contenir ${hit.reason}. Les fiches ressources ne stockent jamais de mots de passe, phrases de récupération, codes MFA ou clés API : utilise un gestionnaire de mots de passe dédié.`);
}

export function blankResource(d: ResourceDraft): Resource {
  const now = nowIso();
  const kind = d.kind ?? 'tool';
  return {
    id: uid(), kind, logoId: null, icon: '', category: '', description: '', utility: '', website: '', appUrl: '', accountId: '', email: '',
    status: 'active', comment: '', taskIds: [], goalIds: [], archived: false, archivedAt: null, order: Date.now(),
    ...d, name: d.name.trim() || `${KIND_LABEL[kind]} sans nom`,
    sub: kind === 'subscription' ? blankSub(d.sub ?? {}) : null,
    createdAt: now, updatedAt: now,
  } as Resource;
}

export const createResource = (d: ResourceDraft) => saving(async () => {
  guard(d);
  const r = blankResource(d);
  await db.resources.add(r);
  return r;
});

/** Modification atomique à partir de l'état enregistré. */
export const editResource = (id: string, fn: (r: Resource) => Partial<Resource>) => saving(async () => {
  return db.transaction('rw', db.resources, async () => {
    const r = await db.resources.get(id);
    if (!r) throw new Error('Ressource introuvable.');
    const patch = fn(r);
    guard({ ...patch });
    const next: Resource = { ...r, ...patch, updatedAt: nowIso() };
    if (next.kind === 'subscription' && !next.sub) next.sub = blankSub();
    await db.resources.put(next);
    return next;
  });
});
export const updateResource = (id: string, patch: Partial<Resource>) => editResource(id, () => patch);
export const editSub = (id: string, fn: (s: Subscription) => Partial<Subscription>) =>
  editResource(id, (r) => { const s = r.sub ?? blankSub(); return { sub: { ...s, ...fn(s) } }; });

export const archiveResource = (id: string, archived: boolean) => updateResource(id, { archived, archivedAt: archived ? nowIso() : null });

/** Suppression : la fiche et son logo. Les tâches et objectifs associés ne sont jamais supprimés. */
export const deleteResource = (id: string) => saving(async () => {
  await db.transaction('rw', db.resources, db.files, async () => {
    const r = await db.resources.get(id);
    if (r?.logoId) await db.files.delete(r.logoId);
    await db.resources.delete(id);
  });
});

// ---------- Associations ----------

export const linkTask = (rid: string, taskId: string) => editResource(rid, (r) => ({ taskIds: [...new Set([...r.taskIds, taskId])] }));
export const unlinkTask = (rid: string, taskId: string) => editResource(rid, (r) => ({ taskIds: r.taskIds.filter((t) => t !== taskId) }));
export const linkGoal = (rid: string, goalId: string) => editResource(rid, (r) => ({ goalIds: [...new Set([...r.goalIds, goalId])] }));
export const unlinkGoal = (rid: string, goalId: string) => editResource(rid, (r) => ({ goalIds: r.goalIds.filter((g) => g !== goalId) }));

/** Action créée depuis une ressource : une vraie tâche, dans une liste réelle (Tâches par défaut), liée à la ressource. */
export const createLinkedTask = (rid: string, raw: string, opts: { listId?: string | null; dueDate?: string | null; myDay?: string | null } = {}) => saving(async () => {
  const { title, tags } = parseTags(raw);
  if (!title) throw new Error('Le titre est vide.');
  return db.transaction('rw', [db.tasks, db.resources, db.days, db.lists], async () => {
    const r = await db.resources.get(rid);
    if (!r) throw new Error('Ressource introuvable.');
    const list = opts.listId ? await db.lists.get(opts.listId) : null;
    const now = nowIso();
    const t: Task = {
      id: uid(), title, listId: list && !list.archived ? list.id : SYSTEM_LIST_ID, description: '', status: 'todo', important: false,
      dueDate: opts.dueDate ?? null, reminderAt: null, reminderSeenAt: null, recurrence: null, seriesId: null, steps: [], tags,
      expected: '', result: '', order: Date.now(), createdAt: now, updatedAt: now, completedAt: null, postpones: [], deletedAt: null,
    };
    await db.tasks.add(t);
    await db.resources.update(rid, { taskIds: [...new Set([...r.taskIds, t.id])], updatedAt: now });
    if (opts.myDay) await putDay(opts.myDay, t.id);
    return t;
  });
});

// ---------- Logo ----------

export const setLogo = (rid: string, file: { name: string; type: string; size: number } & Blob) => saving(async () => {
  if (!file.type.startsWith('image/')) throw new Error(`« ${file.name} » n'est pas une image.`);
  if (file.size > 5 * 1024 * 1024) throw new Error('Le logo dépasse 5 Mo.');
  await db.transaction('rw', db.resources, db.files, async () => {
    const r = await db.resources.get(rid);
    if (!r) return;
    if (r.logoId) await db.files.delete(r.logoId);
    const a: Attachment = { id: uid(), noteId: '', taskId: '', resourceId: rid, name: file.name || 'logo', type: file.type, size: file.size, blob: file, createdAt: nowIso() };
    await db.files.add(a);
    await db.resources.update(rid, { logoId: a.id, updatedAt: nowIso() });
  });
});
export const removeLogo = (rid: string) => saving(async () => {
  await db.transaction('rw', db.resources, db.files, async () => {
    const r = await db.resources.get(rid);
    if (r?.logoId) await db.files.delete(r.logoId);
    await db.resources.update(rid, { logoId: null, updatedAt: nowIso() });
  });
});

// ---------- Abonnement : évaluation, renouvellement ----------

export const addEvaluation = (rid: string, e: Omit<SubEvaluation, 'id'>) => {
  if (e.score < 1 || e.score > 5) throw new Error('La note doit être comprise entre 1 et 5.');
  const reason = secretCheck(e.comment);
  if (reason) throw new Error(`Ce commentaire semble contenir ${reason}.`);
  return editSub(rid, (s) => ({ evaluations: [...s.evaluations, { ...e, id: uid() }] }));
};
export const deleteEvaluation = (rid: string, eid: string) => editSub(rid, (s) => ({ evaluations: s.evaluations.filter((x) => x.id !== eid) }));

export interface RenewalConfirm { date: string; amount: number | null; currency: string; note: string; completeTask: boolean }

/**
 * Renouvellement confirmé par l'utilisateur (l'application n'a aucun accès aux paiements) :
 * le prélèvement constaté est historisé et la prochaine date avance d'une période.
 */
export const confirmRenewal = (rid: string, c: RenewalConfirm) => saving(async () => {
  return db.transaction('rw', db.resources, db.tasks, async () => {
    const r = await db.resources.get(rid);
    if (!r?.sub) throw new Error('Abonnement introuvable.');
    const s = r.sub;
    const payments: SubPayment[] = c.amount !== null && c.amount > 0
      ? [...s.payments, { id: uid(), date: c.date, amount: c.amount, currency: c.currency, note: c.note.trim(), at: nowIso() }]
      : s.payments;
    const base = s.nextRenewal ?? c.date;
    let next = addPeriod(s, base);
    while (next <= c.date) next = addPeriod(s, next); // rattrapage si plusieurs périodes ont été manquées
    let reminderDate = s.reminderDate;
    if (reminderDate && s.nextRenewal) {
      const gap = Math.round((Date.parse(s.nextRenewal) - Date.parse(reminderDate)) / 86400000);
      const d = new Date(Date.parse(next) - gap * 86400000).toISOString().slice(0, 10);
      reminderDate = d;
    }
    let renewalTaskId = s.renewalTaskId;
    if (c.completeTask && renewalTaskId) {
      const t = await db.tasks.get(renewalTaskId);
      if (t && t.status === 'todo' && !t.deletedAt) await db.tasks.update(t.id, { status: 'done', completedAt: nowIso(), updatedAt: nowIso() });
      renewalTaskId = null;
    }
    const sub: Subscription = { ...s, payments, nextRenewal: next, reminderDate, status: s.status === 'trial' ? 'active' : s.status, renewalTaskId };
    await db.resources.update(rid, { sub, updatedAt: nowIso() });
    return sub;
  });
});

export const deletePayment = (rid: string, pid: string) => editSub(rid, (s) => ({ payments: s.payments.filter((p) => p.id !== pid) }));

/**
 * Tâche de renouvellement ou de réévaluation, liée à l'abonnement. Pas de doublon : si une tâche
 * générée est encore ouverte, elle est renvoyée telle quelle.
 */
export const createRenewalTask = (rid: string, kind: 'renew' | 'review', listId: string | null = null) => saving(async () => {
  return db.transaction('rw', [db.resources, db.tasks, db.lists], async () => {
    const r = await db.resources.get(rid);
    if (!r?.sub) throw new Error('Abonnement introuvable.');
    if (r.sub.renewalTaskId) {
      const ex = await db.tasks.get(r.sub.renewalTaskId);
      if (ex && ex.status === 'todo' && !ex.deletedAt) return { task: ex, existing: true };
    }
    const list = listId ? await db.lists.get(listId) : null;
    const now = nowIso();
    const due = r.sub.reminderDate ?? r.sub.nextRenewal ?? null;
    const t: Task = {
      id: uid(), title: kind === 'renew' ? `Renouveler ou résilier ${r.name}` : `Réévaluer l'abonnement ${r.name}`,
      listId: list && !list.archived ? list.id : SYSTEM_LIST_ID,
      description: r.sub.nextRenewal ? `Prochaine échéance de l'abonnement : ${r.sub.nextRenewal}. Le renouvellement réel se confirme dans la fiche ressource.` : '',
      status: 'todo', important: false, dueDate: due, reminderAt: null, reminderSeenAt: null, recurrence: null, seriesId: null, steps: [], tags: [],
      expected: kind === 'renew' ? 'Décision : conserver, réévaluer ou résilier' : 'Note d’utilité et décision', result: '', order: Date.now(),
      createdAt: now, updatedAt: now, completedAt: null, postpones: [], deletedAt: null,
    };
    await db.tasks.add(t);
    await db.resources.update(rid, { taskIds: [...new Set([...r.taskIds, t.id])], sub: { ...r.sub, renewalTaskId: t.id }, updatedAt: now });
    return { task: t, existing: false };
  });
});

// ---------- Catégories et taux ----------

export const addCategory = (name: string) => saving(async () => {
  const n = name.trim();
  if (!n) return;
  const s = await getSettings();
  if (!s.resourceCategories.some((c) => c.toLowerCase() === n.toLowerCase())) await updateSettings({ resourceCategories: [...s.resourceCategories, n] });
});
/** Renomme partout (paramètres et fiches). */
export const renameCategory = (from: string, to: string) => saving(async () => {
  const n = to.trim();
  if (!n || n === from) return;
  const s = await getSettings();
  await updateSettings({ resourceCategories: [...new Set(s.resourceCategories.map((c) => (c === from ? n : c)))] });
  await db.resources.where('category').equals(from).modify({ category: n, updatedAt: nowIso() });
});
/** Retire une catégorie de la liste ; les fiches concernées passent « sans catégorie » (rien n'est supprimé). */
export const removeCategory = (name: string) => saving(async () => {
  const s = await getSettings();
  await updateSettings({ resourceCategories: s.resourceCategories.filter((c) => c !== name) });
  await db.resources.where('category').equals(name).modify({ category: '', updatedAt: nowIso() });
});

export const setRate = (currency: string, rate: number, date: string) => saving(async () => {
  if (!(rate > 0)) throw new Error('Le taux doit être positif.');
  const s = await getSettings();
  await updateSettings({ rates: [...s.rates.filter((r) => !(r.currency === currency && r.date === date)), { currency, rate, date }] });
});
export const removeRate = (currency: string, date: string) => saving(async () => {
  const s = await getSettings();
  await updateSettings({ rates: s.rates.filter((r) => !(r.currency === currency && r.date === date)) });
});
