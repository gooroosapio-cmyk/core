import Dexie, { type Table, type Transaction } from 'dexie';
import { db } from '../data/db';
import type { PushOp, Remote, RemoteRow, SyncConflict, SyncShadow } from './types';

/**
 * Moteur de synchronisation « local d'abord ».
 *
 * - L'appareil reste la source de vérité immédiate ; le serveur garde une copie par élément (table `objects`).
 * - Chaque ligne locale a une « ombre » : le dernier état connu du serveur. La différence ligne ↔ ombre
 *   donne exactement ce qui a changé ici ; seuls ces champs sont envoyés, avec leur valeur de base.
 * - Le serveur (fonction byk_push) applique champ par champ et refuse d'écraser un champ modifié ailleurs.
 * - Quand un même champ a changé des deux côtés, la version de cet appareil est gardée et la différence
 *   est inscrite dans la liste des conflits : l'utilisateur peut reprendre l'autre version.
 * - Un élément supprimé ailleurs mais modifié ici est conservé sous un nouvel identifiant (jamais perdu).
 */

export const SYNC_TABLES = ['groups', 'lists', 'tasks', 'days', 'arbitrations', 'notes', 'knowledge', 'reviews', 'goals', 'measures',
  'resources', 'habits', 'trackLogs', 'journals', 'entries', 'vision', 'files', 'settings', 'metrics',
  'finAccounts', 'finBalances', 'finPoints', 'finItems', 'debtors', 'finMoves', 'questions', 'projects', 'people', 'vault', 'vaultFiles'] as const;
/** À augmenter à chaque ajout dans SYNC_TABLES. */
const TYPES_VERSION = 318;
export type SyncTable = (typeof SYNC_TABLES)[number];
/** Données de santé et de budget (Profil) : envoyées seulement si l'utilisateur l'a choisi. */
export const PERSONAL_TABLES: SyncTable[] = ['metrics'];
/** Ressources financières (comptes, soldes, bilan, débiteurs, dépenses) : accord distinct, désactivé par défaut. */
export const FINANCE_TABLES: SyncTable[] = ['finAccounts', 'finBalances', 'finPoints', 'finItems', 'debtors', 'finMoves'];
/** Coffre (pièces d'identité, documents) : accord distinct, désactivé par défaut. */
export const VAULT_TABLES: SyncTable[] = ['vault', 'vaultFiles'];
/** Tables dont chaque ligne porte un fichier, rangé dans le stockage privé du compte. */
const BLOB_TABLES: SyncTable[] = ['files', 'vaultFiles'];
/** Réglages enregistrés dans le compte (3.14 : apparence, affichage et notifications lues compris). Restent propres à l'appareil : l'autorisation de notifier et le plein écran, qui dépendent du navigateur. */
export const SHARED_SETTINGS = ['timeZone', 'arbitrationTime', 'resourceCategories', 'rates', 'reviewLimit', 'visionHidden', 'persoCurrency', 'firstName',
  'theme', 'lightTheme', 'darkTheme', 'colorMode', 'accent', 'tones', 'texture', 'largeText', 'cardArt', 'notify', 'viewPrefs', 'navFold', 'seenNotifications', 'notifState', 'morningTime', 'quietHours', 'soonDays', 'tourSeen', 'vaultSync', 'projectView', 'projectSkip', 'atlasDomains'] as const;

const PK: Partial<Record<SyncTable, string>> = { arbitrations: 'date' };
export const pkOf = (t: SyncTable) => PK[t] ?? 'id';
const TYPE = (t: SyncTable) => `b3_${t}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BATCH = 200;

const table = (t: SyncTable) => (db as unknown as Record<string, Table<Record<string, unknown>, string>>)[t];

/** JSON à clés triées : deux valeurs égales ont la même écriture. */
export function stable(v: unknown): string {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(',')}}`;
}
const eq = (a: unknown, b: unknown) => stable(a) === stable(b);

/** Réunit deux versions d'un réglage à clés : pour chaque clé, le changement fait ici l'emporte, sinon la version du compte. */
function mergeByKey(base: unknown, mine: unknown, theirs: unknown): Record<string, unknown> {
  const b = (base ?? {}) as Record<string, unknown>, m = (mine ?? {}) as Record<string, unknown>, r = (theirs ?? {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(m), ...Object.keys(r)])) { const v = eq(m[k], b[k]) ? r[k] : m[k]; if (v !== undefined) out[k] = v; }
  return out;
}

