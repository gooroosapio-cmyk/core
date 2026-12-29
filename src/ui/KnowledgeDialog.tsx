import { useSharedList } from '../data/live';
import { useState } from 'react';
import { createKnowledge, type KnowledgeDraft } from '../data/atlas';
import { db } from '../data/db';
import { useToday } from '../data/hooks';
import type { KLinkKind, Knowledge } from '../data/types';
import { addDomain } from '../data/domains';
import { useDomains } from '../data/useAtlas';
import { categoriesFor, KNOWLEDGE_FIELDS, matchSub } from '../domain/atlas';
import { longDay } from '../domain/dates';
import { OFFSETS, STEP_LABEL } from '../domain/review';
import { KIND_LABEL, LinkPicker, useLinkables, type LinkTarget } from './KnowledgeLinks';
import { Dialog, Icon, IconButton, toast } from './primitives';

/**
 * Création d'une fiche de connaissance, directement ou depuis une tâche ou une note.
 * La fiche est modifiable avant validation ; rien n'est créé tant que l'utilisateur ne valide pas.
 */
export function KnowledgeDialog({ initial, heading, onClose, onCreated }: { initial: KnowledgeDraft; heading: string; onClose: () => void; onCreated?: (k: Knowledge) => void }) {
  const today = useToday();
  const all = useSharedList('knowledge', () => db.knowledge.toArray());
  const [d, setD] = useState<KnowledgeDraft>({ learnedOn: today, ...initial });
  const [tags, setTags] = useState((initial.tags ?? []).map((t) => '#' + t).join(' '));
  const [review, setReview] = useState(true);
  const [attach, setAttach] = useState<{ kind: LinkTarget; id: string }[]>([]);
  const doms = useDomains();
  const [fresh, setFresh] = useState<string | null>(null); // nom du domaine en cours de création
  const makeDomain = () => void addDomain(fresh ?? '').then((id) => { set({ domain: id }); setFresh(null); toast('Domaine créé.'); }).catch((e: Error) => toast(e.message));
  const linkables = useLinkables();
  const [created] = useState(() => new Date());
  const prefilled = !!(initial.domain || initial.category || initial.tags?.length || KNOWLEDGE_FIELDS.some((f) => f.key !== 'definition' && initial[f.key]?.trim()));
  const set = (p: Partial<KnowledgeDraft>) => setD((x) => ({ ...x, ...p }));
  const j0 = d.learnedOn || today;

  const submit = async () => {
    if (!d.title.trim()) { toast('Donne un titre à la connaissance.'); return; }
    const taskIds = [...(d.taskIds ?? []), ...attach.filter((a) => a.kind === 'task').map((a) => a.id)];
    const links = [...(d.links ?? []), ...attach.filter((a) => a.kind !== 'task').map((a) => ({ kind: a.kind as KLinkKind, id: a.id }))];
    const k = await createKnowledge({ ...d, category: matchSub(d.category ?? '', categoriesFor(d.domain ?? '', all, doms)), taskIds, links, tags: [...new Set(tags.split(/[\s,]+/).map((x) => x.replace(/^#/, '').toLowerCase()).filter(Boolean))] }, today, review);
    toast(review ? `Fiche créée. Première révision ${longDay(k.review.next!).toLowerCase()}.` : 'Fiche ajoutée aux savoirs.');
    onCreated?.(k);
    onClose();
  };

  return (
    <Dialog title={heading} onClose={onClose} wide footer={<>
      <button type="button" className="byk-btn" onClick={onClose}>Annuler</button>
      <button type="button" className="byk-btn byk-btn--accent" onClick={() => void submit()}>Créer la fiche</button>
    </>}>
      {initial.originNoteId && <p className="byk-hint">La note d'origine est conservée telle quelle ; la fiche garde le lien vers elle et vers sa tâche.</p>}
      <label className="byk-field"><span className="byk-field__label">Titre</span>
        <input className="byk-input" value={d.title} onChange={(e) => set({ title: e.target.value })} placeholder="Ex. Intérêts composés" autoFocus /></label>
      <label className="byk-field"><span className="byk-field__label">Idée principale</span>
        <textarea className="byk-input" rows={3} value={d.definition ?? ''} placeholder="Ce qu'il faut retenir, en une ou deux phrases." onChange={(e) => set({ definition: e.target.value })} /></label>
      <p className="byk-hint"><Icon name="clock" size={14} /> Créée le {created.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} à {created.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} — le reste peut être complété plus tard.</p>
      <details className="byk-kdetails" open={prefilled}>
        <summary><Icon name="chevron-right" size={16} className="byk-kdetails__chev" />Plus de détails</summary>
        <div className="byk-row">
          <label className="byk-field byk-grow"><span className="byk-field__label">Domaine</span>
            <select className="byk-input" value={d.domain ?? ''} onChange={(e) => (e.target.value === '+' ? setFresh('') : set({ domain: e.target.value }))}>
              <option value="">À classer</option>
              {doms.list.map((x) => <option key={x.key} value={x.key}>{x.label}{x.hint && ` — ${x.hint.split(' :')[0]}`}</option>)}
              <option value="+">Nouveau domaine…</option>
            </select></label>
          <label className="byk-field byk-grow"><span className="byk-field__label">Sous-domaine</span>
            <input className="byk-input" list="byk-cats" value={d.category ?? ''} onChange={(e) => set({ category: e.target.value })} placeholder="Choisir ou créer" />
            <datalist id="byk-cats">{categoriesFor(d.domain ?? '', all, doms).map((c) => <option key={c} value={c} />)}</datalist></label>
        </div>
        {fresh !== null && <div className="byk-inline">
          <input className="byk-input" autoFocus value={fresh} maxLength={60} aria-label="Nom du nouveau domaine" placeholder="Nom du nouveau domaine" onChange={(e) => setFresh(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); makeDomain(); } }} />
          <button type="button" className="byk-btn" disabled={!fresh.trim()} onClick={makeDomain}>Créer</button>
        </div>}
        <div className="byk-row">
          <label className="byk-field byk-grow"><span className="byk-field__label">Tags</span>
            <input className="byk-input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="#finance #epargne" /></label>
          <label className="byk-field"><span className="byk-field__label">Date d'apprentissage (J0)</span>
            <input type="date" className="byk-input" value={j0} max={today} onChange={(e) => e.target.value && set({ learnedOn: e.target.value })} /></label>
        </div>
        {KNOWLEDGE_FIELDS.filter((f) => f.key !== 'definition').map((f) => (
          <label key={f.key} className="byk-field"><span className="byk-field__label">{f.label}</span>
            <textarea className="byk-input" rows={f.rows} value={d[f.key] ?? ''} placeholder={f.hint} onChange={(e) => set({ [f.key]: e.target.value })} /></label>
        ))}
        <div className="byk-field"><span className="byk-field__label">Rattacher à</span>
          {attach.length > 0 && <ul className="byk-plain byk-klinks">{attach.map((a) => (
            <li key={`${a.kind}:${a.id}`} className="byk-kline"><span className="byk-muted">{KIND_LABEL[a.kind]} :</span>{linkables[a.kind].find((o) => o.id === a.id)?.label ?? '—'}
              <IconButton icon="close" size={16} label="Retirer ce rattachement" onClick={() => setAttach((xs) => xs.filter((x) => x !== a))} /></li>
          ))}</ul>}
          <LinkPicker exclude={attach.map((a) => `${a.kind}:${a.id}`)} onPick={(kind, id) => setAttach((xs) => [...xs, { kind, id }])} />
        </div>
      </details>
      <label className="byk-switch"><input type="checkbox" checked={review} onChange={(e) => setReview(e.target.checked)} /> Activer le cycle de révision</label>
      {review && <p className="byk-hint">Révisions prévues : {OFFSETS.map((o, i) => `${STEP_LABEL[i]} (${new Date(Date.parse(j0) + o * 864e5).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })})`).join(', ')}. Elles n'apparaissent pas dans tes listes de tâches.</p>}
    </Dialog>
  );
}
