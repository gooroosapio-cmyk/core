import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { v4 as uuidv4 } from 'uuid';
import { useApp } from '../core/AppContext';
import { useObjects } from '../core/hooks';
import { hrefOf, titleOf, typeLabel } from '../core/links';
import type { Data, LocalObject } from '../core/types';
import { BOARD_H, BOARD_W, CARD_H, CARD_W, addCard, addGroup, arrangeByGroup, boardOf, moveCard, removeCard, removeGroup, setGroup, type Board } from '../domain/board';
import { matches } from '../domain/search';
import { LinksPanel } from './LinksPanel';

/** Tableaux de pensée (O33) : placement libre, groupes, positions sauvegardées, inspecteur de liens. */
export function ThoughtBoards() {
  const { repo } = useApp();
  const [p, setP] = useSearchParams();
  const boards = useObjects('board');
  const [title, setTitle] = useState('');
  if (!boards) return <p className="byk-muted">Chargement…</p>;
  const sel = boards.find((b) => b.id === p.get('b'));
  if (sel) return <BoardView key={sel.id} board={sel} onBack={() => setP({ onglet: 'tableaux' })} />;
  return (
    <section className="byk-card" aria-labelledby="tb-h"><h2 id="tb-h" className="byk-sub">Tableaux de pensée</h2>
      <p className="byk-small byk-muted">Les cartes sont des références : déplacer une carte ne copie pas la pensée, la retirer ne la supprime pas.</p>
      {boards.length === 0 ? <p className="byk-muted">Aucun tableau.</p> : (
        <ul className="byk-list">{boards.map((b) => <li key={b.id}><button className="byk-card byk-item byk-item--row" onClick={() => setP({ onglet: 'tableaux', b: b.id })}><span><strong>{String(b.data.title)}</strong> <span className="byk-small byk-muted">· {boardOf(b.data).cards.length} carte(s)</span></span></button></li>)}</ul>
      )}
      <form className="byk-row" noValidate onSubmit={(e) => { e.preventDefault(); if (!title.trim()) return; void repo.create('board', { title: title.trim(), cards: [], groups: [] }).then((id) => { setTitle(''); setP({ onglet: 'tableaux', b: id }); }); }}>
        <label className="byk-field byk-field--inline"><span>Nouveau tableau</span><input className="byk-input" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <button className="byk-btn byk-btn--primary" type="submit" disabled={!title.trim()}>Créer</button>
      </form>
    </section>
  );
}