/** Ce qui part au serveur pour une ligne : jamais le contenu binaire d'un fichier, seulement les réglages partagés. */
export function toData(t: SyncTable, row: Record<string, unknown>): Record<string, unknown> {
  let r: Record<string, unknown> = row;
  if (BLOB_TABLES.includes(t)) { const { blob: _b, ...rest } = row; r = rest; }
  if (t === 'settings') r = Object.fromEntries(SHARED_SETTINGS.filter((k) => row[k] !== undefined).map((k) => [k, row[k]]));
  return JSON.parse(JSON.stringify(r)) as Record<string, unknown>;
}

/**
 * Identifiant serveur stable (format UUID v5) dérivé du compte, de la table et de la clé locale (3.11 : le compte en fait partie,
 * deux comptes ne peuvent donc jamais viser le même objet). Sans compte : ancienne formule, conservée pour les tests.
 */
export async function objectIdOf(t: SyncTable, pk: string, uid = ''): Promise<string> {
  const seed = uid ? `byakugan-v2:${uid}:${t}:${pk}` : `byakugan-v2:${t}:${pk}`;
  const h = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(seed))).slice(0, 16);
  h[6] = (h[6] & 0x0f) | 0x50; h[8] = (h[8] & 0x3f) | 0x80;
  const x = [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

const filePath = (uid: string, id: string) => `${uid}/${id}`;
const meta = async <T>(key: string, fallback: T): Promise<T> => ((await db.syncMeta.get(key))?.value as T | undefined) ?? fallback;
const setMeta = (key: string, value: unknown) => db.syncMeta.put({ key, value });

/** Clés modifiées par table ; absent ou null : comparer tout le contenu. */
export type Dirty = Map<SyncTable, Set<string>>;
export interface SyncOptions { includePersonal: boolean; includeFinance?: boolean; includeVault?: boolean; prefer: 'local' | 'remote'; only?: Dirty | null }
export interface SyncReport { pulled: number; pushed: number; conflicts: number; pendingFiles: number; rejected?: number }

const activeTables = (o: SyncOptions) => SYNC_TABLES.filter((t) => (o.includePersonal || !PERSONAL_TABLES.includes(t)) && (o.includeFinance || !FINANCE_TABLES.includes(t)) && (o.includeVault || !VAULT_TABLES.includes(t)));

/**
 * Prépare l'appareil pour un compte. Si l'appareil a déjà été synchronisé avec un AUTRE compte,
 * on repart de zéro côté synchronisation (ombres et curseur) ; les données locales ne sont jamais effacées.
 */
export async function bindAccount(uid: string): Promise<'same' | 'new'> {
  const prev = await meta<string | null>('uid', null);
  if (prev === uid) return 'same';
  await db.transaction('rw', db.syncShadow, db.syncMeta, async () => {
    await db.syncShadow.clear();
    await db.syncMeta.bulkPut([{ key: 'uid', value: uid }, { key: 'lastRev', value: 0 }, { key: 'pendingFiles', value: [] }]);
  });
  return 'new';
}

/** Repart d'une lecture complète (par exemple quand le Profil vient d'être inclus). */
export const resetCursor = () => setMeta('lastRev', 0);

async function writeLocal(t: SyncTable, pk: string, data: Record<string, unknown>, blob?: Blob) {
  if (t === 'settings') {
    const cur = await db.settings.get('main');
    const shared = Object.fromEntries(SHARED_SETTINGS.filter((k) => k in data).map((k) => [k, data[k]]));
    if (cur) await db.settings.put({ ...cur, ...shared, id: 'main' });
    return;
  }
  const row = { ...data, [pkOf(t)]: pk } as Record<string, unknown>;
  if (BLOB_TABLES.includes(t)) {
    if (!blob) { const cur = await table(t).get(pk); if (!cur) return; row.blob = cur.blob; } else row.blob = blob;
  }
  await table(t).put(row);
}

async function addConflict(c: Omit<SyncConflict, 'id' | 'at'>) {
  await db.syncConflicts.put({ ...c, id: crypto.randomUUID(), at: new Date().toISOString() });
}

/** Applique une ligne venue du serveur, en gardant les changements locaux pas encore envoyés. */
async function applyRemote(remote: Remote, row: RemoteRow, o: SyncOptions): Promise<boolean> {
  if (!row.type.startsWith('b3_') || !row.natural_key) return false;
  const sep = row.natural_key.indexOf(':');
  const t = row.natural_key.slice(0, sep) as SyncTable, pk = row.natural_key.slice(sep + 1);
  if (!activeTables(o).includes(t) || TYPE(t) !== row.type) return false;
  const k = `${t}:${pk}`;
  const shadow = await db.syncShadow.get(k);
  const localRow = t === 'settings' ? await db.settings.get('main') : await table(t).get(pk);
  const local = localRow ? toData(t, localRow as Record<string, unknown>) : null;

  if (row.deleted) {
    if (!local) { if (shadow) await db.syncShadow.delete(k); return true; }
    const changedHere = shadow ? !eq(local, shadow.data) : true;
    if (changedHere && UUID.test(pk) && t !== 'settings') {
      // Supprimé ailleurs mais modifié ici : on garde une copie sous un nouvel identifiant.
      const newPk = crypto.randomUUID();
      await db.transaction('rw', table(t), db.syncShadow, async () => {
        await table(t).delete(pk);
        await table(t).put({ ...(localRow as Record<string, unknown>), [pkOf(t)]: newPk });
        await db.syncShadow.delete(k);
      });
      await addConflict({ table: t, pk, kind: 'deleted_remotely', fields: {}, kept: 'local', newPk });
    } else if (t !== 'settings') {
      await db.transaction('rw', table(t), db.syncShadow, async () => { await table(t).delete(pk); await db.syncShadow.delete(k); });
    }
    return true;
  }

  const remoteData = row.data ?? {};
  const nextShadow: SyncShadow = { k, table: t, pk, objectId: row.id, rev: row.rev, data: remoteData };
  if (!local && shadow) {
    // Supprimé ici, suppression pas encore envoyée : on la garde, sauf si l'élément a changé ailleurs entre-temps.
    if (eq(remoteData, shadow.data)) { await db.syncShadow.put({ ...shadow, rev: Math.max(shadow.rev, row.rev) }); return true; }
    await addConflict({ table: t, pk, kind: 'restored', fields: {}, kept: 'remote' });
  }
  if (!local) {
    if (BLOB_TABLES.includes(t)) {
      // Le contenu est téléchargé ensuite (syncFiles) : un gros fichier ne retarde pas le reste.
      const ref = t === 'files' ? pk : k;
      await db.transaction('rw', db.syncMeta, db.syncShadow, async () => {
        const p = await meta<string[]>('pendingFiles', []);
        if (!p.includes(ref)) await setMeta('pendingFiles', [...p, ref]);
        await db.syncShadow.put(nextShadow);
      });
      return true;
    }
    await writeLocal(t, pk, remoteData);
    await db.syncShadow.put(nextShadow);
    return true;
  }
  if (!shadow) {
    // Première rencontre d'un élément présent des deux côtés (premier appareil relié, liste système, réglages).
    // Les éléments créés d'office sur chaque appareil (réglages, liste « Tâches ») prennent la version du compte.
    const builtIn = t === 'settings' || (t === 'lists' && pk === 'tasks');
    if (o.prefer === 'remote' || builtIn) await writeLocal(t, pk, remoteData);
    await db.syncShadow.put(nextShadow);
    return true;
  }
  const keys = new Set([...Object.keys(remoteData), ...Object.keys(local), ...Object.keys(shadow.data)]);
  const merged: Record<string, unknown> = {};
  const clash: SyncConflict['fields'] = {};
  for (const key of keys) {
    const base = shadow.data[key], mine = local[key], theirs = remoteData[key];
    const changedHere = !eq(mine, base), changedThere = !eq(theirs, base);
    if (t === 'settings' && key === 'atlasDomains') {
      // Domaine par domaine. Une version antérieure à la 3.19 ne connaît pas ce réglage et l'efface du compte : l'absence n'est donc jamais une suppression.
      const v = mine == null ? theirs : theirs == null ? mine : mergeByKey(base, mine, theirs);
      if (v != null) merged[key] = v;
    } else if (t === 'settings' && changedHere && changedThere && !eq(mine, theirs)) {
      // Réglages : pas d'alerte de conflit. Première mise en commun d'un réglage : la version du compte ; ensuite, le dernier choix fait ici.
      if (key === 'seenNotifications') merged[key] = [...new Set([...(theirs as string[] ?? []), ...(mine as string[] ?? [])])].slice(-500);
      // Clé par clé : une notification vue sur un appareil et une autre reportée ailleurs sont toutes deux conservées.
      else if (key === 'notifState') merged[key] = mergeByKey(base, mine, theirs);
      else merged[key] = base === undefined && theirs != null ? theirs : mine;
    } else if (changedHere) {
      if (changedThere && !eq(mine, theirs)) clash[key] = { local: mine, remote: theirs };
      if (mine !== undefined) merged[key] = mine;
    } else if (theirs !== undefined) merged[key] = theirs;
  }
  if (!eq(merged, local)) await writeLocal(t, pk, merged);
  if (Object.keys(clash).length) await addConflict({ table: t, pk, kind: 'field', fields: clash, kept: 'local' });
  await db.syncShadow.put(nextShadow);
  return true;
}

/** Écriture venue du serveur (repérée par sa transaction) : elle n'a pas à repartir vers lui. */
const REMOTE = new WeakSet<object>();
export const isRemoteWrite = (tx: Transaction | undefined): boolean => { for (let t = tx as (Transaction & { parent?: Transaction }) | undefined; t; t = t.parent) if (REMOTE.has(t)) return true; return false; };
const pause = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * 3.15 : applique une page de lignes en une seule transaction. Les cas simples (nouveau, inchangé ici, supprimé) couvrent presque tout ;
 * les autres (changements des deux côtés, fichiers, réglages) sont rendus à applyRemote, ligne par ligne.
 */
async function applyBatch(rows: RemoteRow[], o: SyncOptions): Promise<{ done: number; rest: RemoteRow[] }> {
  const active = new Set<SyncTable>(activeTables(o));
  const groups = new Map<SyncTable, { row: RemoteRow; pk: string; k: string }[]>();
  const rest: RemoteRow[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row.type.startsWith('b3_') || !row.natural_key) continue;
    const sep = row.natural_key.indexOf(':');
    const t = row.natural_key.slice(0, sep) as SyncTable;
    if (!active.has(t) || TYPE(t) !== row.type) continue;
    if (t === 'settings' || BLOB_TABLES.includes(t) || seen.has(row.natural_key)) { rest.push(row); continue; }
    seen.add(row.natural_key);
    const g = groups.get(t) ?? []; g.push({ row, pk: row.natural_key.slice(sep + 1), k: row.natural_key }); groups.set(t, g);
  }
  let done = 0;
  if (!groups.size) return { done, rest };
  const names = [...groups.keys()];
  await db.transaction('rw', [...names.map(table), db.syncShadow], async () => {
    REMOTE.add(Dexie.currentTransaction);
    for (const t of names) {
      const g = groups.get(t)!;
      const [shadows, locals] = await Promise.all([db.syncShadow.bulkGet(g.map((x) => x.k)), table(t).bulkGet(g.map((x) => x.pk))]);
      const putRows: Record<string, unknown>[] = [], putShadows: SyncShadow[] = [], delRows: string[] = [], delShadows: string[] = [];
      g.forEach(({ row, pk, k }, i) => {
        const sh = shadows[i], local = locals[i] ? toData(t, locals[i]!) : null, data = row.data ?? {};
        const untouched = !!local && !!sh && eq(local, sh.data); // rien changé ici depuis le dernier échange
        if (row.deleted) {
          if (!local) { if (sh) delShadows.push(k); done++; } else if (untouched) { delRows.push(pk); delShadows.push(k); done++; } else rest.push(row);
          return;
        }
        const next: SyncShadow = { k, table: t, pk, objectId: row.id, rev: row.rev, data };
        if (sh && eq(data, sh.data)) { if (sh.rev !== row.rev || sh.objectId !== row.id) putShadows.push({ ...next, rev: Math.max(sh.rev, row.rev) }); done++; return; }
        if ((!local && !sh) || untouched) { putRows.push({ ...data, [pkOf(t)]: pk }); putShadows.push(next); done++; return; }
        rest.push(row);
      });
      if (delRows.length) await table(t).bulkDelete(delRows);
      if (putRows.length) await table(t).bulkPut(putRows);
      if (delShadows.length) await db.syncShadow.bulkDelete(delShadows);
      if (putShadows.length) await db.syncShadow.bulkPut(putShadows);
    }
  });
  return { done, rest };
}

