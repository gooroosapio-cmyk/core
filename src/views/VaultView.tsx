import { setIncludeVault, useSync } from '../sync/controller';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../data/db';
import { useToday } from '../data/hooks';
import type { VaultDoc, VaultKind } from '../data/types';
import { addVaultFiles, createVaultDoc, deleteVaultDoc, deleteVaultFile, expiring, updateVaultDoc, useVault, useVaultFiles, vaultKind, VAULT_KINDS, type VaultDraft } from '../data/vault';
import { longDay } from '../domain/dates';
import { fmtSize, useObjectUrl } from '../ui/Markdown';
import { ProjectRefs } from '../ui/ProjectParts';
import { Dialog, EmptyState, Icon, IconButton, toast } from '../ui/primitives';

const dLeft = (d: string, today: string) => Math.round((Date.parse(d) - Date.parse(today)) / 864e5);
function expiryText(d: VaultDoc, today: string) {
  if (!d.expires) return null;
  const n = dLeft(d.expires, today);
  return { late: n < 0, soon: n >= 0 && n <= 60, text: n < 0 ? `Expiré depuis ${-n} j` : n === 0 ? "Expire aujourd'hui" : n <= 60 ? `Expire dans ${n} j` : `Valide jusqu'au ${longDay(d.expires)}` };
}

/** Coffre : pièces d'identité, passeports, cartes, factures et papiers importants (enregistrés dans le compte avec accord). */
export function VaultView() {
  const docs = useVault();
  const sync = useSync();
  const today = useToday();
  const [kind, setKind] = useState<VaultKind | 'all'>('all');
  const [adding, setAdding] = useState(false);
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState<string | null>(params.get('doc'));
  const shown = docs.filter((d) => kind === 'all' || d.kind === kind)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  const soon = expiring(docs, today);
  const present = VAULT_KINDS.filter((k) => docs.some((d) => d.kind === k.key));
  const cur = open ? docs.find((d) => d.id === open) : undefined;

  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row byk-vaulthead">
          <IconButton icon="arrow-left" label="Retour aux ressources" onClick={() => nav('/ressources')} />
          <div>
            <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Coffre</span></h1>
            <p className="byk-viewhead__date">{docs.length} document{docs.length > 1 ? 's' : ''}{soon.length ? ` · ${soon.length} à renouveler` : ''}</p>
          </div>
        </div>
        <p className="byk-vault__lock"><Icon name="lock" size={14} /> {sync.includeVault ? 'Enregistré dans ton compte, visible de toi seul.' : 'Conservé uniquement sur cet appareil, et effacé à la déconnexion.'} Aucun mot de passe ni code ici.</p>
        {sync.user && !sync.includeVault && <button type="button" className="byk-btn byk-btn--accent" onClick={() => void setIncludeVault(true).then(() => toast('Ton coffre s’enregistre dans ton compte.'))}><Icon name="sync" size={18} />Enregistrer dans mon compte</button>}
      </header>
      <div className="byk-page">
        {present.length > 1 && (
          <div className="byk-chips byk-vault__filters" role="group" aria-label="Filtrer par type">
            <button type="button" className={`byk-tabbtn ${kind === 'all' ? 'is-on' : ''}`} aria-pressed={kind === 'all'} onClick={() => setKind('all')}>Tous</button>
            {present.map((k) => <button key={k.key} type="button" className={`byk-tabbtn ${kind === k.key ? 'is-on' : ''}`} aria-pressed={kind === k.key} onClick={() => setKind(k.key)}><Icon name={k.icon} size={14} /> {k.label}</button>)}
          </div>
        )}
        {soon.length > 0 && (
          <p className="byk-vault__alert" role="status"><Icon name="warning" size={16} />{soon.map((d) => `${d.title} (${expiryText(d, today)!.text.toLowerCase()})`).join(' · ')}</p>
        )}
        {docs.length === 0
          ? <EmptyState title="Coffre vide">Ajoute une photo ou un PDF de ta carte d'identité, ton passeport, une facture ou un papier important avec le bouton +.</EmptyState>
          : <ul className="byk-vault__grid">{shown.map((d) => <VaultCard key={d.id} doc={d} today={today} onOpen={() => setOpen(d.id)} />)}</ul>}
      </div>
      <button type="button" className="byk-fab" aria-label="Ajouter un document au coffre" title="Ajouter un document" onClick={() => setAdding(true)}><Icon name="plus" size={26} /></button>
      {adding && <VaultAdd onClose={() => setAdding(false)} onCreated={(id) => { setAdding(false); setOpen(id); }} />}
      {cur && <VaultDetail doc={cur} today={today} onClose={() => { setOpen(null); if (params.has('doc')) setParams({}, { replace: true }); }} />}
    </div>
  );
}

