#!/usr/bin/env node
// Valide un fichier de simulation (sauvegarde B.I.KUGAN) AVANT import dans le compte de test.
// Usage : node scripts/validate-simulation.mjs simulation-cadre-6mois.json
// N'écrit rien, n'envoie rien : lecture seule du fichier.
import { readFileSync, statSync } from 'node:fs';

const path = process.argv[2];
if (!path) { console.error('Usage : node scripts/validate-simulation.mjs <fichier.json>'); process.exit(2); }

const errors = [], warns = [];
const err = (m) => { if (errors.length < 200) errors.push(m); };
const warn = (m) => { if (warns.length < 100) warns.push(m); };

const b = JSON.parse(readFileSync(path, 'utf8'));
const FROM = '2026-06-12', TO = '2026-12-11';
const DAY = /^\d{4}-\d{2}-\d{2}$/, ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

if (b.format !== 'byakugan-v2-backup') err('format doit valoir "byakugan-v2-backup"');
const D = b.data ?? {};
const TABLES = ['tasks', 'lists', 'groups', 'days', 'arbitrations', 'notes', 'settings', 'knowledge', 'reviews', 'files', 'goals', 'measures', 'resources', 'habits', 'trackLogs', 'journals', 'entries', 'vision', 'metrics', 'finAccounts', 'finBalances', 'finPoints', 'finItems', 'debtors', 'finMoves', 'vault', 'vaultFiles'];
for (const t of TABLES) if (D[t] !== undefined && !Array.isArray(D[t])) err(`data.${t} doit être un tableau`);
for (const t of Object.keys(D)) if (!TABLES.includes(t)) warn(`table inconnue ignorée à l'import : ${t}`);
const T = (k) => D[k] ?? [];

// Mêmes règles que l'application (src/domain/resources.ts › secretCheck).
function secretCheck(text) {
  const t = String(text).trim();
  if (!t) return null;
  if (/-----BEGIN [A-Z ]*(PRIVATE KEY|CERTIFICATE)-----/.test(t)) return 'clé privée';
  if (/\b(sk|pk|rk)[-_](live|test|proj|ant)?[-_]?[A-Za-z0-9_-]{16,}/.test(t) || /\b(ghp|gho|github_pat|glpat|xox[abpr])[-_][A-Za-z0-9_-]{16,}/.test(t) || /\bAKIA[0-9A-Z]{16}\b/.test(t) || /\bAIza[0-9A-Za-z_-]{30,}/.test(t) || /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./.test(t)) return 'clé API ou jeton';
  if (/\b(mot de passe|password|passwd|mdp|pwd|code pin|pin|code (mfa|2fa|otp)|otp|secret|api[ _-]?key|clé api|token|jeton)\s*[:=]\s*\S+/i.test(t)) return 'mot de passe, code ou clé';
  if (/\botpauth:\/\//i.test(t)) return 'secret MFA';
  const w = t.toLowerCase().split(/\s+/);
  if ([12, 15, 18, 21, 24].includes(w.length) && w.every((x) => /^[a-z]{3,8}$/.test(x))) return 'phrase de récupération';
  if (/(phrase|seed|mnemonic|recovery)\s*(de récupération|phrase)?\s*[:=]/i.test(t)) return 'phrase de récupération';
  if (/\b\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}\b/.test(t)) return 'numéro de carte probable';
  if (/\bCI\d{2}\s?[A-Z]\d{3}/.test(t) || /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/.test(t)) return 'IBAN ou RIB probable';
  return null;
}
function scanStrings(obj, where, skip = new Set(['data', 'photo', 'id'])) {
  if (typeof obj === 'string') { const r = secretCheck(obj); if (r) err(`${where} : ${r} — « ${obj.slice(0, 60)} »`); return; }
  if (Array.isArray(obj)) { obj.forEach((v, i) => scanStrings(v, `${where}[${i}]`, skip)); return; }
  if (obj && typeof obj === 'object') for (const [k, v] of Object.entries(obj)) if (!skip.has(k)) scanStrings(v, `${where}.${k}`, skip);
}

// Identifiants uniques et références
const ids = {};
for (const t of TABLES) {
  if (['arbitrations', 'settings'].includes(t)) continue;
  const s = new Set();
  for (const r of T(t)) { if (!r?.id) { err(`${t} : élément sans id`); continue; } if (s.has(r.id)) err(`${t} : id en double ${r.id}`); s.add(r.id); }
  ids[t] = s;
}
const ref = (table, id, where) => { if (id && !ids[table]?.has(id)) err(`${where} : référence inconnue ${table}#${id}`); };