async function pullAll(remote: Remote, o: SyncOptions): Promise<number> {
  let since = await meta<number>('lastRev', 0), n = 0;
  for (;;) {
    const rows = await remote.pull(since, 500);
    const { done, rest } = await applyBatch(rows, o);
    n += done;
    for (const r of rest) if (await applyRemote(remote, r, o)) n++;
    for (const r of rows) since = Math.max(since, r.rev);
    await pause(); // l'écran reste réactif entre deux pages
    await setMeta('lastRev', since);
    if (rows.length < 500) return n;
  }
}

async function retryFiles(remote: Remote) {
  const pending = await meta<string[]>('pendingFiles', []);
  if (!pending.length) return 0;
  const done = new Set<string>();
  for (const id of pending) {
    const vaultFile = id.startsWith('vaultFiles:'), pk = vaultFile ? id.slice(11) : id;
    const shadow = () => db.syncShadow.get(vaultFile ? id : `files:${id}`);
    try {
      if (!(await shadow())) { done.add(id); continue; } // supprimé du compte entre-temps
      const blob = await remote.download(filePath(remote.uid, pk)), sh = await shadow();
      if (sh) await writeLocal(vaultFile ? 'vaultFiles' : 'files', pk, sh.data, blob);
      done.add(id);
    } catch { /* gardé en attente */ }
  }
  // Relu au moment d'écrire : une lecture menée en parallèle a pu ajouter des fichiers en attente.
  return db.transaction('rw', db.syncMeta, async () => {
    const left = (await meta<string[]>('pendingFiles', [])).filter((id) => !done.has(id));
    await setMeta('pendingFiles', left);
    return left.length;
  });
}

