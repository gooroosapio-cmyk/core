import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import * as K from '../data/atlas';
import { db } from '../data/db';
import { useTasks, useToday } from '../data/hooks';
import { DomainsDialog } from '../ui/DomainsDialog';
import { useDomains, useKnowledge, useKnowledgeItem, useQuestions, useReviewLogs } from '../data/useAtlas';
import * as Q from '../data/questions';
import type { Knowledge, Mastery, Rating } from '../data/types';
import { categoriesFor, KNOWLEDGE_FIELDS, matchSub } from '../domain/atlas';
import { longDay, relDay } from '../domain/dates';
import { dueState, MASTERY_LABEL, RATING_HINT, RATING_LABEL, STEP_LABEL, timeline } from '../domain/review';
import { Markdown } from '../ui/Markdown';
import { AutoField, Dialog, EmptyState, Icon, IconButton, Menu, toast, useCompact } from '../ui/primitives';
import { ReviewBadge } from './AtlasView';
import { KBlockRead, KBlocksEditor } from '../ui/KnowledgeBlocks';
import { KnowledgeReader } from '../ui/KnowledgeReader';
import { tagTone } from '../ui/tagTone';
import { KnowledgeLinks } from '../ui/KnowledgeLinks';

export function KnowledgeView() {
  const { id } = useParams();
  const k = useKnowledgeItem(id);
  const nav = useNavigate();
  if (k === undefined) return <div className="byk-view"><div className="byk-page byk-muted">Chargement…</div></div>;
  if (k === null) return <div className="byk-view"><div className="byk-page"><EmptyState title="Fiche introuvable"><button type="button" className="byk-link" onClick={() => nav('/savoirs')}>Retour aux savoirs</button></EmptyState></div></div>;
  return <KnowledgeSheet key={k.id} k={k} />;
}

