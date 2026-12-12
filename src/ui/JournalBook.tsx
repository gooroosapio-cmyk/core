import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../data/db';
import * as J from '../data/journals';
import type { JournalEntry } from '../data/types';
import { longDay } from '../domain/dates';
import { MODEL, MOOD_LABEL, MOODS } from '../domain/journals';
import { StickerLayer } from '../views/JournalPage';
import { JournalReader } from './JournalReader';
import { EmptyState, Icon, IconButton } from './primitives';

const LAST = (jid: string) => `byk-jread:${jid}`;

function words(e: JournalEntry) {
  let n = 0;
  for (const b of e.blocks) {
    const t = 'text' in b && typeof b.text === 'string' ? b.text : b.type === 'checklist' ? b.items.map((i) => i.text).join(' ') : '';
    n += t.split(/\s+/).filter(Boolean).length;
  }
  return n;
}

/**
 * Lecteur d'un journal entier, plein écran : toutes les pages à la suite (défilement continu),
 * dans l'ordre chronologique, chacune précédée de son numéro, sa date et ses détails.
 * Annotations possibles sur chaque page ; reprise à la dernière page lue.
 */
export function JournalBook({ journalId }: { journalId: string }) {
  const nav = useNavigate();
  const journal = useLiveQuery(() => db.journals.get(journalId), [journalId]);
  const entries = J.useEntries();
  const pages = entries.filter((e) => e.journalId === journalId).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const scroller = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const resumed = useRef(false);

  // Reprise : se place sur la dernière page lue (une seule fois, une fois les pages chargées).
  useEffect(() => {
    if (resumed.current || !pages.length) return;
    resumed.current = true;
    const id = localStorage.getItem(LAST(journalId));
    const el = id ? document.getElementById(`jbook-${id}`) : null;
    if (el && scroller.current) scroller.current.scrollTop = el.offsetTop - 8;
  }, [pages.length, journalId]);

  // Page courante : la dernière dont l'en-tête est passé en haut de l'écran.
  useEffect(() => {
    const sc = scroller.current;
    if (!sc) return;
    const on = () => {
      const heads = [...sc.querySelectorAll<HTMLElement>('[data-jpage]')];
      let i = 0;
      for (let k = 0; k < heads.length; k++) if (heads[k].offsetTop - sc.scrollTop <= sc.clientHeight * 0.35) i = k;
      setCurrent(i);
      const id = heads[i]?.dataset.jpage;
      if (id) localStorage.setItem(LAST(journalId), id);
    };
    sc.addEventListener('scroll', on, { passive: true });
    return () => sc.removeEventListener('scroll', on);
  }, [journalId, pages.length]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.byk-dialog')) close(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  });

  const close = () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); nav(`/journaux/${journalId}`); };
  const go = (i: number) => { const p = pages[Math.max(0, Math.min(pages.length - 1, i))]; document.getElementById(`jbook-${p.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const fullscreen = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => undefined); };

  if (journal === undefined) return null;
  if (!journal) return <div className="byk-view"><div className="byk-page"><EmptyState title="Journal introuvable"><button type="button" className="byk-link" onClick={() => nav('/journaux')}>Retour aux journaux</button></EmptyState></div></div>;

  return (
    <div className="byk-jbook" role="dialog" aria-modal="true" aria-label={`Lecture du journal ${journal.title}`}>
      <header className="byk-jbook__bar">
        <IconButton icon="close" label="Fermer la lecture" onClick={close} />
        <div className="byk-jbook__ttl"><strong>{journal.title}</strong><span>{MODEL[journal.model].label}</span></div>
        {pages.length > 0 && <span className="byk-jbook__pos" aria-live="polite">Page {current + 1} / {pages.length}</span>}
        <IconButton icon="arrow-left" label="Page précédente" onClick={() => go(current - 1)} disabled={current === 0} />
        <IconButton icon="arrow-right" label="Page suivante" onClick={() => go(current + 1)} disabled={current >= pages.length - 1} />
        <IconButton icon="expand" label="Plein écran" onClick={fullscreen} />
      </header>
      <div className="byk-jbook__scroll" ref={scroller}>
        {!pages.length && <EmptyState title="Journal vide">Écris une première page pour la lire ici.</EmptyState>}
        {pages.map((e, i) => {
          const mood = e.blocks.find((b) => b.type === 'mood' && b.value);
          const w = words(e), n = e.annotations?.length ?? 0;
          return (
            <section key={e.id} id={`jbook-${e.id}`} data-jpage={e.id} className="byk-jbook__page" aria-label={`Page ${i + 1} : ${longDay(e.date)}`}>
              <header className="byk-jbook__phead">
                <span className="byk-jbook__num">Page {i + 1}<small> / {pages.length}</small></span>
                <span className="byk-jbook__date">{longDay(e.date)}</span>
                <span className="byk-jbook__meta">
                  {mood && mood.type === 'mood' && mood.value ? <span>{MOODS[mood.value - 1]} {MOOD_LABEL[mood.value - 1]}</span> : null}
                  <span>{w} mot{w > 1 ? 's' : ''}</span>
                  {n > 0 && <span><Icon name="edit" size={13} />{n} annotation{n > 1 ? 's' : ''}</span>}
                  {e.favorite && <span>★ favorite</span>}
                  <button type="button" className="byk-link" onClick={() => nav(`/journaux/${journalId}/${e.id}`)}>Modifier</button>
                </span>
              </header>
              <div className={`byk-jsheet byk-jsheet--${journal.model} is-reading`}>
                <StickerLayer e={e} readOnly />
                <JournalReader entry={e} title={e.title} />
              </div>
            </section>
          );
        })}
        {pages.length > 0 && <p className="byk-jbook__end">Fin du journal · {pages.length} page{pages.length > 1 ? 's' : ''}</p>}
      </div>
    </div>
  );
}
