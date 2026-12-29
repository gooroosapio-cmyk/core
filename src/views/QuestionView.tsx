import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useToday } from '../data/hooks';
import * as Q from '../data/questions';
import { useKnowledge, useQuestion } from '../data/useAtlas';
import type { BigQuestion, Knowledge } from '../data/types';
import { DOMAIN_LABEL, DOMAINS } from '../domain/atlas';
import { isDue } from '../domain/review';
import { AutoField, Dialog, EmptyState, Icon, IconButton, Menu, toast } from '../ui/primitives';
import { KnowledgeRow } from './AtlasView';

/** 3.14 : une grande question, un classeur de fiches venues de domaines différents. */
export function QuestionView() {
  const { id } = useParams();
  const q = useQuestion(id);
  const nav = useNavigate();
  if (q === undefined) return null;
  if (!q) return <div className="byk-view"><div className="byk-page"><EmptyState title="Question introuvable"><button type="button" className="byk-link" onClick={() => nav('/savoirs')}>Retour aux savoirs</button></EmptyState></div></div>;
  return <QuestionSheet key={q.id} q={q} />;
}

function QuestionSheet({ q }: { q: BigQuestion }) {
  const nav = useNavigate();
  const today = useToday();
  const all = useKnowledge();
  const [confirm, setConfirm] = useState(false);
  const byId = useMemo(() => new Map(all.map((k) => [k.id, k])), [all]);
  const notions = q.knowledgeIds.map((id) => byId.get(id)).filter((k): k is Knowledge => !!k);
  const live = notions.filter((k) => !k.archived);
  const due = live.filter((k) => isDue(k.review, today));
  const domains = [...new Set(live.map((k) => k.domain))];
  const addable = all.filter((k) => !k.archived && !q.knowledgeIds.includes(k.id));
  const back = () => nav('/savoirs');

  return (
    <div className="byk-view">
      <header className="byk-viewhead byk-qhead">
        <div className="byk-viewhead__row">
          <IconButton icon="arrow-left" label="Retour aux savoirs" onClick={back} />
          <div className="byk-khead__main">
            <AutoField value={q.title} label="Grande question" className="byk-ktitle byk-hand byk-qtitle" multiline rows={1} onSave={(v) => v.trim() && void Q.updateQuestion(q.id, { title: v.trim().replace(/\n/g, ' ') })} />
            <p className="byk-viewhead__date">{live.length} notion{live.length > 1 ? 's' : ''}{domains.length ? ` · ${domains.map((d) => DOMAIN_LABEL[d]).join(', ')}` : ''}{q.archived ? ' · archivée' : ''}</p>
          </div>
          <div className="byk-viewhead__tools">
            <Menu label="Options de la question" items={[
              { label: q.archived ? 'Désarchiver' : 'Archiver', icon: 'archive', onSelect: () => { void Q.updateQuestion(q.id, { archived: !q.archived }); toast(q.archived ? 'Question restaurée.' : 'Question archivée.'); } },
              { label: 'Supprimer…', icon: 'trash', danger: true, onSelect: () => setConfirm(true) },
            ]} />
          </div>
        </div>
      </header>

      <div className="byk-page">
        <section className="byk-sheet byk-qintro">
          <AutoField value={q.context} multiline rows={2} label="Pourquoi cette question" placeholder="Pourquoi cette question compte pour toi (facultatif)" onSave={(v) => void Q.updateQuestion(q.id, { context: v.trim() })} />
          {live.length > 0 && (
            <button type="button" className="byk-btn byk-btn--accent" onClick={() => nav(`/reviser?question=${q.id}`)}>
              <Icon name="brain" size={20} />Réviser cette question{due.length > 0 && <span className="byk-badge">{due.length}</span>}
            </button>
          )}
        </section>

        <section className="byk-sheet" aria-labelledby="q-notions">
          <h2 id="q-notions" className="byk-hand byk-sheet__title">Notions</h2>
          {!notions.length && <p className="byk-muted">Ajoute des fiches ci-dessous, de n'importe quel domaine.</p>}
          <ol className="byk-plain byk-qnotions">{notions.map((k, i) => (
            <li key={k.id} className="byk-qnotion">
              <span className="byk-qnotion__num" aria-hidden>{i + 1}</span>
              <ul className="byk-plain byk-qnotion__row"><KnowledgeRow k={k} today={today} onOpen={() => nav(`/savoirs/${k.id}`)} /></ul>
              <span className="byk-qnotion__tools">
                <IconButton icon="chevron-down" className="byk-flip" label={`Monter « ${k.title} »`} disabled={i === 0} onClick={() => void Q.moveInQuestion(q.id, k.id, -1)} />
                <IconButton icon="chevron-down" label={`Descendre « ${k.title} »`} disabled={i === notions.length - 1} onClick={() => void Q.moveInQuestion(q.id, k.id, 1)} />
                <IconButton icon="close" label={`Retirer « ${k.title} » de la question`} onClick={() => void Q.removeFromQuestion(q.id, k.id)} />
              </span>
            </li>
          ))}</ol>
          <label className="byk-field"><span className="byk-field__label">Ajouter une fiche</span>
            <select className="byk-input" value="" onChange={(e) => e.target.value && void Q.addToQuestion(q.id, e.target.value)}>
              <option value="">Choisir une fiche…</option>
              {[...DOMAINS.map((d) => d.key), ''].map((d) => {
                const opts = addable.filter((k) => k.domain === d).sort((a, b) => a.title.localeCompare(b.title, 'fr'));
                return opts.length ? <optgroup key={d || 'none'} label={DOMAIN_LABEL[d as Knowledge['domain']]}>{opts.map((k) => <option key={k.id} value={k.id}>{k.title}</option>)}</optgroup> : null;
              })}
            </select></label>
        </section>
      </div>

      {confirm && (
        <Dialog title="Supprimer la question ?" onClose={() => setConfirm(false)} footer={<>
          <button type="button" className="byk-btn" onClick={() => setConfirm(false)}>Annuler</button>
          <button type="button" className="byk-btn byk-btn--danger" onClick={() => { void Q.deleteQuestion(q.id); nav('/savoirs', { replace: true }); toast('Question supprimée.'); }}>Supprimer</button>
        </>}>
          <p>« {q.title} » sera effacée. Ses fiches restent intactes dans tes savoirs.</p>
        </Dialog>
      )}
    </div>
  );
}
