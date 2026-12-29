import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as K from '../data/atlas';
import * as A from '../data/actions';
import { db } from '../data/db';
import { useSettings, useToday } from '../data/hooks';
import { useKnowledge, useQuestion } from '../data/useAtlas';
import type { Knowledge, Rating } from '../data/types';
import { dueState, RATING_LABEL, reviewQueue, STEP_LABEL, stepDate, type RatingOutcome } from '../domain/review';
import { Markdown } from '../ui/Markdown';
import { EmptyState, Icon, IconButton, toast } from '../ui/primitives';
import { KnowledgeRow } from './AtlasView';

export function ReviewView() {
  const items = useKnowledge();
  const today = useToday();
  const settings = useSettings();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const single = params.get('k');
  const [session, setSession] = useState<string[] | null>(null);

  const live = items.filter((k) => !k.archived);
  const by = (s: ReturnType<typeof dueState>) => live.filter((k) => dueState(k.review, today) === s).sort((a, b) => (a.review.next ?? '').localeCompare(b.review.next ?? '') || a.title.localeCompare(b.title, 'fr'));
  const overdue = by('overdue'), dueToday = by('today'), upcoming = by('upcoming'), done = by('done');
  const { queue, rest } = useMemo(() => reviewQueue(items, today, settings.reviewLimit), [items, today, settings.reviewLimit]);

  // Depuis une notification : la séance du jour s'ouvre directement.
  const direct = params.has('seance');
  useEffect(() => {
    if (!direct || !queue.length) return;
    setSession(queue.map((k) => k.id));
    setParams({}, { replace: true });
  }, [direct, queue, setParams]);

  // 3.14 : « Réviser cette question » ouvre une séance sur les fiches de la grande question, dans son ordre.
  const qid = params.get('question');
  const question = useQuestion(qid);
  const qIds = question ? question.knowledgeIds.filter((id) => items.some((k) => k.id === id && !k.archived)) : null;
  const ids = session ?? (single ? [single] : qIds?.length ? qIds : null);
  if (qid && question === undefined && !session) return null;
  if (ids) return <ReviewSession ids={ids} onExit={() => { setSession(null); if (single || qid) setParams({}); }} />;

  const section = (title: string, list: Knowledge[], cls = '') => list.length > 0 && (
    <section className="byk-section">
      <h2 className={`byk-section__title ${cls}`}>{title} <span className="byk-count">{list.length}</span></h2>
      <ul className="byk-plain">{list.map((k) => <KnowledgeRow key={k.id} k={k} today={today} onOpen={() => nav(`/savoirs/${k.id}`)} />)}</ul>
    </section>
  );

  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <div>
            <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Réviser</span></h1>
            <p className="byk-viewhead__date">Rappel actif · J+1, J+3, J+7, J+14, J+30 après l'apprentissage</p>
          </div>
          <div className="byk-viewhead__tools"><button type="button" className="byk-btn byk-btn--ghost" onClick={() => nav('/savoirs')}><Icon name="savoirs" size={20} />Savoirs</button></div>
        </div>
      </header>
      <div className="byk-page">
        {queue.length > 0 ? (
          <div className="byk-banner">
            <Icon name="brain" size={22} />
            <p><strong>{overdue.length + dueToday.length}</strong> connaissance{overdue.length + dueToday.length > 1 ? 's' : ''} à réviser{rest > 0 ? ` : session de ${queue.length} aujourd'hui, les ${rest} autres restent pour les jours suivants` : ''}.</p>
            <button type="button" className="byk-btn byk-btn--accent" onClick={() => setSession(queue.map((k) => k.id))}><Icon name="play" size={20} />Commencer</button>
            <button type="button" className="byk-btn" onClick={() => void K.addReviewToMyDay(today, overdue.length + dueToday.length).then(() => toast('Action « Réviser » ajoutée à Ma journée.'))}><Icon name="sun" size={20} />Ajouter à Ma journée</button>
          </div>
        ) : live.length > 0 && <p className="byk-hint">Rien à réviser aujourd'hui.</p>}
        {!live.length && <EmptyState title="Aucune connaissance">Crée des fiches de connaissance pour les réviser ici.</EmptyState>}
        {section('En retard', overdue, 'is-late')}
        {section("Aujourd'hui", dueToday)}
        {section('Prochaines révisions', upcoming)}
        {section('Cycle terminé', done)}
      </div>
    </div>
  );
}

type Phase = 'recall' | 'answer' | 'after';