if (!ids.lists.has('tasks')) warn('liste système "tasks" absente (elle sera recréée à l’import)');
for (const l of T('lists')) { ref('groups', l.groupId, `lists#${l.id}.groupId`); ref('goals', l.goalId, `lists#${l.id}.goalId`); }
const inPeriod = (d, where) => { if (d && (!DAY.test(d) || d < '2026-01-01' || d > TO)) err(`${where} : date hors période ou mal formée (${d})`); };
const exp = b.exportedAt ?? '9999';
for (const t of TABLES) for (const r of T(t)) {
  for (const k of ['createdAt', 'updatedAt', 'completedAt', 'at']) if (r?.[k]) { if (!ISO.test(r[k])) err(`${t}#${r.id}.${k} : instant ISO UTC attendu`); else if (r[k] > exp) err(`${t}#${r.id}.${k} postérieur à exportedAt`); }
}
const tasks = new Map(T('tasks').map((t) => [t.id, t]));
for (const t of T('tasks')) {
  ref('lists', t.listId, `tasks#${t.id}.listId`);
  if (t.dueDate && (!DAY.test(t.dueDate) || t.dueDate < '2026-01-01' || t.dueDate > '2027-12-31')) err(`tasks#${t.id}.dueDate : date mal formée ou trop lointaine (${t.dueDate})`); // échéances à venir permises
  if (!['todo', 'done', 'cancelled', 'archived'].includes(t.status)) err(`tasks#${t.id} : status invalide`);
  if (t.status === 'done' && !t.completedAt) err(`tasks#${t.id} : done sans completedAt`);
  if (t.startTime && !/^\d{2}:\d{2}$/.test(t.startTime)) err(`tasks#${t.id}.startTime : « HH:MM » attendu`);
  if (t.recurrence && !t.seriesId) warn(`tasks#${t.id} : récurrente sans seriesId`);
  if (t.seriesId && t.id !== t.seriesId && t.dueDate && t.id !== `${t.seriesId}@${t.dueDate}`) warn(`tasks#${t.id} : id d'occurrence attendu "${t.seriesId}@${t.dueDate}"`);
  for (const k of ['steps', 'tags', 'postpones']) if (!Array.isArray(t[k])) err(`tasks#${t.id}.${k} : tableau attendu`);
}
for (const d of T('days')) {
  ref('tasks', d.taskId, `days#${d.id}`);
  if (d.id !== `${d.date}|${d.taskId}`) err(`days#${d.id} : id attendu "<date>|<taskId>"`);
  inPeriod(d.date, `days#${d.id}.date`);
  const t = tasks.get(d.taskId);
  if (d.decision === 'done' && t && t.status !== 'done') warn(`days#${d.id} : décision done mais tâche non terminée`);
}
for (const n of T('notes')) if (n.taskId) ref('tasks', n.taskId, `notes#${n.id}`);
for (const k of T('knowledge')) {
  if (!['', 'human', 'world', 'value'].includes(k.domain)) err(`knowledge#${k.id} : domain invalide`);
  (k.taskIds ?? []).forEach((id) => ref('tasks', id, `knowledge#${k.id}.taskIds`));
  if (!k.review || typeof k.review.step !== 'number') err(`knowledge#${k.id} : review incomplet`);
}
for (const r of T('reviews')) ref('knowledge', r.knowledgeId, `reviews#${r.id}`);
for (const g of T('goals')) { (g.images ?? []).forEach((id) => ref('files', id, `goals#${g.id}.images`)); ref('files', g.coverId, `goals#${g.id}.coverId`); }
for (const m of T('measures')) { ref('goals', m.goalId, `measures#${m.id}`); inPeriod(m.date, `measures#${m.id}.date`); }
for (const r of T('resources')) {
  ref('files', r.logoId, `resources#${r.id}.logoId`);
  (r.taskIds ?? []).forEach((id) => ref('tasks', id, `resources#${r.id}.taskIds`));
  (r.goalIds ?? []).forEach((id) => ref('goals', id, `resources#${r.id}.goalIds`));
}
const habitIds = ids.habits, series = new Set(T('tasks').map((t) => t.seriesId).filter(Boolean));
for (const l of T('trackLogs')) {
  if (l.id !== `${l.key}|${l.date}`) err(`trackLogs#${l.id} : id attendu "<key>|<date>"`);
  if (l.key.startsWith('s:') ? !series.has(l.key.slice(2)) : !habitIds.has(l.key)) err(`trackLogs#${l.id} : clé inconnue ${l.key}`);
  if (!(l.value >= 0 && l.value <= 100)) err(`trackLogs#${l.id} : value 0–100`);
}
for (const e of T('entries')) {
  ref('journals', e.journalId, `entries#${e.id}`);
  inPeriod(e.date, `entries#${e.id}.date`);
  const blockIds = new Set((e.blocks ?? []).map((x) => x.id));
  for (const x of e.blocks ?? []) {
    if (x.type === 'image') ref('files', x.fileId, `entries#${e.id}.blocks.image`);
    if (x.type === 'mood' && x.value != null && !(x.value >= 1 && x.value <= 5)) err(`entries#${e.id} : mood 1–5`);
  }
  for (const s of e.stickers ?? []) if (!(s.size >= 0.5 && s.size <= 3) || !(s.x >= 0 && s.x <= 100) || !(s.y >= 0 && s.y <= 100)) err(`entries#${e.id} : autocollant hors limites`);
  for (const a of e.annotations ?? []) {
    if (!blockIds.has(a.blockId)) err(`entries#${e.id} : annotation sur un bloc absent`);
    else { const blk = e.blocks.find((x) => x.id === a.blockId); if (!JSON.stringify(blk).includes(a.quote.slice(0, 40).replace(/"/g, '\\"'))) warn(`entries#${e.id} : citation d'annotation introuvable dans le bloc`); }
    if (a.quote.length > 400 || a.text.length > 2000) err(`entries#${e.id} : annotation trop longue`);
  }
}
for (const v of T('vision')) ref('goals', v.goalId, `vision#${v.id}`);
for (const m of T('metrics')) { if (!['weight', 'height', 'sleep', 'expenses', 'income', 'activity'].includes(m.key)) err(`metrics#${m.id} : key invalide`); inPeriod(m.date, `metrics#${m.id}.date`); }
for (const x of T('finBalances')) { ref('finAccounts', x.accountId, `finBalances#${x.id}`); inPeriod(x.date, `finBalances#${x.id}.date`); }
for (const x of T('finMoves')) { ref('finAccounts', x.accountId, `finMoves#${x.id}`); inPeriod(x.date, `finMoves#${x.id}.date`); if (!(x.amount > 0)) err(`finMoves#${x.id} : montant positif attendu`); }
for (const x of T('finItems')) {
  ref('debtors', x.debtorId, `finItems#${x.id}.debtorId`);
  if (x.photo != null && x.photo !== '' && (!/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(x.photo) || x.photo.length > 250000)) err(`finItems#${x.id}.photo : data URL JPEG/WebP/PNG ≤ 250 000 caractères`);
}

// Fichiers : base64 valide, taille cohérente, total raisonnable
let total = 0;
const bytesOf = (s) => Math.floor((s.replace(/=+$/, '').length * 3) / 4);
for (const [t, max] of [['files', 20 * 1024 * 1024], ['vaultFiles', 15 * 1024 * 1024]]) for (const f of T(t)) {
  if (typeof f.data !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(f.data)) { err(`${t}#${f.id} : data base64 invalide`); continue; }
  const n = bytesOf(f.data); total += n;
  if (Math.abs(n - f.size) > 3) warn(`${t}#${f.id} : size (${f.size}) ≠ taille réelle (${n})`);
  if (n > max) err(`${t}#${f.id} : fichier trop lourd`);
  if (t === 'files') { ref('tasks', f.taskId, `files#${f.id}.taskId`); ref('notes', f.noteId, `files#${f.id}.noteId`); ref('goals', f.goalId, `files#${f.id}.goalId`); ref('resources', f.resourceId, `files#${f.id}.resourceId`); ref('entries', f.entryId, `files#${f.id}.entryId`); }
  else ref('vault', f.docId, `vaultFiles#${f.id}.docId`);
}
for (const v of T('vault')) { ref('vaultFiles', v.coverId, `vault#${v.id}.coverId`); if (!/SP[ÉE]CIMEN|FICTI/i.test(`${v.title} ${v.note}`)) warn(`vault#${v.id} : indiquer « SPÉCIMEN » dans le titre ou la note`); }
if (total > 25 * 1024 * 1024) err(`pièces jointes : ${(total / 1048576).toFixed(1)} Mo (> 25 Mo)`);

// Secrets et numéros sensibles, partout sauf contenu binaire
for (const t of TABLES) T(t).forEach((r, i) => scanStrings(r, `${t}[${i}]`));

// Résumé
const size = statSync(path).size;
console.log(`Fichier : ${path} — ${(size / 1048576).toFixed(1)} Mo, pièces jointes ${(total / 1048576).toFixed(1)} Mo`);
console.log(TABLES.filter((t) => T(t).length).map((t) => `${t}: ${T(t).length}`).join(' · '));
const active = new Set([...T('days').map((d) => d.date), ...T('trackLogs').map((l) => l.date)]);
console.log(`Jours actifs : ${active.size} (période ${FROM} → ${TO})`);
for (const w of warns) console.log(`⚠ ${w}`);
for (const e of errors) console.log(`✗ ${e}`);
console.log(errors.length ? `\n${errors.length} erreur(s) : fichier REFUSÉ.` : `\nAucune erreur bloquante (${warns.length} avertissement(s)) : fichier importable dans le compte de test.`);
process.exit(errors.length ? 1 : 0);
