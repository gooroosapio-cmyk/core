import { useSharedList } from './live';
import { db, nowIso, uid } from './db';
import { saving } from './save';
import { sensitiveCheck } from '../domain/finance';
import { secretCheck } from '../domain/resources';
import type { Debtor, FinAccount, FinBalance, FinItem, FinMove, FinPayment, FinPoint } from './types';

/** Ressources financières : comptes, soldes, points hebdomadaires, bilan, débiteurs, dépenses. Tout reste local par défaut. */
export const useFinAccounts = () => useSharedList('finAccounts', () => db.finAccounts.orderBy('order').toArray());
export const useFinBalances = () => useSharedList('finBalances', () => db.finBalances.toArray());
export const useFinPoints = () => useSharedList('finPoints', () => db.finPoints.toArray());
export const useFinItems = () => useSharedList('finItems', () => db.finItems.toArray());
export const useDebtors = () => useSharedList('debtors', () => db.debtors.toArray());
export const useFinMoves = () => useSharedList('finMoves', () => db.finMoves.orderBy('date').reverse().toArray());

const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** Aucun numéro de carte ou de compte complet, code PIN, mot de passe, phrase de récupération ni clé. */
function guard(...texts: (string | null | undefined)[]) {
  for (const t of texts) {
    if (!t) continue;
    const hit = sensitiveCheck(t) ?? secretCheck(t);
    if (hit) throw new Error(`Ce champ semble contenir ${hit}. N’enregistre jamais de numéro complet, de code ou de mot de passe : un nom ou les 4 derniers chiffres suffisent.`);
  }
}
const money = (n: number, what = 'Montant') => { if (!Number.isFinite(n)) throw new Error(`${what} invalide.`); return Math.round(n * 100) / 100; };
const day = (d: string) => { if (!ISO.test(d)) throw new Error('Date invalide.'); return d; };

// ---------- Comptes ----------
export const createAccount = (d: Pick<FinAccount, 'name' | 'kind' | 'currency'> & Partial<FinAccount>, opening?: { date: string; amount: number }) => saving(async () => {
  guard(d.name, d.institution, d.note);
  const now = nowIso();
  const a: FinAccount = { id: uid(), institution: '', note: '', archived: false, order: Date.now(), createdAt: now, updatedAt: now, ...d, name: d.name.trim() || 'Compte sans nom' };
  await db.transaction('rw', db.finAccounts, db.finBalances, async () => {
    await db.finAccounts.add(a);
    if (opening) await db.finBalances.add({ id: uid(), accountId: a.id, date: day(opening.date), amount: money(opening.amount, 'Solde'), createdAt: now, updatedAt: now });
  });
  return a;
});
export const updateAccount = (id: string, patch: Partial<FinAccount>) => saving(async () => {
  guard(patch.name, patch.institution, patch.note);
  await db.finAccounts.update(id, { ...patch, updatedAt: nowIso() });
});
/** Suppression d'un compte et de ses soldes (l'interface fait confirmer avant). */
export const deleteAccount = (id: string) => saving(() => db.transaction('rw', db.finAccounts, db.finBalances, async () => {
  await db.finBalances.where('accountId').equals(id).delete();
  await db.finAccounts.delete(id);
}));

/** Solde à une date : remplace celui du même jour s'il existe (un seul relevé par compte et par jour). */
export const setBalance = (accountId: string, date: string, amount: number) => saving(() => db.transaction('rw', db.finBalances, async () => {
  const same = (await db.finBalances.where('accountId').equals(accountId).toArray()).find((b) => b.date === date);
  const now = nowIso();
  if (same) { await db.finBalances.update(same.id, { amount: money(amount, 'Solde'), updatedAt: now }); return same.id; }
  const b: FinBalance = { id: uid(), accountId, date: day(date), amount: money(amount, 'Solde'), createdAt: now, updatedAt: now };
  await db.finBalances.add(b);
  return b.id;
}));
export const deleteBalance = (id: string) => saving(() => db.finBalances.delete(id));

/** Point hebdomadaire : un solde par compte renseigné, à la même date, et une note facultative. */
export const savePoint = (date: string, amounts: Record<string, number>, note: string) => saving(async () => {
  guard(note);
  day(date);
  const now = nowIso();
  await db.transaction('rw', db.finBalances, db.finPoints, async () => {
    for (const [accountId, amount] of Object.entries(amounts)) {
      const same = (await db.finBalances.where('accountId').equals(accountId).toArray()).find((b) => b.date === date);
      if (same) await db.finBalances.update(same.id, { amount: money(amount, 'Solde'), updatedAt: now });
      else await db.finBalances.add({ id: uid(), accountId, date, amount: money(amount, 'Solde'), createdAt: now, updatedAt: now });
    }
    const p = await db.finPoints.where('date').equals(date).first();
    if (p) await db.finPoints.update(p.id, { note: note.trim().slice(0, 1000), updatedAt: now });
    else if (note.trim()) await db.finPoints.add({ id: uid(), date, note: note.trim().slice(0, 1000), createdAt: now, updatedAt: now } satisfies FinPoint);
  });
});
/** Supprime un point : ses soldes du jour et sa note. */
export const deletePoint = (date: string) => saving(() => db.transaction('rw', db.finBalances, db.finPoints, async () => {
  await db.finBalances.where('date').equals(date).delete();
  await db.finPoints.where('date').equals(date).delete();
}));

