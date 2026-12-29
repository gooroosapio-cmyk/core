import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import * as K from '../data/atlas';
import { useToday } from '../data/hooks';
import { useDomains, useKnowledge } from '../data/useAtlas';
import type { Knowledge } from '../data/types';
import { EMPTY_FILTER, filterKnowledge, KNOWLEDGE_FIELDS } from '../domain/atlas';
import { longDay } from '../domain/dates';
import { MASTERY_LABEL } from '../domain/review';
import { Annotated, type AnnotationApi } from './JournalReader';
import { KBlockRead } from './KnowledgeBlocks';
import { tagTone } from './tagTone';
import { IconButton } from './primitives';

/**
 * Lecture tranquille d'une fiche, plein écran : essentiel puis blocs, annotations,
 * et passage à la fiche précédente / suivante dans le filtre en cours des Savoirs.
 */
export function KnowledgeReader({ k, onClose }: { k: Knowledge; onClose: () => void }) {
  const nav = useNavigate();
  const { state } = useLocation();
  const today = useToday();
  const doms = useDomains();
  const items = useKnowledge();
  const f = { ...EMPTY_FILTER, ...JSON.parse(sessionStorage.getItem('byk-atlas') ?? '{}') };
  const order = filterKnowledge(items, f, 'learned', today);
  const i = order.findIndex((x) => x.id === k.id);
  const prev = i > 0 ? order[i - 1] : undefined, next = i >= 0 && i < order.length - 1 ? order[i + 1] : undefined;
  const go = (x?: Knowledge) => { if (x) nav(`/savoirs/${x.id}?lire=1`, { replace: true, state }); };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector('.byk-dialog') || (e.target as HTMLElement).closest?.('input, textarea')) return;
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(next);
      if (e.key === 'ArrowLeft') go(prev);
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  });

  const api: AnnotationApi = {
    add: (a) => K.addKAnnotation(k.id, a),
    update: (aid, p) => K.updateKAnnotation(k.id, aid, p),
    remove: (aid) => K.removeKAnnotation(k.id, aid),
  };
  return (
    <div className="byk-jbook byk-kreader" role="dialog" aria-modal="true" aria-label={`Lecture de la fiche ${k.title}`}>
      <header className="byk-jbook__bar">
        <IconButton icon="close" label="Fermer la lecture" onClick={onClose} />
        <div className="byk-jbook__ttl"><strong>{k.title}</strong><span>{doms.label(k.domain)}{k.category ? ` · ${k.category}` : ''}</span></div>
        {i >= 0 && <span className="byk-jbook__pos">Fiche {i + 1} / {order.length}</span>}
        <IconButton icon="arrow-left" label={prev ? `Fiche précédente : ${prev.title}` : 'Pas de fiche précédente'} disabled={!prev} onClick={() => go(prev)} />
        <IconButton icon="arrow-right" label={next ? `Fiche suivante : ${next.title}` : 'Pas de fiche suivante'} disabled={!next} onClick={() => go(next)} />
      </header>
      <div className="byk-jbook__scroll">
        <div className="byk-jbook__page">
          <header className="byk-jbook__phead">
            <span className="byk-jbook__date">{k.title}</span>
            <span className="byk-jbook__meta"><span>Apprise le {longDay(k.learnedOn).toLowerCase()}</span><span>{MASTERY_LABEL[k.mastery]}</span>{k.tags.slice(0, 4).map((t) => <span key={t} className="byk-hash" data-tone={tagTone(t)}>#{t}</span>)}</span>
          </header>
          <Annotated anns={k.annotations ?? []} api={api} className="byk-kread">
            {(m) => (
              <article className="byk-reader__page">
                {KNOWLEDGE_FIELDS.filter((x) => k[x.key].trim() && x.key !== 'answer' && x.key !== 'question').map((x) => (
                  <section key={x.key}><h4 className="byk-reader__label">{x.label}</h4><p className="byk-reader__p">{m(x.key, k[x.key])}</p></section>
                ))}
                {k.question.trim() && <KBlockRead b={{ id: 'question', type: 'question', q: k.question, a: k.answer }} txt={m} />}
                {(k.blocks ?? []).map((b) => <KBlockRead key={b.id} b={b} txt={m} />)}
                {!KNOWLEDGE_FIELDS.some((x) => k[x.key].trim()) && !(k.blocks ?? []).length && <p className="byk-muted">Fiche vide.</p>}
              </article>
            )}
          </Annotated>
          {next && <button type="button" className="byk-btn byk-wide byk-kreader__next" onClick={() => go(next)}>Fiche suivante : {next.title}</button>}
        </div>
      </div>
    </div>
  );
}
