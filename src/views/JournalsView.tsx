import { SearchToggle } from '../ui/SearchToggle';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useToday } from '../data/hooks';
import * as J from '../data/journals';
import type { Journal, JournalEntry, JournalModel } from '../data/types';
import { longDay, relDay } from '../domain/dates';
import { checkProgress, entryExcerpt, MODEL, MODELS, searchEntries } from '../domain/journals';
import { JournalCover } from '../ui/JournalCover';
import { Dialog, EmptyState, Icon, IconButton, Menu, StarFilled, toast } from '../ui/primitives';
import { JournalPage } from './JournalPage';
import { JournalBook } from '../ui/JournalBook';
import { FilterBar } from '../ui/FilterBar';

/** Journaux : étagère de couvertures, pages d'un journal, éditeur de page. */
export function JournalsView() {
  const { jid, eid } = useParams();
  if (jid && eid === 'lire') return <JournalBook journalId={jid} />;
  if (jid && eid) return <JournalPage key={eid} journalId={jid} entryId={eid} />;
  if (jid) return <JournalDetail key={jid} id={jid} />;
  return <Shelf />;
}

type Tab = 'all' | 'fav' | 'archived';

function Shelf() {
  const journals = J.useJournals();
  const entries = J.useEntries();
  const nav = useNavigate();
  const today = useToday();
  const [tab, setTab] = useState<Tab>('all');
  const [model, setModel] = useState<JournalModel | ''>(() => (sessionStorage.getItem('byk-jmodel') as JournalModel) || '');
  const chooseModel = (m: string) => { setModel(m as JournalModel | ''); sessionStorage.setItem('byk-jmodel', m); };
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const pages = (id: string) => entries.filter((e) => e.journalId === id);
  const shown = journals
    .filter((j) => (tab === 'archived' ? j.archived : !j.archived && (tab !== 'fav' || j.favorite)) && (!model || j.model === model))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt.localeCompare(a.updatedAt));
  const favPages = tab === 'fav' ? entries.filter((e) => e.favorite).sort((a, b) => b.date.localeCompare(a.date)) : [];
  const hits = useMemo(() => (q.trim() ? searchEntries(entries, q).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 50) : []), [entries, q]);
  const byId = new Map(journals.map((j) => [j.id, j]));
  const live = journals.filter((j) => !j.archived);

  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Journaux</span></h1>
        <p className="byk-viewhead__date">{live.length} journa{live.length > 1 ? 'ux' : 'l'} · {entries.length} page{entries.length > 1 ? 's' : ''}</p>
      </header>
      <div className="byk-page">
        <div className="byk-toolrow">
          <FilterBar label="Filtres des journaux" count={shown.length} onClearAll={() => { setTab('all'); chooseModel(''); }} families={[
            { key: 'type', label: 'Type', icon: 'journal', value: model, onChange: chooseModel,
              options: MODELS.map((m) => ({ value: m.key, label: `${m.motif} ${m.label}`, count: journals.filter((j) => !j.archived && j.model === m.key).length })) },
            { key: 'show', label: 'Affichage', icon: 'star', value: tab === 'all' ? '' : tab, onChange: (v) => setTab((v || 'all') as Tab),
              options: [{ value: 'fav', label: 'Favoris' }, { value: 'archived', label: 'Archivés' }] },
          ]} />
          {entries.length > 0 && <SearchToggle value={q} onChange={setQ} label="Chercher dans les pages" />}
        </div>
        {q.trim() ? (
          <>
            <p className="byk-muted" role="status">{hits.length} page{hits.length > 1 ? 's' : ''}</p>
            <ul className="byk-plain byk-jpages">{hits.map((e) => <PageRow key={e.id} e={e} journal={byId.get(e.journalId)} today={today} onOpen={() => nav(`/journaux/${e.journalId}/${e.id}`)} />)}</ul>
          </>
        ) : (
          <>
            {!shown.length && !favPages.length && (
              <EmptyState title={journals.length ? 'Rien ici' : 'Aucun journal pour l’instant'}>
                {journals.length ? 'Change d’onglet.' : 'Choisis un modèle : Quotidien, Projet, Lecture, Finances et trading, Voyage, Check-list ou Page libre.'}
              </EmptyState>
            )}
            <ul className="byk-plain byk-shelf">
              {shown.map((j, i) => (
                <li key={j.id} className="byk-shelf__item" style={{ ['--i' as string]: i }}>
                  <button type="button" className="byk-shelf__book" onClick={() => nav(`/journaux/${j.id}`)} aria-label={`${j.title}, ${MODEL[j.model].label}, ${pages(j.id).length} page${pages(j.id).length > 1 ? 's' : ''}`}>
                    <JournalCover model={j.model} title={j.title} />
                  </button>
                  <div className="byk-shelf__meta">
                    <span><strong>{j.title}</strong><small>{pages(j.id).length} page{pages(j.id).length > 1 ? 's' : ''}</small></span>
                    {pages(j.id).length > 0 && <IconButton icon="book" size={20} label={`Lire « ${j.title} » en entier`} onClick={() => nav(`/journaux/${j.id}/lire`)} />}
                    <button type="button" className={`byk-iconbtn byk-fav ${j.favorite ? 'is-on' : ''}`} aria-pressed={j.favorite} aria-label={j.favorite ? `Retirer « ${j.title} » des favoris` : `Ajouter « ${j.title} » aux favoris`}
                      onClick={() => void J.updateJournal(j.id, { favorite: !j.favorite })}>{j.favorite ? <StarFilled size={20} /> : <Icon name="star" size={20} />}</button>
                  </div>
                </li>
              ))}
            </ul>
            {favPages.length > 0 && (
              <section className="byk-section">
                <h2 className="byk-hand byk-section__title">Pages favorites</h2>
                <ul className="byk-plain byk-jpages">{favPages.map((e) => <PageRow key={e.id} e={e} journal={byId.get(e.journalId)} today={today} onOpen={() => nav(`/journaux/${e.journalId}/${e.id}`)} />)}</ul>
              </section>
            )}
          </>
        )}
      </div>
      <div className="byk-dock"><button type="button" className="byk-btn byk-btn--accent byk-wide" onClick={() => setCreating(true)}><Icon name="plus" size={20} />Nouveau journal</button></div>
      {creating && <NewJournalDialog onClose={() => setCreating(false)} onCreated={(j) => nav(`/journaux/${j.id}`)} />}
    </div>
  );
}

function NewJournalDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (j: Journal) => void }) {
  const [model, setModel] = useState<JournalModel>('daily');
  const [title, setTitle] = useState('');
  const create = async () => {
    try { const j = await J.createJournal(title, model); onClose(); onCreated(j); toast(`Journal « ${j.title} » créé.`); } catch (e) { toast((e as Error).message); }
  };
  return (
    <Dialog title="Nouveau journal" onClose={onClose} wide
      footer={<><button type="button" className="byk-btn" onClick={onClose}>Annuler</button><button type="button" className="byk-btn byk-btn--accent" onClick={() => void create()}>Créer le journal</button></>}>
      <label className="byk-field"><span>Titre</span>
        <input className="byk-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={MODEL[model].label} maxLength={60} onKeyDown={(e) => { if (e.key === 'Enter') void create(); }} /></label>
      <fieldset className="byk-fieldset">
        <legend>Modèle</legend>
        <div className="byk-models" role="radiogroup" aria-label="Modèle de journal">
          {MODELS.map((m) => (
            <button key={m.key} type="button" role="radio" aria-checked={model === m.key} className={`byk-model ${model === m.key ? 'is-on' : ''}`} onClick={() => setModel(m.key)}>
              <JournalCover model={m.key} title={title.trim() || m.label} size="sm" />
              <span className="byk-model__text"><strong>{m.label}</strong><small>{m.hint}</small></span>
            </button>
          ))}
        </div>
      </fieldset>
    </Dialog>
  );
}

function PageRow({ e, journal, today, onOpen }: { e: JournalEntry; journal?: Journal; today: string; onOpen: () => void }) {
  const ex = entryExcerpt(e);
  const cp = checkProgress(e);
  return (
    <li className="byk-jpage-row">
      <button type="button" className="byk-result" onClick={onOpen}>
        <span className="byk-jpage-row__date"><b>{new Date(e.date + 'T12:00:00Z').getUTCDate()}</b><small>{new Date(e.date + 'T12:00:00Z').toLocaleDateString('fr-FR', { month: 'short', timeZone: 'UTC' })}</small></span>
        <span className="byk-result__body">
          <span className="byk-result__title">{e.title || (journal ? `${MODEL[journal.model].label} · ${relDay(e.date, today)}` : relDay(e.date, today))}{e.favorite && <span className="byk-fav is-on" aria-label="favori"><StarFilled size={14} /></span>}</span>
          <span className="byk-result__origin">{journal && <>{journal.title} · </>}{ex || 'Page vide'}{cp.total > 0 && ` · ${cp.done}/${cp.total} cochées`}{e.stickers.length > 0 && ` · ${e.stickers.map((s) => s.emoji).join('')}`}</span>
        </span>
      </button>
    </li>
  );
}