// ---------- Bilan : possessions, dettes, créances ----------
export type ItemDraft = Pick<FinItem, 'kind' | 'name' | 'amount' | 'currency'> & Partial<FinItem>;
export const createItem = (d: ItemDraft) => saving(async () => {
  guard(d.name, d.note, d.counterpart, d.category);
  checkPhoto(d.photo);
  const now = nowIso();
  const i: FinItem = {
    id: uid(), category: '', date: now.slice(0, 10), due: null, counterpart: '', debtorId: null, payments: [], closed: false, note: '',
    createdAt: now, updatedAt: now, ...d, name: d.name.trim() || 'Sans nom', amount: money(d.amount),
  };
  if (i.amount < 0) throw new Error('Le montant doit être positif.');
  await db.finItems.add(i);
  return i;
});
const PHOTO = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;
const checkPhoto = (p: string | null | undefined) => { if (p && (!PHOTO.test(p) || p.length > 250_000)) throw new Error('Miniature invalide ou trop lourde.'); };
export const updateItem = (id: string, patch: Partial<FinItem>) => saving(async () => {
  guard(patch.name, patch.note, patch.counterpart, patch.category);
  checkPhoto(patch.photo);
  if (patch.amount !== undefined) { patch.amount = money(patch.amount); if (patch.amount < 0) throw new Error('Le montant doit être positif.'); }
  await db.finItems.update(id, { ...patch, updatedAt: nowIso() });
});
export const deleteItem = (id: string) => saving(() => db.finItems.delete(id));
export const addPayment = (id: string, date: string, amount: number, note = '') => saving(() => db.transaction('rw', db.finItems, async () => {
  guard(note);
  const i = await db.finItems.get(id);
  if (!i) throw new Error('Élément introuvable.');
  const p: FinPayment = { id: uid(), date: day(date), amount: money(amount), note: note.trim().slice(0, 200) };
  if (p.amount <= 0) throw new Error('Le montant doit être positif.');
  await db.finItems.put({ ...i, payments: [...i.payments, p].sort((a, b) => a.date.localeCompare(b.date)), updatedAt: nowIso() });
}));
export const removePayment = (id: string, paymentId: string) => saving(() => db.transaction('rw', db.finItems, async () => {
  const i = await db.finItems.get(id);
  if (!i) return;
  await db.finItems.put({ ...i, payments: i.payments.filter((p) => p.id !== paymentId), updatedAt: nowIso() });
}));

// ---------- Débiteurs ----------
export const createDebtor = (d: Pick<Debtor, 'name'> & Partial<Debtor>) => saving(async () => {
  guard(d.name, d.contact, d.note);
  const now = nowIso();
  const x: Debtor = { id: uid(), contact: '', risk: 2, note: '', createdAt: now, updatedAt: now, ...d, name: d.name.trim() || 'Sans nom' };
  await db.debtors.add(x);
  return x;
});
export const updateDebtor = (id: string, patch: Partial<Debtor>) => saving(async () => {
  guard(patch.name, patch.contact, patch.note);
  await db.debtors.update(id, { ...patch, updatedAt: nowIso() });
});
/** Supprime le débiteur ; ses créances restent, sans débiteur rattaché. */
export const deleteDebtor = (id: string) => saving(() => db.transaction('rw', db.debtors, db.finItems, async () => {
  const now = nowIso();
  for (const i of await db.finItems.where('debtorId').equals(id).toArray()) await db.finItems.update(i.id, { debtorId: null, updatedAt: now });
  await db.debtors.delete(id);
}));

// ---------- Dépenses et revenus détaillés ----------
export const createMove = (d: Pick<FinMove, 'kind' | 'date' | 'amount' | 'currency'> & Partial<FinMove>) => saving(async () => {
  guard(d.label, d.category);
  const now = nowIso();
  const m: FinMove = { id: uid(), category: '', label: '', accountId: null, createdAt: now, updatedAt: now, ...d, date: day(d.date), amount: money(d.amount) };
  if (m.amount <= 0) throw new Error('Le montant doit être positif.');
  await db.finMoves.add(m);
  return m;
});
export const updateMove = (id: string, patch: Partial<FinMove>) => saving(async () => {
  guard(patch.label, patch.category);
  await db.finMoves.update(id, { ...patch, updatedAt: nowIso() });
});
export const deleteMove = (id: string) => saving(() => db.finMoves.delete(id));