async function pushAll(remote: Remote, o: SyncOptions, blobs: boolean): Promise<{ pushed: number; conflicts: number; rejected: number }> {
  const ops: { op: PushOp; t: SyncTable; pk: string; data?: Record<string, unknown> }[] = [];
  for (const t of activeTables(o)) {
    if (BLOB_TABLES.includes(t) !== blobs) continue;
    const keys = o.only ? [...(o.only.get(t) ?? [])] : null;
    if (keys && !keys.length) continue;
    const rows = t === 'settings' ? [await db.settings.get('main')].filter(Boolean) as unknown as Record<string, unknown>[]
      : keys ? (await table(t).bulkGet(keys)).filter((x): x is Record<string, unknown> => !!x) : await table(t).toArray();
    const known = keys ? (await db.syncShadow.bulkGet(keys.map((pk) => `${t}:${pk}`))).filter((x): x is SyncShadow => !!x) : await db.syncShadow.where('table').equals(t).toArray();
    const shadows = new Map(known.map((s) => [s.pk, s]));
    let looked = 0;
    const seen = new Set<string>();
    for (const row of rows) {
      if (++looked % 200 === 0) await pause();
      const pk = t === 'settings' ? 'main' : String(row[pkOf(t)]);
      seen.add(pk);
      const data = toData(t, row), sh = shadows.get(pk);
      // Appareil tout juste mis à jour : l'ancienne version avait reçu les domaines sans les garder. On les reprend au lieu de les effacer du compte.
      if (t === 'settings' && data.atlasDomains === undefined && sh?.data.atlasDomains != null) {
        data.atlasDomains = sh.data.atlasDomains;
        await db.settings.update('main', { atlasDomains: sh.data.atlasDomains } as never);
      }
      const objectId = sh?.objectId ?? await objectIdOf(t, pk, remote.uid);
      const base = { op_id: crypto.randomUUID(), object_id: objectId, type: TYPE(t), natural_key: `${t}:${pk}` };
      if (!sh) {
        if (BLOB_TABLES.includes(t) && row.blob instanceof Blob) await remote.upload(filePath(remote.uid, pk), row.blob);
        ops.push({ op: { ...base, kind: 'upsert', patch: data, base: {}, base_rev: null }, t, pk, data });
      } else if (!eq(data, sh.data)) {
        const patch: Record<string, unknown> = {}, was: Record<string, unknown> = {};
        for (const key of new Set([...Object.keys(data), ...Object.keys(sh.data)])) {
          if (!eq(data[key], sh.data[key])) { patch[key] = data[key] ?? null; was[key] = sh.data[key] ?? null; }
        }
        ops.push({ op: { ...base, kind: 'upsert', patch, base: was, base_rev: sh.rev }, t, pk, data });
      }
    }
    // Fichiers pas encore téléchargés : absents ici, mais pas supprimés (relu après les ombres, puis présence revérifiée).
    const waiting = new Set(blobs ? await meta<string[]>('pendingFiles', []) : []);
    if (t !== 'settings') for (const [pk, sh] of shadows) if (!seen.has(pk)) {
      if (blobs && (waiting.has(t === 'files' ? pk : `${t}:${pk}`) || await table(t).get(pk))) continue;
      ops.push({ op: { op_id: crypto.randomUUID(), object_id: sh.objectId, type: TYPE(t), kind: 'delete', natural_key: `${t}:${pk}`, base_rev: sh.rev }, t, pk });
    }
  }
  let conflicts = 0, rejected = 0;
  for (let i = 0; i < ops.length; i += BATCH) {
    const chunk = ops.slice(i, i + BATCH);
    const results = await remote.push(chunk.map((c) => c.op));
    const byOp = new Map(results.map((r) => [r.op_id, r]));
    for (const c of chunk) {
      const r = byOp.get(c.op.op_id);
      if (!r) continue;
      const k = `${c.t}:${c.pk}`;
      if (r.status === 'conflict') { conflicts++; continue; } // la prochaine lecture apporte l'état du serveur et fusionne
      if (r.status === 'rejected') { rejected++; await db.syncShadow.delete(k); continue; } // identifiant d'un autre compte : rien n'est écrit chez lui ; renvoyé ensuite sous l'identifiant de ce compte
      if (c.op.kind === 'delete') {
        await db.syncShadow.delete(k);
        if (BLOB_TABLES.includes(c.t)) await remote.remove?.(filePath(remote.uid, c.pk)).catch(() => { /* fichier déjà absent */ }); // le fichier quitte aussi le serveur
      }
      else await db.syncShadow.put({ k, table: c.t, pk: c.pk, objectId: r.object_id, rev: r.rev, data: c.data! });
    }
  }
  return { pushed: ops.length - rejected, conflicts, rejected };
}

