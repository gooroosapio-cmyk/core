import type { BykDB } from '../db/db';

export const EXPORT_FORMAT = 'byakugan-export';
export const EXPORT_VERSION = 1;

export async function sha256Bytes(data: ArrayBuffer | Uint8Array) {
  const buf = await crypto.subtle.digest('SHA-256', data as BufferSource);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export const sha256 = (text: string) => sha256Bytes(new TextEncoder().encode(text));

/** Export complet versionné : objets (y compris corbeille et marqueurs), file en attente, conflits. */
export async function buildFullExport(db: BykDB, ownerId: string) {
  const [objects, outbox, conflicts, blobs] = await Promise.all([db.objects.toArray(), db.outbox.toArray(), db.conflicts.toArray(), db.blobs.toArray()]);
  const local = new Set(blobs.map((b) => b.id));
  const att = objects.filter((o) => o.type === 'attachment' && !o.deleted);
  const payload = {
    objects: objects.map((o) => ({ id: o.id, type: o.type, data: o.data, naturalKey: o.naturalKey ?? null, deleted: o.deleted,
      createdAt: o.createdAt, updatedAt: o.updatedAt, serverRev: o.server?.rev ?? null, pending: o.pending })),
    pendingOps: outbox,
    conflicts,
  };
  const body = JSON.stringify(payload);
  const counts: Record<string, number> = {};
  for (const o of objects) if (!o.deleted) counts[o.type] = (counts[o.type] ?? 0) + 1;
  return {
    format: EXPORT_FORMAT, version: EXPORT_VERSION, schema: 1, app: __APP_VERSION__,
    exportedAt: new Date().toISOString(), ownerId, timezone: 'Africa/Abidjan',
    partial: false,
    attachments: {
      files: 'non inclus dans ce fichier (métadonnées et empreintes seulement)',
      count: att.length,
      uploaded: att.filter((o) => o.data.uploaded === true).length,
      onlyOnThisDevice: att.filter((o) => o.data.uploaded !== true && local.has(o.id)).length,
    },
    counts, sha256: await sha256(body), ...payload,
  };
}

export function download(name: string, content: string | Blob, mime = 'application/json') {
  const url = URL.createObjectURL(typeof content === 'string' ? new Blob([content], { type: mime }) : content);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