function Cover({ doc, big }: { doc: VaultDoc; big?: boolean }) {
  const f = useLiveQuery(() => (doc.coverId ? db.vaultFiles.get(doc.coverId) : undefined), [doc.coverId]);
  const url = useObjectUrl(f?.type.startsWith('image/') ? f.blob : undefined);
  const k = vaultKind(doc.kind);
  if (url) return <img className={`byk-vault__img ${doc.blur && !big ? 'is-blur' : ''}`} src={url} alt="" />;
  return <span className="byk-vault__ph" aria-hidden><Icon name={f?.type === 'application/pdf' ? 'file' : k.icon} size={big ? 48 : 34} />{f?.type === 'application/pdf' && <b>PDF</b>}</span>;
}

function VaultCard({ doc, today, onOpen }: { doc: VaultDoc; today: string; onOpen: () => void }) {
  const k = vaultKind(doc.kind);
  const ex = expiryText(doc, today);
  return (
    <li>
      <button type="button" className={`byk-vcard byk-vcard--${doc.kind}`} onClick={onOpen} aria-label={`Ouvrir ${doc.title}`}>
        <span className="byk-vcard__cover"><Cover doc={doc} />{doc.pinned && <span className="byk-vcard__pin" aria-hidden><Icon name="star" size={12} /></span>}</span>
        <span className="byk-vcard__body">
          <span className="byk-vcard__kind"><Icon name={k.icon} size={12} />{k.label}</span>
          <strong className="byk-vcard__title">{doc.title}</strong>
          {ex ? <span className={`byk-vcard__exp ${ex.late ? 'is-late' : ex.soon ? 'is-soon' : ''}`}>{ex.text}</span> : <span className="byk-vcard__exp">{doc.holder || doc.issuer || ' '}</span>}
        </span>
      </button>
    </li>
  );
}

function Fields({ f, set }: { f: VaultDraft; set: (p: Partial<VaultDraft>) => void }) {
  return <>
    <fieldset className="byk-fieldset"><legend>Type</legend>
      <div className="byk-vault__kinds" role="radiogroup" aria-label="Type de document">
        {VAULT_KINDS.map((k) => <button key={k.key} type="button" role="radio" aria-checked={f.kind === k.key} className={`byk-tabbtn ${f.kind === k.key ? 'is-on' : ''}`} onClick={() => set({ kind: k.key })}><Icon name={k.icon} size={16} /> {k.label}</button>)}
      </div>
    </fieldset>
    <label className="byk-field"><span className="byk-field__label">Nom</span><input className="byk-input" value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="Ex. Carte d'identité, Facture électricité mars" /></label>
    <div className="byk-row">
      <label className="byk-field byk-grow"><span className="byk-field__label">Titulaire</span><input className="byk-input" value={f.holder ?? ''} onChange={(e) => set({ holder: e.target.value })} placeholder="Facultatif" /></label>
      <label className="byk-field byk-grow"><span className="byk-field__label">Émetteur</span><input className="byk-input" value={f.issuer ?? ''} onChange={(e) => set({ issuer: e.target.value })} placeholder="Facultatif" /></label>
    </div>
    <div className="byk-row">
      <label className="byk-field byk-grow"><span className="byk-field__label">Délivré le</span><input type="date" className="byk-input" value={f.issued ?? ''} onChange={(e) => set({ issued: e.target.value || null })} /></label>
      <label className="byk-field byk-grow"><span className="byk-field__label">Expire le</span><input type="date" className="byk-input" value={f.expires ?? ''} onChange={(e) => set({ expires: e.target.value || null })} /></label>
    </div>
    <label className="byk-field"><span className="byk-field__label">Note</span><textarea className="byk-input" rows={2} value={f.note ?? ''} onChange={(e) => set({ note: e.target.value })} placeholder="Où se trouve l'original, démarches…" /></label>
    <label className="byk-switch"><input type="checkbox" checked={!!f.blur} onChange={(e) => set({ blur: e.target.checked })} /> Flouter la vignette dans la grille</label>
  </>;
}

