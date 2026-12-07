import type { BykDB } from '../db/db';

export const EXPORT_FORMAT = 'byakugan-export';
export const EXPORT_VERSION = 1;

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Export complet versionné : objets (y compris corbeille et marqueurs), file en attente, conflits. */
export async function buildFullExport(db: BykDB, ownerId: string) {
  const [objects, outbox, conflicts] = await Promise.all([db.objects.toArray(), db.outbox.toArray(), db.conflicts.toArray()]);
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
    partial: false, attachments: 'non incluses (aucune pièce jointe en V0.1)',
    counts, sha256: await sha256(body), ...payload,
  };
}

export function download(name: string, content: string, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