function ReviewSession({ ids, onExit }: { ids: string[]; onExit: () => void }) {
  const today = useToday();
  const nav = useNavigate();
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<Phase>('recall');
  const [attempt, setAttempt] = useState('');
  const [result, setResult] = useState<{ rating: Rating; out: RatingOutcome | null } | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [tally, setTally] = useState<Record<Rating, number>>({ mastered: 0, partial: 0, forgotten: 0 });
  const id = ids[i];
  const k = useLiveQuery(() => (id ? db.knowledge.get(id) : undefined), [id]);
  const reviewTask = useLiveQuery(() => db.tasks.get(K.reviewTaskId(today)), [today]);

  const next = () => { setI((x) => x + 1); setPhase('recall'); setAttempt(''); setResult(null); setConfirmRestart(false); };
  const rate = async (r: Rating) => {
    const out = await K.rateKnowledge(id, r, today, attempt);
    setResult({ rating: r, out }); setTally((t) => ({ ...t, [r]: t[r] + 1 })); setPhase('after');
  };

  if (i >= ids.length) {
    const total = tally.mastered + tally.partial + tally.forgotten;
    return (
      <div className="byk-view"><div className="byk-page byk-session">
        <EmptyState title="Session terminée">
          {total} révision{total > 1 ? 's' : ''} : {tally.mastered} maîtrisée{tally.mastered > 1 ? 's' : ''}, {tally.partial} partielle{tally.partial > 1 ? 's' : ''}, {tally.forgotten} oubliée{tally.forgotten > 1 ? 's' : ''}.
        </EmptyState>
        <div className="byk-session__actions">
          {reviewTask && reviewTask.status === 'todo' && !reviewTask.deletedAt && (
            <button type="button" className="byk-btn byk-btn--accent" onClick={() => void A.completeTask(reviewTask.id, today).then(() => toast('Action de révision terminée dans Ma journée.'))}><Icon name="check" size={20} />Terminer l'action « Réviser » de Ma journée</button>
          )}
          <button type="button" className="byk-btn" onClick={onExit}>Retour</button>
        </div>
      </div></div>
    );
  }
  if (!k) return <div className="byk-view"><div className="byk-page byk-muted">Chargement…</div></div>;

  const hasQ = !!k.question.trim();
  const reference = k.answer.trim() || [k.definition, k.explanation].filter((x) => x.trim()).join('\n\n');

  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <IconButton icon="close" label="Quitter la session" onClick={onExit} />
          <div><p className="byk-viewhead__date">Révision {i + 1} sur {ids.length} · {STEP_LABEL[Math.min(k.review.step, 4)]}{k.review.retry ? ' (nouvelle tentative)' : ''} · cycle {k.review.cycle}</p></div>
        </div>
        <div className="byk-progress" aria-hidden><span style={{ width: `${(i / ids.length) * 100}%` }} /></div>
      </header>
      <div className="byk-page byk-session">
        <article className="byk-card">
          <h1 className="byk-hand byk-card__title">{k.title}</h1>
          <p className="byk-card__q">{hasQ ? k.question : 'Pas de question de rappel : redis de mémoire la définition et l’explication.'}</p>
          {phase === 'recall' && <>
            <label className="byk-field"><span className="byk-field__label">Ta réponse (facultative)</span>
              <textarea className="byk-input" rows={4} value={attempt} onChange={(e) => setAttempt(e.target.value)} placeholder="Essaie de te souvenir avant de regarder…" /></label>
            <button type="button" className="byk-btn byk-btn--accent byk-wide" onClick={() => setPhase('answer')}><Icon name="eye" size={20} />Afficher la réponse</button>
          </>}
          {phase !== 'recall' && <>
            {attempt.trim() && <div className="byk-card__attempt"><h3 className="byk-kfield__label">Ta réponse</h3><p>{attempt}</p></div>}
            <div className="byk-card__answer"><h3 className="byk-kfield__label">Réponse de référence</h3>{reference ? <Markdown src={reference} /> : <p className="byk-muted">Aucune réponse de référence : complète la fiche.</p>}</div>
          </>}
          {phase === 'answer' && (
            <div className="byk-rate" role="group" aria-label="Autoévaluation">
              {(['forgotten', 'partial', 'mastered'] as Rating[]).map((r) => (
                <button key={r} type="button" className={`byk-btn byk-rate__${r}`} onClick={() => void rate(r)}>{RATING_LABEL[r]}</button>
              ))}
            </div>
          )}
          {phase === 'after' && result && (
            <div className="byk-after">
              {result.rating === 'mastered' && (result.out?.plan.doneAt
                ? <p><strong>J+30 validé : cycle terminé.</strong> Tu pourras relancer un cycle depuis la fiche.</p>
                : <div className="byk-set__row byk-set__row--wrap"><span>Étape validée. Prochaine révision :</span>
                    <input type="date" className="byk-input byk-inline-date" min={today} defaultValue={result.out?.plan.next ?? ''} aria-label="Prochaine révision"
                      onChange={(e) => e.target.value && void K.setNextReview(k.id, e.target.value)} />
                    {result.out?.plan.next && result.out.plan.next !== stepDate(result.out.plan.j0, result.out.plan.step) && <span className="byk-hint">Reprise réaliste après retard (date idéale dépassée).</span>}
                  </div>)}
              {result.rating === 'partial' && <p>Nouvelle tentative <strong>demain</strong>, puis le cycle reprend où il en était.</p>}
              {result.rating === 'forgotten' && <>
                <p>Réétudie la fiche ci-dessous. Une nouvelle tentative est prévue demain.</p>
                <div className="byk-card__answer">{[k.definition, k.explanation, k.examples].filter((x) => x.trim()).map((x, j) => <Markdown key={j} src={x} />)}</div>
                {!confirmRestart
                  ? <button type="button" className="byk-btn" onClick={() => setConfirmRestart(true)}><Icon name="repeat" size={20} />Redémarrer le cycle à partir d'aujourd'hui…</button>
                  : <div className="byk-confirm"><p>Nouvelle date d'apprentissage : aujourd'hui. Révisions J+1 à J+30 recalculées ; l'historique est conservé.</p>
                      <button type="button" className="byk-btn byk-btn--accent" onClick={() => void K.restartCycle(k.id, today).then(() => { toast('Cycle redémarré.'); next(); })}>Confirmer le redémarrage</button>
                      <button type="button" className="byk-btn" onClick={() => setConfirmRestart(false)}>Garder le cycle actuel</button></div>}
              </>}
              <div className="byk-session__actions">
                <button type="button" className="byk-btn" onClick={() => nav(`/savoirs/${k.id}`)}>Ouvrir la fiche</button>
                <button type="button" className="byk-btn byk-btn--accent" onClick={next}>{i + 1 < ids.length ? 'Suivante' : 'Terminer'}<Icon name="arrow-right" size={20} /></button>
              </div>
            </div>
          )}
        </article>
      </div>
    </div>
  );
}

