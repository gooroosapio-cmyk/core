import { useState, type FormEvent } from 'react';
import * as D from '../data/domains';
import type { DomainTone, Knowledge } from '../data/types';
import { useDomains } from '../data/useAtlas';
import { categoriesFor, DOMAIN_TONES, type DomainInfo } from '../domain/atlas';
import { Dialog, Icon, IconButton, toast } from './primitives';

const TONE_NAME: Record<DomainTone, string> = { lavande: 'violet', sauge: 'vert', lin: 'ambre', ciel: 'bleu', rose: 'rose', graphite: 'gris' };
const fiches = (n: number) => `${n} fiche${n > 1 ? 's' : ''}`;
const fail = (e: Error) => toast(e.message);

function AddLine({ label, button, onAdd }: { label: string; button: string; onAdd: (name: string) => Promise<unknown> }) {
  const [name, setName] = useState('');
  const go = (e: FormEvent) => { e.preventDefault(); if (name.trim()) void onAdd(name).then(() => setName('')).catch(fail); };
  return (
    <form className="byk-inline" onSubmit={go}>
      <input className="byk-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={label} aria-label={label} />
      <button type="submit" className="byk-btn" disabled={!name.trim()}>{button}</button>
    </form>
  );
}

function Confirm({ text, yes, onYes, onNo }: { text: string; yes: string; onYes: () => void; onNo: () => void }) {
  return <div className="byk-domask" role="alert"><p>{text}</p><div className="byk-row"><button type="button" className="byk-btn" onClick={onNo}>Garder</button><button type="button" className="byk-btn byk-btn--danger" onClick={onYes}>{yes}</button></div></div>;
}

function SubRow({ d, name, count }: { d: DomainInfo; name: string; count: number }) {
  const [to, setTo] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  const remove = () => void D.removeSub(d.key, name).then(() => toast(count ? `« ${name} » retiré. ${fiches(count)} sans sous-domaine.` : `« ${name} » retiré.`)).catch(fail);
  if (to !== null) return (
    <li><form className="byk-inline" onSubmit={(e) => { e.preventDefault(); void D.renameSub(d.key, name, to).then(() => { setTo(null); toast('Sous-domaine renommé.'); }).catch(fail); }}>
      <input className="byk-input" autoFocus value={to} maxLength={60} onChange={(e) => setTo(e.target.value)} aria-label={`Nouveau nom pour ${name}`} />
      <button type="submit" className="byk-btn">Renommer</button>
    </form></li>
  );
  return (
    <li>
      <div className="byk-domrow"><span className="byk-grow">{name} <span className="byk-muted">· {fiches(count)}</span></span>
        <IconButton icon="edit" size={18} label={`Renommer ${name}`} onClick={() => setTo(name)} />
        <IconButton icon="trash" size={18} label={`Retirer ${name}`} onClick={() => (count ? setAsk(true) : remove())} /></div>
      {ask && <Confirm text={`${fiches(count)} de « ${name} » resteront dans ${d.label}, sans sous-domaine.`} yes="Retirer" onYes={remove} onNo={() => setAsk(false)} />}
    </li>
  );
}

function DomainRow({ d, items, open }: { d: DomainInfo; items: Knowledge[]; open: boolean }) {
  const doms = useDomains();
  const mine = items.filter((k) => k.domain === d.key), subs = categoriesFor(d.key, items, doms);
  const [f, setF] = useState<{ label: string; tone: DomainTone } | null>(null);
  const [ask, setAsk] = useState(false);
  const remove = () => void D.removeDomain(d.key).then(() => toast(mine.length ? `« ${d.label} » retiré. ${fiches(mine.length)} dans « À classer ».` : `« ${d.label} » retiré.`)).catch(fail);
  return (
    <li className="byk-domitem">
      <div className="byk-domrow">
        <span className={`byk-kdomain byk-kdomain--${d.css}`} aria-hidden><Icon name={d.icon} size={16} /></span>
        <span className="byk-grow"><strong>{d.label}</strong> <span className="byk-muted">· {fiches(mine.length)}</span></span>
        <IconButton icon="edit" size={18} label={`Modifier ${d.label}`} aria-expanded={!!f} onClick={() => setF(f ? null : { label: d.label, tone: d.tone })} />
        {d.custom && <IconButton icon="trash" size={18} label={`Retirer ${d.label}`} onClick={() => (mine.length ? setAsk(true) : remove())} />}
      </div>
      {ask && <Confirm text={`${fiches(mine.length)} passeront dans « À classer ». Aucune fiche n'est supprimée.`} yes="Retirer le domaine" onYes={remove} onNo={() => setAsk(false)} />}
      {f && (
        <form className="byk-domedit" onSubmit={(e) => { e.preventDefault(); void D.updateDomain(d.key, f).then(() => { setF(null); toast('Domaine enregistré.'); }).catch(fail); }}>
          <label className="byk-field"><span className="byk-field__label">Nom du domaine</span><input className="byk-input" autoFocus value={f.label} maxLength={60} onChange={(e) => setF({ ...f, label: e.target.value })} /></label>
          <fieldset className="byk-field"><legend className="byk-field__label">Couleur</legend><div className="byk-tones">{DOMAIN_TONES.map((t) => <button key={t} type="button" className={`byk-toneSw byk-tone--${t} ${f.tone === t ? 'is-on' : ''}`} aria-pressed={f.tone === t} aria-label={`Couleur ${TONE_NAME[t]}`} onClick={() => setF({ ...f, tone: t })} />)}</div></fieldset>
          <button type="submit" className="byk-btn byk-btn--accent">Enregistrer le domaine</button>
        </form>
      )}
      <details open={open || undefined}>
        <summary>Sous-domaines <span className="byk-muted">· {subs.length}</span></summary>
        <ul className="byk-plain">{subs.map((s) => <SubRow key={s} d={d} name={s} count={mine.filter((k) => k.category === s).length} />)}</ul>
        <AddLine label={`Nouveau sous-domaine de ${d.label}`} button="Ajouter" onAdd={(n) => D.addSub(d.key, n)} />
      </details>
    </li>
  );
}

/** 3.19 : créer, renommer, colorer et retirer les domaines des Savoirs et leurs sous-domaines. */
export function DomainsDialog({ items, onClose, onCreated }: { items: Knowledge[]; onClose: () => void; onCreated?: (id: string) => void }) {
  const doms = useDomains();
  const [fresh, setFresh] = useState('');
  return (
    <Dialog title="Domaines des savoirs" onClose={onClose} footer={<button type="button" className="byk-btn" onClick={onClose}>Fermer</button>}>
      <AddLine label="Nouveau domaine" button="Créer" onAdd={(n) => D.addDomain(n).then((id) => { setFresh(id); toast('Domaine créé.'); onCreated?.(id); })} />
      <ul className="byk-plain byk-domlist">{doms.list.map((d) => <DomainRow key={d.key} d={d} items={items} open={d.key === fresh} />)}</ul>
    </Dialog>
  );
}
