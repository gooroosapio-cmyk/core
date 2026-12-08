import { v4 as uuidv4 } from 'uuid';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { BykDB } from '../db/db';
import type { Repo } from '../db/repo';
import type { LocalObject } from './types';
import { sha256Bytes } from './exporter';

/**
 * Pièces jointes (§15.2) : le fichier est d'abord gardé sur l'appareil (utilisable hors ligne), puis envoyé
 * dans le stockage privé Supabase (`attachments/<compte>/<id>`, accès limité au propriétaire).
 * L'objet `attachment` (métadonnées) se synchronise comme les autres ; un fichier absent de l'appareil
 * est signalé « non téléchargé », jamais présenté comme disponible.
 */
export const BUCKET = 'attachments';
export const MAX_BYTES = 10 * 1024 * 1024;

export type AttState = 'local-pending' | 'local' | 'remote' | 'missing';
export async function stateOf(db: BykDB, o: LocalObject): Promise<AttState> {
  const b = await db.blobs.get(o.id);
  if (b) return b.state === 'pending' ? 'local-pending' : 'local';
  return o.data.uploaded === true ? 'remote' : 'missing';
}

export async function addAttachment(repo: Repo, target: LocalObject, file: File | Blob, name: string): Promise<string> {
  if (file.size > MAX_BYTES) throw new Error(`Fichier trop volumineux (${(file.size / 1e6).toFixed(1)} Mo) : 10 Mo au maximum.`);
  if (file.size === 0) throw new Error('Fichier vide.');
  const id = uuidv4();
  const hash = await sha256Bytes(await file.arrayBuffer());
  await repo.db.blobs.put({ id, blob: file, state: 'pending', updatedAt: new Date().toISOString() });
  await repo.create('attachment', {
    targetId: target.id, targetType: target.type, name: name.slice(0, 200), mime: file.type || 'application/octet-stream', size: file.size,
    sha256: hash, path: `${repo.ownerId}/${id}`, uploaded: false, note: null,
  }, { id });
  return id;
}

/** Envoie les fichiers en attente et nettoie les fichiers dont la pièce jointe a été supprimée. */
export async function flushUploads(repo: Repo, client: SupabaseClient): Promise<number> {
  let sent = 0;
  for (const b of await repo.db.blobs.toArray()) {
    const o = await repo.db.objects.get(b.id);
    if (!o || o.deleted) { await repo.db.blobs.delete(b.id); continue; }
    if (b.state !== 'pending') continue;
    const { error } = await client.storage.from(BUCKET).upload(String(o.data.path), b.blob, { upsert: true, contentType: String(o.data.mime ?? 'application/octet-stream') });
    if (error) continue; // nouvel essai au prochain passage
    await repo.db.blobs.update(b.id, { state: 'synced', updatedAt: new Date().toISOString() });
    if (o.data.uploaded !== true) await repo.update(o.id, { uploaded: true, uploadedAt: new Date().toISOString() });
    sent += 1;
  }
  return sent;
}

/** Fichier de la pièce jointe : sur l'appareil, sinon téléchargé (en ligne) puis gardé localement. */
export async function fileOf(repo: Repo, client: SupabaseClient, o: LocalObject): Promise<Blob> {
  const b = await repo.db.blobs.get(o.id);
  if (b) return b.blob;
  if (o.data.uploaded !== true) throw new Error('Fichier pas encore envoyé depuis l’appareil d’origine.');
  const { data, error } = await client.storage.from(BUCKET).download(String(o.data.path));
  if (error || !data) throw new Error('Téléchargement impossible (hors ligne ou fichier indisponible).');
  if (typeof o.data.sha256 === 'string' && (await sha256Bytes(await data.arrayBuffer())) !== o.data.sha256) throw new Error('Fichier reçu altéré (empreinte différente) : non enregistré.');
  await repo.db.blobs.put({ id: o.id, blob: data, state: 'synced', updatedAt: new Date().toISOString() });
  return data;
}

/** Suppression définitive : le fichier distant d'abord (en ligne), puis la copie locale et les métadonnées. */
export async function removeAttachment(repo: Repo, client: SupabaseClient, o: LocalObject): Promise<void> {
  if (o.data.uploaded === true) {
    const { error } = await client.storage.from(BUCKET).remove([String(o.data.path)]);
    if (error) throw new Error('Suppression du fichier distant impossible (connexion requise). Rien n’a été supprimé.');
  }
  await repo.db.blobs.delete(o.id);
  await repo.purge(o.id);
}
