import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import * as A from '../src/data/actions';
import { addKLink, createKnowledge } from '../src/data/atlas';
import { buildBackup, parseBackup, restoreBackup } from '../src/data/backup';
import { useTestDb, type BykDB } from '../src/data/db';
import { createMove } from '../src/data/finance';
import { createGoal } from '../src/data/goals';
import * as P from '../src/data/projects';
import { createResource } from '../src/data/resources';
import { DEFAULT_SETTINGS, type FinMove, type Person, type Project, type Task } from '../src/data/types';
import { computeNotifications } from '../src/domain/notifications';
import * as D from '../src/domain/projects';
import { search } from '../src/domain/views';

(globalThis as Record<string, unknown>).__APP_VERSION__ = 'test';
const T = '2026-12-29', NOW = new Date('2026-12-29T10:00:00Z');
let db: BykDB, n = 0;
beforeEach(async () => { db = useTestDb(`v318-${n++}`); await db.open(); });
const get = async (id: string) => (await db.projects.get(id))!;
const pj = (id: string, x: Partial<Project> = {}): Project => ({ ...P.blankProject({ title: id }), id, ...x });
const mv = (x: Partial<FinMove>) => ({ id: 'm', kind: 'expense', date: T, amount: 10, currency: 'XOF', category: '', label: '', projectId: 'a', ...x }) as FinMove;

describe('3.18 : projet et tâches', () => {
  it('créer un projet crée sa liste, rattachée à l’objectif', async () => {
    const g = await createGoal({ title: 'Vivre de mes formations' });
    const p = await P.createProject({ title: ' Formation ', icon: '🎓', tone: 'sauge' }, g.id);
    const l = (await db.lists.get(p.listId!))!;
    expect(l).toMatchObject({ title: 'Formation', icon: '🎓', color: 'sauge', goalId: g.id });
    expect(D.projectGoalId(p, [l])).toBe(g.id);
    expect(p.domains).toHaveLength(6);
  });

  it('avancement et prochaine action : la plus urgente, ou celle choisie tant qu’elle est à faire', async () => {
    const p = await P.createProject({ title: 'Site' });
    expect(D.projectProgress(p, [], T).kind).toBe('none');
    const a = await A.createTask('Écrire', { listId: p.listId! });
    const b = await A.createTask('Publier', { listId: p.listId!, dueDate: '2027-01-02' });
    let tasks = await db.tasks.toArray();
    expect(D.nextAction(p, tasks)).toMatchObject({ task: { id: b.id }, chosen: false });
    await P.updateProject(p.id, { nextTaskId: a.id });
    expect(D.nextAction(await get(p.id), tasks)).toMatchObject({ task: { id: a.id }, chosen: true });
    await A.completeTask(a.id, T);
    tasks = await db.tasks.toArray();
    expect(D.nextAction(await get(p.id), tasks)).toMatchObject({ task: { id: b.id }, chosen: false });
    expect(D.projectProgress(p, tasks, T)).toMatchObject({ done: 1, total: 2, pct: 50 });
  });

  it('une liste devient un projet sans bouger ses tâches ; elle n’est plus proposée', async () => {
    const l = await A.createList('Vidéo'), other = await A.createList('Musculation');
    const t = await A.createTask('Monter', { listId: l.id });
    const p = await P.projectFromList(l.id);
    expect(p.listId).toBe(l.id);
    expect((await db.tasks.get(t.id))!.listId).toBe(l.id);
    expect((await P.projectFromList(l.id)).id).toBe(p.id); // pas de doublon
    await P.skipList(other.id);
    expect(D.convertibleLists(await db.lists.toArray(), [p], (await A.getSettings()).projectSkip)).toEqual([]);
    expect(await db.lists.count()).toBeGreaterThanOrEqual(2);
  });

  it('archiver range la liste ; terminer date la fin', async () => {
    const p = await P.createProject({ title: 'X' });
    await P.archiveProject(p.id, true);
    expect((await db.lists.get(p.listId!))!.archived).toBe(true);
    await P.archiveProject(p.id, false);
    expect((await db.lists.get(p.listId!))!.archived).toBe(false);
    await P.setProjectStatus(p.id, 'done', T);
    expect((await get(p.id)).doneAt).toBe(T);
    await P.setProjectStatus(p.id, 'active', T);
    expect((await get(p.id)).doneAt).toBeNull();
  });
});