function VaultAdd({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [f, setF] = useState<VaultDraft>({ kind: 'identite', title: '', blur: true });
  const [files, setFiles] = useState<File[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const save = async () => { try { const d = await createVaultDoc(f, files); toast('Document ajouté au coffre.'); onCreated(d.id); } catch (e) { toast((e as Error).message); } };
  return (
    <Dialog title="Nouveau document" onClose={onClose} footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={() => void save()}>Ajouter au coffre</button>
    </>}>
      <button type="button" className="byk-vault__drop" onClick={() => input.current?.click()}>
        <Icon name="upload" size={22} />{files.length ? `${files.length} fichier(s) : ${files.map((x) => x.name).join(', ')}` : 'Photo ou PDF (recto, verso…)'}
      </button>
      <input ref={input} type="file" accept="image/*,application/pdf" multiple hidden aria-label="Fichiers du document" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
      <Fields f={f} set={(p) => setF((x) => ({ ...x, ...p }))} />
    </Dialog>
  );
}

function VaultDetail({ doc, today, onClose }: { doc: VaultDoc; today: string; onClose: () => void }) {
  const files = useVaultFiles(doc.id);
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState<VaultDraft>(doc);
  const input = useRef<HTMLInputElement>(null);
  const ex = expiryText(doc, today);
  const k = vaultKind(doc.kind);
  const save = async () => { try { await updateVaultDoc(doc.id, { ...f, title: f.title.trim() || doc.title }); setEdit(false); } catch (e) { toast((e as Error).message); } };
  return (
    <Dialog title={doc.title} onClose={onClose} wide footer={edit ? <>
      <button type="button" className="byk-btn" onClick={() => { setF(doc); setEdit(false); }}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={() => void save()}>Enregistrer</button>
    </> : <>
      <button type="button" className="byk-btn byk-btn--danger" onClick={() => { if (confirm(`Supprimer « ${doc.title} » et ses fichiers du coffre ?`)) void deleteVaultDoc(doc.id).then(onClose); }}>Supprimer</button>
      <button type="button" className="byk-btn" onClick={() => void updateVaultDoc(doc.id, { pinned: !doc.pinned })}>{doc.pinned ? 'Désépingler' : 'Épingler'}</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={() => setEdit(true)}>Modifier</button>
    </>}>
      {edit ? <Fields f={f} set={(p) => setF((x) => ({ ...x, ...p }))} /> : <>
        <p className="byk-vault__meta"><span><Icon name={k.icon} size={14} />{k.label}</span>{doc.holder && <span>{doc.holder}</span>}{doc.issuer && <span>{doc.issuer}</span>}{doc.issued && <span>Délivré le {longDay(doc.issued)}</span>}{ex && <span className={ex.late ? 'is-late' : ''}>{ex.text}</span>}</p>
        {doc.note && <p className="byk-vault__note">{doc.note}</p>}
        <ul className="byk-plain byk-vault__files">
          {files.map((x) => <VFile key={x.id} file={x} cover={doc.coverId === x.id} onCover={() => void updateVaultDoc(doc.id, { coverId: x.id })} onDelete={() => { if (confirm(`Supprimer « ${x.name} » ?`)) void deleteVaultFile(x); }} />)}
          <li><button type="button" className="byk-vault__drop is-small" onClick={() => input.current?.click()}><Icon name="plus" size={20} />Ajouter un fichier</button></li>
        </ul>
        <input ref={input} type="file" accept="image/*,application/pdf" multiple hidden aria-label="Ajouter des fichiers au document" onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ''; if (l.length) void addVaultFiles(doc.id, l).catch((er: Error) => toast(er.message)); }} />
        <ProjectRefs kind="vault" id={doc.id} plain />
      </>}
    </Dialog>
  );
}

function VFile({ file, cover, onCover, onDelete }: { file: { id: string; name: string; type: string; size: number; blob: Blob }; cover: boolean; onCover: () => void; onDelete: () => void }) {
  const url = useObjectUrl(file.blob);
  return (
    <li className="byk-thumb">
      <a className="byk-thumb__link" href={url} target="_blank" rel="noopener" download={file.type.startsWith('image/') ? undefined : file.name} aria-label={`Ouvrir ${file.name}`}>
        {file.type.startsWith('image/') && url ? <img src={url} alt="" /> : <span className="byk-thumb__ext" aria-hidden>{file.type === 'application/pdf' ? 'PDF' : 'FIC'}</span>}
      </a>
      <span className="byk-thumb__name" title={file.name}>{file.name}<small>{fmtSize(file.size)}{cover ? ' · vignette' : ''}</small></span>
      {!cover && <IconButton icon="images" label={`Utiliser ${file.name} comme vignette`} onClick={onCover} className="byk-thumb__cover" />}
      <IconButton icon="trash" label={`Supprimer ${file.name}`} onClick={onDelete} />
    </li>
  );
}