function BoardView({ board, onBack }: { board: LocalObject; onBack: () => void }) {
  const { repo } = useApp();
  const thoughts = useObjects('thought') ?? [];
  const concepts = useObjects('knowledge') ?? [];
  const pool = [...thoughts, ...concepts.filter((c) => c.data.status !== 'merged')];
  const b = boardOf(board.data);
  const [local, setLocal] = useState<Board | null>(null);
  const cur = local ?? b;
  const [selCard, setSelCard] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [group, setGroupLabel] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const plane = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; scale: number; last: Board | null } | null>(null);
  const save = (nb: Board) => { setLocal(nb); return repo.update(board.id, { cards: nb.cards, groups: nb.groups } as unknown as Data).then(() => setLocal(null)); };
  const objOf = (id: string) => pool.find((o) => o.id === id);
  const card = cur.cards.find((c) => c.id === selCard);
  const cardObj = card ? objOf(card.objectId) : undefined;
  const candidates = pool.filter((o) => !o.data.trashedAt && !cur.cards.some((c) => c.objectId === o.id) && (!q.trim() || matches(titleOf(o), q))).slice(0, 8);

  const onDown = (e: React.PointerEvent, id: string) => {
    const r = plane.current!.getBoundingClientRect();
    const scale = BOARD_W / r.width;
    const c = cur.cards.find((x) => x.id === id)!;
    drag.current = { id, scale, dx: (e.clientX - r.left) * scale - c.x, dy: (e.clientY - r.top) * scale - c.y, last: null };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const r = plane.current!.getBoundingClientRect();
    d.last = moveCard(cur, d.id, (e.clientX - r.left) * d.scale - d.dx, (e.clientY - r.top) * d.scale - d.dy);
    setLocal(d.last);
  };
  // La position finale est lue dans la référence (pas dans l'état, qui peut ne pas être encore rendu).
  const onUp = () => { const d = drag.current; drag.current = null; if (d?.last) void save(d.last); };
  const nudge = (dx: number, dy: number) => card && void save(moveCard(cur, card.id, card.x + dx, card.y + dy));

  return (
    <section className="byk-card" aria-label={cur.title}>
      <div className="byk-toolbar byk-toolbar--between"><button className="byk-btn" onClick={onBack}>‹ Tableaux</button>
        <button className="byk-btn" onClick={() => void save(arrangeByGroup(cur)).then(() => setMsg('Cartes rangées par groupe'))}>Ranger par groupe</button></div>
      <h2 className="byk-title">{cur.title}</h2>
      <div ref={plane} className="byk-board" style={{ aspectRatio: `${BOARD_W} / ${BOARD_H}` }} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        {cur.cards.map((c) => { const o = objOf(c.objectId); const g = cur.groups.find((x) => x.id === c.groupId); return (
          <button key={c.id} className={`byk-board__card ${c.id === selCard ? 'is-selected' : ''}`} aria-pressed={c.id === selCard}
            style={{ left: `${(c.x / BOARD_W) * 100}%`, top: `${(c.y / BOARD_H) * 100}%`, width: `${(CARD_W / BOARD_W) * 100}%`, minHeight: `${(CARD_H / BOARD_H) * 100}%` }}
            onPointerDown={(e) => onDown(e, c.id)} onClick={() => setSelCard(c.id)}>
            <span className="byk-small">{o ? titleOf(o) : '(objet introuvable)'}</span>{g && <span className="byk-badge byk-small">{g.label}</span>}
          </button>); })}
      </div>
      {cur.cards.length === 0 && <p className="byk-muted">Ajoute des pensées ou des concepts ci-dessous.</p>}

      {card && (
        <div className="byk-card" aria-label="Inspecteur de carte">
          <h3 className="byk-sub">{cardObj ? titleOf(cardObj) : 'Objet introuvable'} <span className="byk-small byk-muted">· {cardObj ? typeLabel(cardObj.type) : ''}</span></h3>
          <div className="byk-toolbar" role="group" aria-label="Déplacer la carte">
            <button className="byk-btn byk-btn--sm" onClick={() => nudge(-40, 0)} aria-label="Déplacer à gauche">←</button>
            <button className="byk-btn byk-btn--sm" onClick={() => nudge(0, -40)} aria-label="Déplacer en haut">↑</button>
            <button className="byk-btn byk-btn--sm" onClick={() => nudge(0, 40)} aria-label="Déplacer en bas">↓</button>
            <button className="byk-btn byk-btn--sm" onClick={() => nudge(40, 0)} aria-label="Déplacer à droite">→</button>
          </div>
          <label className="byk-field byk-field--inline"><span>Groupe</span><select className="byk-input" value={card.groupId ?? ''} onChange={(e) => void save(setGroup(cur, card.id, e.target.value || null))}>
            <option value="">Aucun</option>{cur.groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select></label>
          <div className="byk-toolbar">
            {cardObj && hrefOf(cardObj) && <Link className="byk-btn" to={hrefOf(cardObj)!}>Ouvrir</Link>}
            <button className="byk-btn byk-btn--ghost" onClick={() => void save(removeCard(cur, card.id)).then(() => { setSelCard(null); setMsg('Carte retirée du tableau (l’objet et ses liens sont conservés)'); })}>Retirer du tableau</button>
          </div>
          {cardObj && <LinksPanel obj={cardObj} />}
        </div>
      )}

      <h3 className="byk-sub">Ajouter une carte</h3>
      <label className="byk-field"><span>Chercher une pensée ou un concept</span><input className="byk-input" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <ul className="byk-chips">{candidates.map((o) => <li key={o.id}><button className="byk-chip" onClick={() => void save(addCard(cur, o.id, uuidv4()))}>+ {titleOf(o)}</button></li>)}</ul>

      <h3 className="byk-sub">Groupes</h3>
      <ul className="byk-chips">{cur.groups.map((g) => <li key={g.id}><span className="byk-badge">{g.label}</span> <button className="byk-btn byk-btn--ghost byk-btn--sm" aria-label={`Supprimer le groupe ${g.label}`} onClick={() => void save(removeGroup(cur, g.id))}>×</button></li>)}</ul>
      <form className="byk-row" noValidate onSubmit={(e) => { e.preventDefault(); try { void save(addGroup(cur, group, uuidv4())); setGroupLabel(''); } catch (x) { setMsg((x as Error).message); } }}>
        <label className="byk-field byk-field--inline"><span>Nouveau groupe</span><input className="byk-input" value={group} onChange={(e) => setGroupLabel(e.target.value)} /></label>
        <button className="byk-btn" type="submit">Ajouter</button>
      </form>
      {msg && <p className="byk-small" role="status">{msg}</p>}
    </section>
  );
}
