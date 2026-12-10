// Jeu de test SYNTHÉTIQUE et séparé (compte de test dédié), au format d'export BYAKUGAN :
// sert à tester l'import, la restauration et les performances avec du volume. Jamais importé dans un compte réel.
import { createHash, randomUUID } from 'node:crypto';

export function makeFixture(ownerId, { thoughts = 1500, actions = 500, concepts = 300, days = 90, today = '2026-12-08' } = {}) {
  const objects = [];
  const add = (type, data, naturalKey = null, createdAt = '2026-09-01T08:00:00.000Z') => {
    const id = randomUUID();
    objects.push({ id, type, data: { ...data, createdAt }, naturalKey, deleted: false, createdAt, updatedAt: createdAt, serverRev: null, pending: 0 });
    return id;
  };
  const day = (i) => new Date(Date.parse(`${today}T00:00:00Z`) - i * 86400000).toISOString().slice(0, 10);
  const pillars = ['cognition', 'knowledge', 'discipline', 'business', 'finance', 'body'];
  const routine = add('routine', { title: '[TEST] Lecture du soir', status: 'active', start: day(days), versions: [{ from: day(days), cadence: { kind: 'daily' } }], levels: { binary: true }, pauses: [], essential: true, history: [] });
  for (let i = 1; i <= days; i++) {
    if (i % 4 === 0) continue; // jours inconnus volontaires
    const d = day(i);
    add('occurrence', { routineId: routine, slotKey: `v0|D:${d}#1`, date: d, slot: 1, week: false, status: i % 7 === 0 ? 'missed' : 'done', history: [] }, `occ:${routine}:v0|D:${d}#1`);
  }
  const conceptIds = [];
  for (let i = 0; i < concepts; i++) {
    const c = add('knowledge', { title: `[TEST] Concept ${i}`, definition: `Définition de test ${i}`, domain: `Domaine ${i % 12}`, status: i % 3 ? 'active' : 'captured', j0: i % 3 ? day(30 + (i % 40)) : null, aliases: [], tags: [], history: [] });
    conceptIds.push(c);
    add('question', { conceptId: c, prompt: `Question ${i} ?`, answer: `Réponse ${i}`, kind: 'free', version: 1, status: 'active' });
  }
  const actionIds = [];
  for (let i = 0; i < actions; i++) {
    actionIds.push(add('action', { title: `[TEST] Action ${i}`, status: i % 5 === 0 ? 'done' : 'todo', completedAt: i % 5 === 0 ? `${day(i % days)}T10:00:00.000Z` : null, impact: ['high', 'medium', 'low'][i % 3], pillar: pillars[i % 6], history: [] }));
  }
  for (let i = 0; i < 300; i++) add('session', { actionId: actionIds[i % actionIds.length], state: 'done', effectiveSec: 1500 + (i % 7) * 300, effectiveDate: day(i % days), startedAt: `${day(i % days)}T09:00:00.000Z`, outcome: 'complete', segments: [] });
  const thoughtIds = [];
  for (let i = 0; i < thoughts; i++) thoughtIds.push(add('thought', { text: `[TEST] Pensée numéro ${i} sur le sujet ${i % 50}`, status: ['inbox', 'explore', 'act', 'archived'][i % 4], tags: [`t${i % 9}`] }, null, `${day(i % days)}T12:00:00.000Z`));
  for (let i = 0; i < 200; i++) add('relation', { kind: 'ASSOCIE_A', fromId: thoughtIds[i], fromType: 'thought', toId: conceptIds[i % conceptIds.length], toType: 'knowledge', status: 'validated' });
  const v = add('variable', { code: 'COG03', title: 'Énergie déclarée', pillar: 'cognition', unit: '1–5', active: true }, 'catalog:COG03');
  for (let i = 1; i <= days; i += 2) add('measure', { variableId: v, code: 'COG03', value: 1 + (i % 5), unit: '1–5', date: day(i), method: 'manual', source: 'manual' });
  for (let i = 1; i <= days; i += 3) add('journal', { kind: 'daily', date: day(i), result: `Bilan test ${i}` }, `daily:${day(i)}`);

  const payload = { objects, pendingOps: [], conflicts: [] };
  const sha256 = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  return { format: 'byakugan-export', version: 1, schema: 1, app: 'fixture', exportedAt: `${today}T08:00:00.000Z`, ownerId, timezone: 'Africa/Abidjan', partial: false, attachments: { count: 0 }, counts: {}, sha256, ...payload };
}