function JournalDetail({ id }: { id: string }) {
  const journals = J.useJournals();
  const entries = J.useEntries();
  const today = useToday();
  const nav = useNavigate();
  const [renaming, setRenaming] = useState(false);
  const j = journals.find((x) => x.id === id);
  if (!j) return <div className="byk-view"><div className="byk-page"><EmptyState title="Journal introuvable"><button type="button" className="byk-link" onClick={() => nav('/journaux')}>Retour aux journaux</button></EmptyState></div></div>;
  const pages = entries.filter((e) => e.journalId === id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const months = new Map<string, JournalEntry[]>();
  for (const p of pages) { const k = p.date.slice(0, 7); months.set(k, [...(months.get(k) ?? []), p]); }
  const newPage = async () => { try { const e = await J.createEntry(id, today); nav(`/journaux/${id}/${e.id}`); } catch (err) { toast((err as Error).message); } };
  const remove = async () => {
    if (!confirm(`Supprimer « ${j.title} » et ses ${pages.length} page${pages.length > 1 ? 's' : ''} ? Cette action est définitive (pense à exporter une sauvegarde).`)) return;
    await J.deleteJournal(id); nav('/journaux'); toast('Journal supprimé.');
  };
  return (
    <div className="byk-view">
      <header className="byk-viewhead byk-jhead">
        <div className="byk-viewhead__row">
          <IconButton icon="arrow-left" label="Retour aux journaux" onClick={() => nav('/journaux')} />
          <JournalCover model={j.model} title={j.title} size="sm" />
          <div>
            <h1 className="byk-hand byk-viewhead__title">{j.title}</h1>
            <p className="byk-viewhead__date">{MODEL[j.model].label} · {pages.length} page{pages.length > 1 ? 's' : ''}{j.archived ? ' · archivé' : ''}</p>
          </div>
          {pages.length > 0 && <button type="button" className="byk-btn byk-btn--sm byk-jmode" onClick={() => nav(`/journaux/${id}/lire`)}><Icon name="book" size={18} />Lire</button>}
          <button type="button" className={`byk-iconbtn byk-fav ${j.favorite ? 'is-on' : ''}`} aria-pressed={j.favorite} aria-label={j.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'} onClick={() => void J.updateJournal(id, { favorite: !j.favorite })}>
            {j.favorite ? <StarFilled size={22} /> : <Icon name="star" size={22} />}
          </button>
          <Menu label="Options du journal" items={[
            { label: 'Renommer', icon: 'edit', onSelect: () => setRenaming(true) },
            { label: j.archived ? 'Désarchiver' : 'Archiver', icon: 'archive', onSelect: () => void J.updateJournal(id, { archived: !j.archived }) },
            { label: 'Supprimer le journal', icon: 'trash', danger: true, onSelect: () => void remove() },
          ]} />
        </div>
      </header>
      <div className="byk-page">
        {!pages.length && <EmptyState title="Première page">{MODEL[j.model].hint}. Chaque nouvelle page part de ces blocs ; tu peux en ajouter, en retirer et y coller des autocollants.</EmptyState>}
        {[...months].map(([m, ps]) => (
          <section key={m} className="byk-section">
            <h2 className="byk-hand byk-section__title">{new Date(m + '-15T12:00:00Z').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h2>
            <ul className="byk-plain byk-jpages">{ps.map((e) => <PageRow key={e.id} e={e} today={today} journal={j} onOpen={() => nav(`/journaux/${id}/${e.id}`)} />)}</ul>
          </section>
        ))}
      </div>
      <div className="byk-dock"><button type="button" className="byk-btn byk-btn--accent byk-wide" onClick={() => void newPage()}><Icon name="plus" size={20} />Nouvelle page · {longDay(today).toLowerCase()}</button></div>
      {renaming && <RenameDialog j={j} onClose={() => setRenaming(false)} />}
    </div>
  );
}

function RenameDialog({ j, onClose }: { j: Journal; onClose: () => void }) {
  const [t, setT] = useState(j.title);
  const save = async () => { try { await J.updateJournal(j.id, { title: t }); onClose(); } catch (e) { toast((e as Error).message); } };
  return (
    <Dialog title="Renommer le journal" onClose={onClose} footer={<><button type="button" className="byk-btn" onClick={onClose}>Annuler</button><button type="button" className="byk-btn byk-btn--accent" onClick={() => void save()}>Enregistrer</button></>}>
      <label className="byk-field"><span>Titre</span><input className="byk-input" value={t} maxLength={60} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void save(); }} /></label>
    </Dialog>
  );
}