/** Un cycle sans le contenu des fichiers : lire ce qui a changé ailleurs, fusionner, envoyer ce qui a changé ici. */
export async function syncData(remote: Remote, o: SyncOptions): Promise<SyncReport> {
  // Nouveau type de données : l'ancienne version avait passé ces lignes sans les garder, on relit donc le compte une fois.
  if (await meta<number>('typesVersion', 0) < TYPES_VERSION) { await resetCursor(); await setMeta('typesVersion', TYPES_VERSION); }
  let pulled = await pullAll(remote, o);
  const { pushed, conflicts, rejected } = await pushAll(remote, o, false);
  if (conflicts) { pulled += await pullAll(remote, o); await pushAll(remote, o, false); }
  await setMeta('lastSync', new Date().toISOString());
  return { pulled, pushed, conflicts: await db.syncConflicts.count(), pendingFiles: (await meta<string[]>('pendingFiles', [])).length, rejected };
}

/** Fichiers et photos : envois et téléchargements, menés à part pour ne jamais retarder les données (3.17.1). */
export async function syncFiles(remote: Remote, o: SyncOptions): Promise<{ pushed: number; conflicts: number; rejected: number; pendingFiles: number }> {
  const r = await pushAll(remote, o, true);
  return { ...r, pendingFiles: await retryFiles(remote) };
}

/** Données puis fichiers, à la suite. */
export async function syncOnce(remote: Remote, o: SyncOptions): Promise<SyncReport> {
  const r = await syncData(remote, o);
  let f = await syncFiles(remote, o);
  const { pushed, rejected } = f;
  if (f.conflicts) { r.pulled += await pullAll(remote, o); f = await syncFiles(remote, o); }
  return { ...r, pushed: r.pushed + pushed, rejected: (r.rejected ?? 0) + rejected, conflicts: await db.syncConflicts.count(), pendingFiles: f.pendingFiles };
}

/** Reprend la version de l'autre appareil pour un conflit de champs. */
export async function takeRemote(c: SyncConflict) {
  if (c.kind !== 'field') return;
  const t = c.table as SyncTable;
  const row = t === 'settings' ? await db.settings.get('main') : await table(t).get(c.pk);
  if (row) {
    const data = toData(t, row as Record<string, unknown>);
    for (const [k, v] of Object.entries(c.fields)) { if (v.remote === undefined) delete data[k]; else data[k] = v.remote; }
    await writeLocal(t, c.pk, data);
  }
  await db.syncConflicts.delete(c.id);
}
export const dismissConflict = (id: string) => db.syncConflicts.delete(id);
export const syncMeta = meta;
