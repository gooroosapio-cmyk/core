import { useSharedList } from './live';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, nowIso, uid } from './db';
import { saving } from './save';
import { secretCheck } from '../domain/resources';
import type { VaultDoc, VaultFile, VaultKind } from './types';

/** Coffre : documents importants sur l'appareil, et dans le compte si l'utilisateur l'a accepté (réglage vaultSync) ; exclus des exports par défaut. */
export const VAULT_KINDS: { key: VaultKind; label: string; icon: 'idcard' | 'passport' | 'car' | 'wallet' | 'receipt' | 'file' | 'vault' }[] = [
  { key: 'identite', label: "Pièce d'identité", icon: 'idcard' },
  { key: 'passeport', label: 'Passeport', icon: 'passport' },
  { key: 'permis', label: 'Permis', icon: 'car' },
  { key: 'carte', label: 'Carte', icon: 'wallet' },
  { key: 'facture', label: 'Facture', icon: 'receipt' },
  { key: 'papier', label: 'Papier important', icon: 'file' },
  { key: 'autre', label: 'Autre', icon: 'vault' },
];
export const vaultKind = (k: VaultKind) => VAULT_KINDS.find((x) => x.key === k) ?? VAULT_KINDS[6];
export const MAX_VAULT_FILE = 15 * 1024 * 1024;

export const useVault = () => useSharedList('vault', () => db.vault.toArray());
export const useVaultFiles = (docId: string) => useLiveQuery(() => db.vaultFiles.where('docId').equals(docId).toArray(), [docId]) ?? [];

const ISO = /^\d{4}-\d{2}-\d{2}$/;
function guard(d: Partial<VaultDoc>) {
  for (const t of [d.title, d.holder, d.issuer, d.note]) {
    const hit = t ? secretCheck(t) : null;
    if (hit) throw new Error(`Ce champ semble contenir ${hit}. Le coffre garde des documents, jamais de mots de passe, codes ou phrases de récupération.`);
  }
  for (const x of [d.issued, d.expires]) if (x && !ISO.test(x)) throw new Error('Date invalide.');
}

export type VaultDraft = Pick<VaultDoc, 'kind' | 'title'> & Partial<Omit<VaultDoc, 'id' | 'createdAt' | 'updatedAt'>>;

export const createVaultDoc = (d: VaultDraft, files: File[] = []) => saving(async () => {
  if (!d.title.trim()) throw new Error('Donne un nom au document.');
  guard(d);
  for (const f of files) if (f.size > MAX_VAULT_FILE) throw new Error(`« ${f.name} » dépasse 15 Mo.`);
  const now = nowIso();
  const doc: VaultDoc = { holder: '', issuer: '', issued: null, expires: null, note: '', coverId: null, blur: false, pinned: false, ...d, title: d.title.trim(), id: uid(), createdAt: now, updatedAt: now };
  const recs: VaultFile[] = files.map((f) => ({ id: uid(), docId: doc.id, name: f.name || 'document', type: f.type || 'application/octet-stream', size: f.size, blob: f, createdAt: now }));
  doc.coverId = recs.find((r) => r.type.startsWith('image/'))?.id ?? recs[0]?.id ?? null;
  await db.transaction('rw', db.vault, db.vaultFiles, async () => { await db.vault.add(doc); await db.vaultFiles.bulkAdd(recs); });
  return doc;
});

export const updateVaultDoc = (id: string, p: Partial<VaultDoc>) => saving(async () => {
  guard(p);
  await db.vault.update(id, { ...p, updatedAt: nowIso() });
});

export const addVaultFiles = (docId: string, files: File[]) => saving(async () => {
  for (const f of files) if (f.size > MAX_VAULT_FILE) throw new Error(`« ${f.name} » dépasse 15 Mo.`);
  const now = nowIso();
  const recs: VaultFile[] = files.map((f) => ({ id: uid(), docId, name: f.name || 'document', type: f.type || 'application/octet-stream', size: f.size, blob: f, createdAt: now }));
  await db.vaultFiles.bulkAdd(recs);
  const d = await db.vault.get(docId);
  if (d && !d.coverId && recs[0]) await db.vault.update(docId, { coverId: (recs.find((r) => r.type.startsWith('image/')) ?? recs[0]).id, updatedAt: now });
});

export const deleteVaultFile = (f: VaultFile) => saving(async () => {
  await db.vaultFiles.delete(f.id);
  const d = await db.vault.get(f.docId);
  if (d?.coverId === f.id) { const next = await db.vaultFiles.where('docId').equals(f.docId).first(); await db.vault.update(f.docId, { coverId: next?.id ?? null }); }
});

export const deleteVaultDoc = (id: string) => saving(async () => {
  await db.transaction('rw', db.vault, db.vaultFiles, async () => { await db.vaultFiles.where('docId').equals(id).delete(); await db.vault.delete(id); });
});

/** Documents expirés ou expirant sous `days` jours. */
export function expiring(docs: VaultDoc[], today: string, days = 60) {
  const lim = new Date(Date.parse(today + 'T00:00:00Z') + days * 864e5).toISOString().slice(0, 10);
  return docs.filter((d) => d.expires && d.expires <= lim).sort((a, b) => a.expires!.localeCompare(b.expires!));
}