describe('3.18 : supprimer un projet ne supprime rien d’autre', () => {
  const full = async () => {
    const p = await P.createProject({ title: 'À supprimer' });
    const t = await A.createTask('Tâche', { listId: p.listId! });
    const r = await createResource({ name: 'ChatGPT' });
    await P.addProjectResource(p.id, r.id);
    const k = await createKnowledge({ title: 'Fiche' }, T, false);
    await addKLink(k.id, { kind: 'project', id: p.id });
    const m = await createMove({ kind: 'expense', date: T, amount: 5000, currency: 'XOF', projectId: p.id });
    const who = await P.createPerson({ name: 'Awa' });
    await P.setRole(p.id, { personId: who.id, role: '', expects: '', followUp: null });
    await P.addDomainFile(p.id, 'identity', new File(['x'], 'logo.png', { type: 'image/png' }));
    return { p, t, r, k, m, who };
  };
  it('en gardant la liste', async () => {
    const x = await full();
    await P.deleteProject(x.p.id, 'keep');
    expect(await db.projects.count()).toBe(0);
    expect(await db.files.count()).toBe(0);
    expect(await db.resources.get(x.r.id)).toBeTruthy();
    expect(await db.people.get(x.who.id)).toBeTruthy();
    expect((await db.knowledge.get(x.k.id))!.links).toEqual([]);
    expect((await db.finMoves.get(x.m.id))).toMatchObject({ amount: 5000, projectId: null });
    expect(await db.lists.get(x.p.listId!)).toBeTruthy();
    expect((await db.tasks.get(x.t.id))!.deletedAt).toBeNull();
  });
  it('en envoyant les tâches à la corbeille', async () => {
    const x = await full();
    await P.deleteProject(x.p.id, 'trash');
    expect(await db.lists.get(x.p.listId!)).toBeUndefined();
    expect((await db.tasks.get(x.t.id))!.deletedAt).toBeTruthy();
  });
});

describe('3.18 : argent', () => {
  it('une ligne par devise, jamais additionnées', () => {
    const p = pj('a', { budget: [{ currency: 'XOF', amount: 100 }] });
    const lines = D.projectBudget(p, [mv({ amount: 130 }), mv({ amount: 20, currency: 'EUR' }), mv({ kind: 'income', amount: 50 }), mv({ amount: 999, projectId: 'b' }), mv({ amount: 1, projectId: undefined })]);
    expect(lines).toEqual([{ currency: 'XOF', planned: 100, spent: 130, income: 50, left: -30 }, { currency: 'EUR', planned: null, spent: 20, income: 0, left: null }]);
  });

  it('abonnement partagé : à égalité, corrigeable, sans dépasser 100 %', async () => {
    const r = await createResource({ name: 'IA', kind: 'subscription', sub: { price: 30, currency: 'EUR' } });
    const link = (share: number | null) => ({ resources: [{ id: r.id, share }] });
    const a = pj('a', link(null)), b = pj('b', link(null)), c = pj('c', link(null));
    expect(D.resourceShare(a, r.id, [a, b, c]).pct).toBeCloseTo(33.33, 1);
    const b2 = pj('b', link(50));
    expect(D.resourceShare(a, r.id, [a, b2, c])).toMatchObject({ pct: 25, users: 3, fixed: false });
    expect(D.resourceShare(b2, r.id, [a, b2, c])).toMatchObject({ pct: 50, fixed: true });
    expect(D.resourceShare(a, r.id, [a, pj('b', { ...link(null), status: 'done' })]).pct).toBe(100);
    const rs = await db.resources.toArray();
    const sum = [a, b2, c].flatMap((p) => D.projectSubscriptions(p, [a, b2, c], rs)).reduce((s, m) => s + m.amount, 0);
    expect(sum).toBeCloseTo(30, 5);
    await expect(P.setShare('a', r.id, 120)).rejects.toThrow();
  });
});

