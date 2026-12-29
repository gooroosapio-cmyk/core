import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { BigQuestion, Knowledge } from '../data/types';
import { branches, countCards, domainTree, layoutMap, questionTree, type Placed } from '../domain/kmap';
import { useDomains } from '../data/useAtlas';
import { isDue, MASTERY_LABEL } from '../domain/review';
import { EmptyState, useCompact } from './primitives';

type Mode = 'domain' | 'question';
const TOUCH = 48, ZOOMS = [0.5, 0.65, 0.8, 1, 1.2];
/** Au-delà, les catégories arrivent repliées : la carte reste lisible d'un coup d'œil. */
const FOLD_FROM = 40;
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(sessionStorage.getItem(k) ?? '') as T; } catch { return d; } };
const keep = (k: string, v: unknown) => sessionStorage.setItem(k, JSON.stringify(v));

/** Carte des savoirs : chaque branche se replie, chaque fiche s'ouvre. */
export function KnowledgeMap({ items, questions, today }: { items: Knowledge[]; questions: BigQuestion[]; today: string }) {
  const nav = useNavigate();
  const compact = useCompact();
  const doms = useDomains();
  const [mode, setMode] = useState<Mode>(() => read<Mode>('byk-kmap-mode', 'domain'));
  const tree = useMemo(() => (mode === 'domain' ? domainTree(items, doms) : questionTree(items, questions)), [mode, items, questions, doms]);
  const all = useMemo(() => branches(tree), [tree]);
  const [folded, setFolded] = useState<Record<string, string[]>>(() => read('byk-kmap-closed', {}));
  const auto = useMemo(() => (countCards(tree) > FOLD_FROM ? all.filter((id) => mode === 'question' || id.includes('/')) : []), [tree, all, mode]);
  const closed = useMemo(() => new Set(folded[mode] ?? auto), [folded, mode, auto]);
  const setClosed = (ids: Iterable<string>) => { const n = { ...folded, [mode]: [...ids] }; setFolded(n); keep('byk-kmap-closed', n); };
  const toggle = (id: string) => { const n = new Set(closed); if (n.has(id)) n.delete(id); else n.add(id); setClosed(n); };
  const map = useMemo(() => layoutMap(tree, closed), [tree, closed]);
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const empty = !countCards(tree);
  useEffect(() => {
    const b = box.current; if (!b) return;
    const see = () => setRoom(b.clientWidth); see();
    const o = new ResizeObserver(see); o.observe(b); return () => o.disconnect();
  }, [empty]);

  // Le point de chaque niveau est à droite de son étiquette ; les fiches ont la leur à droite du point.
  // Place comptée (téléphone, ou écran moyen avec le menu ouvert) : version resserrée.
  const tight = room ? room < 660 : compact;
  // Téléphone : la racine se réduit à son point (le titre de la page la nomme déjà), pour que les fiches tiennent dans la largeur.
  const PAD = tight ? 8 : 16, gap = tight ? 28 : 36;
  const step = mode === 'question' ? (tight ? [8, 168] : [90, 340]) : tight ? [8, 92, 112] : [90, 170, 200];
  const leaf = tight ? (mode === 'question' ? 150 : 124) : 300;
  const dot = (depth: number) => PAD + step.slice(0, depth + 1).reduce((a, w) => a + w, 0);
  const at = (p: Placed) => (p.node.kind === 'card' ? dot(p.depth - 1) + gap : dot(p.depth));
  const width = Math.max(...map.all.map((p) => at(p) + (p.node.kind === 'card' ? leaf : 28))) + PAD;
  // Taille de départ : la carte entière en largeur, sans descendre sous 80 % (lisibilité) ; les lignes gardent 48 px à l'écran.
  const fit = room ? Math.min(1, Math.max(0.8, Math.floor((room / width) * 100) / 100)) : 1;
  const ROW = Math.ceil(TOUCH / fit);
  const [chosen, setChosen] = useState<number | null>(() => read('byk-kmap-zoom', null));
  const zoom = chosen ?? fit;
  const chooseZoom = (z: number | null) => { setChosen(z); keep('byk-kmap-zoom', z); };
  const y = (p: Placed) => PAD + p.y * ROW + ROW / 2;
  const height = map.rows * ROW + PAD * 2;

  // Zoom : le point au centre de l'écran reste au centre.
  const last = useRef(zoom);
  useLayoutEffect(() => {
    const b = box.current; if (!b || last.current === zoom) return;
    b.scrollLeft = ((b.scrollLeft + b.clientWidth / 2) * zoom) / last.current - b.clientWidth / 2; last.current = zoom;
  }, [zoom]);

  if (empty) return <EmptyState title="Rien à cartographier">Crée une fiche : elle prendra place dans la carte selon son domaine et son sous-domaine.</EmptyState>;
  const next = (d: 1 | -1) => (d > 0 ? ZOOMS.find((z) => z > zoom + 0.01) : [...ZOOMS].reverse().find((z) => z < zoom - 0.01));
  const line = (p: Placed) => { const x1 = at(p.parent!), y1 = y(p.parent!), x2 = at(p), y2 = y(p), m = (x1 + x2) / 2; return `M${x1},${y1}C${m},${y1} ${m},${y2} ${x2},${y2}`; };
  const branch = (p: Placed) => {
    const { node: n } = p, k = n.k, due = !!k && isDue(k.review, today);
    const style = k ? { left: at(p) - 12, top: y(p) - ROW / 2, height: ROW, width: leaf + 12 } : { right: width - at(p) - 14, top: y(p) - ROW / 2, height: ROW, maxWidth: step[p.depth] + (p.depth ? 0 : PAD) };
    return (
      <li key={n.id}>
        {k ? (
          <button type="button" className={`byk-kmap__card byk-kdom--${doms.css(k.domain)} ${k.mastery === 'mastered' ? 'is-mastered' : ''} ${due ? 'is-due' : ''}`} style={style} title={k.title} onClick={() => nav(`/savoirs/${k.id}`)}>
            <i aria-hidden /><span>{k.title}</span><span className="byk-sr">, {MASTERY_LABEL[k.mastery].toLowerCase()}{due ? ', à réviser' : ''}</span>
          </button>
        ) : n.kind === 'root' ? (
          <span className="byk-kmap__branch is-root" style={style}><span className={tight ? 'byk-sr' : undefined}>{n.label}</span><i aria-hidden /></span>
        ) : (
          <button type="button" className={`byk-kmap__branch is-${n.kind} byk-kdom--${doms.css(n.domain)} ${p.open ? '' : 'is-closed'}`} style={style} title={n.label} aria-expanded={p.open} disabled={!n.children.length} onClick={() => toggle(n.id)}>
            <span>{n.label}</span><i aria-hidden>{p.open ? '' : countCards(n)}</i><span className="byk-sr">, {countCards(n)} fiche{countCards(n) > 1 ? 's' : ''}</span>
          </button>
        )}
        {p.children.length > 0 && <ul>{p.children.map(branch)}</ul>}
      </li>
    );
  };
  const anyOpen = all.some((id) => !closed.has(id));
  return (
    <>
      <div className="byk-kmapbar">
        <div className="byk-seg" role="radiogroup" aria-label="Classer la carte">
          {([['domain', 'Par domaine'], ['question', 'Par question']] as const).map(([m, l]) => <label key={m} className={`byk-seg__opt ${mode === m ? 'is-on' : ''}`}><input type="radio" name="kmap-mode" checked={mode === m} onChange={() => { setMode(m); keep('byk-kmap-mode', m); }} />{l}</label>)}
        </div>
        <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setClosed(anyOpen ? all : [])}>{anyOpen ? 'Tout replier' : 'Tout déplier'}</button>
        <div className="byk-kmapzoom" role="group" aria-label="Zoom de la carte">
          <button type="button" aria-label="Réduire la carte" disabled={!next(-1)} onClick={() => chooseZoom(next(-1)!)}>−</button>
          <button type="button" aria-label={`Taille ${Math.round(zoom * 100)} %, ajuster à l'écran`} onClick={() => chooseZoom(null)}>{Math.round(zoom * 100)} %</button>
          <button type="button" aria-label="Agrandir la carte" disabled={!next(1)} onClick={() => chooseZoom(next(1)!)}>+</button>
        </div>
      </div>
      <div className={`byk-kmap ${tight ? 'is-tight' : ''}`} ref={box} role="region" aria-label="Carte des savoirs" tabIndex={0}>
        <div style={{ width: width * zoom, height: height * zoom }}>
          <div className="byk-kmap__canvas" style={{ width, height, transform: zoom === 1 ? undefined : `scale(${zoom})` }}>
            <svg width={width} height={height} aria-hidden>{map.all.filter((p) => p.parent).map((p) => <path key={p.node.id} className={`byk-kdom--${doms.css(p.node.domain)}`} d={line(p)} />)}</svg>
            <ul>{branch(map.root)}</ul>
          </div>
        </div>
      </div>
      <p className="byk-kmapkey"><span><i />En apprentissage</span><span><i className="is-mastered" />Maîtrisée</span><span><i className="is-due" />À réviser</span></p>
    </>
  );
}
