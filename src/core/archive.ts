import type { BykDB } from '../db/db';
import type { Repo } from '../db/repo';
import { buildFullExport, sha256Bytes } from './exporter';
import type { ImportPlan } from './importer';

/**
 * Sauvegarde avec fichiers (§15.4) : une archive ZIP « stockée » (sans compression, lisible par tout outil ZIP)
 * contenant `export.json` (l'export complet habituel) et `fichiers/<id>` pour chaque pièce jointe présente sur
 * cet appareil. Les fichiers seulement sur le serveur ne sont pas téléchargés : ils sont listés comme non inclus.
 * Aucune dépendance externe.
 */
export const ARCHIVE_JSON = 'export.json';
const FILE_DIR = 'fichiers/';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(d: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = CRC_TABLE[(c ^ d[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosTime(d: Date): [number, number] {
  return [(d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()];
}

/** ZIP sans compression (méthode 0), noms en UTF-8. */
export function zipStore(entries: { name: string; data: Uint8Array }[], when = new Date()): Uint8Array {
  const enc = new TextEncoder();
  const [time, date] = dosTime(when);
  const locals: Uint8Array[] = []; const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name); const crc = crc32(e.data); const size = e.data.length;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, size, true);
    lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, size, true); ch.setUint32(24, size, true);
    ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
    locals.push(new Uint8Array(lh.buffer), name, e.data);
    centrals.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + size;
  }
  const cdSize = centrals.reduce((n, b) => n + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  const parts = [...locals, ...centrals, new Uint8Array(end.buffer)];
  const out = new Uint8Array(parts.reduce((n, b) => n + b.length, 0));
  let p = 0; for (const b of parts) { out.set(b, p); p += b.length; }
  return out;
}

/** Lecture d'une archive produite par `zipStore` (méthode 0). Un fichier compressé ou altéré est refusé clairement. */
export function unzipStore(bytes: Uint8Array): Map<string, Uint8Array> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Archive illisible : ce n’est pas un fichier ZIP.');
  const count = v.getUint16(eocd + 10, true); let p = v.getUint32(eocd + 16, true);
  const dec = new TextDecoder(); const out = new Map<string, Uint8Array>();
  for (let i = 0; i < count; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('Archive illisible : répertoire central altéré.');
    const method = v.getUint16(p + 10, true); const crc = v.getUint32(p + 16, true); const size = v.getUint32(p + 20, true);
    const nlen = v.getUint16(p + 28, true); const xlen = v.getUint16(p + 30, true); const clen = v.getUint16(p + 32, true); const off = v.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nlen));
    if (method !== 0) throw new Error(`« ${name} » est compressé : utilise l’archive telle que BYAKUGAN l’a produite.`);
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
    const data = bytes.slice(start, start + size);
    if (crc32(data) !== crc) throw new Error(`« ${name} » est altéré (contrôle CRC).`);
    out.set(name, data);
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

/** Construit l'archive : export complet + fichiers présents sur cet appareil. */
export async function buildArchive(db: BykDB, ownerId: string) {
  const exp = await buildFullExport(db, ownerId);
  const blobs = await db.blobs.toArray();
  const atts = new Map((await db.objects.where('type').equals('attachment').toArray()).filter((o) => !o.deleted).map((o) => [o.id, o]));
  const files: { name: string; data: Uint8Array }[] = [];
  for (const b of blobs) if (atts.has(b.id)) files.push({ name: `${FILE_DIR}${b.id}`, data: new Uint8Array(await b.blob.arrayBuffer()) });
  const inc = new Set(files.map((f) => f.name.slice(FILE_DIR.length)));
  const serverOnly = [...atts.values()].filter((o) => !inc.has(o.id) && o.data.uploaded === true).length;
  const absent = [...atts.values()].filter((o) => !inc.has(o.id) && o.data.uploaded !== true).length;
  const json = { ...exp, attachments: { ...exp.attachments, files: 'inclus dans l’archive (fichiers présents sur cet appareil)', included: inc.size, serverOnlyNotIncluded: serverOnly, absentNotIncluded: absent } };
  const zip = zipStore([{ name: ARCHIVE_JSON, data: new TextEncoder().encode(JSON.stringify(json, null, 2)) }, ...files]);
  return { zip, included: inc.size, serverOnly, absent, bytes: zip.length };
}

/** Lit une archive : texte de l'export et fichiers par identifiant d'origine. */
export function readArchive(bytes: Uint8Array): { text: string; files: Map<string, Uint8Array> } {
  const entries = unzipStore(bytes);
  const j = entries.get(ARCHIVE_JSON);
  if (!j) throw new Error(`Archive sans ${ARCHIVE_JSON} : ce n’est pas une sauvegarde BYAKUGAN.`);
  const files = new Map<string, Uint8Array>();
  for (const [name, data] of entries) if (name.startsWith(FILE_DIR)) files.set(name.slice(FILE_DIR.length), data);
  return { text: new TextDecoder().decode(j), files };
}

export const isZip = (b: Uint8Array) => b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;

/**
 * Après l'import des objets : remet sur l'appareil les fichiers des pièces jointes présentes. L'empreinte SHA-256
 * de chaque fichier est comparée à celle de la pièce jointe ; un fichier différent n'est pas enregistré.
 * Un fichier déjà présent ici n'est pas remplacé. Un fichier qui n'est pas sur le serveur de ce compte est mis
 * en attente d'envoi.
 */
export async function restoreFiles(repo: Repo, plan: ImportPlan, files: Map<string, Uint8Array>) {
  let restored = 0, already = 0; const altered: string[] = []; let missing = 0;
  for (const it of plan.items) {
    if (it.type !== 'attachment' || it.action === 'skip') continue;
    const cur = await repo.db.objects.get(it.id);
    if (!cur || cur.deleted) continue;
    const data = files.get(it.srcId);
    if (!data) { if (cur.data.uploaded !== true && !(await repo.db.blobs.get(it.id))) missing += 1; continue; }
    if (await repo.db.blobs.get(it.id)) { already += 1; continue; }
    if (typeof cur.data.sha256 === 'string' && (await sha256Bytes(data)) !== cur.data.sha256) { altered.push(String(cur.data.name ?? it.id)); continue; }
    const blob = new Blob([data as BlobPart], { type: String(cur.data.mime ?? 'application/octet-stream') });
    await repo.db.blobs.put({ id: it.id, blob, state: cur.data.uploaded === true ? 'synced' : 'pending', updatedAt: new Date().toISOString() });
    restored += 1;
  }
  return { restored, already, altered, missing };
}