function KnowledgeSheet({ k }: { k: Knowledge }) {
  const today = useToday();
  const nav = useNavigate();
  const all = useKnowledge();
  const doms = useDomains();
  const [manage, setManage] = useState(false);
  const tasks = useTasks();
  const logs = useReviewLogs(k.id).sort((a, b) => b.at.localeCompare(a.at));
  const originNote = useLiveQuery(() => (k.originNoteId ? db.notes.get(k.originNoteId) : undefined), [k.originNoteId]);
  const [edit, setEdit] = useState(() => !KNOWLEDGE_FIELDS.some((f) => k[f.key].trim()));
  // Rubriques affichées en modification : celles qui sont remplies, plus celles ajoutées à la main (« + Ajouter une rubrique »).
  // Une fiche vide commence par la définition.
  const [added, setAdded] = useState<Set<string>>(() => new Set(KNOWLEDGE_FIELDS.some((f) => k[f.key].trim()) ? [] : ['definition']));
  const missing = KNOWLEDGE_FIELDS.filter((f) => !k[f.key].trim() && !added.has(f.key));
  const [confirm, setConfirm] = useState<null | 'delete' | 'restart'>(null);
  const [tagText, setTagText] = useState('');
  const [params, setParams] = useSearchParams();
  const reading = params.get('lire') === '1';
  const fromList = (useLocation().state as { fromList?: boolean } | null)?.fromList; // ouverte par l'œil d'une liste : fermer y ramène
  const setReading = (on: boolean) => { if (!on && fromList) nav(-1); else setParams(on ? { lire: '1' } : {}, { replace: true }); };
  const up = (p: Partial<Knowledge>) => void K.updateKnowledge(k.id, p);
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const originTask = k.originTaskId ? taskById.get(k.originTaskId) : undefined;
  const linked = k.taskIds.map((id) => ({ id, t: taskById.get(id) }));
  const linkable = tasks.filter((t) => !t.deletedAt && !k.taskIds.includes(t.id) && !K.isReviewTask(t)).sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  const state = dueState(k.review, today);
  const openTask = (tid: string) => nav(`/toutes?t=${tid}`);
  const compact = useCompact(); // écran compact : Modifier et Lecture passent dans « ··· », le titre garde la largeur

  return (
    <div className="byk-view">
      <header className={`byk-viewhead byk-kdomainhead byk-kdomainhead--${doms.css(k.domain)}`}>
        <div className="byk-viewhead__row">
          <IconButton icon="arrow-left" label="Retour aux savoirs" onClick={() => nav('/savoirs')} />
          <div className="byk-khead__main">
            <AutoField value={k.title} label="Titre de la connaissance" className="byk-ktitle byk-hand" onSave={(v) => v.trim() && up({ title: v.trim() })} />
            <p className="byk-viewhead__date" title={`Créée le ${new Date(k.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })} à ${new Date(k.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`}>Apprise le {new Date(k.learnedOn + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })} · <ReviewBadge k={k} today={today} />{k.archived ? ' · archivée' : ''}</p>
          </div>
          <div className="byk-viewhead__tools">
            {!compact && <button type="button" className="byk-btn byk-btn--ghost byk-btn--squeeze" aria-pressed={edit} aria-label={edit ? 'Aperçu' : 'Modifier'} title={edit ? 'Aperçu' : 'Modifier'} onClick={() => setEdit((e) => !e)}><Icon name={edit ? 'eye' : 'edit'} size={20} /><span>{edit ? 'Aperçu' : 'Modifier'}</span></button>}
            {!compact && <button type="button" className="byk-btn byk-btn--ghost byk-btn--squeeze" aria-label="Lecture" title="Lecture" onClick={() => setReading(true)}><Icon name="book" size={20} /><span>Lecture</span></button>}
            <Menu label="Options de la fiche" items={[
              compact && { label: edit ? 'Aperçu' : 'Modifier', icon: edit ? 'eye' : 'edit', onSelect: () => setEdit((e) => !e) },
              compact && { label: 'Lecture', icon: 'book', onSelect: () => setReading(true) },
              { label: 'Copier la fiche', icon: 'copy', onSelect: () => void navigator.clipboard.writeText(`${k.title}\n\n${KNOWLEDGE_FIELDS.filter((f) => k[f.key]).map((f) => `${f.label} :\n${k[f.key]}`).join('\n\n')}`).then(() => toast('Fiche copiée.'), () => toast('Copie impossible.')) },
              { label: k.archived ? 'Désarchiver' : 'Archiver', icon: 'archive', onSelect: () => { up({ archived: !k.archived }); toast(k.archived ? 'Fiche restaurée.' : 'Fiche archivée (filtre « Archives » des savoirs).'); } },
              { label: 'Supprimer…', icon: 'trash', danger: true, onSelect: () => setConfirm('delete') },
            ]} />
          </div>
        </div>
      </header>

      <div className="byk-page byk-ksheet">
        <section className="byk-sheet">
          {/* Lignes « libellé à gauche, valeur à droite » (52 px) au lieu de grands cadres empilés */}
          <div className="byk-props">
            <label className="byk-prow"><span className="byk-prow__label">Domaine</span>
              <select className="byk-prow__value" value={doms.has(k.domain) ? k.domain : ''} onChange={(e) => (e.target.value === '+' ? setManage(true) : up({ domain: e.target.value }))}>
                <option value="">À classer</option>{doms.list.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}<option value="+">Nouveau domaine…</option></select>
              <Icon name="chevron-right" size={16} /></label>
            <label className="byk-prow"><span className="byk-prow__label">Sous-domaine</span>
              <AutoField value={k.category} label="Sous-domaine" list={`cats-${k.id}`} placeholder="Ajouter" className="byk-prow__value" onSave={(v) => up({ category: matchSub(v, categoriesFor(k.domain, all, doms)) })} />
              <datalist id={`cats-${k.id}`}>{categoriesFor(k.domain, all, doms).map((c) => <option key={c} value={c} />)}</datalist>
              <Icon name="chevron-right" size={16} /></label>
            <div className="byk-prow byk-prow--stack" role="group" aria-label="Maîtrise">
              <span className="byk-prow__label">Maîtrise</span>
              <div className="byk-segm">
                {(['new', 'learning', 'partial', 'mastered'] as Mastery[]).map((m) => (
                  <button key={m} type="button" className={`byk-segm__btn ${k.mastery === m || (m === 'partial' && k.mastery === 'forgotten') ? 'is-on' : ''}`} aria-pressed={k.mastery === m} onClick={() => up({ mastery: m })}>{MASTERY_LABEL[m]}</button>
                ))}
              </div>
            </div>
            <label className="byk-prow"><span className="byk-prow__label">Date d'apprentissage</span>
              <input type="date" className="byk-prow__value" value={k.learnedOn} max={today} onChange={(e) => e.target.value && void K.setLearnedOn(k.id, e.target.value)} /></label>
          </div>
          <div className="byk-field"><span className="byk-field__label">Tags</span>
            <div className="byk-tags">
              {k.tags.map((g) => <span key={g} className="byk-chip byk-chip--tag" data-tone={tagTone(g)}>#{g}<button type="button" aria-label={`Retirer le tag ${g}`} onClick={() => void K.editKnowledge(k.id, (x) => ({ tags: x.tags.filter((t) => t !== g) }))}><Icon name="close" size={14} /></button></span>)}
              <input className="byk-input byk-tags__input" value={tagText} placeholder="#ajouter" aria-label="Ajouter des tags" onChange={(e) => setTagText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); const add = tagText.split(/[\s,]+/).map((x) => x.replace(/^#/, '').toLowerCase()).filter(Boolean); if (add.length) void K.editKnowledge(k.id, (x) => ({ tags: [...new Set([...x.tags, ...add])] })); setTagText(''); } }} />
            </div>
          </div>
        </section>

        <section className="byk-sheet">
          {KNOWLEDGE_FIELDS.map((f) => edit ? (!k[f.key].trim() && !added.has(f.key) ? null :
            <label key={f.key} className="byk-field"><span className="byk-field__label">{f.label}</span>
              <AutoField value={k[f.key]} label={f.label} multiline rows={f.rows} placeholder={f.hint} onSave={(v) => up({ [f.key]: v })} /></label>
          ) : k[f.key].trim() ? (
            <div key={f.key} className="byk-kfield"><h3 className="byk-kfield__label">{f.label}</h3><Markdown src={k[f.key]} /></div>
          ) : null)}
          {edit && missing.length > 0 && <Menu label="Ajouter une rubrique" text="Ajouter une rubrique" icon="plus" className="byk-addrubric" items={missing.map((f) => ({ label: f.label, onSelect: () => setAdded((a) => new Set(a).add(f.key)) }))} />}
          {!edit && !KNOWLEDGE_FIELDS.some((f) => k[f.key].trim()) && <p className="byk-muted">Fiche vide. <button type="button" className="byk-link" onClick={() => setEdit(true)}>Compléter</button></p>}
        </section>

        {edit ? <KBlocksEditor k={k} /> : (k.blocks ?? []).length > 0 && (
          <section className="byk-sheet byk-kblocks byk-reader__page" aria-label="Approfondir">
            {(k.blocks ?? []).map((b) => <KBlockRead key={b.id} b={b} txt={(_id, t) => t} />)}
          </section>
        )}

        <section className="byk-sheet" aria-labelledby="rev-title">
          <h2 id="rev-title" className="byk-hand byk-sheet__title">Révisions</h2>
          <label className="byk-switch"><input type="checkbox" checked={k.review.enabled} disabled={!!k.review.doneAt} onChange={(e) => void K.setReviewEnabled(k.id, e.target.checked, today)} /> Cycle de révision actif (cycle {k.review.cycle}, J0 = {longDay(k.review.j0).toLowerCase()})</label>
          <ol className="byk-timeline" aria-label="Étapes du cycle">
            {timeline(k.review).map((s) => (
              <li key={s.label} className={`${s.done ? 'is-done' : ''} ${s.current ? 'is-current' : ''}`}>
                <span className="byk-timeline__dot" aria-hidden />
                <span className="byk-timeline__label">{s.label}</span>
                <span className="byk-timeline__date">{new Date(s.date + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</span>
                <span className="byk-sr">{s.done ? 'validée' : s.current ? 'en cours' : 'à venir'}</span>
              </li>
            ))}
          </ol>
          {k.review.enabled && !k.review.doneAt && (
            <div className="byk-stepcheck" role="group" aria-label={`Cocher l'étape ${STEP_LABEL[Math.min(k.review.step, 4)]}`}>
              <span className="byk-stepcheck__lbl"><Icon name="check" size={16} />Cocher {STEP_LABEL[Math.min(k.review.step, 4)]} :</span>
              {(['forgotten', 'partial', 'mastered'] as Rating[]).map((r) => (
                <button key={r} type="button" className={`byk-btn byk-btn--sm byk-rate__${r}`} title={RATING_HINT[r]}
                  onClick={() => void K.rateKnowledge(k.id, r, today, '').then(() => toast(`${STEP_LABEL[Math.min(k.review.step, 4)]} cochée : ${RATING_LABEL[r].toLowerCase()} (${RATING_HINT[r]}).`))}>{RATING_LABEL[r]}</button>
              ))}
            </div>
          )}
          {k.review.enabled && !k.review.doneAt && (
            <div className="byk-set__row byk-set__row--wrap">
              <label className="byk-field"><span className="byk-field__label">Prochaine révision{k.review.retry ? ' (nouvelle tentative)' : ''}</span>
                <input type="date" className="byk-input" value={k.review.next ?? ''} min={today} onChange={(e) => e.target.value && void K.setNextReview(k.id, e.target.value)} /></label>
              <button type="button" className={`byk-btn ${state === 'today' || state === 'overdue' ? 'byk-btn--accent' : ''}`} onClick={() => nav(`/reviser?k=${k.id}`)}><Icon name="brain" size={20} />Réviser maintenant</button>
            </div>
          )}
          {k.review.doneAt && (
            <div className="byk-set__row byk-set__row--wrap">
              <span>Cycle terminé le {longDay(k.review.doneAt).toLowerCase()}.</span>
              <button type="button" className="byk-btn" onClick={() => setConfirm('restart')}><Icon name="repeat" size={20} />Relancer un nouveau cycle</button>
            </div>
          )}
          {logs.length > 0 && (
            <details className="byk-details">
              <summary>Historique des révisions ({logs.length})</summary>
              <ul className="byk-plain byk-loglist">{logs.map((l) => (
                <li key={l.id}><strong>{longDay(l.date)}</strong> · cycle {l.cycle} · {STEP_LABEL[Math.min(l.step, 4)]} · <span className={`byk-rating is-${l.rating}`}>{RATING_LABEL[l.rating]}</span>
                  {l.scheduled && l.scheduled < l.date ? ` · prévue ${relDay(l.scheduled, l.date).toLowerCase()}` : ''}{l.next ? ` → suivante : ${longDay(l.next).toLowerCase()}` : ''}
                  {l.attempt && <span className="byk-muted"> · « {l.attempt.slice(0, 120)} »</span>}</li>
              ))}</ul>
            </details>
          )}
        </section>

        <KnowledgeQuestions k={k} />

        <KnowledgeLinks k={k} />

        <section className="byk-sheet" aria-labelledby="links-title">
          <h2 id="links-title" className="byk-hand byk-sheet__title">Origine et tâches associées</h2>
          {k.originTaskId && (
            <p className="byk-kline"><Icon name="source" size={18} />Tâche d'origine : {originTask ? <button type="button" className="byk-link" onClick={() => openTask(originTask.id)}>{originTask.title}</button> : <span className="byk-muted">tâche supprimée</span>}{originTask?.deletedAt ? ' (corbeille)' : ''}</p>
          )}
          {k.originNoteId && (
            <p className="byk-kline"><Icon name="edit" size={18} />Note d'origine : {originNote ? <button type="button" className="byk-link" onClick={() => originTask && openTask(originTask.id)}>{originNote.title || 'Note sans titre'}</button> : <span className="byk-muted">note supprimée (son contenu a été repris dans la fiche)</span>}</p>
          )}
          <ul className="byk-plain">{linked.map(({ id, t }) => (
            <li key={id} className="byk-history__row">
              {t ? <button type="button" className="byk-result" onClick={() => openTask(id)}><Icon name="check" size={18} /><span className="byk-result__body"><span className="byk-result__title">{t.title}</span><span className="byk-result__origin">{t.status === 'done' ? 'terminée' : t.deletedAt ? 'corbeille' : 'à faire'}</span></span></button>
                : <span className="byk-result__body byk-muted">Tâche supprimée</span>}
              <IconButton icon="close" label="Retirer l'association" onClick={() => void K.unlinkTask(k.id, id)} />
            </li>
          ))}</ul>
          <label className="byk-field"><span className="byk-field__label">Associer une tâche</span>
            <select className="byk-input" value="" onChange={(e) => e.target.value && void K.linkTask(k.id, e.target.value)}>
              <option value="">Choisir une tâche…</option>{linkable.map((t) => <option key={t.id} value={t.id}>{t.title}{t.status === 'done' ? ' (terminée)' : ''}</option>)}</select></label>
        </section>
      </div>

      {/* Révision due : le bouton reste visible en bas de l'écran */}
      {k.review.enabled && !k.review.doneAt && (state === 'today' || state === 'overdue') && (
        <div className="byk-dock byk-dock--review"><button type="button" className="byk-btn byk-btn--accent byk-wide" onClick={() => nav(`/reviser?k=${k.id}`)}><Icon name="brain" size={20} />Réviser maintenant</button></div>
      )}
      {reading && <KnowledgeReader k={k} onClose={() => setReading(false)} />}
      {manage && <DomainsDialog items={all} onClose={() => setManage(false)} onCreated={(id) => { up({ domain: id }); setManage(false); }} />}
      {confirm === 'delete' && (
        <Dialog title="Supprimer la fiche ?" onClose={() => setConfirm(null)} footer={<>
          <button type="button" className="byk-btn" onClick={() => setConfirm(null)}>Annuler</button>
          <button type="button" className="byk-btn byk-btn--danger" onClick={() => { void K.deleteKnowledge(k.id); nav('/savoirs', { replace: true }); toast('Fiche supprimée.'); }}>Supprimer définitivement</button>
        </>}>
          <p>« {k.title} » et son historique de révisions seront effacés. Les tâches et notes associées ne sont pas touchées.</p>
          <p className="byk-hint">Pour la mettre de côté, préfère « Archiver ».</p>
        </Dialog>
      )}
      {confirm === 'restart' && (
        <Dialog title="Nouveau cycle" onClose={() => setConfirm(null)} footer={<>
          <button type="button" className="byk-btn" onClick={() => setConfirm(null)}>Annuler</button>
          <button type="button" className="byk-btn byk-btn--accent" onClick={() => { void K.restartCycle(k.id, today); setConfirm(null); toast('Nouveau cycle : première révision demain.'); }}>Relancer à partir d'aujourd'hui</button>
        </>}>
          <p>Un nouveau cycle J+1, J+3, J+7, J+14, J+30 démarre aujourd'hui. L'historique des cycles précédents est conservé.</p>
        </Dialog>
      )}
    </div>
  );
}

/** 3.14 : les grandes questions qui contiennent cette fiche. */
function KnowledgeQuestions({ k }: { k: Knowledge }) {
  const nav = useNavigate();
  const questions = useQuestions().filter((q) => !q.archived);
  const inQ = questions.filter((q) => q.knowledgeIds.includes(k.id));
  const others = questions.filter((q) => !q.knowledgeIds.includes(k.id));
  if (!questions.length) return null;
  return (
    <section className="byk-sheet" aria-labelledby="kq-title">
      <h2 id="kq-title" className="byk-hand byk-sheet__title">Grandes questions</h2>
      {inQ.length > 0 && <ul className="byk-plain">{inQ.map((q) => (
        <li key={q.id} className="byk-history__row">
          <button type="button" className="byk-result" onClick={() => nav(`/savoirs/questions/${q.id}`)}><Icon name="layers" size={18} /><span className="byk-result__body"><span className="byk-result__title">{q.title}</span><span className="byk-result__origin">{q.knowledgeIds.length} notion{q.knowledgeIds.length > 1 ? 's' : ''}</span></span></button>
          <IconButton icon="close" label={`Retirer de « ${q.title} »`} onClick={() => void Q.removeFromQuestion(q.id, k.id)} />
        </li>
      ))}</ul>}
      {others.length > 0 && (
        <label className="byk-field"><span className="byk-field__label">Ranger dans une grande question</span>
          <select className="byk-input" value="" onChange={(e) => e.target.value && void Q.addToQuestion(e.target.value, k.id)}>
            <option value="">Choisir une question…</option>{others.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}</select></label>
      )}
    </section>
  );
}