describe('3.18 : suivi', () => {
  const awa = { id: 'w', name: 'Awa' } as Person;
  it('échéance, relance, prochaine action manquante, budget dépassé', () => {
    const p = pj('a', { deadline: '2026-12-27', people: [{ personId: 'w', role: '', expects: '', followUp: '2026-12-28' }], budget: [{ currency: 'XOF', amount: 5 }] });
    expect(D.projectAttention(p, [], [awa], [mv({})], T).map((x) => x.text)).toEqual(['Échéance dépassée de 2 jours', 'Relancer Awa', 'Aucune prochaine action', 'Budget dépassé']);
    expect(D.projectAttention({ ...p, status: 'done' }, [], [awa], [], T)).toEqual([]);
  });

  const notif = (p: Project, tasks: Task[] = [], projects = true) => computeNotifications(tasks, [], new Set(), { ...DEFAULT_SETTINGS, notify: { ...DEFAULT_SETTINGS.notify, projects } }, NOW, T, '10:00', [], [], [], [], [p], [awa]).filter((x) => x.kind === 'project');
  it('notifications : une carte par projet, qui change de version quand la situation change', () => {
    const p = pj('a', { deadline: T, people: [{ personId: 'w', role: '', expects: '', followUp: T }] });
    const l = notif(p);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ key: 'project:a', level: 'today', projectId: 'a', summary: "Échéance aujourd'hui · relancer Awa · aucune prochaine action" });
    expect(notif({ ...p, people: [] })[0].version).not.toBe(l[0].version);
    expect(notif(p, [], false)).toEqual([]);
    expect(notif({ ...p, archived: true })).toEqual([]);
  });

  it('revue : due après 7 jours', () => {
    const p = pj('a', { reviewedAt: '2026-12-23' });
    expect(D.reviewDue(p, T)).toBe(false);
    expect(D.reviewDue({ ...p, reviewedAt: '2026-12-22' }, T)).toBe(true);
    expect(D.reviewDue({ ...p, reviewedAt: null, status: 'paused' }, T)).toBe(false);
  });

  it('frise : barres dans le cadre, projets sans date à part', () => {
    const t = D.timeline([pj('a', { start: '2026-11-01', deadline: '2027-02-10' }), pj('b')], T);
    expect(t.undated).toEqual(['b']);
    expect(t.bars[0].left).toBe(0);
    expect(t.bars[0].left + t.bars[0].width).toBeLessThanOrEqual(100);
    expect(t.now).toBeGreaterThan(0);
  });
});

describe('3.18 : garde-fous et sauvegarde', () => {
  it('refuse un mot de passe et une adresse non web', async () => {
    const p = await P.createProject({ title: 'X' });
    await expect(P.updateProject(p.id, { risks: 'mot de passe : Azerty123!' })).rejects.toThrow(/gestionnaire/);
    await expect(P.addDomainLink(p.id, 'identity', 'Logo', 'javascript:alert(1)')).rejects.toThrow();
    await P.addDomainLink(p.id, 'identity', '', 'canva.com/x').catch(() => P.addDomainLink(p.id, 'identity', '', 'https://canva.com/x'));
    expect((await get(p.id)).domains[1].links[0].title).toBe('canva.com');
  });

  it('sauvegarde puis restauration : projets, personnes et fichiers reviennent', async () => {
    const p = await P.createProject({ title: 'Projet' });
    await P.createPerson({ name: 'Awa' });
    await P.addDomainFile(p.id, 'identity', new File(['logo'], 'logo.txt', { type: 'text/plain' }));
    const b = parseBackup(JSON.stringify(await buildBackup()));
    await P.deleteProject(p.id, 'keep');
    await restoreBackup(b);
    expect(await get(p.id)).toMatchObject({ title: 'Projet', listId: p.listId });
    expect((await db.people.toArray())[0].name).toBe('Awa');
    expect((await db.files.toArray())[0]).toMatchObject({ projectId: p.id, domainId: 'identity', size: 4 });
  });

  it('recherche : trouve un projet par une personne et mène à sa fiche', () => {
    const p = pj('a', { title: 'Formation', people: [{ personId: 'w', role: 'associée', expects: '', followUp: null }] });
    const hits = search('awa', { tasks: [], notes: [], lists: [], projects: [p], people: [{ id: 'w', name: 'Awa' } as Person] } as never, false);
    expect(hits.find((h) => h.kind === 'project')).toMatchObject({ path: '/projets/a', title: 'Formation' });
  });
});
